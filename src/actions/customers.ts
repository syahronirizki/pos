'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { CustomerInput } from '@/types';
import { generateCustomerCode } from '@/lib/utils';
import { toPlain } from '@/lib/serialize';
import { revalidatePath } from 'next/cache';

/**
 * Get customers with search and pagination
 */
export async function getCustomers(params: {
  query?: string;
  membershipLevel?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'name' | 'createdAt' | 'totalSpent' | 'lastPurchaseAt';
  sortOrder?: 'asc' | 'desc';
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.READ);

  const tenantId = session!.user.tenantId;
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const sortBy = params.sortBy ?? 'createdAt';
  const sortOrder = params.sortOrder ?? 'desc';

  const where: Record<string, unknown> = { tenantId };
  if (params.membershipLevel) where.membershipLevel = params.membershipLevel;
  if (params.isActive !== undefined) where.isActive = params.isActive;
  if (params.query) {
    where.OR = [
      { firstName: { contains: params.query, mode: 'insensitive' } },
      { lastName: { contains: params.query, mode: 'insensitive' } },
      { email: { contains: params.query, mode: 'insensitive' } },
      { phone: { contains: params.query, mode: 'insensitive' } },
      { customerCode: { contains: params.query, mode: 'insensitive' } },
    ];
  }

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        _count: { select: { transactions: true } },
      },
    }),
    prisma.customer.count({ where }),
  ]);

  return {
    customers: toPlain(customers),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Get customer by ID with full details
 */
export async function getCustomer(id: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.READ);

  const tenantId = session!.user.tenantId;

  const customer = await prisma.customer.findFirst({
    where: { id, tenantId },
    include: {
      transactions: {
        where: { status: 'COMPLETED' },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          transactionNumber: true,
          totalAmount: true,
          status: true,
          createdAt: true,
          items: { select: { quantity: true } },
        },
      },
      loyaltyHistory: {
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
    },
  });

  return toPlain(customer);
}

/**
 * Create customer
 */
export async function createCustomer(input: CustomerInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.CREATE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    // Check email uniqueness
    if (input.email) {
      const existing = await prisma.customer.findUnique({
        where: { tenantId_email: { email: input.email, tenantId } },
      });
      if (existing) {
        return { success: false, error: 'Email already registered' };
      }
    }

    // Check phone uniqueness
    if (input.phone) {
      const existing = await prisma.customer.findUnique({
        where: { tenantId_phone: { phone: input.phone, tenantId } },
      });
      if (existing) {
        return { success: false, error: 'Phone number already registered' };
      }
    }

    const customerCode = generateCustomerCode();

    const customer = await prisma.customer.create({
      data: {
        tenantId,
        customerCode,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
        address: input.address,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        notes: input.notes,
        membershipLevel: 'BRONZE',
        loyaltyPoints: 0,
      },
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'CREATE',
        entityType: 'Customer',
        entityId: customer.id,
        newValues: { customerCode, firstName: customer.firstName, lastName: customer.lastName },
      },
    });

    revalidatePath('/customers');
    revalidatePath('/pos');

    return { success: true, data: toPlain(customer) };
  } catch (error) {
    console.error('Create customer error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create customer' };
  }
}

/**
 * Update customer
 */
export async function updateCustomer(id: string, input: Partial<CustomerInput>) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.UPDATE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    const existing = await prisma.customer.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return { success: false, error: 'Customer not found' };
    }

    // Check email uniqueness if changing
    if (input.email && input.email !== existing.email) {
      const existingEmail = await prisma.customer.findUnique({
        where: { tenantId_email: { email: input.email, tenantId } },
      });
      if (existingEmail) {
        return { success: false, error: 'Email already registered' };
      }
    }

    // Check phone uniqueness if changing
    if (input.phone && input.phone !== existing.phone) {
      const existingPhone = await prisma.customer.findUnique({
        where: { tenantId_phone: { phone: input.phone, tenantId } },
      });
      if (existingPhone) {
        return { success: false, error: 'Phone number already registered' };
      }
    }

    const customer = await prisma.customer.update({
      where: { id },
      data: input,
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'Customer',
        entityId: id,
        oldValues: pick(existing, ['firstName', 'lastName', 'email', 'phone', 'address']),
        newValues: pick(customer, ['firstName', 'lastName', 'email', 'phone', 'address']),
      },
    });

    revalidatePath('/customers');
    revalidatePath(`/customers/${id}`);
    revalidatePath('/pos');

    return { success: true, data: toPlain(customer) };
  } catch (error) {
    console.error('Update customer error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to update customer' };
  }
}

