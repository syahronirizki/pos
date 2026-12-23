'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { EmployeeInput } from '@/types';
import type { Permission } from '@prisma/client';
import { toPlain } from '@/lib/serialize';
import { generateEmployeeCode } from '@/lib/utils';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';

/**
 * Get employees with filters
 */
export async function getEmployees(params: {
  branchId?: string;
  roleId?: string;
  isActive?: boolean;
  query?: string;
  page?: number;
  limit?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.READ);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const where: Record<string, unknown> = { tenantId };
  if (params.branchId) {
    if (!userBranchIds.includes(params.branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
      throw new Error('FORBIDDEN: No access to this branch');
    }
    where.branchId = params.branchId;
  } else if (!['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    where.branchId = { in: userBranchIds };
  }
  if (params.roleId) where.roleId = params.roleId;
  if (params.isActive !== undefined) where.isActive = params.isActive;
  if (params.query) {
    where.OR = [
      { firstName: { contains: params.query, mode: 'insensitive' } },
      { lastName: { contains: params.query, mode: 'insensitive' } },
      { employeeCode: { contains: params.query, mode: 'insensitive' } },
      { phone: { contains: params.query, mode: 'insensitive' } },
    ];
  }

  const [employees, total] = await Promise.all([
    prisma.employee.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        role: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        user: { select: { id: true, email: true, isActive: true, lastLoginAt: true } },
      },
    }),
    prisma.employee.count({ where }),
  ]);

  return {
    employees,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Get employee by ID
 */
export async function getEmployee(id: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.READ);

  const tenantId = session!.user.tenantId;

  return prisma.employee.findFirst({
    where: { id, tenantId },
    include: {
      role: { select: { id: true, name: true, permissions: true } },
      branch: { select: { id: true, name: true, code: true } },
      user: { select: { id: true, email: true, isActive: true, lastLoginAt: true } },
    },
  });
}

/**
 * Create employee
 */
export async function createEmployee(input: EmployeeInput) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.CREATE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    // Check employee code uniqueness
    const employeeCode = input.employeeCode || generateEmployeeCode();
    const existingCode = await prisma.employee.findUnique({
      where: { tenantId_employeeCode: { employeeCode, tenantId } },
    });
    if (existingCode) {
      return { success: false, error: 'Employee code already exists' };
    }

    // Hash PIN if provided
    let pinHash: string | undefined;
    if (input.pin) {
      pinHash = await bcrypt.hash(input.pin, 10);
    }

    // Create user account if email provided and no userId
    let userId = input.userId;
    if (!userId && input.phone) {
      // Create user with phone as username for PIN login
      const user = await prisma.user.create({
        data: {
          tenantId,
          email: `${employeeCode.toLowerCase()}@${tenantId}.pos.local`,
          name: `${input.firstName} ${input.lastName}`,
          passwordHash: await bcrypt.hash(Math.random().toString(36), 12), // Random password, PIN used for login
          isActive: true,
        },
      });
      userId = user.id;
    }

    const employee = await prisma.employee.create({
      data: {
        tenantId,
        branchId: input.branchId,
        userId,
        employeeCode,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        address: input.address,
        hireDate: input.hireDate,
        roleId: input.roleId,
        pinHash,
      },
      include: {
        role: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'CREATE',
        entityType: 'Employee',
        entityId: employee.id,
        newValues: { employeeCode, firstName: employee.firstName, lastName: employee.lastName, roleId: employee.roleId },
      },
    });

    revalidatePath('/employees');

    return { success: true, data: toPlain(employee) };
  } catch (error) {
    console.error('Create employee error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create employee' };
  }
}

/**
 * Update employee
 */
export async function updateEmployee(id: string, input: Partial<EmployeeInput>) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.UPDATE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    const existing = await prisma.employee.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return { success: false, error: 'Employee not found' };
    }

    // Check employee code uniqueness if changing
    if (input.employeeCode && input.employeeCode !== existing.employeeCode) {
      const existingCode = await prisma.employee.findUnique({
        where: { tenantId_employeeCode: { employeeCode: input.employeeCode, tenantId } },
      });
      if (existingCode) {
        return { success: false, error: 'Employee code already exists' };
      }
    }

    // Hash new PIN if provided
    let pinHash = existing.pinHash;
    if (input.pin) {
      pinHash = await bcrypt.hash(input.pin, 10);
    }

    const updateData: Record<string, unknown> = {};
    if (input.firstName !== undefined) updateData.firstName = input.firstName;
    if (input.lastName !== undefined) updateData.lastName = input.lastName;
    if (input.phone !== undefined) updateData.phone = input.phone;
    if (input.address !== undefined) updateData.address = input.address;
    if (input.hireDate !== undefined) updateData.hireDate = input.hireDate;
    if (input.terminationDate !== undefined) updateData.terminationDate = input.terminationDate;
    if (input.branchId !== undefined) updateData.branchId = input.branchId;
    if (input.roleId !== undefined) updateData.roleId = input.roleId;
    if (input.employeeCode !== undefined) updateData.employeeCode = input.employeeCode;
    if (pinHash !== existing.pinHash) updateData.pinHash = pinHash;
    if (input.isActive !== undefined) updateData.isActive = input.isActive;

    const employee = await prisma.employee.update({
      where: { id },
      data: updateData,
      include: {
        role: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'Employee',
        entityId: id,
        oldValues: pick(existing, ['firstName', 'lastName', 'phone', 'branchId', 'roleId', 'isActive']),
        newValues: pick(employee, ['firstName', 'lastName', 'phone', 'branchId', 'roleId', 'isActive']),
      },
    });

    revalidatePath('/employees');
    revalidatePath(`/employees/${id}`);

    return { success: true, data: toPlain(employee) };
  } catch (error) {
    console.error('Update employee error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to update employee' };
  }
}

