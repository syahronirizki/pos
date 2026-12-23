'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function InventoryPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory Management</h1>
          <p className="text-muted-foreground">Manage all products, stock levels, and low-stock alerts.</p>
        </div>
        <button className="bg-primary text-primary-foreground rounded-md px-4 py-2 transition-transform duration-150 active:scale-[0.98]">
          Add Product
        </button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Product Catalog</CardTitle>
          <CardDescription>A list of all inventoried items and current stock levels.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Inventory listing component will go here (e.g., searchable/filterable table).</p>
        </CardContent>
      </Card>
    </div>
  );
}
