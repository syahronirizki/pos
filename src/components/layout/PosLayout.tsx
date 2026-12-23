'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Header } from './Header';
import { usePosCart } from '@/hooks/usePosCart';
import { useToast } from '@/hooks/useToast';
import { Button } from '@/components/ui/button';
import { Cart } from '@/components/pos/Cart';
import { ProductGrid } from '@/components/pos/ProductGrid';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { CustomerSearch } from '@/components/pos/CustomerSearch';
import { HeldTransactions } from '@/components/pos/HeldTransactions';
import { DiscountModal } from '@/components/pos/DiscountModal';
import { BarcodeScanner } from '@/components/pos/BarcodeScanner';
import { ReceiptPrinter } from '@/components/pos/ReceiptPrinter';
import { User, Tag, PauseCircle, ScanLine, Loader2, MapPin, ArrowLeft } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { getCurrentShift, openShift } from '@/actions/employees';
import { discardHeldTransaction, getHeldTransactions, holdTransaction, resumeHeldTransaction } from '@/actions/transactions';
import { getPosProducts } from '@/actions/products';

type OpenShift = { id: string; branch: { id: string; name: string } };

interface PosLayoutProps {
  children?: React.ReactNode;
}

export function PosLayout() {
  const {
    items,
    customerId,
    discount,
    notes,
    heldTransactionId,
    getSubtotal,
    getDiscountAmount,
    getTaxAmount,
    getTotalAmount,
    getItemCount,
    clear,
    addItem,
    setCustomer,
    setNotes,
    setHeldTransaction,
    loadCart,
    applyDiscount,
  } = usePosCart();

  const { toast } = useToast();
  const { data: session } = useSession();
  const [shift, setShift] = React.useState<OpenShift | null | undefined>(undefined); // undefined = loading
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [showPayment, setShowPayment] = React.useState(false);
  const [showCustomerSearch, setShowCustomerSearch] = React.useState(false);
  const [showHeldTransactions, setShowHeldTransactions] = React.useState(false);
  const [showDiscount, setShowDiscount] = React.useState(false);
  const [showBarcodeScanner, setShowBarcodeScanner] = React.useState(false);
  const [showReceipt, setShowReceipt] = React.useState(false);
  const [lastTransaction, setLastTransaction] = React.useState<any>(null);
  const [heldCount, setHeldCount] = React.useState(0);
  const [holding, setHolding] = React.useState(false);

  const subtotal = getSubtotal();
  const discountAmount = getDiscountAmount();
  const taxAmount = getTaxAmount();
  const totalAmount = getTotalAmount();
  const itemCount = getItemCount();

  React.useEffect(() => {
    getCurrentShift()
      .then((s) => setShift(s))
      .catch(() => setShift(null));
  }, []);

  // Drop legacy fake held IDs persisted by the old local-only hold flow.
  React.useEffect(() => {
    if (heldTransactionId?.startsWith('held-')) setHeldTransaction(null);
    // Run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshHeldCount = React.useCallback(async () => {
    if (!shift?.branch.id) return;
    try {
      const held = await getHeldTransactions(shift.branch.id);
      setHeldCount(held.length);
    } catch {
      setHeldCount(0);
    }
  }, [shift?.branch.id]);

  React.useEffect(() => {
    void refreshHeldCount();
  }, [refreshHeldCount, refreshKey]);

  const handlePaymentComplete = async (transaction: any) => {
    // If this sale came from a resumed held transaction, clear the held record
    // so it does not stay in the held list after completion.
    const resumedHeldId =
      heldTransactionId && !heldTransactionId.startsWith('held-') ? heldTransactionId : null;
    if (resumedHeldId) {
      const discarded = await discardHeldTransaction(resumedHeldId, 'Completed after resume');
      if (!discarded.success) {
        toast({
          title: 'Sale completed',
          description: 'The held copy could not be cleared automatically.',
          variant: 'destructive',
        });
      }
    }
    setRefreshKey((k) => k + 1); // reload stock and held count
    setLastTransaction(transaction);
    setShowReceipt(true);
    clear();
    setShowPayment(false);
    toast({
      title: 'Transaction Complete',
      description: `Transaction ${transaction.transactionNumber} completed successfully`,
      variant: 'success',
    });
  };

  const handleHoldTransaction = async () => {
    if (itemCount === 0) {
      toast({ title: 'Cart is empty', variant: 'destructive' });
      return;
    }
    if (holding || !shift) return;

    setHolding(true);
    try {
      const result = await holdTransaction({
        branchId: shift.branch.id,
        shiftId: shift.id,
        employeeId: session!.user.employeeId,
        customerId: customerId ?? undefined,
        items: items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId ?? undefined,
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
        discount: discount ?? undefined,
        notes: notes || undefined,
        heldTransactionId:
          heldTransactionId && !heldTransactionId.startsWith('held-') ? heldTransactionId : undefined,
      });

      if (result.success && result.transactionId) {
        setHeldTransaction(result.transactionId);
        clear();
        toast({ title: 'Transaction held', description: 'The sale has been parked and can be resumed later.', variant: 'success' });
        void refreshHeldCount();
      } else {
        toast({
          title: 'Could not hold transaction',
          description: result.error ?? 'Please try again.',
          variant: 'destructive',
        });
      }
    } finally {
      setHolding(false);
    }
  };

  const handleResumeHeld = async (transactionId: string) => {
    if (itemCount > 0 && !window.confirm('Replace the current cart with this held transaction?')) {
      return;
    }

    const result = await resumeHeldTransaction(transactionId);
    if (!result.success || !result.data) {
      toast({
        title: 'Could not resume transaction',
        description: result.error ?? 'This held transaction may no longer exist.',
        variant: 'destructive',
      });
      return;
    }

    loadCart({
      items: result.data.items,
      customerId: result.data.customerId,
      notes: result.data.notes,
      heldTransactionId: result.data.heldTransactionId,
    });
    setShowHeldTransactions(false);
    toast({
      title: 'Transaction resumed',
      description: `${result.data.transactionNumber} loaded into the cart`,
      variant: 'success',
    });
  };

  const handleBarcodeScan = async (barcode: string) => {
    setShowBarcodeScanner(false);
    const code = barcode.trim().toLowerCase();
    if (!code || !shift) return;

    try {
      const products = await getPosProducts(shift.branch.id);
      const product = products.find(
        (p) => (p.barcode && p.barcode.toLowerCase() === code) || p.sku.toLowerCase() === code
      );

      if (!product) {
        toast({
          title: 'Product not found',
          description: `No product matches barcode ${barcode.trim()}.`,
          variant: 'destructive',
        });
        return;
      }

      const availableStock = product.inventories.reduce((sum, inv) => sum + Number(inv.quantity) - Number(inv.reservedQty), 0);
      if (product.trackInventory && !product.allowNegativeStock && availableStock <= 0) {
        toast({
          title: 'Out of stock',
          description: `${product.name} is out of stock at this branch.`,
          variant: 'destructive',
        });
        return;
      }

      addItem({
        productId: product.id,
        variantId: null,
        productName: product.name,
        sku: product.sku,
        barcode: product.barcode || undefined,
        quantity: 1,
        unitPrice: product.sellingPrice,
        costPrice: product.costPrice,
        taxRate: 11,
        discountValue: 0,
        availableStock,
      });
      toast({ title: 'Added to cart', description: product.name, variant: 'success' });
    } catch {
      toast({
        title: 'Could not look up barcode',
        description: 'Please try scanning again.',
        variant: 'destructive',
      });
    }
  };

  const handleNewTransaction = () => {
    if (itemCount > 0) {
      if (confirm('Clear current cart?')) {
        clear();
      }
    }
  };

  if (shift === undefined || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" aria-label="Loading POS" />
      </div>
    );
  }

  if (shift === null) {
    return (
      <OpenShiftForm
        branchId={session.user.branchId || session.user.branchIds[0]}
        onOpened={setShift}
      />
    );
  }

  return (
    <div className="pos-terminal min-h-screen bg-background flex flex-col">
      {/* POS Header */}
      <header className="pos-terminal-header gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Button
            variant="outline"
            asChild
            className="group h-11 shrink-0 gap-2 px-3 text-sm font-medium shadow-sm transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-pos-card active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:px-4"
          >
            <Link href="/dashboard" aria-label="Back to dashboard" title="Back to dashboard">
              <ArrowLeft className="h-6 w-6 transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" aria-hidden="true" />
              <span className="hidden md:inline">Dashboard</span>
            </Link>
          </Button>
          <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">POS Terminal</h1>
          <span className="hidden items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary sm:inline-flex">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            {shift.branch.name}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Quick actions: large labeled touch targets (icons stay visible on small screens) */}
          <Button
            variant="outline"
            className="group h-11 gap-2 px-3 text-sm font-medium shadow-sm transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-pos-card active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:px-4"
            onClick={() => setShowCustomerSearch(true)}
            aria-label="Customer"
            title="Customer"
          >
            <User className="h-6 w-6 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" aria-hidden="true" />
            <span className="hidden md:inline">Customer</span>
          </Button>
          <Button
            variant="outline"
            className="group h-11 gap-2 px-3 text-sm font-medium shadow-sm transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-pos-card active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:px-4"
            onClick={() => setShowDiscount(true)}
            aria-label="Discount"
            title="Discount"
          >
            <Tag className="h-6 w-6 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" aria-hidden="true" />
            <span className="hidden md:inline">Discount</span>
          </Button>
          <Button
            variant="outline"
            className="group h-11 gap-2 px-3 text-sm font-medium shadow-sm transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-pos-card active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:px-4"
            onClick={() => setShowHeldTransactions(true)}
            aria-label={`Held transactions${heldCount > 0 ? `, ${heldCount} held` : ''}`}
            title="Held transactions"
          >
            <PauseCircle className="h-6 w-6 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" aria-hidden="true" />
            <span className="hidden md:inline">Held</span>
            {heldCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground">
                {heldCount}
              </span>
            )}
          </Button>
          <Button
            variant="outline"
            className="group h-11 gap-2 px-3 text-sm font-medium shadow-sm transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-pos-card active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:px-4"
            onClick={() => setShowBarcodeScanner(true)}
            aria-label="Barcode scanner"
            title="Barcode scanner"
          >
            <ScanLine className="h-6 w-6 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" aria-hidden="true" />
            <span className="hidden md:inline">Scan</span>
          </Button>
        </div>
      </header>

      {/* Main POS Area */}
      <div className="pos-terminal-main">
        {/* Product Sidebar */}
        <section className="flex-1 min-w-0 flex flex-col bg-background" aria-label="Products">
          {/* Product Grid (has its own search and category tabs) */}
          <ProductGrid branchId={shift.branch.id} refreshKey={refreshKey} />
        </section>

        {/* Cart Area */}
        <aside className="pos-terminal-cart">
          <Cart
            onPayment={() => setShowPayment(true)}
            onNewTransaction={handleNewTransaction}
            onHold={handleHoldTransaction}
            subtotal={subtotal}
            discountAmount={discountAmount}
            taxAmount={taxAmount}
            totalAmount={totalAmount}
            itemCount={itemCount}
            customerId={customerId}
            discount={discount}
            notes={notes}
            heldTransactionId={heldTransactionId}
          />
        </aside>
      </div>

      {/* Modals */}
      {showPayment && (
        <PaymentModal
          branchId={shift.branch.id}
          shiftId={shift.id}
          employeeId={session.user.employeeId}
          totalAmount={totalAmount}
          items={items}
          customerId={customerId}
          discount={discount}
          notes={notes}
          onComplete={handlePaymentComplete}
          onClose={() => setShowPayment(false)}
        />
      )}

      {showCustomerSearch && (
        <CustomerSearch
          onSelect={setCustomer}
          onClose={() => setShowCustomerSearch(false)}
        />
      )}

      {showHeldTransactions && (
        <HeldTransactions
          branchId={shift.branch.id}
          onResume={handleResumeHeld}
          onChanged={() => void refreshHeldCount()}
          onClose={() => setShowHeldTransactions(false)}
        />
      )}

      {showDiscount && (
        <DiscountModal
          onApply={applyDiscount}
          onClose={() => setShowDiscount(false)}
        />
      )}

      {showBarcodeScanner && (
        <BarcodeScanner
          onScan={handleBarcodeScan}
          onClose={() => setShowBarcodeScanner(false)}
        />
      )}

      {showReceipt && lastTransaction && (
        <ReceiptPrinter
          transaction={lastTransaction}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  );
}

