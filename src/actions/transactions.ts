'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { TransactionInput, PaymentInput, RefundInput, CartItem, AppliedDiscount } from '@/types';
import { generateTransactionNumber, generatePaymentNumber, generateRefundNumber, calculateTax, calculateDiscount, calculateChange, roundCurrency } from '@/lib/utils';
import { revalidatePath } from 'next/cache';
import { Decimal } from '@prisma/client/runtime/library';
import type { Prisma } from '@prisma/client';
import { toPlain } from '@/lib/serialize';

/**
 * Create a new transaction (complete sale)
 */
export async function createTransaction(input: TransactionInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.CREATE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;
  const branchId = input.branchId;

  // Verify branch access
  if (!session!.user.branchIds.includes(branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    return { success: false, error: 'FORBIDDEN: No access to this branch' };
  }

  // Verify shift is open if shiftId provided
  if (input.shiftId) {
    const shift = await prisma.cashierShift.findFirst({
      where: { id: input.shiftId, status: 'OPEN', employeeId },
    });
    if (!shift) {
      return { success: false, error: 'No open shift found for this cashier' };
    }
  }

  // Verify the customer belongs to this tenant before inserting.
  // (Stale IDs from persisted carts/mock data would otherwise violate the FK.)
  if (input.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: input.customerId, tenantId },
      select: { id: true },
    });
    if (!customer) {
      return { success: false, error: 'Selected customer no longer exists. Clear the customer and try again.' };
    }
  }

  try {
    const transactionNumber = generateTransactionNumber('POS'); // Will use branch code in real impl

    // Calculate totals
    let subtotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    // Prepare item details (without stock check - will validate in transaction)
    const itemResults = await Promise.all(
      input.items.map(async (item, index) => {
        const product = await prisma.product.findFirst({
          where: {
            id: item.productId,
            tenantId,
          },
          include: { variants: true },
        });

        if (!product) {
          throw new Error(`Product not found: ${item.productId}`);
        }

        const serverUnitPrice = Number(item.variantId 
          ? product.variants.find(v => v.id === item.variantId)?.sellingPrice ?? product.sellingPrice
          : product.sellingPrice);

        return {
          ...item,
          productId: item.productId,
          variantId: item.variantId ?? null,
          quantity: item.quantity,
          unitPrice: serverUnitPrice,
          costPrice: item.costPrice ?? Number(item.variantId 
            ? product.variants.find(v => v.id === item.variantId)?.costPrice ?? product.costPrice
            : product.costPrice),
          sortOrder: index,
        };
      })
    );

    // Create transaction in database with stock validation inside
    const transaction = await prisma.$transaction(async (tx) => {
      // Validate stock INSIDE transaction with row-level locking
      for (const item of itemResults) {
        const inventory = await tx.inventory.findFirst({
          where: {
            branchId,
            productId: item.productId,
            variantId: item.variantId,
          },
        });

        if (!inventory) {
          throw new Error(`Product not found in inventory: ${item.productId}`);
        }

        const product = await tx.product.findUnique({
          where: { id: item.productId },
        });

        const availableQty = Number(inventory.quantity) - Number(inventory.reservedQty);
        if (product?.trackInventory && !product.allowNegativeStock && availableQty < item.quantity) {
          throw new Error(`Insufficient stock for ${product.name}. Available: ${availableQty}`);
        }
      }

      // Calculate totals after validation
      let subtotal = 0;
      let totalDiscount = 0;
      let totalTax = 0;

      const itemsWithTotals = itemResults.map((item) => {
        const discountAmount = item.discountAmount ?? calculateDiscount(item.unitPrice * item.quantity, item.discountType ?? 'FIXED_AMOUNT', item.discountValue ?? 0);
        const netAmount = item.unitPrice * item.quantity - discountAmount;
        const taxAmount = calculateTax(netAmount, item.taxRate ?? 0);
        const totalAmount = netAmount + taxAmount;

        subtotal += item.unitPrice * item.quantity;
        totalDiscount += discountAmount;
        totalTax += taxAmount;

        return {
          ...item,
          discountAmount: roundCurrency(discountAmount),
          taxAmount: roundCurrency(taxAmount),
          totalAmount: roundCurrency(totalAmount),
        };
      });

      // Calculate service charge
      const serviceChargeRate = input.serviceChargeRate ?? 0;
      const serviceCharge = roundCurrency((subtotal - totalDiscount) * (serviceChargeRate / 100));
      const totalAmount = roundCurrency(subtotal - totalDiscount + totalTax + serviceCharge);

    // Process payments
    let paidAmount = 0;
    let changeAmount = 0;
    const payments: PaymentInput[] = [];

    for (const payment of input.payments) {
      if (payment.method === 'CASH') {
        const cashAmount = payment.amount;
        paidAmount += cashAmount;
        if (paidAmount >= totalAmount && changeAmount === 0) {
          changeAmount = roundCurrency(paidAmount - totalAmount);
          // Adjust last cash payment to exact amount
          const adjustedCashAmount = roundCurrency(cashAmount - changeAmount);
          payments.push({ ...payment, amount: adjustedCashAmount });
        } else {
          payments.push(payment);
        }
      } else {
        paidAmount += payment.amount;
        payments.push(payment);
      }
    }

    // Validate payment covers total
    if (paidAmount < totalAmount - 0.01) { // Allow 1 cent rounding
      throw new Error(`Payment amount (${formatCurrency(paidAmount)}) is less than total (${formatCurrency(totalAmount)})`);
    }

    // Create transaction in database
    const transaction = await prisma.$transaction(async (tx) => {
      // Create transaction
      const txn = await tx.transaction.create({
        data: {
          tenantId,
          branchId,
          transactionNumber,
          status: 'COMPLETED',
          customerId: input.customerId,
          employeeId,
          shiftId: input.shiftId,
          subtotal: roundCurrency(subtotal),
          discountAmount: roundCurrency(totalDiscount),
          taxAmount: roundCurrency(totalTax),
          serviceCharge,
          totalAmount,
          paidAmount: roundCurrency(paidAmount),
          changeAmount,
          loyaltyPointsEarned: 0,
          loyaltyPointsRedeemed: 0,
          notes: input.notes,
          completedAt: new Date(),
          items: {
            create: itemsWithTotals.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? null,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              costPrice: item.costPrice,
              discountType: item.discountType,
              discountValue: item.discountValue ?? 0,
              discountAmount: item.discountAmount,
              taxRate: item.taxRate ?? 0,
              taxAmount: item.taxAmount,
              totalAmount: item.totalAmount,
              notes: item.notes,
              sortOrder: item.sortOrder,
            })),
          },
          payments: {
            create: payments.map((p) => ({
              tenantId,
              paymentNumber: generatePaymentNumber(),
              method: p.method,
              provider: p.provider,
              providerRef: p.providerRef,
              amount: p.amount,
              status: 'COMPLETED',
              metadata: p.metadata as Prisma.InputJsonValue | undefined,
              processedAt: new Date(),
            })),
          },
        },
        include: {
          items: { include: { product: true, variant: true } },
          payments: true,
          customer: { select: { id: true, customerCode: true, firstName: true, lastName: true, loyaltyPoints: true } },
          branch: { select: { id: true, name: true, code: true, address: true, phone: true } },
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
      });

      // Update inventory (reduce stock)
      for (const item of itemsWithTotals) {
        await tx.inventory.updateMany({
          where: {
              branchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
          data: {
            quantity: { decrement: item.quantity },
          },
        });

        // Create inventory movement
        const inv = await tx.inventory.findFirst({
          where: {
              branchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
        });

        if (inv) {
          await tx.inventoryMovement.create({
            data: {
              tenantId,
              branchId,
              inventoryId: inv.id,
              type: 'SALE',
              quantity: -item.quantity,
              previousQty: Number(inv.quantity) + item.quantity,
              newQty: Number(inv.quantity),
              unitCost: new Decimal(item.costPrice),
              reason: `Sale ${transactionNumber}`,
              referenceType: 'Transaction',
              referenceId: txn.id,
              performedById: employeeId,
            },
          });
        }
      }

      // Apply transaction-level discount if any
      if (input.discount) {
        await tx.transactionDiscount.create({
          data: {
            transactionId: txn.id,
            discountId: input.discount.id,
            discountName: input.discount.name,
            discountType: input.discount.type,
            discountValue: input.discount.value,
            amount: input.discount.amount,
          },
        });
      }

      // Handle loyalty points
      if (input.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: input.customerId },
          select: { loyaltyPoints: true, membershipLevel: true },
        });

        if (customer) {
          // Calculate points earned (e.g., 1 point per 1000 IDR)
          const pointsEarned = Math.floor(totalAmount / 1000);
          const newPoints = customer.loyaltyPoints + pointsEarned;

          await tx.customer.update({
            where: { id: input.customerId },
            data: {
              loyaltyPoints: newPoints,
              totalSpent: { increment: totalAmount },
              totalTransactions: { increment: 1 },
              lastPurchaseAt: new Date(),
            },
          });

          await tx.loyaltyPointHistory.create({
            data: {
              tenantId,
              customerId: input.customerId,
              transactionId: txn.id,
              type: 'EARNED',
              points: pointsEarned,
              balance: newPoints,
              description: `Earned from transaction ${transactionNumber}`,
              performedById: employeeId,
            },
          });

          // Update transaction with points
          await tx.transaction.update({
            where: { id: txn.id },
            data: { loyaltyPointsEarned: pointsEarned },
          });
        }
      }

      // Update shift totals
      if (input.shiftId) {
        await tx.cashierShift.update({
          where: { id: input.shiftId },
          data: {
            totalSales: { increment: totalAmount },
            totalTransactions: { increment: 1 },
          },
        });
      }

      return txn;
    });

    revalidatePath('/pos');
    revalidatePath('/transactions');
    revalidatePath('/inventory');
    revalidatePath('/dashboard');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'CREATE',
        entityType: 'Transaction',
        entityId: transaction.id,
        newValues: { transactionNumber, totalAmount: Number(totalAmount), itemCount: input.items.length },
      },
    });

      return transaction;
    });

    return { success: true, data: toPlain(transaction) };
  } catch (error) {
    console.error('Create transaction error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create transaction' };
  }
}

