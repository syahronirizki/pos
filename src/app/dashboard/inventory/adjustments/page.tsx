'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function InventoryAdjustmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Stock Adjustments</h1>
        <p className="text-muted-foreground">Record manual stock adjustments and corrections.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Adjustments</CardTitle>
          <CardDescription>View and manage all stock adjustment records.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Adjustments table will go here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
