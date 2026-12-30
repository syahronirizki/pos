'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { StockAdjustmentInput, StockTransferInput, PurchaseOrderInput } from '@/types';
import { generatePONumber } from '@/lib/utils';
import { toPlain } from '@/lib/serialize';
import { revalidatePath } from 'next/cache';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Get inventory levels with filters
 */
export async function getInventory(params: {
  branchId?: string;
  categoryId?: string;
  query?: string;
  lowStockOnly?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'name' | 'quantity' | 'value';
  sortOrder?: 'asc' | 'desc';
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.READ);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) {
    return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
  }

  // Verify branch access
  if (!userBranchIds.includes(branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    throw new Error('FORBIDDEN: No access to this branch');
  }

  const where: Record<string, unknown> = {
    tenantId,
    branchId,
    product: {
      status: 'ACTIVE',
      ...(params.categoryId && { categoryId: params.categoryId }),
      ...(params.query && {
        OR: [
          { name: { contains: params.query, mode: 'insensitive' } },
          { sku: { contains: params.query, mode: 'insensitive' } },
          { barcode: { contains: params.query, mode: 'insensitive' } },
        ],
      }),
    },
  };

  const page = params.page ?? 1;
  const limit = params.limit ?? 50;
  const sortBy = params.sortBy ?? 'name';
  const sortOrder = params.sortOrder ?? 'asc';

  const orderBy: Record<string, unknown> = {};
  if (sortBy === 'quantity') orderBy.quantity = sortOrder;
  else if (sortBy === 'value') {
    // Custom sort by inventory value (quantity * costPrice)
    // We'll handle this in memory after fetching
  } else orderBy.product = { name: sortOrder };

  const [inventories, total] = await Promise.all([
    prisma.inventory.findMany({
      where,
      orderBy: sortBy === 'value' ? { product: { name: 'asc' } } : orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true } },
            variants: {
              where: { isActive: true },
              include: {
                inventories: {
                  where: { branchId },
                },
              },
            },
          },
        },
        variant: true,
      },
    }),
    prisma.inventory.count({ where }),
  ]);

  // Transform and calculate derived fields
  let items = inventories.map((inv) => {
    const product = inv.product;
    const variant = inv.variant;
    const quantity = Number(inv.quantity);
    const reservedQty = Number(inv.reservedQty);
    const availableQty = quantity - reservedQty;
    const costPrice = variant?.costPrice ?? product.costPrice;
    const sellingPrice = variant?.sellingPrice ?? product.sellingPrice;
    const lowStockThreshold = variant?.lowStockThreshold ?? product.lowStockThreshold;
    const trackInventory = variant?.trackInventory ?? product.trackInventory;

    return {
      id: inv.id,
      branchId: inv.branchId,
      productId: product.id,
      variantId: variant?.id ?? null,
      sku: variant?.sku ?? product.sku,
      barcode: variant?.barcode ?? product.barcode,
      name: variant ? `${product.name} - ${variant.name}` : product.name,
      productName: product.name,
      variantName: variant?.name ?? null,
      variantAttributes: variant?.attributes ?? null,
      category: product.category?.name ?? null,
      quantity,
      reservedQty,
      availableQty,
      costPrice: Number(costPrice),
      sellingPrice: Number(sellingPrice),
      inventoryValue: quantity * Number(costPrice),
      lowStockThreshold,
      trackInventory,
      isLowStock: trackInventory && availableQty <= lowStockThreshold,
      lastCountedAt: inv.lastCountedAt,
      image: product.image,
    };
  });

  // Filter low stock if requested
  if (params.lowStockOnly) {
    items = items.filter((item) => item.isLowStock);
  }

  // Sort by value if requested
  if (params.sortBy === 'value') {
    items.sort((a, b) => (params.sortOrder === 'asc' ? a.inventoryValue - b.inventoryValue : b.inventoryValue - a.inventoryValue));
  }

  return {
    items,
    total: params.lowStockOnly ? items.length : total,
    page,
    limit,
    totalPages: Math.ceil((params.lowStockOnly ? items.length : total) / limit),
  };
}

