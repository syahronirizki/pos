import { Decimal } from '@prisma/client/runtime/library';
import { Permission } from '@prisma/client';

// ============================================
// Base Types
// ============================================

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
}

export interface CursorPaginationParams {
  cursor?: string;
  limit?: number;
  direction?: 'forward' | 'backward';
}

export interface OffsetPaginationParams {
  page?: number;
  limit?: number;
}

// ============================================
// Product Types
// ============================================

export interface ProductVariantInput {
  name: string;
  attributes: Record<string, string>;
  sku?: string;
  barcode?: string;
  costPrice: number;
  sellingPrice: number;
  compareAtPrice?: number;
  trackInventory?: boolean;
  lowStockThreshold?: number;
  weight?: number;
  sortOrder?: number;
}

export interface ProductInput {
  name: string;
  description?: string;
  categoryId?: string;
  sku?: string;
  barcode?: string;
  costPrice: number;
  sellingPrice: number;
  compareAtPrice?: number;
  trackInventory?: boolean;
  allowNegativeStock?: boolean;
  lowStockThreshold?: number;
  weight?: number;
  dimensions?: { length: number; width: number; height: number };
  tags?: string[];
  images?: string[];
  variants?: ProductVariantInput[];
  status?: 'ACTIVE' | 'ARCHIVED' | 'DISCONTINUED';
}