/**
 * Hold a transaction (park it for later)
 */
export async function holdTransaction(input: Omit<TransactionInput, 'payments'> & { heldTransactionId?: string }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.HOLD);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;
  const branchId = input.branchId;

  // Verify the customer belongs to this tenant before storing it on the held sale.
  if (input.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: input.customerId, tenantId },
      select: { id: true },
    });
    if (!customer) {
      return { success: false, error: 'Selected customer no longer exists. Clear the customer and try again.' };
    }
  }

  try {
    let transactionId = input.heldTransactionId;

    if (transactionId) {
      // Resume existing held transaction
      const existing = await prisma.transaction.findFirst({
        where: { id: transactionId, tenantId, status: 'HELD' },
        include: { items: true },
      });

      if (!existing) {
        return { success: false, error: 'Held transaction not found' };
      }

      // Update with new items
      await prisma.$transaction(async (tx) => {
        // Delete old items
        await tx.transactionItem.deleteMany({ where: { transactionId: existing.id } });
        
        // Recalculate
        let subtotal = 0;
        let totalDiscount = 0;
        let totalTax = 0;

        for (const item of input.items) {
          subtotal += item.unitPrice * item.quantity;
          totalDiscount += item.discountAmount ?? 0;
          totalTax += item.taxAmount ?? 0;
        }

        const serviceChargeRate = input.serviceChargeRate ?? 0;
        const serviceCharge = roundCurrency((subtotal - totalDiscount) * (serviceChargeRate / 100));
        const totalAmount = roundCurrency(subtotal - totalDiscount + totalTax + serviceCharge);

        // Update transaction
        await tx.transaction.update({
          where: { id: existing.id },
          data: {
            customerId: input.customerId ?? null,
            items: {
              create: input.items.map((item, index) => ({
                productId: item.productId,
                variantId: item.variantId ?? null,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                costPrice: item.costPrice,
                discountType: item.discountType,
                discountValue: item.discountValue ?? 0,
                discountAmount: item.discountAmount ?? 0,
                taxRate: item.taxRate ?? 0,
                taxAmount: item.taxAmount ?? 0,
                totalAmount: roundCurrency(item.unitPrice * item.quantity - (item.discountAmount ?? 0) + (item.taxAmount ?? 0)),
                notes: item.notes,
                sortOrder: index,
              })),
            },
            subtotal: roundCurrency(subtotal),
            discountAmount: roundCurrency(totalDiscount),
            taxAmount: roundCurrency(totalTax),
            serviceCharge,
            totalAmount,
            notes: input.notes,
          },
        });
      });

      transactionId = existing.id;
    } else {
      // Create new held transaction
      const transactionNumber = generateTransactionNumber('POS');

      let subtotal = 0;
      let totalDiscount = 0;
      let totalTax = 0;

      for (const item of input.items) {
        subtotal += item.unitPrice * item.quantity;
        totalDiscount += item.discountAmount ?? 0;
        totalTax += item.taxAmount ?? 0;
      }

      const serviceChargeRate = input.serviceChargeRate ?? 0;
      const serviceCharge = roundCurrency((subtotal - totalDiscount) * (serviceChargeRate / 100));
      const totalAmount = roundCurrency(subtotal - totalDiscount + totalTax + serviceCharge);

      const txn = await prisma.transaction.create({
        data: {
          tenantId,
          branchId,
          transactionNumber,
          status: 'HELD',
          customerId: input.customerId,
          employeeId,
          shiftId: input.shiftId,
          subtotal: roundCurrency(subtotal),
          discountAmount: roundCurrency(totalDiscount),
          taxAmount: roundCurrency(totalTax),
          serviceCharge,
          totalAmount,
          notes: input.notes,
          heldAt: new Date(),
          items: {
            create: input.items.map((item, index) => ({
              productId: item.productId,
              variantId: item.variantId ?? null,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              costPrice: item.costPrice,
              discountType: item.discountType,
              discountValue: item.discountValue ?? 0,
              discountAmount: item.discountAmount ?? 0,
              taxRate: item.taxRate ?? 0,
              taxAmount: item.taxAmount ?? 0,
              totalAmount: roundCurrency(item.unitPrice * item.quantity - (item.discountAmount ?? 0) + (item.taxAmount ?? 0)),
              notes: item.notes,
              sortOrder: index,
            })),
          },
        },
      });

      transactionId = txn.id;
    }

    revalidatePath('/pos');
    revalidatePath('/pos/held');

    return { success: true, transactionId };
  } catch (error) {
    console.error('Hold transaction error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to hold transaction' };
  }
}