/**
 * Get inventory summary for dashboard
 */
export async function getInventorySummary(branchId?: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.READ);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const targetBranchId = branchId ?? userBranchIds[0];

  if (!targetBranchId) {
    return {
      totalProducts: 0,
      totalVariants: 0,
      totalValue: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      totalItems: 0,
    };
  }

  const inventories = await prisma.inventory.findMany({
    where: { tenantId, branchId: targetBranchId },
    include: {
      product: { select: { costPrice: true, lowStockThreshold: true, trackInventory: true, status: true } },
      variant: { select: { costPrice: true, lowStockThreshold: true, trackInventory: true, isActive: true } },
    },
  });

  let totalProducts = 0;
  let totalVariants = 0;
  let totalValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalItems = 0;

  for (const inv of inventories) {
    if (inv.product.status !== 'ACTIVE') continue;
    
    const isVariant = !!inv.variant;
    const trackInventory = isVariant ? inv.variant!.trackInventory : inv.product.trackInventory;
    const costPrice = isVariant ? Number(inv.variant!.costPrice) : Number(inv.product.costPrice);
    const lowStockThreshold = isVariant ? inv.variant!.lowStockThreshold : inv.product.lowStockThreshold;
    const quantity = Number(inv.quantity);
    const reservedQty = Number(inv.reservedQty);
    const availableQty = quantity - reservedQty;

    if (isVariant) {
      totalVariants++;
    } else {
      totalProducts++;
    }

    totalValue += quantity * costPrice;
    totalItems += quantity;

    if (trackInventory) {
      if (availableQty <= 0) outOfStockCount++;
      else if (availableQty <= lowStockThreshold) lowStockCount++;
    }
  }

  return {
    totalProducts,
    totalVariants,
    totalValue,
    lowStockCount,
    outOfStockCount,
    totalItems,
  };
}

/**
 * Adjust stock (increase/decrease)
 */
export async function adjustStock(input: StockAdjustmentInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.ADJUST);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  // Verify branch access
  if (!session!.user.branchIds.includes(input.branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    throw new Error('FORBIDDEN: No access to this branch');
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Get or create inventory record
      let inventory = await tx.inventory.findFirst({
        where: {
            branchId: input.branchId,
            productId: input.productId,
            variantId: input.variantId ?? null,
          },
      });

      if (!inventory) {
        inventory = await tx.inventory.create({
          data: {
            tenantId,
            branchId: input.branchId,
            productId: input.productId,
            variantId: input.variantId ?? null,
            quantity: 0,
            reservedQty: 0,
          },
        });
      }

      const previousQty = Number(inventory.quantity);
      const newQty = previousQty + input.quantity;

      // Check for negative stock if not allowed
      const product = await tx.product.findUnique({
        where: { id: input.productId },
        select: { allowNegativeStock: true, trackInventory: true, lowStockThreshold: true },
      });

      if (product?.trackInventory && !product.allowNegativeStock && newQty < 0) {
        throw new Error('Insufficient stock. Negative stock not allowed.');
      }

      // Update inventory
      const updatedInventory = await tx.inventory.update({
        where: { id: inventory.id },
        data: {
          quantity: newQty,
          lastCountedAt: new Date(),
          lastCountedBy: employeeId,
        },
      });

      // Create inventory movement record
      await tx.inventoryMovement.create({
        data: {
          tenantId,
          branchId: input.branchId,
          inventoryId: inventory.id,
          type: input.type,
          quantity: input.quantity,
          previousQty,
          newQty,
          unitCost: input.unitCost ? new Decimal(input.unitCost) : null,
          reason: input.reason,
          notes: input.notes,
          performedById: employeeId,
        },
      });

      // Check low stock alert
      if (product?.trackInventory) {
        const lowStockThreshold = input.variantId
          ? (await tx.productVariant.findUnique({ where: { id: input.variantId }, select: { lowStockThreshold: true } }))?.lowStockThreshold
          : product.lowStockThreshold;

        if (lowStockThreshold && newQty <= lowStockThreshold && newQty > 0) {
          await tx.notification.create({
            data: {
              tenantId,
              type: 'LOW_STOCK',
              title: 'Low Stock Alert',
              message: `Product stock is below threshold (${newQty} remaining)`,
              data: { inventoryId: inventory.id, productId: input.productId, branchId: input.branchId, currentQty: newQty },
              employeeId,
            },
          });
        }
      }

      return updatedInventory;
    });

    revalidatePath('/inventory');
    revalidatePath('/pos');
    revalidatePath('/dashboard');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'Inventory',
        entityId: result.id,
        oldValues: { quantity: Number(result.quantity) - input.quantity },
        newValues: { quantity: result.quantity },
        metadata: { reason: input.reason, type: input.type },
      },
    });

    return { success: true, data: toPlain(result) };
  } catch (error) {
    console.error('Adjust stock error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to adjust stock' };
  }
}

