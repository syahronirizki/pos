'use client';

import * as React from 'react';
import { formatCurrency, formatDate, formatRelativeTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { PauseCircle, RotateCcw, Trash2, User, Loader2 } from 'lucide-react';
import { discardHeldTransaction, getHeldTransactions } from '@/actions/transactions';

type HeldTransaction = Awaited<ReturnType<typeof getHeldTransactions>>[number];

interface HeldTransactionsProps {
  branchId: string;
  onResume: (transactionId: string) => Promise<void> | void;
  onClose: () => void;
  onChanged?: () => void;
}

export function HeldTransactions({ branchId, onResume, onClose, onChanged }: HeldTransactionsProps) {
  const [transactions, setTransactions] = React.useState<HeldTransaction[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [resumingId, setResumingId] = React.useState<string | null>(null);
  const [discardingId, setDiscardingId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const held = await getHeldTransactions(branchId);
      setTransactions(held);
    } catch {
      setLoadError('Could not load held transactions. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleResume = async (transactionId: string) => {
    setResumingId(transactionId);
    try {
      await onResume(transactionId);
    } finally {
      setResumingId(null);
    }
  };

  const handleDiscard = async (txn: HeldTransaction) => {
    if (!window.confirm(`Discard held transaction ${txn.transactionNumber}? This cannot be undone.`)) return;
    setDiscardingId(txn.id);
    const result = await discardHeldTransaction(txn.id);
    setDiscardingId(null);
    if (result.success) {
      setTransactions((current) => current.filter((item) => item.id !== txn.id));
      onChanged?.();
    } else {
      setLoadError(result.error ?? 'Could not discard this held transaction.');
    }
  };

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="right" className="flex w-full max-w-md flex-col">
        <SheetHeader className="text-left">
          <SheetTitle>
            Held transactions{' '}
            <span className="text-base font-normal text-muted-foreground tabular-nums">({transactions.length})</span>
          </SheetTitle>
        </SheetHeader>

        {loading ? (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading held transactions" />
          </div>
        ) : loadError ? (
          <div className="py-8 text-center" role="alert">
            <p className="text-sm text-destructive">{loadError}</p>
            <Button variant="outline" className="mt-4" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-muted-foreground">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
              <PauseCircle className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="font-medium text-foreground">No held transactions</p>
            <p className="mt-1 max-w-[260px] text-sm">When a customer steps away, hold the sale from the cart and it will appear here.</p>
          </div>
        ) : (
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {transactions.map((txn) => {
              const itemCount = txn.items.reduce((sum, item) => sum + Number(item.quantity), 0);
              const customerName = txn.customer ? `${txn.customer.firstName} ${txn.customer.lastName ?? ''}`.trim() : null;
              return (
                <div
                  key={txn.id}
                  className="rounded-xl border border-border bg-background p-4 transition-colors duration-200 hover:border-primary/40 motion-reduce:transition-none"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{txn.transactionNumber}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatRelativeTime(txn.heldAt ?? txn.createdAt)} · {formatDate(txn.heldAt ?? txn.createdAt, { hour: '2-digit', minute: '2-digit' })} · {itemCount} item{itemCount === 1 ? '' : 's'}
                      </p>
                      {customerName && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <User className="h-3 w-3" aria-hidden="true" />
                          {customerName}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-lg font-semibold tabular-nums">{formatCurrency(txn.totalAmount)}</span>
                  </div>

                  <div className="space-y-1 text-sm">
                    {txn.items.map((item) => (
                      <div key={item.id} className="flex justify-between text-xs text-muted-foreground">
                        <span className="truncate">
                          {item.product.name}
                          {item.variant ? ` - ${item.variant.name}` : ''} × {Number(item.quantity)}
                        </span>
                        <span className="shrink-0 tabular-nums">{formatCurrency(item.totalAmount)}</span>
                      </div>
                    ))}
                  </div>

                  {txn.notes && <p className="mt-2 text-xs text-muted-foreground">“{txn.notes}”</p>}

                  <div className="mt-3 flex gap-2">
                    <Button
                      variant="default"
                      className="flex-1 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                      onClick={() => void handleResume(txn.id)}
                      disabled={resumingId !== null || discardingId !== null}
                    >
                      {resumingId === txn.id ? (
                        <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="mr-1 h-4 w-4" aria-hidden="true" />
                      )}
                      Resume
                    </Button>
                    <Button
                      variant="outline"
                      className="h-10 w-10 shrink-0"
                      onClick={() => void handleDiscard(txn)}
                      disabled={resumingId !== null || discardingId !== null}
                      aria-label={`Discard held transaction ${txn.transactionNumber}`}
                      title="Discard held transaction"
                    >
                      {discardingId === txn.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <SheetFooter>
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Close
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