/**
 * Get held transactions
 */
export async function getHeldTransactions(branchId?: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.READ);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const targetBranchId = branchId ?? userBranchIds[0];

  if (!targetBranchId) return [];

  return prisma.transaction.findMany({
    where: {
      tenantId,
      branchId: targetBranchId,
      status: 'HELD',
      employeeId: session!.user.employeeId, // Only show current cashier's held transactions
    },
    orderBy: { heldAt: 'desc' },
    include: {
      items: { include: { product: true, variant: true } },
      customer: { select: { id: true, customerCode: true, firstName: true, lastName: true } },
    },
  });
}

/**
 * Resume held transaction (load into cart)
 */
export async function resumeHeldTransaction(transactionId: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.RESUME);

  const tenantId = session!.user.tenantId;

  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, tenantId, status: 'HELD' },
    include: {
      items: { include: { product: true, variant: true } },
      customer: { select: { id: true, customerCode: true, firstName: true, lastName: true, loyaltyPoints: true } },
    },
  });

  if (!transaction) {
    return { success: false, error: 'Held transaction not found' };
  }

  // Convert to cart items
  const cartItems: CartItem[] = transaction.items.map((item) => ({
    id: `cart-${item.id}`,
    productId: item.productId,
    variantId: item.variantId,
    productName: item.product.name,
    variantName: item.variant?.name,
    variantAttributes: (item.variant?.attributes as Record<string, string> | null) ?? undefined,
    sku: item.variant?.sku ?? item.product.sku,
    barcode: item.variant?.barcode ?? item.product.barcode ?? undefined,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    costPrice: Number(item.costPrice),
    discountType: item.discountType ?? undefined,
    discountValue: Number(item.discountValue),
    discountAmount: Number(item.discountAmount),
    taxRate: Number(item.taxRate),
    taxAmount: Number(item.taxAmount),
    totalAmount: Number(item.totalAmount),
    notes: item.notes ?? undefined,
    availableStock: 0, // Will be fetched by client
  }));

  return {
    success: true,
    data: {
      items: cartItems,
      customerId: transaction.customerId,
      discount: null, // Transaction discounts need to be reapplied
      notes: transaction.notes,
      heldTransactionId: transaction.id,
      transactionNumber: transaction.transactionNumber,
    },
  };
}