/**
 * Delete employee (soft delete)
 */
export async function deleteEmployee(id: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.DELETE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId;

  try {
    const employee = await prisma.employee.findFirst({ where: { id, tenantId } });
    if (!employee) {
      return { success: false, error: 'Employee not found' };
    }

    // Check if employee has transactions
    const transactionCount = await prisma.transaction.count({
      where: { employeeId: id },
    });

    if (transactionCount > 0) {
      // Soft delete
      await prisma.employee.update({
        where: { id },
        data: { terminationDate: new Date(), isActive: false },
      });
    } else {
      // Hard delete if no transactions
      await prisma.employee.delete({ where: { id } });
    }

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'DELETE',
        entityType: 'Employee',
        entityId: id,
      },
    });

    revalidatePath('/employees');

    return { success: true };
  } catch (error) {
    console.error('Delete employee error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to delete employee' };
  }
}

/**
 * Get roles with permissions
 */
export async function getRoles() {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.READ);

  const tenantId = session!.user.tenantId;

  return prisma.role.findMany({
    where: { tenantId },
    include: {
      permissions: true,
      _count: { select: { employees: true } },
    },
    orderBy: { isSystem: 'desc' },
  });
}

/**
 * Create role
 */
export async function createRole(input: { name: string; description?: string; permissions: Permission[] }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.ROLE.MANAGE);

  const tenantId = session!.user.tenantId;

  try {
    const role = await prisma.role.create({
      data: {
        tenantId,
        name: input.name,
        description: input.description,
        permissions: {
          create: input.permissions.map((p) => ({ permission: p })),
        },
      },
      include: { permissions: true },
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'CREATE',
        entityType: 'Role',
        entityId: role.id,
        newValues: { name: role.name, permissions: input.permissions },
      },
    });

    revalidatePath('/employees/roles');

    return { success: true, data: toPlain(role) };
  } catch (error) {
    console.error('Create role error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create role' };
  }
}

/**
 * Update role
 */
export async function updateRole(id: string, input: { name?: string; description?: string; permissions?: Permission[] }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.ROLE.MANAGE);

  const tenantId = session!.user.tenantId;

  try {
    const existing = await prisma.role.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return { success: false, error: 'Role not found' };
    }

    if (existing.isSystem) {
      return { success: false, error: 'Cannot modify system role' };
    }

    // Update role
    const role = await prisma.role.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description,
      },
    });

    // Update permissions if provided
    if (input.permissions) {
      // Delete existing permissions
      await prisma.permissionAssignment.deleteMany({ where: { roleId: id } });

      // Create new permissions
      await prisma.permissionAssignment.createMany({
        data: input.permissions.map((p) => ({ roleId: id, permission: p })),
      });
    }

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'UPDATE',
        entityType: 'Role',
        entityId: id,
        oldValues: { name: existing.name },
        newValues: { name: role.name },
      },
    });

    revalidatePath('/employees/roles');

    return { success: true };
  } catch (error) {
    console.error('Update role error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to update role' };
  }
}

/**
 * Get cashier shifts
 */
