'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ReceiptPrinter } from '@/components/pos/ReceiptPrinter';
import { ChevronLeft, ChevronRight, Eye, Loader2, Printer, Receipt } from 'lucide-react';
import { getTransaction, getTransactions, reprintReceipt } from '@/actions/transactions';
import { useToast } from '@/hooks/useToast';

type TransactionRow = Awaited<ReturnType<typeof getTransactions>>['transactions'][number];
type TransactionDetail = Awaited<ReturnType<typeof getTransaction>>;

const PAGE_LIMIT = 20;

const paymentMethodLabels: Record<string, string> = {
  CASH: 'Cash',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Debit card',
  CREDIT_CARD: 'Credit card',
  BANK_TRANSFER: 'Bank transfer',
  E_WALLET: 'E-wallet',
  OTHER: 'Other',
};

function statusVariant(status: string): 'success' | 'destructive' | 'warning' | 'secondary' | 'outline' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'REFUNDED':
      return 'destructive';
    case 'PARTIALLY_REFUNDED':
    case 'HELD':
      return 'warning';
    case 'PENDING':
      return 'outline';
    default:
      return 'secondary';
  }
}

function getRange(preset: string): { startDate?: Date; endDate?: Date } {
  const now = new Date();
  switch (preset) {
    case 'today':
      return { startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()), endDate: now };
    case 'week': {
      const start = new Date(now);
      start.setDate(now.getDate() - now.getDay());
      start.setHours(0, 0, 0, 0);
      return { startDate: start, endDate: now };
    }
    case 'month':
      return { startDate: new Date(now.getFullYear(), now.getMonth(), 1), endDate: now };
    default:
      return {};
  }
}