export interface ProductSearchParams extends OffsetPaginationParams {
  query?: string;
  categoryId?: string;
  status?: 'ACTIVE' | 'ARCHIVED' | 'DISCONTINUED';
  lowStock?: boolean;
  sortBy?: 'name' | 'sku' | 'sellingPrice' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface ProductWithRelations {
  id: string;
  tenantId: string;
  categoryId: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  image: string | null;
  costPrice: Decimal;
  sellingPrice: Decimal;
  compareAtPrice: Decimal | null;
  status: 'ACTIVE' | 'ARCHIVED' | 'DISCONTINUED';
  trackInventory: boolean;
  allowNegativeStock: boolean;
  lowStockThreshold: number;
  weight: Decimal | null;
  dimensions: { length: number; width: number; height: number } | null;
  tags: string[];
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  category?: {
    id: string;
    name: string;
  } | null;
  variants: ProductVariantWithInventory[];
  inventories: InventoryWithBranch[];
}

export interface ProductVariantWithInventory {
  id: string;
  productId: string;
  sku: string;
  barcode: string | null;
  name: string;
  attributes: Record<string, string>;
  costPrice: Decimal;
  sellingPrice: Decimal;
  compareAtPrice: Decimal | null;
  trackInventory: boolean;
  lowStockThreshold: number;
  weight: Decimal | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  inventories: InventoryWithBranch[];
}

export interface InventoryWithBranch {
  id: string;
  branchId: string;
  productId: string;
  variantId: string | null;
  quantity: Decimal;
  reservedQty: Decimal;
  lastCountedAt: Date | null;
  branch: {
    id: string;
    name: string;
    code: string;
  };
}

// ============================================
// Cart Types (POS Terminal)
// ============================================

export interface CartItem {
  id: string; // UUID for cart item
  productId: string;
  variantId: string | null;
  productName: string;
  variantName?: string;
  variantAttributes?: Record<string, string>;
  sku: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'BUY_X_GET_Y' | 'TIERED_VOLUME';
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  notes?: string;
  availableStock: number;
}

export interface AppliedDiscount {
  id: string;
  name: string;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'BUY_X_GET_Y' | 'TIERED_VOLUME';
  value: number;
  amount: number;
  scope: 'ITEM' | 'TRANSACTION';
  itemIds?: string[]; // For item-level discounts
}

export interface CartState {
  items: CartItem[];
  customerId: string | null;
  discount: AppliedDiscount | null;
  notes: string;
  heldTransactionId: string | null;
}

export interface PaymentInput {
  method: 'CASH' | 'QRIS' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'BANK_TRANSFER' | 'E_WALLET' | 'OTHER';
  amount: number;
  provider?: string;
  providerRef?: string;
  metadata?: Record<string, unknown>;
}

export interface TransactionSummary {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  serviceCharge: number;
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  itemCount: number;
  totalQuantity: number;
}

// ============================================
// Inventory Types
// ============================================

export interface StockAdjustmentInput {
  productId: string;
  variantId?: string;
  branchId: string;
  quantity: number; // Positive for increase, negative for decrease
  type: 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'WRITE_OFF' | 'OPNAME';
  reason: string;
  notes?: string;
  unitCost?: number;
}

export interface StockTransferInput {
  sourceBranchId: string;
  destinationBranchId: string;
  items: {
    productId: string;
    variantId?: string;
    quantity: number;
    notes?: string;
  }[];
  notes?: string;
}

export interface PurchaseOrderInput {
  branchId: string;
  supplierId: string;
  expectedDate?: Date;
  items: {
    productId: string;
    variantId?: string;
    quantity: number;
    unitCost: number;
    taxRate?: number;
    discount?: number;
  }[];
  notes?: string;
  shippingCost?: number;
}

export interface InventoryMovementInput {
  inventoryId: string;
  type: 'SALE' | 'PURCHASE_RECEIPT' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'RETURN' | 'OPNAME' | 'WRITE_OFF' | 'OPENING_STOCK';
  quantity: number;
  previousQty: number;
  newQty: number;
  unitCost?: number;
  referenceType?: string;
  referenceId?: string;
  reason?: string;
  notes?: string;
}

// ============================================
// Transaction Types
// ============================================

export interface TransactionInput {
  branchId: string;
  customerId?: string;
  employeeId: string;
  shiftId?: string;
  items: {
    productId: string;
    variantId?: string;
    quantity: number;
    unitPrice: number;
    costPrice: number;
    discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'BUY_X_GET_Y' | 'TIERED_VOLUME';
    discountValue?: number;
    discountAmount?: number;
    taxRate?: number;
    taxAmount?: number;
    notes?: string;
  }[];
  payments: PaymentInput[];
  discount?: AppliedDiscount;
  serviceChargeRate?: number;
  notes?: string;
  heldTransactionId?: string;
}

export interface RefundInput {
  transactionId: string;
  paymentId?: string;
  type: 'FULL' | 'PARTIAL';
  amount: number;
  reason: string;
  items?: {
    transactionItemId: string;
    quantity: number;
    amount: number;
    reason?: string;
  }[];
  notes?: string;
}

export interface TransactionWithRelations {
  id: string;
  tenantId: string;
  branchId: string;
  transactionNumber: string;
  status: 'PENDING' | 'COMPLETED' | 'HELD' | 'CANCELLED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'VOIDED';
  customerId: string | null;
  employeeId: string;
  shiftId: string | null;
  subtotal: Decimal;
  discountAmount: Decimal;
  taxAmount: Decimal;
  serviceCharge: Decimal;
  totalAmount: Decimal;
  paidAmount: Decimal;
  changeAmount: Decimal;
  loyaltyPointsEarned: number;
  loyaltyPointsRedeemed: number;
  notes: string | null;
  heldAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelledById: string | null;
  cancelReason: string | null;
  refundedAt: Date | null;
  refundedAmount: Decimal;
  createdAt: Date;
  updatedAt: Date;
  customer: {
    id: string;
    customerCode: string;
    firstName: string;
    lastName: string | null;
    phone: string | null;
  } | null;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
  };
  branch: {
    id: string;
    name: string;
    code: string;
  };
  items: TransactionItemWithProduct[];
  payments: PaymentWithRelations[];
  refunds: RefundWithItems[];
}

export interface TransactionItemWithProduct {
  id: string;
  transactionId: string;
  productId: string;
  variantId: string | null;
  quantity: Decimal;
  unitPrice: Decimal;
  costPrice: Decimal;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'BUY_X_GET_Y' | 'TIERED_VOLUME' | null;
  discountValue: Decimal;
  discountAmount: Decimal;
  taxRate: Decimal;
  taxAmount: Decimal;
  totalAmount: Decimal;
  notes: string | null;
  sortOrder: number;
  product: {
    id: string;
    sku: string;
    name: string;
  };
  variant?: {
    id: string;
    sku: string;
    name: string;
    attributes: Record<string, string>;
  } | null;
}