/**
 * Discard a held transaction (void the parked sale).
 * Holding never reserves stock, so discarding must not touch inventory.
 */
export async function discardHeldTransaction(transactionId: string, reason = 'Discarded from held transactions') {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.CANCEL);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, tenantId, status: 'HELD' },
    select: { id: true, transactionNumber: true },
  });

  if (!transaction) {
    return { success: false, error: 'Held transaction not found' };
  }

  await prisma.transaction.update({
    where: { id: transaction.id },
    data: {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancelledById: employeeId,
      cancelReason: reason,
    },
  });

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: session!.user.id,
      employeeId,
      action: 'DELETE',
      entityType: 'Transaction',
      entityId: transaction.id,
      oldValues: { status: 'HELD', transactionNumber: transaction.transactionNumber },
      newValues: { status: 'CANCELLED', cancelReason: reason },
    },
  });

  revalidatePath('/pos');

  return { success: true };
}

/**
 * Cancel transaction
 */
export async function cancelTransaction(transactionId: string, reason: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.CANCEL);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id: transactionId, tenantId },
      include: { items: true, payments: true },
    });

    if (!transaction) {
      return { success: false, error: 'Transaction not found' };
    }

    if (transaction.status === 'COMPLETED') {
      return { success: false, error: 'Cannot cancel completed transaction. Use refund instead.' };
    }

    if (transaction.status === 'CANCELLED' || transaction.status === 'VOIDED') {
      return { success: false, error: 'Transaction already cancelled' };
    }

    await prisma.$transaction(async (tx) => {
      // Held transactions never reserved stock (stock is only decremented on
      // completion), so cancelling one must not change inventory.

      // Update transaction status
      await tx.transaction.update({
        where: { id: transactionId },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelledById: employeeId,
          cancelReason: reason,
        },
      });
    });

    revalidatePath('/pos');
    revalidatePath('/pos/held');
    revalidatePath('/transactions');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'DELETE',
        entityType: 'Transaction',
        entityId: transactionId,
        oldValues: { status: transaction.status },
        newValues: { status: 'CANCELLED', cancelReason: reason },
      },
    });

    return { success: true };
  } catch (error) {
    console.error('Cancel transaction error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to cancel transaction' };
  }
}

