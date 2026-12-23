import { Permission } from '@prisma/client';
import { SessionUser } from '@/lib/auth';

// Prisma doesn't generate enums no model uses, so mirror schema's UserRole here.
export type UserRole = 'SUPER_ADMIN' | 'OWNER' | 'MANAGER' | 'CASHIER' | 'INVENTORY_STAFF';

// Permission definitions grouped by resource
export const PERMISSIONS = {
  USER: {
    CREATE: 'USER_CREATE' as Permission,
    READ: 'USER_READ' as Permission,
    UPDATE: 'USER_UPDATE' as Permission,
    DELETE: 'USER_DELETE' as Permission,
  },
  ROLE: {
    MANAGE: 'ROLE_MANAGE' as Permission,
  },
  PERMISSION: {
    MANAGE: 'PERMISSION_MANAGE' as Permission,
  },
  BRANCH: {
    CREATE: 'BRANCH_CREATE' as Permission,
    READ: 'BRANCH_READ' as Permission,
    UPDATE: 'BRANCH_UPDATE' as Permission,
    DELETE: 'BRANCH_DELETE' as Permission,
  },
  PRODUCT: {
    CREATE: 'PRODUCT_CREATE' as Permission,
    READ: 'PRODUCT_READ' as Permission,
    UPDATE: 'PRODUCT_UPDATE' as Permission,
    DELETE: 'PRODUCT_DELETE' as Permission,
    ARCHIVE: 'PRODUCT_ARCHIVE' as Permission,
    BULK_IMPORT: 'PRODUCT_BULK_IMPORT' as Permission,
    BULK_EXPORT: 'PRODUCT_BULK_EXPORT' as Permission,
  },
  INVENTORY: {
    READ: 'INVENTORY_READ' as Permission,
    ADJUST: 'INVENTORY_ADJUST' as Permission,
    TRANSFER: 'INVENTORY_TRANSFER' as Permission,
    OPNAME: 'INVENTORY_OPNAME' as Permission,
    PURCHASE_ORDER: 'INVENTORY_PURCHASE_ORDER' as Permission,
    RECEIVE: 'INVENTORY_RECEIVE' as Permission,
    VALUATION: 'INVENTORY_VALUATION' as Permission,
  },
  TRANSACTION: {
    CREATE: 'TRANSACTION_CREATE' as Permission,
    READ: 'TRANSACTION_READ' as Permission,
    HOLD: 'TRANSACTION_HOLD' as Permission,
    RESUME: 'TRANSACTION_RESUME' as Permission,
    CANCEL: 'TRANSACTION_CANCEL' as Permission,
    REFUND: 'TRANSACTION_REFUND' as Permission,
    VOID: 'TRANSACTION_VOID' as Permission,
    REPRINT: 'TRANSACTION_REPRINT' as Permission,
  },
  PAYMENT: {
    PROCESS: 'PAYMENT_PROCESS' as Permission,
    REFUND: 'PAYMENT_REFUND' as Permission,
    RECONCILE: 'PAYMENT_RECONCILE' as Permission,
  },
  CUSTOMER: {
    CREATE: 'CUSTOMER_CREATE' as Permission,
    READ: 'CUSTOMER_READ' as Permission,
    UPDATE: 'CUSTOMER_UPDATE' as Permission,
    DELETE: 'CUSTOMER_DELETE' as Permission,
    LOYALTY: 'CUSTOMER_LOYALTY' as Permission,
  },
  EMPLOYEE: {
    CREATE: 'EMPLOYEE_CREATE' as Permission,
    READ: 'EMPLOYEE_READ' as Permission,
    UPDATE: 'EMPLOYEE_UPDATE' as Permission,
    DELETE: 'EMPLOYEE_DELETE' as Permission,
    SHIFT_MANAGE: 'EMPLOYEE_SHIFT_MANAGE' as Permission,
  },
  REPORT: {
    SALES: 'REPORT_SALES' as Permission,
    INVENTORY: 'REPORT_INVENTORY' as Permission,
    FINANCIAL: 'REPORT_FINANCIAL' as Permission,
    EMPLOYEE: 'REPORT_EMPLOYEE' as Permission,
    EXPORT: 'REPORT_EXPORT' as Permission,
  },
  SETTINGS: {
    GENERAL: 'SETTINGS_GENERAL' as Permission,
    TAX: 'SETTINGS_TAX' as Permission,
    PAYMENT: 'SETTINGS_PAYMENT' as Permission,
    RECEIPT: 'SETTINGS_RECEIPT' as Permission,
  },
} as const;