/**
 * Create stock transfer
 */
export async function createStockTransfer(input: StockTransferInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.TRANSFER);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  // Verify branch access
  if (!session!.user.branchIds.includes(input.sourceBranchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    throw new Error('FORBIDDEN: No access to source branch');
  }
  if (!session!.user.branchIds.includes(input.destinationBranchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    throw new Error('FORBIDDEN: No access to destination branch');
  }

  try {
    const transfer = await prisma.$transaction(async (tx) => {
      // Check stock availability
      for (const item of input.items) {
        const inventory = await tx.inventory.findFirst({
          where: {
              branchId: input.sourceBranchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
        });

        if (!inventory || Number(inventory.quantity) < item.quantity) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
            select: { name: true, sku: true },
          });
          throw new Error(`Insufficient stock for ${product?.name} (${product?.sku})`);
        }
      }

      // Create transfer
      const transfer = await tx.stockTransfer.create({
        data: {
          tenantId,
          sourceBranchId: input.sourceBranchId,
          destinationBranchId: input.destinationBranchId,
          requestedById: employeeId,
          status: 'REQUESTED',
          notes: input.notes,
          items: {
            create: input.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? null,
              requestedQty: item.quantity,
              notes: item.notes,
            })),
          },
        },
        include: { items: true },
      });

      // Reserve stock at source (create movement)
      for (const item of transfer.items) {
        const inventory = await tx.inventory.findFirst({
          where: {
              branchId: input.sourceBranchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
        });

        if (inventory) {
          await tx.inventory.update({
            where: { id: inventory.id },
            data: { reservedQty: { increment: Number(item.requestedQty) } },
          });

          await tx.inventoryMovement.create({
            data: {
              tenantId,
              branchId: input.sourceBranchId,
              inventoryId: inventory.id,
              type: 'TRANSFER_OUT',
              quantity: -Number(item.requestedQty),
              previousQty: Number(inventory.quantity),
              newQty: Number(inventory.quantity),
              reason: `Transfer to branch ${input.destinationBranchId}`,
              referenceType: 'StockTransfer',
              referenceId: transfer.id,
              performedById: employeeId,
            },
          });
        }
      }

      return transfer;
    });

    revalidatePath('/inventory');
    revalidatePath('/inventory/transfers');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'CREATE',
        entityType: 'StockTransfer',
        entityId: transfer.id,
        newValues: { sourceBranchId: input.sourceBranchId, destinationBranchId: input.destinationBranchId, itemCount: input.items.length },
      },
    });

    return { success: true, data: toPlain(transfer) };
  } catch (error) {
    console.error('Create stock transfer error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create stock transfer' };
  }
}

/**
 * Dispatch stock transfer
 */