export interface PaymentWithRelations {
  id: string;
  transactionId: string;
  paymentNumber: string;
  method: 'CASH' | 'QRIS' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'BANK_TRANSFER' | 'E_WALLET' | 'OTHER';
  provider: string | null;
  providerRef: string | null;
  amount: Decimal;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  metadata: Record<string, unknown> | null;
  processedAt: Date | null;
  failedAt: Date | null;
  failureReason: string | null;
  refundedAmount: Decimal;
  createdAt: Date;
  updatedAt: Date;
}

export interface RefundWithItems {
  id: string;
  transactionId: string;
  paymentId: string | null;
  refundNumber: string;
  amount: Decimal;
  reason: string;
  type: 'FULL' | 'PARTIAL';
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  processedById: string;
  processedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: RefundItemWithTransactionItem[];
}

export interface RefundItemWithTransactionItem {
  id: string;
  refundId: string;
  transactionItemId: string;
  quantity: Decimal;
  amount: Decimal;
  reason: string | null;
  createdAt: Date;
  transactionItem: TransactionItemWithProduct;
}

// ============================================
// Customer Types
// ============================================

export interface CustomerInput {
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  dateOfBirth?: Date;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  notes?: string;
}

export interface CustomerWithStats {
  id: string;
  tenantId: string;
  customerCode: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  dateOfBirth: Date | null;
  gender: string | null;
  membershipLevel: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  loyaltyPoints: number;
  totalSpent: Decimal;
  totalTransactions: number;
  lastPurchaseAt: Date | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  _count?: {
    transactions: number;
  };
}

// ============================================
// Employee Types
// ============================================

export interface EmployeeInput {
  employeeCode?: string;
  firstName: string;
  lastName: string;
  phone?: string;
  address?: string;
  hireDate?: Date;
  branchId?: string;
  roleId: string;
  pin?: string; // For POS quick login
  userId?: string; // Link to existing user
  terminationDate?: Date | null;
  isActive?: boolean;
}

export interface EmployeeWithRelations {
  id: string;
  tenantId: string;
  branchId: string | null;
  userId: string | null;
  employeeCode: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  address: string | null;
  hireDate: Date | null;
  terminationDate: Date | null;
  isActive: boolean;
  roleId: string;
  createdAt: Date;
  updatedAt: Date;
  role: {
    id: string;
    name: string;
    permissions: Permission[];
  };
  branch?: {
    id: string;
    name: string;
    code: string;
  } | null;
  user?: {
    id: string;
    email: string;
    name: string | null;
    isActive: boolean;
  } | null;
}

// ============================================
// Cashier Shift Types
// ============================================

export interface ShiftActionInput {
  type: 'OPEN' | 'CLOSE' | 'RECONCILE' | 'FLOAT_ADD' | 'FLOAT_REMOVE' | 'PAYOUT' | 'DROP';
  amount?: number;
  reason?: string;
  reference?: string;
}

export interface CashierShiftWithRelations {
  id: string;
  tenantId: string;
  branchId: string;
  employeeId: string;
  shiftNumber: string;
  status: 'OPEN' | 'CLOSED' | 'RECONCILED' | 'DISCREPANCY';
  openedAt: Date;
  closedAt: Date | null;
  reconciledAt: Date | null;
  openingFloat: Decimal;
  expectedCash: Decimal;
  actualCash: Decimal;
  cashDifference: Decimal;
  totalSales: Decimal;
  totalTransactions: number;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
  };
  branch: {
    id: string;
    name: string;
    code: string;
  };
  actions: ShiftActionWithEmployee[];
}

export interface ShiftActionWithEmployee {
  id: string;
  shiftId: string;
  employeeId: string;
  userId: string | null;
  type: string;
  amount: Decimal | null;
  reason: string | null;
  reference: string | null;
  createdAt: Date;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
  };
}

// ============================================
// Report Types
// ============================================

export interface SalesReportParams {
  branchId?: string;
  startDate: Date;
  endDate: Date;
  groupBy?: 'hour' | 'day' | 'week' | 'month';
  paymentMethod?: string;
  employeeId?: string;
}