// Default role permissions
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  SUPER_ADMIN: Object.values(Permission),
  OWNER: [
    ...Object.values(PERMISSIONS.USER),
    ...Object.values(PERMISSIONS.ROLE),
    ...Object.values(PERMISSIONS.PERMISSION),
    ...Object.values(PERMISSIONS.BRANCH),
    ...Object.values(PERMISSIONS.PRODUCT),
    ...Object.values(PERMISSIONS.INVENTORY),
    ...Object.values(PERMISSIONS.TRANSACTION),
    ...Object.values(PERMISSIONS.PAYMENT),
    ...Object.values(PERMISSIONS.CUSTOMER),
    ...Object.values(PERMISSIONS.EMPLOYEE),
    ...Object.values(PERMISSIONS.REPORT),
    ...Object.values(PERMISSIONS.SETTINGS),
  ],
  MANAGER: [
    PERMISSIONS.USER.READ,
    PERMISSIONS.USER.UPDATE,
    PERMISSIONS.BRANCH.READ,
    PERMISSIONS.BRANCH.UPDATE,
    PERMISSIONS.PRODUCT.CREATE,
    PERMISSIONS.PRODUCT.READ,
    PERMISSIONS.PRODUCT.UPDATE,
    PERMISSIONS.PRODUCT.ARCHIVE,
    PERMISSIONS.PRODUCT.BULK_IMPORT,
    PERMISSIONS.PRODUCT.BULK_EXPORT,
    PERMISSIONS.INVENTORY.READ,
    PERMISSIONS.INVENTORY.ADJUST,
    PERMISSIONS.INVENTORY.TRANSFER,
    PERMISSIONS.INVENTORY.OPNAME,
    PERMISSIONS.INVENTORY.PURCHASE_ORDER,
    PERMISSIONS.INVENTORY.RECEIVE,
    PERMISSIONS.INVENTORY.VALUATION,
    PERMISSIONS.TRANSACTION.CREATE,
    PERMISSIONS.TRANSACTION.READ,
    PERMISSIONS.TRANSACTION.HOLD,
    PERMISSIONS.TRANSACTION.RESUME,
    PERMISSIONS.TRANSACTION.CANCEL,
    PERMISSIONS.TRANSACTION.REFUND,
    PERMISSIONS.TRANSACTION.VOID,
    PERMISSIONS.TRANSACTION.REPRINT,
    PERMISSIONS.PAYMENT.PROCESS,
    PERMISSIONS.PAYMENT.REFUND,
    PERMISSIONS.PAYMENT.RECONCILE,
    PERMISSIONS.CUSTOMER.CREATE,
    PERMISSIONS.CUSTOMER.READ,
    PERMISSIONS.CUSTOMER.UPDATE,
    PERMISSIONS.CUSTOMER.LOYALTY,
    PERMISSIONS.EMPLOYEE.CREATE,
    PERMISSIONS.EMPLOYEE.READ,
    PERMISSIONS.EMPLOYEE.UPDATE,
    PERMISSIONS.EMPLOYEE.SHIFT_MANAGE,
    PERMISSIONS.REPORT.SALES,
    PERMISSIONS.REPORT.INVENTORY,
    PERMISSIONS.REPORT.FINANCIAL,
    PERMISSIONS.REPORT.EMPLOYEE,
    PERMISSIONS.REPORT.EXPORT,
    PERMISSIONS.SETTINGS.GENERAL,
    PERMISSIONS.SETTINGS.TAX,
    PERMISSIONS.SETTINGS.PAYMENT,
    PERMISSIONS.SETTINGS.RECEIPT,
  ],
  CASHIER: [
    PERMISSIONS.PRODUCT.READ,
    PERMISSIONS.INVENTORY.READ,
    PERMISSIONS.TRANSACTION.CREATE,
    PERMISSIONS.TRANSACTION.READ,
    PERMISSIONS.TRANSACTION.HOLD,
    PERMISSIONS.TRANSACTION.RESUME,
    PERMISSIONS.TRANSACTION.CANCEL,
    PERMISSIONS.PAYMENT.PROCESS,
    PERMISSIONS.CUSTOMER.READ,
    PERMISSIONS.CUSTOMER.CREATE,
    PERMISSIONS.EMPLOYEE.READ,
    PERMISSIONS.EMPLOYEE.SHIFT_MANAGE,
  ],
  INVENTORY_STAFF: [
    PERMISSIONS.PRODUCT.CREATE,
    PERMISSIONS.PRODUCT.READ,
    PERMISSIONS.PRODUCT.UPDATE,
    PERMISSIONS.PRODUCT.ARCHIVE,
    PERMISSIONS.PRODUCT.BULK_IMPORT,
    PERMISSIONS.PRODUCT.BULK_EXPORT,
    PERMISSIONS.INVENTORY.READ,
    PERMISSIONS.INVENTORY.ADJUST,
    PERMISSIONS.INVENTORY.TRANSFER,
    PERMISSIONS.INVENTORY.OPNAME,
    PERMISSIONS.INVENTORY.PURCHASE_ORDER,
    PERMISSIONS.INVENTORY.RECEIVE,
    PERMISSIONS.INVENTORY.VALUATION,
    PERMISSIONS.CUSTOMER.READ,
    PERMISSIONS.REPORT.INVENTORY,
    PERMISSIONS.REPORT.EXPORT,
  ],
};

