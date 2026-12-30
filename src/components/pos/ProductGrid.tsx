'use client';

import * as React from 'react';
import Image from 'next/image';
import { usePosCart } from '@/hooks/usePosCart';
import { formatCurrency } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Package, Search, Filter, Loader2 } from 'lucide-react';
import { getPosProducts } from '@/actions/products';

interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  sellingPrice: number;
  costPrice: number;
  image: string | null;
  category: { id: string; name: string } | null;
  variants: any[];
  inventories: any[];
  trackInventory: boolean;
  allowNegativeStock: boolean;
  lowStockThreshold: number;
}

export function ProductGrid({ branchId, refreshKey = 0 }: { branchId: string; refreshKey?: number }) {
  const { addItem } = usePosCart();
  const [products, setProducts] = React.useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Reload on branch change and after each sale (refreshKey) so stock stays current.
  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getPosProducts(branchId)
      .then((data) => {
        if (!cancelled) {
          setProducts(data);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load products');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId, refreshKey]);

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (product.barcode && product.barcode.includes(searchQuery));
    const matchesCategory = selectedCategory === 'all' || product.category?.id === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const categoryNames = new Map(products.flatMap((p) => (p.category ? [[p.category.id, p.category.name] as const] : [])));
  const categories = ['all', ...categoryNames.keys()];

  const getAvailableStock = (product: Product) => {
    return product.inventories.reduce((sum, inv) => sum + Number(inv.quantity) - Number(inv.reservedQty), 0);
  };

  const isLowStock = (product: Product) => {
    const stock = getAvailableStock(product);
    return product.trackInventory && stock <= product.lowStockThreshold && stock > 0;
  };

  const isOutOfStock = (product: Product) => {
    const stock = getAvailableStock(product);
    return product.trackInventory && !product.allowNegativeStock && stock <= 0;
  };

  const handleAddToCart = (product: Product) => {
    if (isOutOfStock(product)) return;
    addItem({
      productId: product.id,
      variantId: null,
      productName: product.name,
      sku: product.sku,
      barcode: product.barcode || undefined,
      quantity: 1,
      unitPrice: product.sellingPrice,
      costPrice: product.costPrice,
      taxRate: 11, // Default PPN
      discountValue: 0,
      availableStock: getAvailableStock(product),
    });
  };

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Search & Filter */}
      <div className="p-2 border-b border-border sticky top-0 bg-background z-10">
        <div className="flex gap-2 mb-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <Button variant="outline" size="icon" className="h-10">
            <Filter className="h-4 w-4" />
          </Button>
        </div>

        {/* Category Tabs */}
        <div className="pos-category-tabs" role="tablist">
          {categories.map((catId) => (
            <button
              key={catId}
              className="pos-category-tab"
              data-state={selectedCategory === catId ? 'active' : 'inactive'}
              role="tab"
              aria-selected={selectedCategory === catId}
              onClick={() => setSelectedCategory(catId)}
            >
              {catId === 'all' ? 'All' : categoryNames.get(catId)}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      <div className="p-2 pos-grid">
        {loading ? (
          <div className="col-span-full flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading products" />
          </div>
        ) : error ? (
          <div className="col-span-full py-12 text-center text-destructive" role="alert">{error}</div>
        ) : filteredProducts.length === 0 ? (
          <div className="col-span-full flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
            <Package className="h-12 w-12 mb-4 opacity-50" />
            <p className="text-lg font-medium">No products found</p>
            <p className="text-sm">Try adjusting your search or filter</p>
          </div>
        ) : (
          filteredProducts.map((product) => {
            const stock = getAvailableStock(product);
            const outOfStock = isOutOfStock(product);
            const lowStock = isLowStock(product);

            return (
              <button
                key={product.id}
                onClick={() => handleAddToCart(product)}
                disabled={outOfStock}
                className={cn(
                  'pos-product-card',
                  outOfStock && 'opacity-50 cursor-not-allowed'
                )}
              >
                {/* Product Image */}
                <div className="pos-product-card-image relative">
                  {product.image ? (
                    <Image src={product.image} alt={product.name} fill sizes="(max-width: 768px) 50vw, 240px" className="rounded-lg object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-muted">
                      <Package className="h-10 w-10 text-muted-foreground/50" />
                    </div>
                  )}
                  {(outOfStock || lowStock) && (
                    <Badge
                      className={cn('absolute top-2 right-2', outOfStock ? 'pos-badge-destructive' : 'pos-badge-warning')}
                    >
                      {outOfStock ? 'Out of Stock' : 'Low Stock'}
                    </Badge>
                  )}
                </div>

                {/* Product Info */}
                <div className="w-full text-center">
                  <p className="font-medium text-sm truncate">{product.name}</p>
                  <p className="text-xs text-muted-foreground">{product.sku}</p>
                  <p className="text-lg font-bold text-primary mt-1">
                    {formatCurrency(product.sellingPrice)}
                  </p>
                  {product.trackInventory && (
                    <p className={cn('text-xs', lowStock ? 'text-yellow-600' : 'text-muted-foreground')}>
                      Stock: {stock}
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}