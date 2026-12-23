'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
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
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { archiveProduct, createProduct, getCategories, getProducts, updateProduct } from '@/actions/products';
import type { ProductInput, ProductWithRelations } from '@/types';
import { useToast } from '@/hooks/useToast';

type ProductStatus = 'ACTIVE' | 'ARCHIVED' | 'DISCONTINUED';
type Category = Awaited<ReturnType<typeof getCategories>>[number];

const PAGE_LIMIT = 20;

const emptyForm = {
  name: '',
  sku: '',
  barcode: '',
  categoryId: '',
  description: '',
  costPrice: '',
  sellingPrice: '',
  compareAtPrice: '',
  lowStockThreshold: '10',
  trackInventory: true,
  allowNegativeStock: false,
};

function productStock(product: ProductWithRelations) {
  return product.inventories
    .filter((inv) => inv.variantId === null)
    .reduce((sum, inv) => sum + Number(inv.quantity) - Number(inv.reservedQty), 0);
}

function flattenCategories(categories: Category[]) {
  return categories.flatMap((category) => [category, ...(category.children ?? [])]);
}

export default function ProductsPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const permissions = (session?.user?.permissions as string[] | undefined) ?? [];
  const canCreate = permissions.includes('PRODUCT_CREATE');
  const canUpdate = permissions.includes('PRODUCT_UPDATE');
  const canArchive = permissions.includes('PRODUCT_ARCHIVE');

  const [products, setProducts] = React.useState<ProductWithRelations[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('all');
  const [status, setStatus] = React.useState<ProductStatus>('ACTIVE');
  const [lowStockOnly, setLowStockOnly] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<ProductWithRelations | null>(null);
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
      const result = await getProducts({
        query: debouncedQuery || undefined,
        categoryId: categoryId === 'all' ? undefined : categoryId,
        status,
        lowStock: lowStockOnly || undefined,
        page,
        limit: PAGE_LIMIT,
        sortBy: 'name',
        sortOrder: 'asc',
      });
      setProducts(result.products);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.totalPages));
    } catch {
      setLoadError('Could not load products. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, categoryId, status, lowStockOnly, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const openCreateDialog = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (product: ProductWithRelations) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode ?? '',
      categoryId: product.categoryId ?? '',
      description: product.description ?? '',
      costPrice: String(Number(product.costPrice)),
      sellingPrice: String(Number(product.sellingPrice)),
      compareAtPrice: product.compareAtPrice ? String(Number(product.compareAtPrice)) : '',
      lowStockThreshold: String(product.lowStockThreshold),
      trackInventory: product.trackInventory,
      allowNegativeStock: product.allowNegativeStock,
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const costPrice = Number(form.costPrice);
    const sellingPrice = Number(form.sellingPrice);
    if (!form.name.trim()) return setFormError('Product name is required.');
    if (!Number.isFinite(costPrice) || costPrice < 0) return setFormError('Enter a valid cost price.');
    if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) return setFormError('Enter a valid selling price.');

    const payload: ProductInput = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      categoryId: form.categoryId || undefined,
      sku: form.sku.trim() || undefined,
      barcode: form.barcode.trim() || undefined,
      costPrice,
      sellingPrice,
      compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : undefined,
      lowStockThreshold: Number(form.lowStockThreshold) || 0,
      trackInventory: form.trackInventory,
      allowNegativeStock: form.allowNegativeStock,
    };

    setSaving(true);
    setFormError(null);
    const result = editingProduct
      ? await updateProduct(editingProduct.id, payload)
      : await createProduct(payload);
    setSaving(false);

    if (result.success) {
      toast({
        title: editingProduct ? 'Product updated' : 'Product created',
        description: payload.name,
        variant: 'success',
      });
      setDialogOpen(false);
      if (!editingProduct && status !== 'ACTIVE') setStatus('ACTIVE');
      else void load();
    } else {
      setFormError(result.error ?? 'Could not save this product. Please try again.');
    }
  };

  const handleArchive = async (product: ProductWithRelations) => {
    if (!window.confirm(`Archive ${product.name}? It will no longer appear in the POS.`)) return;
    setBusyId(product.id);
    const result = await archiveProduct(product.id);
    setBusyId(null);
    if (result.success) {
      toast({ title: 'Product archived', description: product.name, variant: 'success' });
      void load();
    } else {
      toast({ title: 'Could not archive product', description: result.error ?? 'Please try again.', variant: 'destructive' });
    }
  };

  const handleRestore = async (product: ProductWithRelations) => {
    setBusyId(product.id);
    const result = await updateProduct(product.id, { status: 'ACTIVE' });
    setBusyId(null);
    if (result.success) {
      toast({ title: 'Product restored', description: product.name, variant: 'success' });
      void load();
    } else {
      toast({ title: 'Could not restore product', description: result.error ?? 'Please try again.', variant: 'destructive' });
    }
  };

  const flatCategories = flattenCategories(categories);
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
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="text-muted-foreground">Manage your catalog, pricing, and stock levels.</p>
        </div>
        {canCreate && (
          <Button onClick={openCreateDialog} className="shrink-0 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Add product
          </Button>
        )}
      </div>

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
                placeholder="Search by name, SKU, or barcode…"
                className="pl-10"
                aria-label="Search products"
              />
            </div>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="pos-input w-full lg:w-52"
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {flatCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as ProductStatus);
                setPage(1);
              }}
              className="pos-input w-full lg:w-44"
              aria-label="Filter by status"
            >
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
              <option value="DISCONTINUED">Discontinued</option>
            </select>
            <Button
              type="button"
              variant={lowStockOnly ? 'secondary' : 'outline'}
              aria-pressed={lowStockOnly}
              onClick={() => {
                setLowStockOnly((v) => !v);
                setPage(1);
              }}
              className="shrink-0 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
            >
              Low stock only
            </Button>
          </div>

          <Separator className="my-4" />

          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading products" />
            </div>
          ) : loadError ? (
            <div className="py-12 text-center" role="alert">
              <p className="text-sm text-destructive">{loadError}</p>
              <Button variant="outline" className="mt-4" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
                <Package className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="font-medium text-foreground">No products found</p>
              <p className="mt-1 text-sm">Try a different search or filter{canCreate ? ', or add a new product.' : '.'}</p>
              {canCreate && (
                <Button className="mt-4" onClick={openCreateDialog}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  Add product
                </Button>
              )}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Product</TableHead>
                    <TableHead className="hidden md:table-cell">Category</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Cost</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead>Status</TableHead>
                    {(canUpdate || canArchive) && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => {
                    const stock = productStock(product);
                    const isLowStock = product.trackInventory && stock <= product.lowStockThreshold;
                    return (
                      <TableRow key={product.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                              <Package className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{product.name}</p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {product.sku}
                                {product.barcode ? ` · ${product.barcode}` : ''}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground md:table-cell">{product.category?.name ?? '—'}</TableCell>
                        <TableCell className="hidden text-right text-muted-foreground tabular-nums lg:table-cell">
                          {formatCurrency(product.costPrice)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatCurrency(product.sellingPrice)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          <span className={isLowStock ? 'font-semibold text-amber-700 dark:text-amber-300' : undefined}>
                            {product.trackInventory ? stock : '—'}
                          </span>
                          {product.variants.length > 0 && (
                            <span className="block text-xs text-muted-foreground">+{product.variants.length} variant{product.variants.length === 1 ? '' : 's'}</span>
                          )}
                          {isLowStock && (
                            <Badge variant="warning" className="ml-2">Low stock</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={product.status === 'ACTIVE' ? 'success' : product.status === 'ARCHIVED' ? 'secondary' : 'warning'}>
                            {product.status}
                          </Badge>
                        </TableCell>
                        {(canUpdate || canArchive) && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              {canUpdate && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEditDialog(product)}
                                  aria-label={`Edit ${product.name}`}
                                  title="Edit product"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                              {canArchive && product.status === 'ACTIVE' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => void handleArchive(product)}
                                  disabled={busyId === product.id}
                                  aria-label={`Archive ${product.name}`}
                                  title="Archive product"
                                >
                                  {busyId === product.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Archive className="h-4 w-4" aria-hidden="true" />
                                  )}
                                </Button>
                              )}
                              {canUpdate && product.status !== 'ACTIVE' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => void handleRestore(product)}
                                  disabled={busyId === product.id}
                                  aria-label={`Restore ${product.name}`}
                                  title="Restore product"
                                >
                                  {busyId === product.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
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
                  Showing {showingFrom}–{showingTo} of {total} products
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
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
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProduct ? 'Edit product' : 'Add product'}</DialogTitle>
            <DialogDescription>
              {editingProduct ? 'Update the product details, pricing, and stock settings.' : 'Create a new product for the catalog. SKU is generated automatically if left empty.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="product-name" className="pos-label">Name *</label>
                <Input
                  id="product-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Coffee Beans 500g"
                  required
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="product-sku" className="pos-label">SKU</label>
                <Input
                  id="product-sku"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="Auto-generated if empty"
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="product-barcode" className="pos-label">Barcode</label>
                <Input
                  id="product-barcode"
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  placeholder="1234567890123"
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="product-category" className="pos-label">Category</label>
                <select
                  id="product-category"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  disabled={saving}
                  className="pos-input mt-1 w-full"
                >
                  <option value="">No category</option>
                  {flatCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="product-cost" className="pos-label">Cost price (IDR) *</label>
                <Input
                  id="product-cost"
                  type="number"
                  min={0}
                  step={1}
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                  required
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="product-price" className="pos-label">Selling price (IDR) *</label>
                <Input
                  id="product-price"
                  type="number"
                  min={0}
                  step={1}
                  value={form.sellingPrice}
                  onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                  required
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="product-compare" className="pos-label">Compare-at price (IDR)</label>
                <Input
                  id="product-compare"
                  type="number"
                  min={0}
                  step={1}
                  value={form.compareAtPrice}
                  onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })}
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="product-threshold" className="pos-label">Low-stock threshold</label>
                <Input
                  id="product-threshold"
                  type="number"
                  min={0}
                  step={1}
                  value={form.lowStockThreshold}
                  onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                  disabled={saving}
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="product-description" className="pos-label">Description</label>
                <textarea
                  id="product-description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  disabled={saving}
                  rows={3}
                  className="pos-input mt-1 min-h-[72px] w-full resize-y"
                />
              </div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.trackInventory}
                  onChange={(e) => setForm({ ...form, trackInventory: e.target.checked })}
                  disabled={saving}
                  className="h-4 w-4 accent-primary"
                />
                Track inventory
              </label>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.allowNegativeStock}
                  onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })}
                  disabled={saving}
                  className="h-4 w-4 accent-primary"
                />
                Allow negative stock
              </label>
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
                ) : editingProduct ? (
                  'Save changes'
                ) : (
                  'Add product'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
