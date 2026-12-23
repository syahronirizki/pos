'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function OpnamePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Physical Inventory (Opname)</h1>
        <p className="text-muted-foreground">Conduct and reconcile physical inventory counts.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Opname Records</CardTitle>
          <CardDescription>View and manage physical inventory counts.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Opname table will go here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
