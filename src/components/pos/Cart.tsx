'use client';

import * as React from 'react';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Trash2, Minus, Plus, Tag, CreditCard, PauseCircle, RotateCcw, X } from 'lucide-react';
import { usePosCart } from '@/hooks/usePosCart';

interface CartProps {
  onPayment: () => void;
  onNewTransaction: () => void;
  onHold: () => void;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  itemCount: number;
  customerId: string | null;
  discount: any;
  notes: string;
  heldTransactionId: string | null;
}

export function Cart({
  onPayment,
  onNewTransaction,
  onHold,
  subtotal,
  discountAmount,
  taxAmount,
  totalAmount,
  itemCount,
  customerId,
  discount,
  notes,
  heldTransactionId,
}: CartProps) {
  const { items, updateQuantity, removeItem, setNotes } = usePosCart();

  const isEmpty = itemCount === 0;

  return (
    <div className="flex flex-col h-full bg-card">
      {/* Cart Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h2 className="text-lg font-semibold">Cart ({itemCount})</h2>
        {heldTransactionId && (
          <span className="text-xs font-medium bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">
            Held
          </span>
        )}
      </div>

      {/* Cart Items */}
      <div className="flex-1 overflow-y-auto p-4">
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <CreditCard className="h-12 w-12 mb-4 opacity-50" />
            <p className="text-lg font-medium">Cart is empty</p>
            <p className="text-sm">Add products to start a transaction</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.id} className="pos-cart-item relative group">
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{item.productName}</p>
                      {item.variantName && (
                        <p className="text-xs text-muted-foreground">{item.variantName}</p>
                      )}
                      <p className="text-sm text-muted-foreground">
                        {formatCurrency(item.unitPrice)} × {item.quantity}
                      </p>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      className="p-1 rounded border border-border hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-10 text-center font-medium">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      className="p-1 rounded border border-border hover:bg-accent"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-4 w-4" />
                    </button>

                    {/* Item Discount */}
                    {item.discountAmount > 0 && (
                      <span className="ml-auto text-sm text-green-600 dark:text-green-400">
                        -{formatCurrency(item.discountAmount)}
                      </span>
                    )}

                    <span className="ml-auto font-semibold text-lg">
                      {formatCurrency(item.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Notes */}
        <div className="mt-4">
          <label className="pos-label block mb-1">Order Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add notes for this order..."
            className="pos-input min-h-[60px] resize-none"
            rows={2}
          />
        </div>

        {/* Customer Info */}
        {customerId && (
          <div className="mt-4 p-3 rounded-lg bg-muted">
            <p className="text-sm font-medium">Customer attached</p>
            <p className="text-xs text-muted-foreground">Customer ID: {customerId}</p>
          </div>
        )}

        {/* Applied Discount */}
        {discount && (
          <div className="mt-4 p-3 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-800 dark:text-green-400">
                  {discount.name} applied
                </p>
                <p className="text-xs text-green-700 dark:text-green-500">
                  {discount.type === 'PERCENTAGE' ? `${discount.value}% off` : formatCurrency(discount.amount)} off
                </p>
              </div>
              <span className="text-green-800 dark:text-green-400 font-semibold">
                -{formatCurrency(discount.amount)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Cart Summary */}
      <Separator />
      <div className="p-4 space-y-2 border-t border-border">
        <div className="flex justify-between text-sm">
          <span>Subtotal</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        {discountAmount > 0 && (
          <div className="flex justify-between text-sm text-green-600 dark:text-green-400">
            <span>Discount</span>
            <span>-{formatCurrency(discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm">
          <span>Tax</span>
          <span>{formatCurrency(taxAmount)}</span>
        </div>
        <Separator />
        <div className="flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{formatCurrency(totalAmount)}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="p-4 border-t border-border space-y-2">
        <Button
          variant="posSuccess"
          className="w-full"
          size="xl"
          onClick={onPayment}
          disabled={isEmpty}
        >
          <CreditCard className="h-5 w-5 mr-2" />
          Pay {formatCurrency(totalAmount)}
        </Button>

        <div className="grid grid-cols-3 gap-2">
          <Button variant="outline" className="h-10" onClick={onHold} disabled={isEmpty}>
            <PauseCircle className="h-4 w-4 mr-1" />
            Hold
          </Button>
          <Button variant="outline" className="h-10" onClick={onNewTransaction}>
            <RotateCcw className="h-4 w-4 mr-1" />
            New
          </Button>
          <Button variant="outline" className="h-10" onClick={onPayment} disabled={isEmpty}>
            <CreditCard className="h-4 w-4 mr-1" />
            Pay
          </Button>
        </div>
      </div>
    </div>
  );
}