export async function dispatchStockTransfer(transferId: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.TRANSFER);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const transfer = await prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id: transferId, tenantId },
        include: { items: true },
      });

      if (!transfer) throw new Error('Transfer not found');
      if (transfer.status !== 'REQUESTED') throw new Error('Transfer cannot be dispatched');

      // Update transfer status
      const updated = await tx.stockTransfer.update({
        where: { id: transferId },
        data: {
          status: 'DISPATCHED',
          dispatchedById: employeeId,
          dispatchedAt: new Date(),
        },
      });

      // Create inventory movements for dispatched items
      for (const item of transfer.items) {
        const dispatchedQty = Number(item.requestedQty); // For now, dispatch full quantity

        await tx.stockTransferItem.update({
          where: { id: item.id },
          data: { dispatchedQty },
        });
      }

      return updated;
    });

    revalidatePath('/inventory/transfers');
    revalidatePath(`/inventory/transfers/${transferId}`);

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'StockTransfer',
        entityId: transferId,
        oldValues: { status: 'REQUESTED' },
        newValues: { status: 'DISPATCHED' },
      },
    });

    return { success: true, data: toPlain(transfer) };
  } catch (error) {
    console.error('Dispatch stock transfer error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to dispatch transfer' };
  }
}

/**
 * Receive stock transfer
 */
export async function receiveStockTransfer(transferId: string, receivedItems: { itemId: string; receivedQty: number }[]) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.TRANSFER);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const transfer = await prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id: transferId, tenantId },
        include: { items: true },
      });

      if (!transfer) throw new Error('Transfer not found');
      if (transfer.status !== 'DISPATCHED') throw new Error('Transfer must be dispatched first');

      // Update received quantities
      for (const received of receivedItems) {
        const item = transfer.items.find((i) => i.id === received.itemId);
        if (!item) throw new Error(`Item ${received.itemId} not found in transfer`);

        if (received.receivedQty > Number(item.dispatchedQty)) {
          throw new Error(`Received quantity exceeds dispatched quantity for item ${item.id}`);
        }

        await tx.stockTransferItem.update({
          where: { id: received.itemId },
          data: { receivedQty: { increment: received.receivedQty } },
        });

        // Add to destination inventory
        let inventory = await tx.inventory.findFirst({
          where: {
              branchId: transfer.destinationBranchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
        });

        if (!inventory) {
          inventory = await tx.inventory.create({
            data: {
              tenantId,
              branchId: transfer.destinationBranchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
              quantity: 0,
              reservedQty: 0,
            },
          });
        }

        const previousQty = Number(inventory.quantity);
        const newQty = previousQty + received.receivedQty;

        await tx.inventory.update({
          where: { id: inventory.id },
          data: { quantity: newQty },
        });

        await tx.inventoryMovement.create({
          data: {
            tenantId,
            branchId: transfer.destinationBranchId,
            inventoryId: inventory.id,
            type: 'TRANSFER_IN',
            quantity: received.receivedQty,
            previousQty,
            newQty,
            reason: `Transfer from branch ${transfer.sourceBranchId}`,
            referenceType: 'StockTransfer',
            referenceId: transferId,
            performedById: employeeId,
          },
        });
      }

      // Check if all items fully received
      const updatedItems = await tx.stockTransferItem.findMany({
        where: { transferId },
      });

      const allReceived = updatedItems.every(
        (item) => Number(item.receivedQty) >= Number(item.dispatchedQty)
      );

      if (allReceived) {
        await tx.stockTransfer.update({
          where: { id: transferId },
          data: {
            status: 'RECEIVED',
            receivedById: employeeId,
            receivedAt: new Date(),
          },
        });
      }

      return { ...transfer, status: allReceived ? 'RECEIVED' : 'DISPATCHED' };
    });

    revalidatePath('/inventory/transfers');
    revalidatePath('/inventory');
    revalidatePath('/pos');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'StockTransfer',
        entityId: transferId,
        oldValues: { status: 'DISPATCHED' },
        newValues: { status: transfer.status },
      },
    });

    return { success: true, data: toPlain(transfer) };
  } catch (error) {
    console.error('Receive stock transfer error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to receive transfer' };
  }
}

/**
 * Get stock transfers
 */