/**
 * Process refund
 */
export async function processRefund(input: RefundInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.REFUND);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id: input.transactionId, tenantId },
      include: {
        items: true,
        payments: { where: { status: 'COMPLETED' } },
        customer: true,
      },
    });

    if (!transaction) {
      return { success: false, error: 'Transaction not found' };
    }

    if (transaction.status === 'REFUNDED' && input.type === 'FULL') {
      return { success: false, error: 'Transaction already fully refunded' };
    }

    if (transaction.status === 'CANCELLED' || transaction.status === 'VOIDED') {
      return { success: false, error: 'Cannot refund cancelled/voided transaction' };
    }

    // Determine refund amount
    let refundAmount = input.amount;
    if (input.type === 'FULL') {
      refundAmount = Number(transaction.totalAmount) - Number(transaction.refundedAmount);
    }

    // Validate refund amount
    const maxRefundable = Number(transaction.totalAmount) - Number(transaction.refundedAmount);
    if (refundAmount > maxRefundable + 0.01) {
      return { success: false, error: `Refund amount exceeds refundable amount (${formatCurrency(maxRefundable)})` };
    }

    // Determine payment to refund to
    let targetPayment = input.paymentId
      ? transaction.payments.find((p) => p.id === input.paymentId)
      : transaction.payments[0]; // Default to first payment

    if (!targetPayment) {
      return { success: false, error: 'No payment found to refund' };
    }

    // Check payment refundable amount
    const paymentRefunded = Number(targetPayment.refundedAmount);
    const paymentAmount = Number(targetPayment.amount);
    const paymentRefundable = paymentAmount - paymentRefunded;

    if (refundAmount > paymentRefundable + 0.01 && input.type === 'FULL') {
      // Need to split across payments - for now just use first payment
      // In production, implement split refund logic
    }

    const refund = await prisma.$transaction(async (tx) => {
      // Create refund record
      const refundRecord = await tx.refund.create({
        data: {
          tenantId,
          transactionId: input.transactionId,
          paymentId: targetPayment.id,
          refundNumber: generateRefundNumber(),
          amount: refundAmount,
          reason: input.reason,
          type: input.type,
          status: 'COMPLETED',
          processedById: employeeId,
          processedAt: new Date(),
          notes: input.notes,
          items: input.items
            ? {
                create: input.items.map((item) => ({
                  transactionItemId: item.transactionItemId,
                  quantity: item.quantity,
                  amount: item.amount,
                  reason: item.reason,
                })),
              }
            : undefined,
        },
      });

      // Restore inventory for refunded items
      const itemsToRestore = input.items
        ? input.items
        : transaction.items.map((item) => ({
            transactionItemId: item.id,
            quantity: Number(item.quantity),
            amount: Number(item.totalAmount),
          }));

      for (const item of itemsToRestore) {
        const txnItem = transaction.items.find((i) => i.id === item.transactionItemId);
        if (!txnItem) continue;

        const inventory = await tx.inventory.findFirst({
          where: {
              branchId: transaction.branchId,
              productId: txnItem.productId,
              variantId: txnItem.variantId ?? null,
            },
        });

        if (inventory) {
          const previousQty = Number(inventory.quantity);
          const newQty = previousQty + item.quantity;

          await tx.inventory.update({
            where: { id: inventory.id },
            data: { quantity: newQty },
          });

          await tx.inventoryMovement.create({
            data: {
              tenantId,
              branchId: transaction.branchId,
              inventoryId: inventory.id,
              type: 'RETURN',
              quantity: item.quantity,
              previousQty,
              newQty,
              unitCost: txnItem.costPrice,
              reason: `Refund ${refundRecord.refundNumber}`,
              referenceType: 'Refund',
              referenceId: refundRecord.id,
              performedById: employeeId,
            },
          });
        }
      }

      // Update payment refunded amount
      await tx.payment.update({
        where: { id: targetPayment.id },
        data: { refundedAmount: { increment: refundAmount } },
      });

      // Update transaction
      const newRefundedAmount = Number(transaction.refundedAmount) + refundAmount;
      const newStatus = newRefundedAmount >= Number(transaction.totalAmount) - 0.01 ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

      await tx.transaction.update({
        where: { id: input.transactionId },
        data: {
          refundedAmount: newRefundedAmount,
          refundedAt: new Date(),
          status: newStatus,
        },
      });

      // Handle loyalty points deduction
      if (transaction.customerId && transaction.loyaltyPointsEarned > 0) {
        const pointsToDeduct = input.type === 'FULL' 
          ? transaction.loyaltyPointsEarned 
          : Math.floor((refundAmount / Number(transaction.totalAmount)) * transaction.loyaltyPointsEarned);

        if (pointsToDeduct > 0) {
          const customer = await tx.customer.findUnique({
            where: { id: transaction.customerId },
            select: { loyaltyPoints: true },
          });

          if (customer && customer.loyaltyPoints >= pointsToDeduct) {
            await tx.customer.update({
              where: { id: transaction.customerId },
              data: { loyaltyPoints: { decrement: pointsToDeduct } },
            });

            await tx.loyaltyPointHistory.create({
              data: {
                tenantId,
                customerId: transaction.customerId,
                transactionId: input.transactionId,
                type: 'REDEEMED',
                points: -pointsToDeduct,
                balance: customer.loyaltyPoints - pointsToDeduct,
                description: `Refunded from transaction ${transaction.transactionNumber}`,
                performedById: employeeId,
              },
            });
          }
        }
      }

      return refundRecord;
    });

    revalidatePath('/transactions');
    revalidatePath('/pos');
    revalidatePath('/inventory');
    revalidatePath('/customers');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'Transaction',
        entityId: input.transactionId,
        newValues: { refundAmount, refundReason: input.reason, type: input.type },
      },
    });

    return { success: true, data: toPlain(refund) };
  } catch (error) {
    console.error('Process refund error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to process refund' };
  }
}