export default function TransactionsPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const permissions = (session?.user?.permissions as string[] | undefined) ?? [];
  const canReprint = permissions.includes('TRANSACTION_REPRINT');

  const [transactions, setTransactions] = React.useState<TransactionRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [datePreset, setDatePreset] = React.useState('month');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [methodFilter, setMethodFilter] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const [detailOpen, setDetailOpen] = React.useState(false);
  const [detail, setDetail] = React.useState<TransactionDetail>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [reprinting, setReprinting] = React.useState(false);
  const [reprintData, setReprintData] = React.useState<any>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const range = getRange(datePreset);
      const result = await getTransactions({
        startDate: range.startDate,
        endDate: range.endDate,
        status: statusFilter === 'all' ? undefined : [statusFilter],
        paymentMethod: methodFilter === 'all' ? undefined : methodFilter,
        page,
        limit: PAGE_LIMIT,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      setTransactions(result.transactions);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.totalPages));
    } catch {
      setLoadError('Could not load transactions. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [datePreset, statusFilter, methodFilter, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (id: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const result = await getTransaction(id);
      setDetail(result);
    } catch {
      toast({ title: 'Could not load transaction', description: 'Please try again.', variant: 'destructive' });
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleReprint = async (id: string) => {
    setReprinting(true);
    const result = await reprintReceipt(id);
    setReprinting(false);
    if (result.success && result.data) {
      setDetailOpen(false);
      setReprintData(result.data);
    } else {
      toast({ title: 'Could not reprint receipt', description: result.error ?? 'Please try again.', variant: 'destructive' });
    }
  };

  const showingFrom = total === 0 ? 0 : (page - 1) * PAGE_LIMIT + 1;
  const showingTo = Math.min(page * PAGE_LIMIT, total);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>
        <p className="text-muted-foreground">Review sales history and inspect transaction details.</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <select
              value={datePreset}
              onChange={(e) => {
                setDatePreset(e.target.value);
                setPage(1);
              }}
              className="pos-input w-full lg:w-44"
              aria-label="Filter by date range"
            >
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="all">All time</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="pos-input w-full lg:w-44"
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="HELD">Held</option>
              <option value="REFUNDED">Refunded</option>
              <option value="PARTIALLY_REFUNDED">Partially refunded</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="VOIDED">Voided</option>
            </select>
            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setPage(1);
              }}
              className="pos-input w-full lg:w-44"
              aria-label="Filter by payment method"
            >
              <option value="all">All payments</option>
              <option value="CASH">Cash</option>
              <option value="QRIS">QRIS</option>
              <option value="DEBIT_CARD">Debit card</option>
              <option value="CREDIT_CARD">Credit card</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="E_WALLET">E-wallet</option>
            </select>
          </div>

          <Separator className="my-4" />

          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading transactions" />
            </div>
          ) : loadError ? (
            <div className="py-12 text-center" role="alert">
              <p className="text-sm text-destructive">{loadError}</p>
              <Button variant="outline" className="mt-4" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
                <Receipt className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="font-medium text-foreground">No transactions found</p>
              <p className="mt-1 text-sm">Try a different date range or filter.</p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Transaction</TableHead>
                    <TableHead className="hidden md:table-cell">Customer</TableHead>
                    <TableHead className="hidden lg:table-cell">Cashier</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Items</TableHead>
                    <TableHead className="hidden lg:table-cell">Payment</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((txn) => (
                    <TableRow key={txn.id}>
                      <TableCell>
                        <p className="font-medium tabular-nums">{txn.transactionNumber}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(txn.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                        </p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {txn.customer ? `${txn.customer.firstName} ${txn.customer.lastName ?? ''}`.trim() : <span className="text-muted-foreground">Walk-in</span>}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {txn.employee ? `${txn.employee.firstName} ${txn.employee.lastName ?? ''}`.trim() : '—'}
                        {txn.employee && <span className="block text-xs text-muted-foreground">{txn.employee.employeeCode}</span>}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{txn._count?.items ?? 0}</TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {txn.payments.map((payment) => (
                            <Badge key={payment.id} variant="outline">
                              {paymentMethodLabels[payment.method] ?? payment.method}
                            </Badge>
                          ))}
                          {txn.payments.length === 0 && <span className="text-muted-foreground">—</span>}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatCurrency(txn.totalAmount)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(txn.status)}>{txn.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => void openDetail(txn.id)} aria-label={`View ${txn.transactionNumber}`} title="View details">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <Separator className="mt-4" />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground tabular-nums">
                  Showing {showingFrom}–{showingTo} of {total} transactions
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                    Next
                    <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {detailLoading || !detail ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading transaction details" />
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  {detail.transactionNumber}
                  <Badge variant={statusVariant(detail.status)}>{detail.status}</Badge>
                </DialogTitle>
                <DialogDescription>
                  {formatDate(detail.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                  {detail.branch ? ` · ${detail.branch.name}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-muted-foreground">Customer</p>
                  <p className="mt-0.5 font-medium">
                    {detail.customer ? `${detail.customer.firstName} ${detail.customer.lastName ?? ''}`.trim() : 'Walk-in'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Cashier</p>
                  <p className="mt-0.5 font-medium">
                    {detail.employee ? `${detail.employee.firstName} ${detail.employee.lastName ?? ''}`.trim() : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Branch</p>
                  <p className="mt-0.5 font-medium">{detail.branch?.name ?? '—'}</p>
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                {detail.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {item.product.name}
                        {item.variant ? ` - ${item.variant.name}` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {Number(item.quantity)} × {formatCurrency(item.unitPrice)}
                        {Number(item.discountAmount) > 0 ? ` · discount −${formatCurrency(item.discountAmount)}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.totalAmount)}</span>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-1.5 text-sm tabular-nums">
                <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(detail.subtotal)}</span></div>
                {Number(detail.discountAmount) > 0 && (
                  <div className="flex justify-between text-green-700 dark:text-green-400">
                    <span>Discount</span><span>−{formatCurrency(detail.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span>{formatCurrency(detail.taxAmount)}</span></div>
                {Number(detail.serviceCharge) > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Service charge</span><span>{formatCurrency(detail.serviceCharge)}</span></div>
                )}
                <div className="flex justify-between pt-1 text-base font-bold">
                  <span>Total</span><span>{formatCurrency(detail.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Paid</span><span>{formatCurrency(detail.paidAmount)}</span>
                </div>
                {Number(detail.changeAmount) > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Change</span><span>{formatCurrency(detail.changeAmount)}</span>
                  </div>
                )}
              </div>

              {detail.payments.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-1.5 text-sm">
                    <p className="font-medium">Payments</p>
                    {detail.payments.map((payment) => (
                      <div key={payment.id} className="flex justify-between tabular-nums">
                        <span className="text-muted-foreground">{paymentMethodLabels[payment.method] ?? payment.method}</span>
                        <span>
                          {formatCurrency(payment.amount)}{' '}
                          <Badge variant={payment.status === 'COMPLETED' ? 'success' : 'secondary'} className="ml-2">{payment.status}</Badge>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDetailOpen(false)}>
                  Close
                </Button>
                {canReprint && (detail.status === 'COMPLETED' || detail.status === 'REFUNDED' || detail.status === 'PARTIALLY_REFUNDED') && (
                  <Button type="button" onClick={() => void handleReprint(detail.id)} disabled={reprinting}>
                    {reprinting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
                    )}
                    Reprint receipt
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {reprintData && <ReceiptPrinter transaction={reprintData} onClose={() => setReprintData(null)} />}
    </motion.div>
  );
}