export async function getStockTransfers(params: {
  branchId?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.TRANSFER);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;

  const where: Record<string, unknown> = { tenantId };
  if (params.branchId) {
    where.OR = [{ sourceBranchId: params.branchId }, { destinationBranchId: params.branchId }];
  } else if (!['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    where.OR = [
      { sourceBranchId: { in: userBranchIds } },
      { destinationBranchId: { in: userBranchIds } },
    ];
  }
  if (params.status) where.status = params.status;

  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const [transfers, total] = await Promise.all([
    prisma.stockTransfer.findMany({
      where,
      orderBy: { requestedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        sourceBranch: { select: { id: true, name: true, code: true } },
        destinationBranch: { select: { id: true, name: true, code: true } },
        requestedBy: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        dispatchedBy: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        receivedBy: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            variant: { select: { id: true, name: true, sku: true } },
          },
        },
      },
    }),
    prisma.stockTransfer.count({ where }),
  ]);

  return {
    transfers,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Create purchase order
 */
export async function createPurchaseOrder(input: PurchaseOrderInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.PURCHASE_ORDER);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const poNumber = generatePONumber();

    let subtotal = 0;
    let taxAmount = 0;

    const itemsData = input.items.map((item) => {
      const itemTotal = item.quantity * item.unitCost;
      const itemDiscount = item.discount ?? 0;
      const itemTaxRate = item.taxRate ?? 0;
      const itemTax = (itemTotal - itemDiscount) * (itemTaxRate / 100);
      const itemNet = itemTotal - itemDiscount + itemTax;

      subtotal += itemTotal;
      taxAmount += itemTax;

      return {
        productId: item.productId,
        variantId: item.variantId ?? null,
        quantity: item.quantity,
        unitCost: item.unitCost,
        taxRate: itemTaxRate,
        discount: itemDiscount,
        totalCost: itemNet,
      };
    });

    const totalAmount = subtotal - input.items.reduce((sum, i) => sum + (i.discount ?? 0), 0) + taxAmount + (input.shippingCost ?? 0);

    const po = await prisma.purchaseOrder.create({
      data: {
        tenantId,
        branchId: input.branchId,
        supplierId: input.supplierId,
        poNumber,
        status: 'DRAFT',
        expectedDate: input.expectedDate,
        subtotal,
        taxAmount,
        shippingCost: input.shippingCost ?? 0,
        totalAmount,
        notes: input.notes,
        createdById: employeeId,
        items: { create: itemsData },
      },
      include: {
        supplier: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            variant: { select: { id: true, name: true, sku: true } },
          },
        },
      },
    });

    revalidatePath('/inventory/purchase-orders');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'CREATE',
        entityType: 'PurchaseOrder',
        entityId: po.id,
        newValues: { poNumber, totalAmount: Number(totalAmount), itemCount: input.items.length },
      },
    });

    return { success: true, data: toPlain(po) };
  } catch (error) {
    console.error('Create purchase order error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create purchase order' };
  }
}

/**
 * Receive purchase order
 */
export async function receivePurchaseOrder(poId: string, receivedItems: { itemId: string; receivedQty: number }[]) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.RECEIVE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const po = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: poId, tenantId },
        include: { items: true },
      });

      if (!po) throw new Error('Purchase order not found');
      if (po.status === 'CANCELLED') throw new Error('Cannot receive cancelled purchase order');
      if (po.status === 'RECEIVED') throw new Error('Purchase order already fully received');

      let allReceived = true;

      for (const received of receivedItems) {
        const item = po.items.find((i) => i.id === received.itemId);
        if (!item) throw new Error(`Item ${received.itemId} not found in PO`);

        const newReceivedQty = Number(item.receivedQty) + received.receivedQty;
        if (newReceivedQty > Number(item.quantity)) {
          throw new Error(`Received quantity exceeds ordered quantity for item ${item.id}`);
        }

        await tx.purchaseOrderItem.update({
          where: { id: received.itemId },
          data: { receivedQty: newReceivedQty },
        });

        // Add to inventory
        let inventory = await tx.inventory.findFirst({
          where: {
              branchId: po.branchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
            },
        });

        if (!inventory) {
          inventory = await tx.inventory.create({
            data: {
              tenantId,
              branchId: po.branchId,
              productId: item.productId,
              variantId: item.variantId ?? null,
              quantity: 0,
              reservedQty: 0,
            },
          });
        }

        const previousQty = Number(inventory.quantity);
        const newQty = previousQty + received.receivedQty;

        await tx.inventory.update({
          where: { id: inventory.id },
          data: { quantity: newQty },
        });

        await tx.inventoryMovement.create({
          data: {
            tenantId,
            branchId: po.branchId,
            inventoryId: inventory.id,
            type: 'PURCHASE_RECEIPT',
            quantity: received.receivedQty,
            previousQty,
            newQty,
            unitCost: item.unitCost,
            reason: `Received from PO ${po.poNumber}`,
            referenceType: 'PurchaseOrder',
            referenceId: poId,
            performedById: employeeId,
          },
        });

        if (newReceivedQty < Number(item.quantity)) {
          allReceived = false;
        }
      }

      const updatedPO = await tx.purchaseOrder.update({
        where: { id: poId },
        data: {
          status: allReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
          receivedDate: allReceived ? new Date() : null,
        },
      });

      return updatedPO;
    });

    revalidatePath('/inventory/purchase-orders');
    revalidatePath('/inventory');
    revalidatePath('/pos');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'PurchaseOrder',
        entityId: poId,
        oldValues: { status: po.status },
        newValues: { status: po.status },
      },
    });

    return { success: true, data: toPlain(po) };
  } catch (error) {
    console.error('Receive purchase order error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to receive purchase order' };
  }
}