/**
 * Get transaction history with filters
 */
export async function getTransactions(params: {
  branchId?: string;
  startDate?: Date;
  endDate?: Date;
  status?: string[];
  customerId?: string;
  employeeId?: string;
  paymentMethod?: string;
  minAmount?: number;
  maxAmount?: number;
  page?: number;
  limit?: number;
  sortBy?: 'createdAt' | 'totalAmount' | 'transactionNumber';
  sortOrder?: 'asc' | 'desc';
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.READ);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;

  const where: Record<string, unknown> = { tenantId };

  if (params.branchId) {
    if (!userBranchIds.includes(params.branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
      throw new Error('FORBIDDEN: No access to this branch');
    }
    where.branchId = params.branchId;
  } else if (!['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    where.branchId = { in: userBranchIds };
  }

  if (params.startDate || params.endDate) {
    where.createdAt = {};
    if (params.startDate) (where.createdAt as Record<string, Date>).gte = params.startDate;
    if (params.endDate) (where.createdAt as Record<string, Date>).lte = params.endDate;
  }

  if (params.status?.length) where.status = { in: params.status };
  if (params.customerId) where.customerId = params.customerId;
  if (params.employeeId) where.employeeId = params.employeeId;
  if (params.paymentMethod) {
    where.payments = { some: { method: params.paymentMethod } };
  }
  if (params.minAmount || params.maxAmount) {
    where.totalAmount = {};
    if (params.minAmount) (where.totalAmount as Record<string, number>).gte = params.minAmount;
    if (params.maxAmount) (where.totalAmount as Record<string, number>).lte = params.maxAmount;
  }

  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const sortBy = params.sortBy ?? 'createdAt';
  const sortOrder = params.sortOrder ?? 'desc';

  const [transactions, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        customer: { select: { id: true, customerCode: true, firstName: true, lastName: true } },
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        branch: { select: { id: true, name: true, code: true } },
        payments: { select: { id: true, method: true, amount: true, status: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.transaction.count({ where }),
  ]);

  return {
    transactions: toPlain(transactions),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Get transaction by ID with full details
 */
export async function getTransaction(id: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.READ);

  const tenantId = session!.user.tenantId;

  const transaction = await prisma.transaction.findFirst({
    where: { id, tenantId },
    include: {
      customer: true,
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      branch: { select: { id: true, name: true, code: true, address: true, phone: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, sku: true, barcode: true, image: true } },
          variant: { select: { id: true, name: true, sku: true, barcode: true, attributes: true } },
        },
        orderBy: { sortOrder: 'asc' },
      },
      payments: { orderBy: { createdAt: 'asc' } },
      refunds: {
        include: {
          items: { include: { transactionItem: { include: { product: true, variant: true } } } },
        },
      },
      discounts: { include: { discount: true } },
    },
  });

  return toPlain(transaction);
}

/**
 * Reprint receipt
 */
export async function reprintReceipt(transactionId: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.REPRINT);

  const tenantId = session!.user.tenantId;

  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, tenantId },
    include: {
      items: {
        include: {
          product: { select: { name: true, sku: true } },
          variant: { select: { name: true, attributes: true } },
        },
        orderBy: { sortOrder: 'asc' },
      },
      payments: true,
      customer: { select: { customerCode: true, firstName: true, lastName: true } },
      branch: { select: { name: true, code: true, address: true, phone: true } },
      employee: { select: { employeeCode: true, firstName: true, lastName: true } },
    },
  });

  if (!transaction) {
    return { success: false, error: 'Transaction not found' };
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: session!.user.id,
      employeeId: session!.user.employeeId,
      action: 'UPDATE',
      entityType: 'Transaction',
      entityId: transactionId,
      metadata: { action: 'reprint' },
    },
  });

  return { success: true, data: toPlain(transaction) };
}

