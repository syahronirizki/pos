'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function PurchaseOrdersPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Purchase Orders</h1>
        <p className="text-muted-foreground">Create and track purchase orders from suppliers.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Purchase Orders</CardTitle>
          <CardDescription>View and manage all purchase orders.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Purchase orders table will go here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
