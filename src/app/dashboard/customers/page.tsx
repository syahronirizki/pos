'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { createCustomer, deleteCustomer, getCustomers, getCustomerStats, updateCustomer } from '@/actions/customers';
import type { CustomerInput } from '@/types';
import { useToast } from '@/hooks/useToast';

type Customer = Awaited<ReturnType<typeof getCustomers>>['customers'][number];
type CustomerStats = Awaited<ReturnType<typeof getCustomerStats>>;

const PAGE_LIMIT = 20;

const emptyForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  address: '',
  notes: '',
  gender: '',
};

function membershipVariant(level: string): 'warning' | 'info' | 'secondary' | 'outline' {
  switch (level) {
    case 'GOLD':
      return 'warning';
    case 'PLATINUM':
      return 'info';
    case 'SILVER':
      return 'outline';
    default:
      return 'secondary';
  }
}

function initials(firstName: string, lastName?: string | null) {
  return `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase() || '?';
}

export default function CustomersPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const permissions = (session?.user?.permissions as string[] | undefined) ?? [];
  const canCreate = permissions.includes('CUSTOMER_CREATE');
  const canUpdate = permissions.includes('CUSTOMER_UPDATE');
  const canDelete = permissions.includes('CUSTOMER_DELETE');

  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [stats, setStats] = React.useState<CustomerStats | null>(null);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [membershipLevel, setMembershipLevel] = React.useState('all');
  const [activeFilter, setActiveFilter] = React.useState<'active' | 'inactive' | 'all'>('active');
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [form, setForm] = React.useState(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getCustomers({
        query: debouncedQuery || undefined,
        membershipLevel: membershipLevel === 'all' ? undefined : membershipLevel,
        isActive: activeFilter === 'all' ? undefined : activeFilter === 'active',
        page,
        limit: PAGE_LIMIT,
        // Customer has no `name` column (firstName/lastName), so sort by createdAt.
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      setCustomers(result.customers);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.totalPages));
    } catch {
      setLoadError('Could not load customers. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, membershipLevel, activeFilter, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    // Stats need REPORT_SALES; silently skip for roles without it.
    getCustomerStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const openCreateDialog = () => {
    setEditingCustomer(null);
    setForm(emptyForm);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (customer: Customer) => {
    setEditingCustomer(customer);
    setForm({
      firstName: customer.firstName,
      lastName: customer.lastName ?? '',
      email: customer.email ?? '',
      phone: customer.phone ?? '',
      address: customer.address ?? '',
      notes: customer.notes ?? '',
      gender: customer.gender ?? '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim()) return setFormError('First name is required.');

    const payload: CustomerInput = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim() || undefined,
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      address: form.address.trim() || undefined,
      notes: form.notes.trim() || undefined,
      gender: (form.gender || undefined) as CustomerInput['gender'],
    };

    setSaving(true);
    setFormError(null);
    const result = editingCustomer
      ? await updateCustomer(editingCustomer.id, payload)
      : await createCustomer(payload);
    setSaving(false);

    if (result.success) {
      toast({
        title: editingCustomer ? 'Customer updated' : 'Customer created',
        description: `${payload.firstName} ${payload.lastName ?? ''}`.trim(),
        variant: 'success',
      });
      setDialogOpen(false);
      if (!editingCustomer && activeFilter === 'inactive') setActiveFilter('active');
      else void load();
    } else {
      setFormError(result.error ?? 'Could not save this customer. Please try again.');
    }
  };

  const handleDelete = async (customer: Customer) => {
    if (!window.confirm(`Delete ${customer.firstName} ${customer.lastName ?? ''}? This cannot be undone.`)) return;
    setBusyId(customer.id);
    const result = await deleteCustomer(customer.id);
    setBusyId(null);
    if (result.success) {
      toast({ title: 'Customer deleted', description: customer.customerCode, variant: 'success' });
      void load();
    } else {
      toast({ title: 'Could not delete customer', description: result.error ?? 'Please try again.', variant: 'destructive' });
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
          <p className="text-muted-foreground">Manage customer records and loyalty memberships.</p>
        </div>
        {canCreate && (
          <Button onClick={openCreateDialog} className="shrink-0 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Add customer
          </Button>
        )}
      </div>

      {stats && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
          <div>
            <dt className="text-sm text-muted-foreground">Total customers</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{stats.totalCustomers}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Active</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{stats.activeCustomers}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">New this month</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{stats.newThisMonth}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">By membership</dt>
            <dd className="mt-1 text-sm font-medium leading-7 tabular-nums">
              {stats.byMembershipLevel.length > 0
                ? stats.byMembershipLevel.map((item) => `${item.level.charAt(0) + item.level.slice(1).toLowerCase()}: ${item.count}`).join(' · ')
                : '—'}
            </dd>
          </div>
        </dl>
      )}

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, email, phone, or code…"
                className="pl-10"
                aria-label="Search customers"
              />
            </div>
            <select
              value={membershipLevel}
              onChange={(e) => {
                setMembershipLevel(e.target.value);
                setPage(1);
              }}
              className="pos-input w-full lg:w-48"
              aria-label="Filter by membership"
            >
              <option value="all">All memberships</option>
              <option value="BRONZE">Bronze</option>
              <option value="SILVER">Silver</option>
              <option value="GOLD">Gold</option>
              <option value="PLATINUM">Platinum</option>
            </select>
            <select
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value as 'active' | 'inactive' | 'all');
                setPage(1);
              }}
              className="pos-input w-full lg:w-40"
              aria-label="Filter by status"
            >
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
              <option value="all">All statuses</option>
            </select>
          </div>

          <Separator className="my-4" />

          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading customers" />
            </div>
          ) : loadError ? (
            <div className="py-12 text-center" role="alert">
              <p className="text-sm text-destructive">{loadError}</p>
              <Button variant="outline" className="mt-4" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : customers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
                <Users className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="font-medium text-foreground">No customers found</p>
              <p className="mt-1 text-sm">Try a different search or filter{canCreate ? ', or add a new customer.' : '.'}</p>
              {canCreate && (
                <Button className="mt-4" onClick={openCreateDialog}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  Add customer
                </Button>
              )}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Customer</TableHead>
                    <TableHead className="hidden lg:table-cell">Contact</TableHead>
                    <TableHead>Membership</TableHead>
                    <TableHead className="text-right">Points</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Total spent</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Last purchase</TableHead>
                    {(canUpdate || canDelete) && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((customer) => {
                    const fullName = `${customer.firstName} ${customer.lastName ?? ''}`.trim();
                    return (
                      <TableRow key={customer.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                              <AvatarFallback className="text-xs font-semibold">{initials(customer.firstName, customer.lastName)}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{fullName}</p>
                              <p className="text-xs text-muted-foreground tabular-nums">{customer.customerCode}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <p className="text-sm">{customer.phone ?? '—'}</p>
                          <p className="text-xs text-muted-foreground">{customer.email ?? ''}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant={membershipVariant(customer.membershipLevel)}>{customer.membershipLevel}</Badge>
                          {!customer.isActive && <Badge variant="secondary" className="ml-2">Inactive</Badge>}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{customer.loyaltyPoints.toLocaleString('en-US')}</TableCell>
                        <TableCell className="hidden text-right tabular-nums md:table-cell">
                          {formatCurrency(customer.totalSpent)}
                          <span className="block text-xs text-muted-foreground">{customer._count?.transactions ?? 0} transactions</span>
                        </TableCell>
                        <TableCell className="hidden text-right text-muted-foreground lg:table-cell">
                          {customer.lastPurchaseAt ? formatDate(customer.lastPurchaseAt, { dateStyle: 'medium' }) : '—'}
                        </TableCell>
                        {(canUpdate || canDelete) && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              {canUpdate && (
                                <Button variant="ghost" size="icon" onClick={() => openEditDialog(customer)} aria-label={`Edit ${fullName}`} title="Edit customer">
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => void handleDelete(customer)}
                                  disabled={busyId === customer.id}
                                  aria-label={`Delete ${fullName}`}
                                  title="Delete customer"
                                >
                                  {busyId === customer.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <Separator className="mt-4" />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground tabular-nums">
                  Showing {showingFrom}–{showingTo} of {total} customers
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCustomer ? 'Edit customer' : 'Add customer'}</DialogTitle>
            <DialogDescription>
              {editingCustomer ? 'Update the customer’s contact details.' : 'Create a new customer record. A customer code is generated automatically.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="customer-first-name" className="pos-label">First name *</label>
                <Input id="customer-first-name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required disabled={saving} className="mt-1" />
              </div>
              <div>
                <label htmlFor="customer-last-name" className="pos-label">Last name</label>
                <Input id="customer-last-name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} disabled={saving} className="mt-1" />
              </div>
              <div>
                <label htmlFor="customer-phone" className="pos-label">Phone</label>
                <Input id="customer-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="08xx-xxxx-xxxx" disabled={saving} className="mt-1" />
              </div>
              <div>
                <label htmlFor="customer-email" className="pos-label">Email</label>
                <Input id="customer-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={saving} className="mt-1" />
              </div>
              <div>
                <label htmlFor="customer-gender" className="pos-label">Gender</label>
                <select id="customer-gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} disabled={saving} className="pos-input mt-1 w-full">
                  <option value="">Not specified</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="customer-address" className="pos-label">Address</label>
                <Input id="customer-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} disabled={saving} className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="customer-notes" className="pos-label">Notes</label>
                <textarea id="customer-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} disabled={saving} rows={3} className="pos-input mt-1 min-h-[72px] w-full resize-y" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Saving…
                  </>
                ) : editingCustomer ? (
                  'Save changes'
                ) : (
                  'Add customer'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
