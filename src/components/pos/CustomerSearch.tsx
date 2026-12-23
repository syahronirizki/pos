'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Search, UserPlus, Check, User, Loader2 } from 'lucide-react';
import { createCustomer, searchCustomers } from '@/actions/customers';

interface CustomerSearchProps {
  onSelect: (customerId: string) => void;
  onClose: () => void;
}

type CustomerSummary = Awaited<ReturnType<typeof searchCustomers>>[number];

export function CustomerSearch({ onSelect, onClose }: CustomerSearchProps) {
  const [query, setQuery] = React.useState('');
  const [customers, setCustomers] = React.useState<CustomerSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = React.useState<string | null>(null);
  const [showNewCustomer, setShowNewCustomer] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchCustomers(query.trim(), 10);
        if (!cancelled) {
          setCustomers(results);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError('Could not load customers. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSelect = (customerId: string) => {
    onSelect(customerId);
    onClose();
  };

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="right" className="w-full max-w-md">
        <SheetHeader>
          <div className="flex items-center justify-between">
            <SheetTitle>Select Customer</SheetTitle>
            <Button variant="ghost" size="icon" onClick={() => setShowNewCustomer(true)} aria-label="Add new customer">
              <UserPlus className="h-4 w-4" />
            </Button>
          </div>
        </SheetHeader>

        {!showNewCustomer ? (
          <>
            {/* Search */}
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search customers..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Customer List */}
            <div className="max-h-[50vh] overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading customers" />
                </div>
              ) : loadError ? (
                <div className="py-8 text-center text-sm text-destructive" role="alert">
                  {loadError}
                </div>
              ) : customers.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No customers found</p>
                  <Button variant="outline" className="mt-4" onClick={() => setShowNewCustomer(true)}>
                    <UserPlus className="h-4 w-4 mr-2" />
                    Add New Customer
                  </Button>
                </div>
              ) : (
                <div className="space-y-1">
                  {customers.map((customer) => (
                    <Button
                      key={customer.id}
                      variant={selectedCustomer === customer.id ? 'default' : 'outline'}
                      className="w-full justify-start gap-3 p-3"
                      onClick={() => setSelectedCustomer(selectedCustomer === customer.id ? null : customer.id)}
                    >
                      <div className="flex-1 text-left">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{customer.firstName} {customer.lastName}</span>
                          <span className="text-xs text-muted-foreground">{customer.customerCode}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                          <span>{customer.phone}</span>
                          <span>•</span>
                          <span className="capitalize">{customer.membershipLevel.toLowerCase()}</span>
                          <span>•</span>
                          <span>{customer.loyaltyPoints} pts</span>
                        </div>
                      </div>
                      {selectedCustomer === customer.id && <Check className="h-5 w-5" />}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            <SheetFooter>
              <Button variant="outline" className="flex-1" onClick={onClose}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={() => selectedCustomer && handleSelect(selectedCustomer)}
                disabled={!selectedCustomer}
              >
                Select
              </Button>
            </SheetFooter>
          </>
        ) : (
          // New Customer Form
          <NewCustomerForm onCancel={() => setShowNewCustomer(false)} onSubmit={handleSelect} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function NewCustomerForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (id: string) => void }) {
  const [formData, setFormData] = React.useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);

    const result = await createCustomer({
      firstName: formData.firstName.trim(),
      lastName: formData.lastName.trim() || undefined,
      phone: formData.phone.trim() || undefined,
      email: formData.email.trim() || undefined,
    });

    if (result.success && result.data) {
      onSubmit(result.data.id);
      onCancel();
    } else {
      setFormError(result.error ?? 'Could not create customer. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formError && (
        <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="pos-label">First Name</label>
          <Input
            value={formData.firstName}
            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
            placeholder="First Name"
            required
            disabled={submitting}
          />
        </div>
        <div>
          <label className="pos-label">Last Name</label>
          <Input
            value={formData.lastName}
            onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
            placeholder="Last Name"
            disabled={submitting}
          />
        </div>
      </div>
      <div>
        <label className="pos-label">Phone</label>
        <Input
          type="tel"
          value={formData.phone}
          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
          placeholder="08xx-xxxx-xxxx"
          disabled={submitting}
        />
      </div>
      <div>
        <label className="pos-label">Email</label>
        <Input
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          placeholder="email@example.com"
          disabled={submitting}
        />
      </div>

      <SheetFooter>
        <Button variant="outline" className="flex-1" type="button" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" disabled={submitting}>
          {submitting ? 'Creating...' : 'Create & Select'}
        </Button>
      </SheetFooter>
    </form>
  );
}
