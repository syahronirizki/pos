'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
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
import { ChevronLeft, Loader2, RefreshCw, Search } from 'lucide-react';
import { getTransactions, getTransaction, processRefund } from '@/actions/transactions';
import { useToast } from '@/hooks/useToast';
import Link from 'next/link';

type TransactionRow = Awaited<ReturnType<typeof getTransactions>>['transactions'][number];
type TransactionDetail = Awaited<ReturnType<typeof getTransaction>>;

export default function RefundPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const permissions = (session?.user?.permissions as string[] | undefined) ?? [];
  const canRefund = permissions.includes('TRANSACTION_REFUND');

  const [transactions, setTransactions] = React.useState<TransactionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searching, setSearching] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  const [selectedTxn, setSelectedTxn] = React.useState<TransactionDetail | null>(null);
  const [refundDialogOpen, setRefundDialogOpen] = React.useState(false);
  const [refundType, setRefundType] = React.useState<'FULL' | 'PARTIAL'>('FULL');
  const [refundAmount, setRefundAmount] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [selectedItems, setSelectedItems] = React.useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = React.useState(false);

  // Load recent transactions
  React.useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const result = await getTransactions({ limit: 50, page: 1, status: ['COMPLETED'] });
        setTransactions(result.transactions);
      } catch {
        toast({ title: 'Failed to load transactions', variant: 'destructive' });
      } finally {
        setLoading(false);
      }
    })();
  }, [toast]);

  // Search transactions
  React.useEffect(() => {
    const timer = window.setTimeout(async () => {
      if (!searchQuery.trim()) {
        // Reset to recent
        try {
          const result = await getTransactions({ limit: 50, page: 1 });
          setTransactions(result.transactions);
        } catch {
          toast({ title: 'Search failed', variant: 'destructive' });
        }
        setSearching(false);
        return;
      }

      setSearching(true);
      try {
        // Search by transaction number or customer name
        const result = await getTransactions({
          limit: 50,
          page: 1,
        });
        // Client-side filter for now
        const filtered = result.transactions.filter(txn => 
          txn.transactionNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          txn.customer?.firstName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          txn.customer?.lastName?.toLowerCase().includes(searchQuery.toLowerCase())
        );
        setTransactions(filtered);
      } catch {
        toast({ title: 'Search failed', variant: 'destructive' });
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchQuery, toast]);

  const handleSelectTransaction = async (txn: TransactionRow) => {
    try {
      const detail = await getTransaction(txn.id);
      if (detail) {
        setSelectedTxn(detail);
        setRefundType('FULL');
        setRefundAmount(String(Number(detail.totalAmount) - Number(detail.refundedAmount)));
        setReason('');
        setSelectedItems(new Set());
        setRefundDialogOpen(true);
      }
    } catch {
      toast({ title: 'Failed to load transaction details', variant: 'destructive' });
    }
  };

  const handleSubmitRefund = async () => {
    if (!selectedTxn || !canRefund) return;

    setSubmitting(true);
    try {
      const result = await processRefund({
        transactionId: selectedTxn.id,
        type: refundType,
        amount: refundType === 'FULL' ? Number(selectedTxn.totalAmount) - Number(selectedTxn.refundedAmount) : Number(refundAmount),
        paymentId: selectedTxn.payments?.[0]?.id || '',
        reason,
        notes: reason,
        items: refundType === 'PARTIAL' && selectedItems.size > 0
          ? selectedTxn.items
              .filter(item => selectedItems.has(item.id))
              .map(item => ({
                transactionItemId: item.id,
                quantity: Number(item.quantity),
                amount: Number(item.totalAmount),
              }))
          : undefined,
      });

      if (result.success) {
        toast({
          title: 'Refund processed',
          description: `Refund ${result.data?.refundNumber} completed`,
          variant: 'success',
        });
        setRefundDialogOpen(false);
        setSelectedTxn(null);
        // Refresh transactions
        const refreshed = await getTransactions({ limit: 50, page: 1 });
        setTransactions(refreshed.transactions);
      } else {
        toast({
          title: 'Refund failed',
          description: result.error || 'Could not process refund',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!canRefund) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="max-w-md text-center">
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>You don&apos;t have permission to process refunds</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/dashboard/transactions">View Transactions</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/transactions">
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Process Refund</h1>
          <p className="text-muted-foreground">Search and refund completed transactions</p>
        </div>
      </div>

      {/* Search */}
      <Card>
        <CardHeader>
          <CardTitle>Search Transactions</CardTitle>
          <CardDescription>Find a completed transaction to refund</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by transaction number, customer name, or date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
            {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />}
          </div>
        </CardContent>
      </Card>

      {/* Transactions List */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : transactions.length === 0 ? (
            <p className="text-center py-12 text-muted-foreground">No transactions found</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Transaction</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Refunded</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((txn) => {
                  const refundable = Number(txn.totalAmount) - Number(txn.refundedAmount);
                  const canRefundThis = refundable > 0 && txn.status === 'COMPLETED';

                  return (
                    <TableRow key={txn.id}>
                      <TableCell>{formatDate(txn.createdAt)}</TableCell>
                      <TableCell className="font-medium">{txn.transactionNumber}</TableCell>
                      <TableCell>{txn.customer ? `${txn.customer.firstName} ${txn.customer.lastName || ''}`.trim() : 'Walk-in'}</TableCell>
                      <TableCell>{formatCurrency(txn.totalAmount)}</TableCell>
                      <TableCell>{formatCurrency(txn.refundedAmount)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            txn.status === 'COMPLETED'
                              ? 'default'
                              : txn.status === 'PARTIALLY_REFUNDED'
                                ? 'secondary'
                                : txn.status === 'REFUNDED'
                                  ? 'outline'
                                  : 'destructive'
                          }
                        >
                          {txn.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSelectTransaction(txn)}
                          disabled={!canRefundThis}
                        >
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Refund Dialog */}
      {selectedTxn && (
        <Dialog open={refundDialogOpen} onOpenChange={setRefundDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Refund Transaction {selectedTxn.transactionNumber}</DialogTitle>
              <DialogDescription>Process a full or partial refund</DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Transaction Summary */}
              <div className="bg-muted p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span>Original Total:</span>
                  <span className="font-medium">{formatCurrency(selectedTxn.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Already Refunded:</span>
                  <span className="font-medium text-orange-600">{formatCurrency(selectedTxn.refundedAmount)}</span>
                </div>
                <Separator />
                <div className="flex justify-between">
                  <span>Refundable:</span>
                  <span className="font-semibold">
                    {formatCurrency(Number(selectedTxn.totalAmount) - Number(selectedTxn.refundedAmount))}
                  </span>
                </div>
              </div>

              {/* Refund Type */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Refund Type</label>
                <div className="flex gap-4">
                  <Button
                    variant={refundType === 'FULL' ? 'default' : 'outline'}
                    onClick={() => {
                      setRefundType('FULL');
                      setRefundAmount(String(Number(selectedTxn.totalAmount) - Number(selectedTxn.refundedAmount)));
                      setSelectedItems(new Set());
                    }}
                  >
                    Full Refund
                  </Button>
                  <Button
                    variant={refundType === 'PARTIAL' ? 'default' : 'outline'}
                    onClick={() => setRefundType('PARTIAL')}
                  >
                    Partial Refund
                  </Button>
                </div>
              </div>

              {/* Partial Refund Options */}
              {refundType === 'PARTIAL' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Select Items to Refund</label>
                  <div className="border rounded-lg p-3 space-y-2 max-h-48 overflow-y-auto">
                    {selectedTxn.items.map((item) => (
                      <label key={item.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedItems.has(item.id)}
                          onChange={(e) => {
                            const newSet = new Set(selectedItems);
                            if (e.target.checked) {
                              newSet.add(item.id);
                            } else {
                              newSet.delete(item.id);
                            }
                            setSelectedItems(newSet);
                          }}
                        />
                        <span className="flex-1">
                          {item.product?.name || item.variant?.name || 'Product'} × {Number(item.quantity)} = {formatCurrency(Number(item.totalAmount))}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Refund Amount */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Refund Amount (IDR)</label>
                <Input
                  type="number"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  disabled={refundType === 'FULL'}
                  min={0}
                  step={1000}
                />
              </div>

              {/* Reason */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Reason</label>
                <Input
                  placeholder="e.g., Customer request, damaged item, duplicate charge"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setRefundDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmitRefund}
                disabled={submitting || !reason.trim()}
                className="bg-orange-600 hover:bg-orange-700"
              >
                {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Process Refund
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
