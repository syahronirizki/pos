'use client';

import * as React from 'react';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { CreditCard, Banknote, Smartphone, QrCode, Building2, X, Check, Plus, Minus, Calculator } from 'lucide-react';
import { usePosCart } from '@/hooks/usePosCart';
import { createTransaction, holdTransaction } from '@/actions/transactions';
import { useToast } from '@/hooks/useToast';

interface PaymentModalProps {
  branchId: string;
  shiftId: string;
  employeeId: string;
  totalAmount: number;
  items: any[];
  customerId: string | null;
  discount: any;
  notes: string;
  onComplete: (transaction: any) => void;
  onClose: () => void;
}

const PAYMENT_METHODS = [
  { id: 'CASH', label: 'Cash', icon: Banknote, color: 'text-green-600' },
  { id: 'QRIS', label: 'QRIS', icon: QrCode, color: 'text-blue-600' },
  { id: 'DEBIT_CARD', label: 'Debit Card', icon: CreditCard, color: 'text-purple-600' },
  { id: 'CREDIT_CARD', label: 'Credit Card', icon: CreditCard, color: 'text-orange-600' },
  { id: 'BANK_TRANSFER', label: 'Bank Transfer', icon: Building2, color: 'text-indigo-600' },
  { id: 'E_WALLET', label: 'E-Wallet', icon: Smartphone, color: 'text-pink-600' },
];

