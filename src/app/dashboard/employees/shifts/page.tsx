'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function ShiftsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Work Shifts</h1>
        <p className="text-muted-foreground">Create and manage employee work shifts.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Shifts</CardTitle>
          <CardDescription>View and manage all work shifts.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Shifts table will go here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