/**
 * Delete customer (soft delete)
 */
export async function deleteCustomer(id: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.DELETE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    const customer = await prisma.customer.findFirst({ where: { id, tenantId } });
    if (!customer) {
      return { success: false, error: 'Customer not found' };
    }

    // Check if customer has transactions
    const transactionCount = await prisma.transaction.count({
      where: { customerId: id },
    });

    if (transactionCount > 0) {
      // Soft delete
      await prisma.customer.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
    } else {
      // Hard delete if no transactions
      await prisma.customer.delete({ where: { id } });
    }

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'DELETE',
        entityType: 'Customer',
        entityId: id,
      },
    });

    revalidatePath('/customers');
    revalidatePath('/pos');

    return { success: true };
  } catch (error) {
    console.error('Delete customer error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to delete customer' };
  }
}

/**
 * Adjust loyalty points
 */
export async function adjustLoyaltyPoints(customerId: string, points: number, reason: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.LOYALTY);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, tenantId } });
    if (!customer) {
      return { success: false, error: 'Customer not found' };
    }

    const newBalance = customer.loyaltyPoints + points;
    if (newBalance < 0) {
      return { success: false, error: 'Insufficient loyalty points' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customerId },
        data: { loyaltyPoints: newBalance },
      });

      await tx.loyaltyPointHistory.create({
        data: {
          tenantId,
          customerId,
          type: points > 0 ? 'EARNED' : 'REDEEMED',
          points,
          balance: newBalance,
          description: reason,
          performedById: employeeId,
        },
      });
    });

    revalidatePath('/customers');
    revalidatePath(`/customers/${customerId}`);
    revalidatePath('/pos');

    return { success: true, newBalance };
  } catch (error) {
    console.error('Adjust loyalty points error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to adjust loyalty points' };
  }
}

/**
 * Get loyalty point history
 */
export async function getLoyaltyHistory(customerId: string, params: { page?: number; limit?: number } = {}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.LOYALTY);

  const tenantId = session!.user.tenantId;
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const [history, total] = await Promise.all([
    prisma.loyaltyPointHistory.findMany({
      where: { tenantId, customerId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        transaction: { select: { id: true, transactionNumber: true, createdAt: true } },
        performedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.loyaltyPointHistory.count({ where: { tenantId, customerId } }),
  ]);

  return {
    history,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Search customers for POS (lightweight)
 */
export async function searchCustomers(query: string, limit = 10) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.CUSTOMER.READ);

  const tenantId = session!.user.tenantId;

  return prisma.customer.findMany({
    where: {
      tenantId,
      isActive: true,
      OR: [
        { firstName: { contains: query, mode: 'insensitive' } },
        { lastName: { contains: query, mode: 'insensitive' } },
        { phone: { contains: query, mode: 'insensitive' } },
        { customerCode: { contains: query, mode: 'insensitive' } },
      ],
    },
    take: limit,
    orderBy: { lastPurchaseAt: 'desc' },
    select: {
      id: true,
      customerCode: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      loyaltyPoints: true,
      membershipLevel: true,
    },
  });
}

/**
 * Get customer stats for dashboard
 */
export async function getCustomerStats() {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;

  const [
    totalCustomers,
    activeCustomers,
    newThisMonth,
    byMembershipLevel,
  ] = await Promise.all([
    prisma.customer.count({ where: { tenantId } }),
    prisma.customer.count({ where: { tenantId, isActive: true } }),
    prisma.customer.count({
      where: {
        tenantId,
        createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
      },
    }),
    prisma.customer.groupBy({
      by: ['membershipLevel'],
      where: { tenantId, isActive: true },
      _count: true,
    }),
  ]);

  return {
    totalCustomers,
    activeCustomers,
    newThisMonth,
    byMembershipLevel: byMembershipLevel.map((item) => ({
      level: item.membershipLevel,
      count: item._count,
    })),
  };
}

// Helper function to pick keys from object
function pick<T extends Record<string, unknown>, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const result = {} as Pick<T, K>;
  keys.forEach((key) => {
    if (key in obj) result[key] = obj[key];
  });
  return result;
}