export interface SalesReportData {
  period: string;
  revenue: number;
  transactionCount: number;
  averageTransactionValue: number;
  totalItemsSold: number;
  totalDiscount: number;
  totalTax: number;
  totalServiceCharge: number;
  paymentBreakdown: {
    method: string;
    amount: number;
    count: number;
  }[];
  topProducts: {
    productId: string;
    productName: string;
    quantity: number;
    revenue: number;
  }[];
  topCategories: {
    categoryId: string;
    categoryName: string;
    revenue: number;
  }[];
  hourlyBreakdown?: {
    hour: number;
    revenue: number;
    transactions: number;
  }[];
}

export interface InventoryReportParams {
  branchId?: string;
  categoryId?: string;
  lowStockOnly?: boolean;
  includeZeroStock?: boolean;
}

export interface InventoryReportItem {
  productId: string;
  productName: string;
  sku: string;
  barcode: string | null;
  categoryName: string;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  lowStockThreshold: number;
  costPrice: number;
  sellingPrice: number;
  inventoryValue: number;
  lastMovementAt: Date | null;
  isLowStock: boolean;
}

export interface EmployeePerformanceParams {
  branchId?: string;
  startDate: Date;
  endDate: Date;
  employeeIds?: string[];
}

export interface EmployeePerformanceData {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  transactionCount: number;
  totalSales: number;
  averageTransactionValue: number;
  totalDiscountGiven: number;
  refundCount: number;
  refundAmount: number;
  shiftCount: number;
  totalHours: number;
  cashDiscrepancy: number;
}

// ============================================
// Settings Types
// ============================================

export interface TenantSettings {
  general: {
    businessName: string;
    address: string;
    phone: string;
    email: string;
    website: string;
    taxId: string;
    currency: string;
    timezone: string;
    language: string;
  };
  tax: {
    defaultTaxRate: number;
    taxInclusive: boolean;
    serviceChargeRate: number;
    serviceChargeInclusive: boolean;
  };
  payment: {
    acceptedMethods: string[];
    cashRounding: 'NONE' | 'ROUND_DOWN' | 'ROUND_UP' | 'ROUND_NEAREST';
    cashRoundingUnit: number;
  };
  receipt: {
    header: string;
    footer: string;
    showLogo: boolean;
    showTaxBreakdown: boolean;
    showLoyaltyPoints: boolean;
    printCopies: number;
  };
  inventory: {
    lowStockAlertThreshold: number;
    allowNegativeStock: boolean;
    autoReorderEnabled: boolean;
  };
  pos: {
    quickAmounts: number[];
    defaultDiscount?: string;
    requireCustomerForDiscount: boolean;
    holdTransactionTimeout: number; // minutes
  };
}

export interface BranchSettings {
  taxRate: number;
  serviceChargeRate: number;
  operatingHours: {
    [day: string]: { open: string; close: string; closed: boolean };
  };
  receiptFooter: string;
  paymentMethods: string[];
}

// ============================================
// Search & Filter Types
// ============================================

export interface SearchFilters {
  query?: string;
  dateFrom?: Date;
  dateTo?: Date;
  status?: string[];
  branchId?: string;
  employeeId?: string;
  customerId?: string;
  paymentMethod?: string;
  categoryId?: string;
  minAmount?: number;
  maxAmount?: number;
}

export interface SortConfig {
  field: string;
  direction: 'asc' | 'desc';
}

// ============================================
// WebSocket / Real-time Types (Future)
// ============================================

export interface RealtimeEvent<T = unknown> {
  type: 'INVENTORY_UPDATE' | 'TRANSACTION_CREATED' | 'SHIFT_UPDATE' | 'ALERT';
  payload: T;
  timestamp: string;
  tenantId: string;
  branchId?: string;
}

export interface InventoryUpdatePayload {
  productId: string;
  variantId?: string;
  branchId: string;
  quantity: number;
  reservedQty: number;
  movementType: string;
}

export interface TransactionCreatedPayload {
  transactionId: string;
  transactionNumber: string;
  branchId: string;
  employeeId: string;
  totalAmount: number;
}

export interface ShiftUpdatePayload {
  shiftId: string;
  branchId: string;
  employeeId: string;
  status: string;
  action: string;
}

export interface AlertPayload {
  type: 'LOW_STOCK' | 'SHIFT_ENDING' | 'TRANSACTION_REFUND' | 'DISCREPANCY';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  entityId?: string;
  entityType?: string;
}