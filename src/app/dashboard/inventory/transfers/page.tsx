'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function InventoryTransfersPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Stock Transfers</h1>
        <p className="text-muted-foreground">Manage transfers between branches or storage locations.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Transfers</CardTitle>
          <CardDescription>View and manage all stock transfer records.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Transfers table will go here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
