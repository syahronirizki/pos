'use client';

import * as React from 'react';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Tag, X, Check, Percent, Tag as TagIcon, Minus, Plus } from 'lucide-react';

interface Discount {
  id: string;
  name: string;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'BUY_X_GET_Y' | 'TIERED_VOLUME';
  value: number;
  amount: number;
  scope: 'ITEM' | 'TRANSACTION';
}

const mockDiscounts: Discount[] = [
  { id: '1', name: 'Member 10%', type: 'PERCENTAGE', value: 10, amount: 0, scope: 'TRANSACTION' },
  { id: '2', name: 'Senior 5%', type: 'PERCENTAGE', value: 5, amount: 0, scope: 'TRANSACTION' },
  { id: '3', name: 'Promo Rp 5.000', type: 'FIXED_AMOUNT', value: 5000, amount: 5000, scope: 'TRANSACTION' },
  { id: '4', name: 'Buy 2 Get 1', type: 'BUY_X_GET_Y', value: 0, amount: 0, scope: 'ITEM' },
];

interface DiscountModalProps {
  onApply: (discount: Discount | null) => void;
  onClose: () => void;
}

export function DiscountModal({ onApply, onClose }: DiscountModalProps) {
  const [activeTab, setActiveTab] = React.useState('preset');
  const [customDiscount, setCustomDiscount] = React.useState<{ type: Discount['type']; value: number }>({ type: 'PERCENTAGE', value: 0 });
  const [selectedPreset, setSelectedPreset] = React.useState<string | null>(null);

  const handlePresetSelect = (discount: Discount) => {
    setSelectedPreset(discount.id);
    setTimeout(() => {
      onApply(discount);
      onClose();
    }, 100);
  };

  const handleCustomApply = () => {
    const discount: Discount = {
      id: 'custom',
      name: `Custom ${customDiscount.type === 'PERCENTAGE' ? customDiscount.value + '%' : formatCurrency(customDiscount.value)}`,
      type: customDiscount.type,
      value: customDiscount.value,
      amount: customDiscount.type === 'FIXED_AMOUNT' ? customDiscount.value : 0,
      scope: 'TRANSACTION',
    };
    onApply(discount);
    onClose();
  };

  const handleClearDiscount = () => {
    onApply(null);
    onClose();
  };

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="right" className="w-full max-w-md">
        <SheetHeader>
          <SheetTitle>Apply Discount</SheetTitle>
        </SheetHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full">
            <TabsTrigger value="preset" className="flex-1">Presets</TabsTrigger>
            <TabsTrigger value="custom" className="flex-1">Custom</TabsTrigger>
          </TabsList>

          <TabsContent value="preset" className="space-y-2">
            {mockDiscounts.map((discount) => (
              <Button
                key={discount.id}
                variant={selectedPreset === discount.id ? 'default' : 'outline'}
                className="w-full justify-start gap-3 p-3"
                onClick={() => handlePresetSelect(discount)}
              >
                <div className="flex-1 text-left">
                  <p className="font-medium">{discount.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {discount.type === 'PERCENTAGE' ? `${discount.value}% off` : formatCurrency(discount.amount)} off
                  </p>
                </div>
                {selectedPreset === discount.id && <Check className="h-5 w-5 text-primary" />}
              </Button>
            ))}

            <Button variant="outline" className="w-full mt-2" onClick={handleClearDiscount}>
              <X className="h-4 w-4 mr-2" />
              Remove Discount
            </Button>
          </TabsContent>

          <TabsContent value="custom" className="space-y-4">
            <div>
              <label className="pos-label">Discount Type</label>
              <Tabs value={customDiscount.type} onValueChange={(v) => setCustomDiscount({ ...customDiscount, type: v as any })} className="w-full">
                <TabsList className="grid grid-cols-2">
                  <TabsTrigger value="PERCENTAGE">
                    <Percent className="h-4 w-4 mr-2" />
                    Percentage
                  </TabsTrigger>
                  <TabsTrigger value="FIXED_AMOUNT">
                    <Minus className="h-4 w-4 mr-2" />
                    Fixed Amount
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div>
              <label className="pos-label">
                {customDiscount.type === 'PERCENTAGE' ? 'Percentage (%)' : 'Amount (IDR)'}
              </label>
              <Input
                type="number"
                value={customDiscount.value}
                onChange={(e) => setCustomDiscount({ ...customDiscount, value: parseFloat(e.target.value) || 0 })}
                placeholder={customDiscount.type === 'PERCENTAGE' ? '10' : '5000'}
                min={0}
                max={customDiscount.type === 'PERCENTAGE' ? 100 : undefined}
                step={customDiscount.type === 'PERCENTAGE' ? 0.5 : 1000}
              />
            </div>

            <div className="p-3 rounded-lg bg-muted">
              <p className="text-sm font-medium">Preview</p>
              <p className="text-lg font-bold text-primary mt-1">
                {customDiscount.type === 'PERCENTAGE'
                  ? `${customDiscount.value}% off transaction`
                  : formatCurrency(customDiscount.value) + ' off transaction'}
              </p>
            </div>
          </TabsContent>
        </Tabs>

        <SheetFooter>
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            onClick={activeTab === 'preset' ? handleClearDiscount : handleCustomApply}
            disabled={activeTab === 'custom' && customDiscount.value <= 0}
          >
            {activeTab === 'preset' ? 'Clear' : 'Apply'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}