export function PaymentModal({
  branchId,
  shiftId,
  employeeId,
  totalAmount,
  items,
  customerId,
  discount,
  notes,
  onComplete,
  onClose,
}: PaymentModalProps) {
  const { toast } = useToast();
  const [selectedMethods, setSelectedMethods] = React.useState<Record<string, number>>({});
  const [processing, setProcessing] = React.useState(false);
  const [showCashCalculator, setShowCashCalculator] = React.useState(false);
  const [cashInput, setCashInput] = React.useState('');

  const totalPaid = Object.values(selectedMethods).reduce((sum, amount) => sum + amount, 0);
  const remaining = Math.max(0, totalAmount - totalPaid);
  const change = Math.max(0, totalPaid - totalAmount);
  const isComplete = totalPaid >= totalAmount - 0.01;

  const handleMethodSelect = (methodId: string) => {
    if (selectedMethods[methodId]) {
      // Remove method
      const newMethods = { ...selectedMethods };
      delete newMethods[methodId];
      setSelectedMethods(newMethods);
    } else {
      // Add method with remaining amount (or full for cash)
      const amount = methodId === 'CASH' ? totalAmount : remaining;
      setSelectedMethods({ ...selectedMethods, [methodId]: amount });
    }
  };

  const handleAmountChange = (methodId: string, amount: number) => {
    const clamped = Math.max(0, Math.min(amount, totalAmount));
    setSelectedMethods({ ...selectedMethods, [methodId]: clamped });
  };

  const handleQuickCash = (amount: number) => {
    if (selectedMethods['CASH']) {
      setSelectedMethods({ ...selectedMethods, CASH: amount });
    } else {
      setSelectedMethods({ ...selectedMethods, CASH: amount });
    }
    setShowCashCalculator(false);
  };

  const handleProcessPayment = async () => {
    if (!isComplete) {
      toast({ title: 'Insufficient payment', description: `Remaining: ${formatCurrency(remaining)}`, variant: 'destructive' });
      return;
    }

    setProcessing(true);

    try {
      const payments = Object.entries(selectedMethods).map(([method, amount]) => ({
        method: method as any,
        amount,
        provider: method === 'QRIS' ? 'qris' : method === 'DEBIT_CARD' || method === 'CREDIT_CARD' ? 'midtrans' : undefined,
      }));

      const transactionInput = {
        branchId,
        customerId: customerId ?? undefined,
        employeeId,
        shiftId,
        items: items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          discountType: item.discountType,
          discountValue: item.discountValue,
          discountAmount: item.discountAmount,
          taxRate: item.taxRate,
          taxAmount: item.taxAmount,
          notes: item.notes,
        })),
        payments,
        discount,
        notes,
      };

      const result = await createTransaction(transactionInput);

      if (result.success) {
        onComplete(result.data);
      } else {
        toast({ title: 'Payment failed', description: result.error, variant: 'destructive' });
      }
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to process payment', variant: 'destructive' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Sheet open={true} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full max-w-2xl">
        <SheetHeader>
          <SheetTitle>Payment - {formatCurrency(totalAmount)}</SheetTitle>
        </SheetHeader>

        <div className="space-y-4">
          {/* Payment Methods */}
          <div>
            <h3 className="text-sm font-medium mb-3">Select Payment Method(s)</h3>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((method) => {
                const isSelected = !!selectedMethods[method.id];
                const amount = selectedMethods[method.id] || 0;

                return (
                  <div
                    key={method.id}
                    className={cn(
                      'flex h-20 flex-col items-center justify-center gap-2 rounded-md border px-4 py-2 transition-colors',
                      isSelected
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-input bg-background hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <button
                      type="button"
                      className="flex flex-col items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      onClick={() => handleMethodSelect(method.id)}
                      aria-pressed={isSelected}
                    >
                      <method.icon className={cn('h-6 w-6', method.color)} />
                      <span className="font-medium">{method.label}</span>
                    </button>
                    {isSelected && (
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-semibold">{formatCurrency(amount)}</span>
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMethodSelect(method.id)} aria-label={`Remove ${method.label}`}>
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Amount Input for Selected Methods */}
          {Object.keys(selectedMethods).length > 0 && (
            <div className="space-y-3">
              {Object.entries(selectedMethods).map(([methodId, amount]) => {
                const method = PAYMENT_METHODS.find((m) => m.id === methodId);
                const isCash = methodId === 'CASH';
                const maxAmount = isCash ? totalAmount : remaining;

                return (
                  <div key={methodId} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background">
                    {method && <method.icon className={cn('h-5 w-5', method.color)} />}
                    <span className="font-medium w-24">{method?.label}</span>
                    <div className="flex-1 flex items-center gap-2">
                      <label className="text-sm text-muted-foreground">Amount</label>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleAmountChange(methodId, Math.max(0, amount - 1000))}>
                          <Minus className="h-4 w-4" />
                        </Button>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => handleAmountChange(methodId, parseFloat(e.target.value) || 0)}
                          min={0}
                          max={maxAmount}
                          step={1000}
                          className="w-32 pos-input text-center"
                        />
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleAmountChange(methodId, amount + 1000)}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      {isCash && (
                        <Button variant="ghost" size="sm" onClick={() => setShowCashCalculator(true)}>
                          <Calculator className="h-4 w-4 mr-1" />
                          Calculator
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Cash Buttons */}
          {selectedMethods['CASH'] && (
            <div className="p-3 rounded-lg bg-muted">
              <p className="text-sm font-medium mb-2">Quick Cash Amounts</p>
              <div className="flex flex-wrap gap-2">
                {[50000, 100000, 200000, 500000].map((amt) => (
                  <Button
                    key={amt}
                    variant={selectedMethods['CASH'] === amt ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleQuickCash(amt)}
                  >
                    {formatCurrency(amt)}
                  </Button>
                ))}
                <Button variant="outline" size="sm" onClick={() => setShowCashCalculator(true)}>
                  <Calculator className="h-4 w-4 mr-1" />
                  Custom
                </Button>
              </div>
            </div>
          )}

          {/* Payment Summary */}
          <Separator />
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>Total</span>
              <span className="font-semibold">{formatCurrency(totalAmount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Paid</span>
              <span className="font-semibold">{formatCurrency(totalPaid)}</span>
            </div>
            {change > 0 && (
              <div className="flex justify-between text-sm text-green-600">
                <span>Change</span>
                <span className="font-semibold">{formatCurrency(change)}</span>
              </div>
            )}
            {remaining > 0 && (
              <div className="flex justify-between text-sm text-destructive">
                <span>Remaining</span>
                <span className="font-semibold">{formatCurrency(remaining)}</span>
              </div>
            )}
          </div>
        </div>

        <SheetFooter>
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="posSuccess"
            className="flex-1"
            size="xl"
            onClick={handleProcessPayment}
            disabled={!isComplete || processing}
          >
            {processing ? (
              <>
                <svg className="mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Processing...
              </>
            ) : (
              <>
                <Check className="h-5 w-5 mr-2" />
                Complete Payment
              </>
            )}
          </Button>
        </SheetFooter>
      </SheetContent>

      {/* Cash Calculator Sheet */}
      {showCashCalculator && (
        <Sheet open onOpenChange={setShowCashCalculator}>
          <SheetContent side="bottom" className="h-[60vh]">
            <SheetHeader>
              <SheetTitle>Cash Calculator</SheetTitle>
            </SheetHeader>
            <div className="grid grid-cols-3 gap-2 p-4">
              {[1000, 2000, 5000, 10000, 20000, 50000, 100000].map((denom) => (
                <Button
                  key={denom}
                  variant="outline"
                  className="h-16 flex-col gap-1"
                  onClick={() => {
                    const current = selectedMethods['CASH'] || 0;
                    handleQuickCash(current + denom);
                  }}
                >
                  <span className="font-semibold">{formatCurrency(denom)}</span>
                  <span className="text-xs text-muted-foreground">×1</span>
                </Button>
              ))}
            </div>
            <SheetFooter>
              <Button variant="outline" className="flex-1" onClick={() => setShowCashCalculator(false)}>
                Done
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      )}
    </Sheet>
  );
}