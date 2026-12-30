'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { formatDate } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { ChevronLeft, ChevronRight, Loader2, Plus, Search, Trash2, Pencil } from 'lucide-react';
import { getEmployees, createEmployee, updateEmployee, getRoles } from '@/actions/employees';
import { useToast } from '@/hooks/useToast';
import type { EmployeeInput } from '@/types';

type Employee = Awaited<ReturnType<typeof getEmployees>>['employees'][number];
type Role = Awaited<ReturnType<typeof getRoles>>[number];

const PAGE_LIMIT = 20;

export default function EmployeesPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const permissions = (session?.user?.permissions as string[] | undefined) ?? [];
  const canCreate = permissions.includes('EMPLOYEE_CREATE');
  const canUpdate = permissions.includes('EMPLOYEE_UPDATE');

  const [employees, setEmployees] = React.useState<Employee[]>([]);
  const [roles, setRoles] = React.useState<Role[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [total, setTotal] = React.useState(0);
  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<Employee | null>(null);
  const [form, setForm] = React.useState<EmployeeInput>({
    firstName: '',
    lastName: '',
    phone: '',
    roleId: '',
    branchId: '',
    employeeCode: '',
    pin: '',
  });
  const [saving, setSaving] = React.useState(false);

  // Debounce search
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Load roles
  React.useEffect(() => {
    (async () => {
      try {
        const data = await getRoles();
        setRoles(data);
      } catch {
        toast({ title: 'Failed to load roles', variant: 'destructive' });
      }
    })();
  }, [toast]);

  // Load employees
  React.useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const result = await getEmployees({
          page,
          limit: PAGE_LIMIT,
          query: debouncedQuery || undefined,
        });
        setEmployees(result.employees);
        setTotal(result.total);
      } catch {
        toast({ title: 'Failed to load employees', variant: 'destructive' });
      } finally {
        setLoading(false);
      }
    })();
  }, [page, debouncedQuery, toast]);

  const totalPages = Math.ceil(total / PAGE_LIMIT);

  const handleOpenDialog = (employee?: Employee) => {
    if (employee) {
      setEditingEmployee(employee);
      setForm({
        firstName: employee.firstName,
        lastName: employee.lastName || '',
        phone: employee.phone || '',
        roleId: employee.role?.id || '',
        branchId: employee.branchId || '',
        employeeCode: employee.employeeCode,
        pin: '',
      });
    } else {
      setEditingEmployee(null);
      setForm({
        firstName: '',
        lastName: '',
        phone: '',
        roleId: '',
        branchId: '',
        employeeCode: '',
        pin: '',
      });
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.firstName.trim() || !form.roleId || !form.branchId) {
      toast({ title: 'Please fill all required fields', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      if (editingEmployee) {
        await updateEmployee(editingEmployee.id, form);
        toast({ title: 'Employee updated', variant: 'success' });
      } else {
        await createEmployee(form as EmployeeInput);
        toast({ title: 'Employee created', variant: 'success' });
      }
      setDialogOpen(false);
      setPage(1);
      const result = await getEmployees({ page: 1, limit: PAGE_LIMIT, query: debouncedQuery || undefined });
      setEmployees(result.employees);
      setTotal(result.total);
    } catch (error) {
      toast({
        title: 'Failed to save employee',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!canCreate && !canUpdate) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="max-w-md text-center">
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>You don&apos;t have permission to manage employees</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Employees</h1>
          <p className="text-muted-foreground">Manage employee accounts and roles</p>
        </div>
        {canCreate && (
          <Button onClick={() => handleOpenDialog()}>
            <Plus className="h-4 w-4 mr-2" />
            Add Employee
          </Button>
        )}
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, or code..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="pl-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Employee Directory</CardTitle>
          <CardDescription>{total} total employees</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : employees.length === 0 ? (
            <p className="text-center py-12 text-muted-foreground">No employees found</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Login</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((emp) => (
                    <TableRow key={emp.id}>
                      <TableCell className="font-medium">
                        {emp.firstName} {emp.lastName || ''}
                      </TableCell>
                      <TableCell>{emp.user?.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{emp.role?.name || '-'}</Badge>
                      </TableCell>
                      <TableCell>{emp.phone || '-'}</TableCell>
                      <TableCell>
                        <Badge variant={emp.isActive ? 'default' : 'secondary'}>
                          {emp.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell>{emp.user?.lastLoginAt ? formatDate(emp.user.lastLoginAt) : 'Never'}</TableCell>
                      <TableCell className="text-right">
                        {canUpdate && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenDialog(emp)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6">
                  <p className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEmployee ? 'Edit Employee' : 'Add Employee'}</DialogTitle>
            <DialogDescription>
              {editingEmployee ? 'Update employee details' : 'Create a new employee account'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">First Name *</label>
                <Input
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  placeholder="John"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Last Name</label>
                <Input
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  placeholder="Doe"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium">Phone</label>
              <Input
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+62 812 1234 5678"
              />
            </div>

            <div>
              <label className="text-sm font-medium">Role *</label>
              <select
                value={form.roleId}
                onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              >
                <option value="">Select role...</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            {!editingEmployee && (
              <div>
                <label className="text-sm font-medium">PIN Code (6 digits)</label>
                <Input
                  value={form.pin || ''}
                  onChange={(e) => setForm({ ...form, pin: e.target.value.slice(0, 6) })}
                  placeholder="123456"
                  maxLength={6}
                  type="password"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editingEmployee ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
