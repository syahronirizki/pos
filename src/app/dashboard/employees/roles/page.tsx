'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function RolesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Roles & Permissions</h1>
        <p className="text-muted-foreground">Manage employee roles and their permissions.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Roles</CardTitle>
          <CardDescription>View and manage all employee roles.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-16 text-center text-sm text-muted-foreground">Roles table will go here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