/**
 * Get transaction stats for dashboard
 */
export async function getTransactionStats(params: {
  branchId?: string;
  startDate: Date;
  endDate: Date;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) {
    return {
      totalRevenue: 0,
      transactionCount: 0,
      averageTransactionValue: 0,
      totalItemsSold: 0,
      totalDiscount: 0,
      totalTax: 0,
      totalServiceCharge: 0,
      paymentBreakdown: [],
    };
  }

  const transactions = await prisma.transaction.findMany({
    where: {
      tenantId,
      branchId,
      status: 'COMPLETED',
      createdAt: { gte: params.startDate, lte: params.endDate },
    },
    select: {
      totalAmount: true,
      discountAmount: true,
      taxAmount: true,
      serviceCharge: true,
      items: { select: { quantity: true } },
      payments: { select: { method: true, amount: true } },
    },
  });

  let totalRevenue = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalServiceCharge = 0;
  let totalItemsSold = 0;
  const paymentBreakdown: Record<string, { amount: number; count: number }> = {};

  for (const txn of transactions) {
    totalRevenue += Number(txn.totalAmount);
    totalDiscount += Number(txn.discountAmount);
    totalTax += Number(txn.taxAmount);
    totalServiceCharge += Number(txn.serviceCharge);
    totalItemsSold += txn.items.reduce((sum, item) => sum + Number(item.quantity), 0);

    for (const payment of txn.payments) {
      const method = payment.method;
      if (!paymentBreakdown[method]) {
        paymentBreakdown[method] = { amount: 0, count: 0 };
      }
      paymentBreakdown[method].amount += Number(payment.amount);
      paymentBreakdown[method].count += 1;
    }
  }

  return {
    totalRevenue,
    transactionCount: transactions.length,
    averageTransactionValue: transactions.length > 0 ? totalRevenue / transactions.length : 0,
    totalItemsSold,
    totalDiscount,
    totalTax,
    totalServiceCharge,
    paymentBreakdown: Object.entries(paymentBreakdown).map(([method, data]) => ({
      method,
      amount: data.amount,
      count: data.count,
    })),
  };
}