/**
 * Get purchase orders
 */
export async function getPurchaseOrders(params: {
  branchId?: string;
  supplierId?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.PURCHASE_ORDER);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;

  const where: Record<string, unknown> = { tenantId };
  if (params.branchId) where.branchId = params.branchId;
  else if (!['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) where.branchId = { in: userBranchIds };
  if (params.supplierId) where.supplierId = params.supplierId;
  if (params.status) where.status = params.status;

  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const [orders, total] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where,
      orderBy: { orderDate: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        supplier: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        createdBy: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            variant: { select: { id: true, name: true, sku: true } },
          },
        },
      },
    }),
    prisma.purchaseOrder.count({ where }),
  ]);

  return {
    orders,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

type OpnameInput = { productId: string; variantId?: string | null; countedQty: number; notes?: string };

function assertValidCount(quantity: number) {
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > 999999999999) throw new Error('Invalid stock count');
}

async function assertOpnameBranch(branchId: string, session: { user: { branchIds: string[]; role: string } }) {
  if (!session.user.branchIds.includes(branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session.user.role)) {
    throw new Error('FORBIDDEN: No access to this branch');
  }
}

export async function getActiveStockOpname(branchId?: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.OPNAME);
  const targetBranchId = branchId ?? session!.user.branchIds[0];
  if (!targetBranchId) return null;
  await assertOpnameBranch(targetBranchId, session!);
  const opname = await prisma.stockOpname.findFirst({
    where: { tenantId: session!.user.tenantId, branchId: targetBranchId, status: { in: ['STARTED', 'IN_PROGRESS'] } },
    include: { items: { include: { product: { select: { name: true, sku: true } }, variant: { select: { name: true, sku: true } } } } },
    orderBy: { createdAt: 'desc' },
  });
  return opname ? toPlain(opname) : null;
}

export async function startStockOpname(input: { branchId: string; notes?: string }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.OPNAME);
  await assertOpnameBranch(input.branchId, session!);
  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;
  const existing = await prisma.stockOpname.findFirst({ where: { tenantId, branchId: input.branchId, status: { in: ['STARTED', 'IN_PROGRESS'] } } });
  if (existing) return toPlain(existing);
  const inventories = await prisma.inventory.findMany({ where: { tenantId, branchId: input.branchId, product: { status: 'ACTIVE' } } });
  if (!inventories.length) throw new Error('No inventory records found');
  const opname = await prisma.stockOpname.create({ data: { tenantId, branchId: input.branchId, opnameNumber: `OP-${Date.now()}`, startedById: employeeId, notes: input.notes, items: { create: inventories.map((inventory) => ({ inventoryId: inventory.id, productId: inventory.productId, variantId: inventory.variantId, expectedQty: inventory.quantity })) } } });
  return toPlain(opname);
}