function OpenShiftForm({ branchId, onOpened }: { branchId?: string; onOpened: (shift: OpenShift) => void }) {
  const { toast } = useToast();
  const [openingFloat, setOpeningFloat] = React.useState('0');
  const [submitting, setSubmitting] = React.useState(false);

  if (!branchId) {
    return (
      <div className="relative flex min-h-screen items-center justify-center p-4 text-center text-muted-foreground">
        <Button variant="ghost" asChild className="absolute left-4 top-4 gap-2">
          <Link href="/dashboard" aria-label="Back to dashboard">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Back to dashboard
          </Link>
        </Button>
        No branch assigned to your account. Ask a manager to assign one.
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const result = await openShift({ branchId, openingFloat: Number(openingFloat) || 0 });
    setSubmitting(false);
    if (result.success && result.data) {
      onOpened(result.data);
    } else {
      toast({ title: 'Could not open shift', description: result.error, variant: 'destructive' });
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4 bg-background">
      <Button variant="ghost" asChild className="absolute left-4 top-4 gap-2">
        <Link href="/dashboard" aria-label="Back to dashboard">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          Back to dashboard
        </Link>
      </Button>
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-lg border border-border p-6">
        <h1 className="text-xl font-bold">Open shift</h1>
        <p className="text-sm text-muted-foreground">Count the cash in the drawer before starting.</p>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Opening cash (IDR)</span>
          <input
            type="number"
            min={0}
            step={1000}
            inputMode="numeric"
            value={openingFloat}
            onChange={(e) => setOpeningFloat(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            required
          />
        </label>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Opening…' : 'Open shift'}
        </Button>
      </form>
    </div>
  );
}