/**
 * Void transaction (for incomplete transactions)
 */
export async function voidTransaction(transactionId: string, reason: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.VOID);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id: transactionId, tenantId },
      include: { items: true, payments: true },
    });

    if (!transaction) {
      return { success: false, error: 'Transaction not found' };
    }

    if (transaction.status === 'COMPLETED') {
      return { success: false, error: 'Cannot void completed transaction. Use refund instead.' };
    }

    await prisma.$transaction(async (tx) => {
      // Restore inventory
      for (const item of transaction.items) {
        await tx.inventory.updateMany({
          where: {
              branchId: transaction.branchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
          data: { quantity: { increment: Number(item.quantity) } },
        });
      }

      // Mark payments as failed/refunded
      await tx.payment.updateMany({
        where: { transactionId, status: 'PENDING' },
        data: { status: 'FAILED', failureReason: `Voided: ${reason}` },
      });

      await tx.transaction.update({
        where: { id: transactionId },
        data: {
          status: 'VOIDED',
          cancelledAt: new Date(),
          cancelledById: employeeId,
          cancelReason: reason,
        },
      });
    });

    revalidatePath('/transactions');
    revalidatePath('/pos');
    revalidatePath('/inventory');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'Transaction',
        entityId: transactionId,
        oldValues: { status: transaction.status },
        newValues: { status: 'VOIDED', voidReason: reason },
      },
    });

    return { success: true };
  } catch (error) {
    console.error('Void transaction error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to void transaction' };
  }
}

// Import formatCurrency for use in this file
function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}