export async function saveStockOpname(input: { opnameId: string; items: OpnameInput[]; notes?: string }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.OPNAME);
  const opname = await prisma.stockOpname.findFirst({ where: { id: input.opnameId, tenantId: session!.user.tenantId } });
  if (!opname) throw new Error('Opname not found');
  await assertOpnameBranch(opname.branchId, session!);
  if (opname.status === 'COMPLETED' || opname.status === 'CANCELLED') throw new Error('Opname is read-only');
  input.items.forEach((item) => assertValidCount(item.countedQty));
  await prisma.$transaction(async (tx) => {
    await tx.stockOpname.update({ where: { id: opname.id }, data: { status: 'IN_PROGRESS', notes: input.notes } });
    for (const item of input.items) {
      const opnameItem = await tx.opnameItem.findFirst({ where: { opnameId: opname.id, productId: item.productId, variantId: item.variantId ?? null } });
      if (!opnameItem) throw new Error('Opname item not found');
      await tx.opnameItem.update({ where: { id: opnameItem.id }, data: { actualQty: item.countedQty, variance: item.countedQty - Number(opnameItem.expectedQty), notes: item.notes } });
    }
  });
  revalidatePath('/dashboard/inventory/opname');
  return { success: true };
}

export async function finalizeStockOpname(input: { opnameId: string }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.OPNAME);
  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;
  const result = await prisma.$transaction(async (tx) => {
    const opname = await tx.stockOpname.findFirst({ where: { id: input.opnameId, tenantId }, include: { items: true } });
    if (!opname) throw new Error('Opname not found');
    await assertOpnameBranch(opname.branchId, session!);
    if (opname.status === 'COMPLETED' || opname.status === 'CANCELLED') throw new Error('Opname is read-only');
    if (opname.items.some((item) => item.actualQty === null)) throw new Error('Complete every count before finalizing');
    for (const item of opname.items) {
      const previousQty = Number(item.expectedQty);
      const newQty = Number(item.actualQty);
      const difference = newQty - previousQty;
      await tx.inventory.update({ where: { id: item.inventoryId }, data: { quantity: newQty, lastCountedAt: new Date(), lastCountedBy: employeeId } });
      if (difference !== 0) await tx.inventoryMovement.create({ data: { tenantId, branchId: opname.branchId, inventoryId: item.inventoryId, type: 'OPNAME', quantity: difference, previousQty, newQty, reason: 'Stock opname (physical count)', notes: item.notes, referenceType: 'StockOpname', referenceId: opname.id, performedById: employeeId } });
    }
    const completed = await tx.stockOpname.update({ where: { id: opname.id }, data: { status: 'COMPLETED', completedAt: new Date(), completedById: employeeId } });
    await tx.auditLog.create({ data: { tenantId, userId: session!.user.id, employeeId, action: 'UPDATE', entityType: 'StockOpname', entityId: opname.id, metadata: { branchId: opname.branchId, itemCount: opname.items.length } } });
    return completed;
  });
  revalidatePath('/dashboard/inventory/opname');
  return { success: true, data: toPlain(result) };
}

export async function cancelStockOpname(input: { opnameId: string }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.INVENTORY.OPNAME);
  const opname = await prisma.stockOpname.findFirst({ where: { id: input.opnameId, tenantId: session!.user.tenantId } });
  if (!opname) throw new Error('Opname not found');
  await assertOpnameBranch(opname.branchId, session!);
  if (opname.status === 'COMPLETED') throw new Error('Completed opname cannot be cancelled');
  await prisma.stockOpname.update({ where: { id: opname.id }, data: { status: 'CANCELLED' } });
  return { success: true };
}

/** Compatibility entry point for existing callers. */
export async function performStockOpname(input: { branchId: string; items: OpnameInput[]; notes?: string }) {
  const opname = await startStockOpname({ branchId: input.branchId, notes: input.notes });
  await saveStockOpname({ opnameId: opname.id, items: input.items, notes: input.notes });
  return finalizeStockOpname({ opnameId: opname.id });
}