export async function getShifts(params: {
  branchId?: string;
  employeeId?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.SHIFT_MANAGE);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const where: Record<string, unknown> = { tenantId };
  if (params.branchId) {
    if (!userBranchIds.includes(params.branchId) && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
      throw new Error('FORBIDDEN: No access to this branch');
    }
    where.branchId = params.branchId;
  } else if (!['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
    where.branchId = { in: userBranchIds };
  }
  if (params.employeeId) where.employeeId = params.employeeId;
  if (params.status) where.status = params.status;

  const [shifts, total] = await Promise.all([
    prisma.cashierShift.findMany({
      where,
      orderBy: { openedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        branch: { select: { id: true, name: true, code: true } },
        actions: {
          orderBy: { createdAt: 'asc' },
          include: { employee: { select: { id: true, firstName: true, lastName: true } } },
        },
      },
    }),
    prisma.cashierShift.count({ where }),
  ]);

  return {
    shifts,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Open cashier shift
 */
export async function openShift(input: { branchId: string; openingFloat: number; notes?: string }) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.SHIFT_MANAGE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    // Check if employee already has open shift
    const existingShift = await prisma.cashierShift.findFirst({
      where: { employeeId, status: 'OPEN' },
    });

    if (existingShift) {
      return { success: false, error: 'Employee already has an open shift' };
    }

    const shift = await prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.create({
        data: {
          tenantId,
          branchId: input.branchId,
          employeeId,
          shiftNumber: `SFT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
          status: 'OPEN',
          openingFloat: input.openingFloat,
          expectedCash: input.openingFloat,
          notes: input.notes,
        },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
      });

      await tx.cashierShiftAction.create({
        data: {
          shiftId: shift.id,
          employeeId,
          userId: session!.user.id,
          type: 'OPEN',
          amount: input.openingFloat,
          reason: 'Shift opened with opening float',
        },
      });

      return shift;
    });

    revalidatePath('/pos');
    revalidatePath('/shifts');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'CREATE',
        entityType: 'CashierShift',
        entityId: shift.id,
        newValues: { branchId: input.branchId, openingFloat: input.openingFloat },
      },
    });

    return { success: true, data: toPlain(shift) };
  } catch (error) {
    console.error('Open shift error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to open shift' };
  }
}

/**
 * Close cashier shift
 */
export async function closeShift(shiftId: string, actualCash: number, notes?: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.SHIFT_MANAGE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const shift = await prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.findFirst({
        where: { id: shiftId, tenantId, status: 'OPEN' },
        include: {
          transactions: { select: { totalAmount: true, payments: { select: { method: true, amount: true } } } },
        },
      });

      if (!shift) throw new Error('Open shift not found');
      if (shift.employeeId !== employeeId && !['OWNER', 'SUPER_ADMIN'].includes(session!.user.role)) {
        throw new Error('Cannot close another cashier\'s shift');
      }

      // Calculate expected cash from transactions
      let expectedCash = Number(shift.openingFloat);
      for (const txn of shift.transactions) {
        for (const payment of txn.payments) {
          if (payment.method === 'CASH') {
            expectedCash += Number(payment.amount);
          }
        }
      }

      const cashDifference = actualCash - expectedCash;

      const updatedShift = await tx.cashierShift.update({
        where: { id: shiftId },
        data: {
          status: cashDifference !== 0 ? 'DISCREPANCY' : 'CLOSED',
          closedAt: new Date(),
          expectedCash,
          actualCash,
          cashDifference,
        },
      });

      await tx.cashierShiftAction.create({
        data: {
          shiftId,
          employeeId,
          userId: session!.user.id,
          type: 'CLOSE',
          amount: actualCash,
          reason: `Shift closed. Expected: ${formatCurrency(expectedCash)}, Actual: ${formatCurrency(actualCash)}${cashDifference !== 0 ? `, Difference: ${formatCurrency(cashDifference)}` : ''}`,
        },
      });

      return updatedShift;
    });

    revalidatePath('/pos');
    revalidatePath('/shifts');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'CashierShift',
        entityId: shiftId,
        newValues: { status: shift.status, actualCash, expectedCash: Number(shift.expectedCash), cashDifference: Number(shift.cashDifference) },
      },
    });

    return { success: true, data: toPlain(shift) };
  } catch (error) {
    console.error('Close shift error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to close shift' };
  }
}

/**
 * Reconcile shift (manager approval for discrepancies)
 */
export async function reconcileShift(shiftId: string, notes?: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.EMPLOYEE.SHIFT_MANAGE);

  const tenantId = session!.user.tenantId;
  const employeeId = session!.user.employeeId!;

  try {
    const shift = await prisma.cashierShift.findFirst({
      where: { id: shiftId, tenantId, status: 'DISCREPANCY' },
    });

    if (!shift) {
      return { success: false, error: 'Shift not found or not in discrepancy status' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.cashierShift.update({
        where: { id: shiftId },
        data: { status: 'RECONCILED', reconciledAt: new Date() },
      });

      await tx.cashierShiftAction.create({
        data: {
          shiftId,
          employeeId,
          userId: session!.user.id,
          type: 'RECONCILE',
          reason: notes ?? 'Discrepancy reconciled by manager',
        },
      });
    });

    revalidatePath('/shifts');

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId,
        action: 'UPDATE',
        entityType: 'CashierShift',
        entityId: shiftId,
        newValues: { status: 'RECONCILED' },
      },
    });

    return { success: true };
  } catch (error) {
    console.error('Reconcile shift error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to reconcile shift' };
  }
}

/**
 * Get current user's open shift
 */
export async function getCurrentShift() {
  const session = await auth();
  if (!session?.user?.employeeId) return null;

  const shift = await prisma.cashierShift.findFirst({
    where: { employeeId: session.user.employeeId, status: 'OPEN' },
    include: {
      branch: { select: { id: true, name: true, code: true } },
      actions: { orderBy: { createdAt: 'asc' } },
    },
  });
  return toPlain(shift);
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function pick<T extends Record<string, unknown>, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const result = {} as Pick<T, K>;
  keys.forEach((key) => {
    if (key in obj) result[key] = obj[key];
  });
  return result;
}