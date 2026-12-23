'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { getTransactionStats } from '@/actions/transactions';
import { getInventorySummary } from '@/actions/inventory';
import { getCustomerStats } from '@/actions/customers';
import { getEmployees } from '@/actions/employees';

/**
 * Get dashboard KPIs
 */
export async function getDashboardKPIs(params: {
  branchId?: string;
  period?: 'today' | 'week' | 'month' | 'year' | 'custom';
  startDate?: Date;
  endDate?: Date;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) {
    return getEmptyKPIs();
  }

  // Calculate date range
  const now = new Date();
  let startDate: Date;
  let endDate = params.endDate ?? now;

  switch (params.period) {
    case 'today':
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case 'week':
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
      break;
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'year':
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    case 'custom':
      startDate = params.startDate ?? new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    default:
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  // Get previous period for comparison
  const periodDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const prevStartDate = new Date(startDate.getTime() - periodDays * 24 * 60 * 60 * 1000);
  const prevEndDate = new Date(startDate.getTime() - 1);

  const [currentStats, previousStats, inventorySummary, customerStats, employeeStats] = await Promise.all([
    getTransactionStats({ branchId, startDate, endDate }),
    getTransactionStats({ branchId, startDate: prevStartDate, endDate: prevEndDate }),
    getInventorySummary(branchId),
    getCustomerStats(),
    getEmployees({ branchId, limit: 10 }),
  ]);

  // Calculate growth rates
  const revenueGrowth = calculateGrowth(currentStats.totalRevenue, previousStats.totalRevenue);
  const transactionGrowth = calculateGrowth(currentStats.transactionCount, previousStats.transactionCount);
  const avgTransactionGrowth = calculateGrowth(currentStats.averageTransactionValue, previousStats.averageTransactionValue);

  return {
    revenue: {
      value: currentStats.totalRevenue,
      growth: revenueGrowth,
      label: 'Total Revenue',
    },
    transactions: {
      value: currentStats.transactionCount,
      growth: transactionGrowth,
      label: 'Transactions',
    },
    avgTransaction: {
      value: currentStats.averageTransactionValue,
      growth: avgTransactionGrowth,
      label: 'Avg Transaction',
    },
    itemsSold: {
      value: currentStats.totalItemsSold,
      growth: calculateGrowth(currentStats.totalItemsSold, previousStats.totalItemsSold),
      label: 'Items Sold',
    },
    inventory: {
      totalValue: inventorySummary.totalValue,
      lowStockCount: inventorySummary.lowStockCount,
      outOfStockCount: inventorySummary.outOfStockCount,
      totalProducts: inventorySummary.totalProducts + inventorySummary.totalVariants,
    },
    customers: {
      total: customerStats.totalCustomers,
      active: customerStats.activeCustomers,
      newThisMonth: customerStats.newThisMonth,
    },
    paymentBreakdown: currentStats.paymentBreakdown,
    topEmployees: employeeStats.employees.slice(0, 5).map((e) => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      code: e.employeeCode,
    })),
  };
}

/**
 * Get sales chart data
 */