/**
 * Check if a user has a specific permission
 */
export function hasPermission(user: SessionUser | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  if (!user.permissions) return false;
  return user.permissions.includes(permission);
}

/**
 * Check if a user has any of the specified permissions
 */
export function hasAnyPermission(user: SessionUser | null | undefined, permissions: Permission[]): boolean {
  if (!user) return false;
  if (!user.permissions) return false;
  return permissions.some((p) => user.permissions!.includes(p));
}

/**
 * Check if a user has all of the specified permissions
 */
export function hasAllPermissions(user: SessionUser | null | undefined, permissions: Permission[]): boolean {
  if (!user) return false;
  if (!user.permissions) return false;
  return permissions.every((p) => user.permissions!.includes(p));
}

/**
 * Get permissions for a role
 */
export function getPermissionsForRole(role: UserRole): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

/**
 * Check if user can access a specific branch
 */
export function canAccessBranch(user: SessionUser | null | undefined, branchId: string): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN' || user.role === 'OWNER') return true;
  if (!user.branchIds) return false;
  return user.branchIds.includes(branchId);
}

/**
 * Get accessible branch IDs for a user
 */
export function getAccessibleBranchIds(user: SessionUser | null | undefined): string[] {
  if (!user) return [];
  if (user.role === 'SUPER_ADMIN' || user.role === 'OWNER') return ['*'];
  return user.branchIds ?? [];
}

/**
 * Check if user is a super admin
 */
export function isSuperAdmin(user: SessionUser | null | undefined): boolean {
  return user?.role === 'SUPER_ADMIN';
}

/**
 * Check if user is an owner
 */
export function isOwner(user: SessionUser | null | undefined): boolean {
  return user?.role === 'OWNER' || user?.role === 'SUPER_ADMIN';
}

/**
 * Check if user is a manager or above
 */
export function isManagerOrAbove(user: SessionUser | null | undefined): boolean {
  return ['MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(user?.role ?? '');
}

/**
 * Check if user can manage other users
 */
export function canManageUsers(user: SessionUser | null | undefined): boolean {
  return hasPermission(user, PERMISSIONS.USER.CREATE);
}

/**
 * Check if user can manage roles/permissions
 */
export function canManageRoles(user: SessionUser | null | undefined): boolean {
  return hasPermission(user, PERMISSIONS.ROLE.MANAGE);
}

/**
 * Permission check for Server Actions - throws if not authorized
 */
export function assertPermission(user: SessionUser | null | undefined, permission: Permission): void {
  if (!hasPermission(user, permission)) {
    throw new Error(`FORBIDDEN: Missing permission ${permission}`);
  }
}

/**
 * Permission check for branch access - throws if not authorized
 */
export function assertBranchAccess(user: SessionUser | null | undefined, branchId: string): void {
  if (!canAccessBranch(user, branchId)) {
    throw new Error(`FORBIDDEN: No access to branch ${branchId}`);
  }
}