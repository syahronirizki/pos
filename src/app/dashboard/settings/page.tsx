'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Loader2, Save } from 'lucide-react';
import { getSettings, updateSettings, type SettingEntry } from '@/actions/settings';
import { useToast } from '@/hooks/useToast';

const PAYMENT_METHODS = [
  { id: 'CASH', label: 'Cash' },
  { id: 'QRIS', label: 'QRIS' },
  { id: 'DEBIT_CARD', label: 'Debit card' },
  { id: 'CREDIT_CARD', label: 'Credit card' },
  { id: 'BANK_TRANSFER', label: 'Bank transfer' },
  { id: 'E_WALLET', label: 'E-wallet' },
];

interface SettingsForm {
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
  taxRate: string;
  taxInclusive: boolean;
  acceptedMethods: string[];
  receiptHeader: string;
  receiptFooter: string;
  lowStockThreshold: string;
}

const emptyForm: SettingsForm = {
  businessName: '',
  businessAddress: '',
  businessPhone: '',
  businessEmail: '',
  taxRate: '11',
  taxInclusive: false,
  acceptedMethods: [],
  receiptHeader: '',
  receiptFooter: '',
  lowStockThreshold: '10',
};

function toForm(values: Record<string, unknown>): SettingsForm {
  const str = (key: string, fallback = '') => (typeof values[key] === 'string' ? (values[key] as string) : fallback);
  const num = (key: string, fallback: string) => (typeof values[key] === 'number' ? String(values[key]) : fallback);
  return {
    businessName: str('business.name'),
    businessAddress: str('business.address'),
    businessPhone: str('business.phone'),
    businessEmail: str('business.email'),
    taxRate: num('tax.defaultRate', '11'),
    taxInclusive: values['tax.inclusive'] === true,
    acceptedMethods: Array.isArray(values['payment.acceptedMethods'])
      ? (values['payment.acceptedMethods'] as unknown[]).filter((v): v is string => typeof v === 'string')
      : [],
    receiptHeader: str('receipt.header'),
    receiptFooter: str('receipt.footer'),
    lowStockThreshold: num('inventory.lowStockThreshold', '10'),
  };
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const permissions = (session?.user?.permissions as string[] | undefined) ?? [];
  const canEdit = permissions.includes('SETTINGS_GENERAL');

  const [form, setForm] = React.useState<SettingsForm>(emptyForm);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const settings = await getSettings();
      const values: Record<string, unknown> = {};
      settings.forEach((setting) => {
        values[setting.key] = setting.value;
      });
      setForm(toForm(values));
    } catch {
      setLoadError('Could not load settings. Your role may not include settings access.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const toggleMethod = (method: string) => {
    setForm((current) => ({
      ...current,
      acceptedMethods: current.acceptedMethods.includes(method)
        ? current.acceptedMethods.filter((m) => m !== method)
        : [...current.acceptedMethods, method],
    }));
  };

  const handleSave = async () => {
    const entries: SettingEntry[] = [
      { key: 'business.name', category: 'GENERAL', value: form.businessName.trim() },
      { key: 'business.address', category: 'GENERAL', value: form.businessAddress.trim() },
      { key: 'business.phone', category: 'GENERAL', value: form.businessPhone.trim() },
      { key: 'business.email', category: 'GENERAL', value: form.businessEmail.trim() },
      { key: 'tax.defaultRate', category: 'TAX', value: Number(form.taxRate) || 0 },
      { key: 'tax.inclusive', category: 'TAX', value: form.taxInclusive },
      { key: 'payment.acceptedMethods', category: 'PAYMENT', value: form.acceptedMethods },
      { key: 'receipt.header', category: 'RECEIPT', value: form.receiptHeader.trim() },
      { key: 'receipt.footer', category: 'RECEIPT', value: form.receiptFooter.trim() },
      { key: 'inventory.lowStockThreshold', category: 'INVENTORY', value: Number(form.lowStockThreshold) || 0 },
    ];

    setSaving(true);
    const result = await updateSettings(entries);
    setSaving(false);

    if (result.success) {
      toast({ title: 'Settings saved', description: 'Your changes have been applied.', variant: 'success' });
    } else {
      toast({ title: 'Could not save settings', description: result.error ?? 'Please try again.', variant: 'destructive' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading settings" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">Configure business details, tax, payments, and receipts.</p>
        </div>
        <Card>
          <CardContent className="py-16 text-center">
            <p className="text-sm text-destructive" role="alert">{loadError}</p>
            <Button variant="outline" className="mt-4" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="space-y-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">Configure business details, tax, payments, and receipts.</p>
        </div>
        {canEdit && (
          <Button onClick={() => void handleSave()} disabled={saving} className="shrink-0 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none">
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="mr-2 h-4 w-4" aria-hidden="true" />}
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        )}
      </div>

      {!canEdit && (
        <p className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground" role="note">
          You can view these settings, but your role doesn’t include permission to change them.
        </p>
      )}

      <fieldset disabled={!canEdit || saving} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Business details</CardTitle>
            <CardDescription>Shown on receipts and store information.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-business-name" className="pos-label">Business name</label>
                <Input id="settings-business-name" value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="mt-1" />
              </div>
              <div>
                <label htmlFor="settings-business-phone" className="pos-label">Phone</label>
                <Input id="settings-business-phone" value={form.businessPhone} onChange={(e) => setForm({ ...form, businessPhone: e.target.value })} className="mt-1" />
              </div>
              <div>
                <label htmlFor="settings-business-email" className="pos-label">Email</label>
                <Input id="settings-business-email" type="email" value={form.businessEmail} onChange={(e) => setForm({ ...form, businessEmail: e.target.value })} className="mt-1" />
              </div>
              <div>
                <label htmlFor="settings-business-address" className="pos-label">Address</label>
                <Input id="settings-business-address" value={form.businessAddress} onChange={(e) => setForm({ ...form, businessAddress: e.target.value })} className="mt-1" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tax</CardTitle>
            <CardDescription>Default tax applied to sales.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-xs">
              <label htmlFor="settings-tax-rate" className="pos-label">Default tax rate (%)</label>
              <Input id="settings-tax-rate" type="number" min={0} max={100} step="0.1" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} className="mt-1" />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.taxInclusive}
                onChange={(e) => setForm({ ...form, taxInclusive: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
              Prices include tax
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment methods</CardTitle>
            <CardDescription>Methods cashiers can offer at checkout.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PAYMENT_METHODS.map((method) => (
                <label key={method.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted/50">
                  <input
                    type="checkbox"
                    checked={form.acceptedMethods.includes(method.id)}
                    onChange={() => toggleMethod(method.id)}
                    className="h-4 w-4 accent-primary"
                  />
                  {method.label}
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Receipt</CardTitle>
            <CardDescription>Messages printed on customer receipts.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-receipt-header" className="pos-label">Header message</label>
                <Input id="settings-receipt-header" value={form.receiptHeader} onChange={(e) => setForm({ ...form, receiptHeader: e.target.value })} className="mt-1" />
              </div>
              <div>
                <label htmlFor="settings-receipt-footer" className="pos-label">Footer message</label>
                <Input id="settings-receipt-footer" value={form.receiptFooter} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} className="mt-1" />
              </div>
            </div>
            <Separator className="my-5" />
            <div className="max-w-xs">
              <label htmlFor="settings-low-stock" className="pos-label">Low-stock threshold</label>
              <Input id="settings-low-stock" type="number" min={0} step={1} value={form.lowStockThreshold} onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })} className="mt-1" />
              <p className="mt-1.5 text-xs text-muted-foreground">Products at or below this quantity are flagged as low stock.</p>
            </div>
          </CardContent>
        </Card>
      </fieldset>

      {canEdit && (
        <div className="flex justify-end">
          <Button onClick={() => void handleSave()} disabled={saving} className="transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none">
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="mr-2 h-4 w-4" aria-hidden="true" />}
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      )}
    </motion.div>
  );
}