export async function getSalesChartData(params: {
  branchId?: string;
  period: 'hour' | 'day' | 'week' | 'month';
  startDate: Date;
  endDate: Date;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) return [];

  const transactions = await prisma.transaction.findMany({
    where: {
      tenantId,
      branchId,
      status: 'COMPLETED',
      createdAt: { gte: params.startDate, lte: params.endDate },
    },
    select: {
      totalAmount: true,
      createdAt: true,
      discountAmount: true,
      taxAmount: true,
      items: { select: { quantity: true } },
    },
  });

  // Group by period
  const groups = new Map<string, { revenue: number; transactions: number; items: number; discount: number; tax: number }>();

  for (const txn of transactions) {
    let key: string;
    const date = new Date(txn.createdAt);

    switch (params.period) {
      case 'hour':
        key = date.toISOString().slice(0, 14) + ':00:00.000Z'; // YYYY-MM-DDTHH
        break;
      case 'day':
        key = date.toISOString().slice(0, 10); // YYYY-MM-DD
        break;
      case 'week':
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        key = weekStart.toISOString().slice(0, 10);
        break;
      case 'month':
        key = date.toISOString().slice(0, 7); // YYYY-MM
        break;
      default:
        key = date.toISOString().slice(0, 10);
    }

    const existing = groups.get(key) || { revenue: 0, transactions: 0, items: 0, discount: 0, tax: 0 };
    existing.revenue += Number(txn.totalAmount);
    existing.transactions += 1;
    existing.items += txn.items.reduce((sum, item) => sum + Number(item.quantity), 0);
    existing.discount += Number(txn.discountAmount);
    existing.tax += Number(txn.taxAmount);
    groups.set(key, existing);
  }

  // Convert to array and sort
  return Array.from(groups.entries())
    .map(([period, data]) => ({ period, ...data }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * Get top selling products
 */
export async function getTopProducts(params: {
  branchId?: string;
  startDate: Date;
  endDate: Date;
  limit?: number;
  metric?: 'quantity' | 'revenue';
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];
  const limit = params.limit ?? 10;
  const metric = params.metric ?? 'revenue';

  if (!branchId) return [];

  const transactions = await prisma.transaction.findMany({
    where: {
      tenantId,
      branchId,
      status: 'COMPLETED',
      createdAt: { gte: params.startDate, lte: params.endDate },
    },
    include: {
      items: {
        include: {
          product: { select: { id: true, name: true, sku: true } },
          variant: { select: { id: true, name: true, sku: true } },
        },
      },
    },
  });

  const productStats = new Map<string, { name: string; sku: string; quantity: number; revenue: number }>();

  for (const txn of transactions) {
    for (const item of txn.items) {
      const key = item.variantId ?? item.productId;
      const name = item.variant ? `${item.product.name} - ${item.variant.name}` : item.product.name;
      const sku = item.variant?.sku ?? item.product.sku;
      const existing = productStats.get(key) || { name, sku, quantity: 0, revenue: 0 };
      existing.quantity += Number(item.quantity);
      existing.revenue += Number(item.totalAmount);
      productStats.set(key, existing);
    }
  }

  const sorted = Array.from(productStats.entries())
    .map(([id, data]) => ({ id, ...data }))
    .sort((a, b) => (metric === 'revenue' ? b.revenue - a.revenue : b.quantity - a.quantity))
    .slice(0, limit);

  return sorted;
}

/**
 * Get category performance
 */
export async function getCategoryPerformance(params: {
  branchId?: string;
  startDate: Date;
  endDate: Date;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) return [];

  const transactions = await prisma.transaction.findMany({
    where: {
      tenantId,
      branchId,
      status: 'COMPLETED',
      createdAt: { gte: params.startDate, lte: params.endDate },
    },
    include: {
      items: {
        include: {
          product: { select: { category: { select: { id: true, name: true } } } },
        },
      },
    },
  });

  const categoryStats = new Map<string, { name: string; revenue: number; quantity: number; transactions: Set<string> }>();

  for (const txn of transactions) {
    for (const item of txn.items) {
      const category = item.product.category;
      if (!category) continue;

      const existing = categoryStats.get(category.id) || { name: category.name, revenue: 0, quantity: 0, transactions: new Set() };
      existing.revenue += Number(item.totalAmount);
      existing.quantity += Number(item.quantity);
      existing.transactions.add(txn.id);
      categoryStats.set(category.id, existing);
    }
  }

  return Array.from(categoryStats.entries())
    .map(([id, data]) => ({ id, ...data, transactionCount: data.transactions.size }))
    .sort((a, b) => b.revenue - a.revenue);
}

/**
 * Get hourly heatmap data
 */
export async function getHourlyHeatmap(params: {
  branchId?: string;
  startDate: Date;
  endDate: Date;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.SALES);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) return Array(7).fill(null).map(() => Array(24).fill(0));

  const transactions = await prisma.transaction.findMany({
    where: {
      tenantId,
      branchId,
      status: 'COMPLETED',
      createdAt: { gte: params.startDate, lte: params.endDate },
    },
    select: { createdAt: true, totalAmount: true },
  });

  const heatmap = Array(7).fill(null).map(() => Array(24).fill(0));

  for (const txn of transactions) {
    const date = new Date(txn.createdAt);
    const day = date.getDay(); // 0 = Sunday
    const hour = date.getHours();
    heatmap[day][hour] += Number(txn.totalAmount);
  }

  return heatmap;
}

/**
 * Get employee performance
 */
export async function getEmployeePerformance(params: {
  branchId?: string;
  startDate: Date;
  endDate: Date;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.EMPLOYEE);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];

  if (!branchId) return [];

  const shifts = await prisma.cashierShift.findMany({
    where: {
      tenantId,
      branchId,
      openedAt: { gte: params.startDate, lte: params.endDate },
      status: { in: ['CLOSED', 'RECONCILED', 'DISCREPANCY'] },
    },
    include: {
      employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
      transactions: {
        where: { status: 'COMPLETED' },
        select: { totalAmount: true, discountAmount: true, refundedAmount: true, payments: { select: { method: true, amount: true } } },
      },
      actions: { select: { type: true, amount: true } },
    },
  });

  return shifts.map((shift) => {
    let totalSales = 0;
    let totalDiscount = 0;
    let totalRefunds = 0;
    let cashAmount = 0;
    let cardAmount = 0;
    let otherAmount = 0;

    for (const txn of shift.transactions) {
      totalSales += Number(txn.totalAmount);
      totalDiscount += Number(txn.discountAmount);
      totalRefunds += Number(txn.refundedAmount);

      for (const payment of txn.payments) {
        const amount = Number(payment.amount);
        switch (payment.method) {
          case 'CASH':
            cashAmount += amount;
            break;
          case 'DEBIT_CARD':
          case 'CREDIT_CARD':
            cardAmount += amount;
            break;
          default:
            otherAmount += amount;
        }
      }
    }

    const openAction = shift.actions.find((a) => a.type === 'OPEN');
    const closeAction = shift.actions.find((a) => a.type === 'CLOSE');
    const openingFloat = Number(openAction?.amount ?? 0);
    const actualCash = Number(closeAction?.amount ?? 0);
    const expectedCash = openingFloat + cashAmount;
    const cashDifference = actualCash - expectedCash;

    const hours = shift.closedAt && shift.openedAt
      ? (new Date(shift.closedAt).getTime() - new Date(shift.openedAt).getTime()) / (1000 * 60 * 60)
      : 0;

    return {
      employeeId: shift.employee.id,
      employeeName: `${shift.employee.firstName} ${shift.employee.lastName}`,
      employeeCode: shift.employee.employeeCode,
      transactionCount: shift.transactions.length,
      totalSales,
      averageTransactionValue: shift.transactions.length > 0 ? totalSales / shift.transactions.length : 0,
      totalDiscountGiven: totalDiscount,
      refundCount: shift.transactions.filter((t) => Number(t.refundedAmount) > 0).length,
      refundAmount: totalRefunds,
      cashAmount,
      cardAmount,
      otherAmount,
      cashDifference,
      hours,
      shiftCount: 1,
    };
  });
}

/**
 * Get inventory alerts
 */
export async function getInventoryAlerts(params: {
  branchId?: string;
  limit?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.REPORT.INVENTORY);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];
  const limit = params.limit ?? 10;

  if (!branchId) return [];

  // Prisma can't compare columns across models, so pick low-stock rows in SQL.
  const lowStockRows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT i.id FROM "Inventory" i
    JOIN "Product" p ON p.id = i."productId"
    LEFT JOIN "ProductVariant" v ON v.id = i."variantId"
    WHERE i."tenantId" = ${tenantId}
      AND i."branchId" = ${branchId}
      AND p.status = 'ACTIVE'
      AND p."trackInventory" = true
      AND (i.quantity <= COALESCE(v."lowStockThreshold", p."lowStockThreshold") OR i.quantity <= 0)`;

  const inventories = await prisma.inventory.findMany({
    where: { id: { in: lowStockRows.map((r) => r.id) } },
    include: {
      product: { select: { id: true, name: true, sku: true, lowStockThreshold: true, image: true } },
      variant: { select: { id: true, name: true, sku: true, lowStockThreshold: true } },
    },
    orderBy: { quantity: 'asc' },
    take: limit,
  });

  return inventories.map((inv) => ({
    productId: inv.product.id,
    variantId: inv.variant?.id ?? null,
    name: inv.variant ? `${inv.product.name} - ${inv.variant.name}` : inv.product.name,
    sku: inv.variant?.sku ?? inv.product.sku,
    currentStock: Number(inv.quantity),
    threshold: inv.variant?.lowStockThreshold ?? inv.product.lowStockThreshold,
    isOutOfStock: Number(inv.quantity) <= 0,
    image: inv.product.image,
  }));
}

/**
 * Get recent transactions for dashboard
 */
export async function getRecentTransactions(params: {
  branchId?: string;
  limit?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.TRANSACTION.READ);

  const tenantId = session!.user.tenantId;
  const userBranchIds = session!.user.branchIds;
  const branchId = params.branchId ?? userBranchIds[0];
  const limit = params.limit ?? 5;

  if (!branchId) return [];

  return prisma.transaction.findMany({
    where: {
      tenantId,
      branchId,
      status: { in: ['COMPLETED', 'REFUNDED', 'PARTIALLY_REFUNDED'] },
    },
    orderBy: { completedAt: 'desc' },
    take: limit,
    select: {
      id: true,
      transactionNumber: true,
      totalAmount: true,
      status: true,
      completedAt: true,
      customer: { select: { firstName: true, lastName: true } },
      employee: { select: { firstName: true, lastName: true } },
      payments: { select: { method: true, amount: true } },
    },
  });
}

function calculateGrowth(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

function getEmptyKPIs() {
  return {
    revenue: { value: 0, growth: 0, label: 'Total Revenue' },
    transactions: { value: 0, growth: 0, label: 'Transactions' },
    avgTransaction: { value: 0, growth: 0, label: 'Avg Transaction' },
    itemsSold: { value: 0, growth: 0, label: 'Items Sold' },
    inventory: { totalValue: 0, lowStockCount: 0, outOfStockCount: 0, totalProducts: 0 },
    customers: { total: 0, active: 0, newThisMonth: 0 },
    paymentBreakdown: [],
    topEmployees: [],
  };
}