'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn, formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  DollarSign,
  ShoppingCart,
  TrendingUp,
  TrendingDown,
  Package,
  CreditCard,
  AlertTriangle,
  Clock,
  User,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Banknote,
  CircleDollarSign,
  Download,
  Layers,
  QrCode,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

type KpiItem = {
  title: string;
  numericValue: number;
  prefix: string;
  change: string;
  changeType: 'positive' | 'negative';
  trendWidth: number;
  icon: LucideIcon;
  gradient: string;
  iconTile: string;
  bar: string;
  glow: string;
};

const mockKPIs: KpiItem[] = [
  {
    title: 'Total Revenue',
    numericValue: 12450000,
    prefix: 'Rp ',
    change: '+12.5%',
    changeType: 'positive',
    trendWidth: 78,
    icon: DollarSign,
    gradient: 'from-emerald-500 to-emerald-600',
    iconTile: 'bg-emerald-600 shadow-emerald-600/25',
    bar: 'bg-emerald-500',
    glow: 'rgba(16, 185, 129, 0.16)',
  },
  {
    title: 'Transactions',
    numericValue: 342,
    prefix: '',
    change: '+8.2%',
    changeType: 'positive',
    trendWidth: 64,
    icon: ShoppingCart,
    gradient: 'from-blue-500 to-blue-600',
    iconTile: 'bg-blue-600 shadow-blue-600/25',
    bar: 'bg-blue-500',
    glow: 'rgba(37, 99, 235, 0.15)',
  },
  {
    title: 'Avg Transaction',
    numericValue: 36400,
    prefix: 'Rp ',
    change: '-2.1%',
    changeType: 'negative',
    trendWidth: 38,
    icon: TrendingDown,
    gradient: 'from-orange-500 to-amber-500',
    iconTile: 'bg-orange-600 shadow-orange-600/25',
    bar: 'bg-orange-500',
    glow: 'rgba(234, 88, 12, 0.14)',
  },
  {
    title: 'Items Sold',
    numericValue: 1234,
    prefix: '',
    change: '+15.3%',
    changeType: 'positive',
    trendWidth: 86,
    icon: Package,
    gradient: 'from-slate-500 to-slate-700',
    iconTile: 'bg-slate-700 shadow-slate-700/25',
    bar: 'bg-slate-500',
    glow: 'rgba(100, 116, 139, 0.16)',
  },
];

function AnimatedNumber({
  value,
  prefix,
  delay,
  replayKey,
}: {
  value: number;
  prefix: string;
  delay: number;
  replayKey: number | string;
}) {
  const [displayValue, setDisplayValue] = React.useState(0);

  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayValue(value);
      return undefined;
    }

    let frame = 0;
    const duration = 1100;
    const start = performance.now() + delay;

    const tick = (now: number) => {
      const progress = Math.min(Math.max((now - start) / duration, 0), 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, delay, replayKey]);

  return (
    <>
      {prefix}
      {displayValue.toLocaleString('en-US')}
    </>
  );
}

type Ripple = { id: number; x: number; y: number };

function KpiCard({ kpi, index, resetKey }: { kpi: KpiItem; index: number; resetKey: string }) {
  const [replayKey, setReplayKey] = React.useState(0);
  const [entered, setEntered] = React.useState(false);
  const [ripples, setRipples] = React.useState<Ripple[]>([]);
  const Icon = kpi.icon;
  const positive = kpi.changeType === 'positive';

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleMouseMove = (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ripple = {
      id: Date.now() + Math.random(),
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
    setRipples((current) => [...current, ripple]);
    setReplayKey((current) => current + 1);
    window.setTimeout(() => {
      setRipples((current) => current.filter((item) => item.id !== ripple.id));
    }, 700);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      aria-label={`${kpi.title}: ${kpi.prefix}${kpi.numericValue.toLocaleString('en-US')}, ${kpi.change} versus last period. Activate to replay animation.`}
      className="group relative block w-full overflow-hidden rounded-2xl border border-border bg-card text-left text-card-foreground shadow-pos-card transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in slide-in-from-bottom-2 [animation-fill-mode:both] hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-pos-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:animate-none motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      style={{ animationDelay: `${index * 90}ms` }}
    >
      {/* Cursor spotlight + branded top accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 motion-reduce:transition-none"
        style={{
          background: `radial-gradient(440px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${kpi.glow}, transparent 65%)`,
        }}
      />
      <span aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1 bg-gradient-to-r', kpi.gradient)} />

      {/* Shine sweep on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-1/2 top-0 h-full w-1/3 -skew-x-12 bg-white/10 opacity-0 transition-all duration-700 ease-out group-hover:translate-x-[420%] group-hover:opacity-100 motion-reduce:hidden"
      />

      <span className="relative block p-5 sm:p-6">
        <span className="flex items-start justify-between gap-4">
          <span className="block pt-1 text-sm font-medium text-muted-foreground">{kpi.title}</span>
          <span
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg ring-1 ring-white/25 transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:rotate-0 motion-reduce:group-hover:scale-100',
              kpi.iconTile
            )}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        </span>

        <span className="mt-4 block text-[1.7rem] font-extrabold leading-none tracking-tight transition-transform duration-300 ease-out group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 sm:text-3xl">
          <AnimatedNumber value={kpi.numericValue} prefix={kpi.prefix} delay={index * 110} replayKey={`${resetKey}-${replayKey}`} />
        </span>

        <span className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none',
              positive
                ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300'
                : 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300'
            )}
          >
            {positive ? (
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:translate-y-0.5" aria-hidden="true" />
            )}
            {kpi.change}
          </span>
          <span className="text-sm text-muted-foreground">vs last period</span>
        </span>

        <span className="mt-5 block h-1.5 overflow-hidden rounded-full bg-muted">
          <span
            className={cn(
              'block h-full origin-left rounded-full transition-transform duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:brightness-150 motion-reduce:transition-none',
              kpi.bar,
              entered ? 'scale-x-100' : 'scale-x-0'
            )}
            style={{ width: `${kpi.trendWidth}%`, transitionDelay: `${150 + index * 120}ms` }}
          />
        </span>
      </span>

      {/* Click ripples */}
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          aria-hidden="true"
          className={cn('pointer-events-none absolute h-16 w-16 rounded-full animate-kpi-ripple', positive ? 'bg-emerald-500/25' : 'bg-rose-500/25')}
          style={{ left: ripple.x, top: ripple.y }}
        />
      ))}
    </button>
  );
}

const mockRecentTransactions = [
  { id: '1', number: 'TXN-20241218-001', time: '10:30 AM', amount: 85000, method: 'CASH', customer: 'John Doe', status: 'COMPLETED' },
  { id: '2', number: 'TXN-20241218-002', time: '10:45 AM', amount: 45000, method: 'QRIS', customer: 'Walk-in', status: 'COMPLETED' },
  { id: '3', number: 'TXN-20241218-003', time: '11:00 AM', amount: 120000, method: 'DEBIT_CARD', customer: 'Jane Smith', status: 'COMPLETED' },
  { id: '4', number: 'TXN-20241218-004', time: '11:15 AM', amount: 25000, method: 'CASH', customer: 'Walk-in', status: 'REFUNDED' },
  { id: '5', number: 'TXN-20241218-005', time: '11:30 AM', amount: 67000, method: 'E_WALLET', customer: 'Bob Wilson', status: 'COMPLETED' },
];

const mockTopProducts = [
  { name: 'Coffee Beans 500g', qty: 45, revenue: 3825000 },
  { name: 'Green Tea 250ml', qty: 120, revenue: 1440000 },
  { name: 'Chicken Sandwich', qty: 30, revenue: 1050000 },
  { name: 'Chocolate Bar', qty: 80, revenue: 1440000 },
  { name: 'Beef Burger', qty: 15, revenue: 675000 },
];

const mockPaymentBreakdown = [
  { method: 'CASH', amount: 5200000, count: 180, color: 'bg-green-500' },
  { method: 'QRIS', amount: 3800000, count: 95, color: 'bg-blue-500' },
  { method: 'DEBIT_CARD', amount: 2100000, count: 42, color: 'bg-purple-500' },
  { method: 'CREDIT_CARD', amount: 950000, count: 15, color: 'bg-orange-500' },
  { method: 'E_WALLET', amount: 400000, count: 10, color: 'bg-pink-500' },
];

const mockLowStockAlerts = [
  { name: 'Beef Burger Patty', sku: 'BUR-PAT', current: 3, threshold: 10, category: 'Food' },
  { name: 'Chicken Breast', sku: 'CHK-BRS', current: 5, threshold: 15, category: 'Food' },
  { name: 'Paper Cups 12oz', sku: 'CUP-12', current: 8, threshold: 20, category: 'Supplies' },
];

const mockEmployeePerformance = [
  { name: 'John Doe', code: 'EMP-001', transactions: 45, sales: 1850000, avg: 41111, hours: 8 },
  { name: 'Jane Smith', code: 'EMP-002', transactions: 38, sales: 1420000, avg: 37368, hours: 7.5 },
  { name: 'Bob Wilson', code: 'EMP-003', transactions: 32, sales: 1100000, avg: 34375, hours: 8 },
];

const salesSeries = [
  { label: 'Mon', value: 12 },
  { label: 'Tue', value: 19 },
  { label: 'Wed', value: 15 },
  { label: 'Thu', value: 25 },
  { label: 'Fri', value: 22 },
  { label: 'Sat', value: 30 },
  { label: 'Sun', value: 28 },
  { label: 'Mon', value: 35 },
  { label: 'Tue', value: 32 },
  { label: 'Wed', value: 40 },
  { label: 'Thu', value: 38 },
  { label: 'Fri', value: 45 },
];

const paymentMethodLabels: Record<string, string> = {
  CASH: 'Cash',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Debit card',
  CREDIT_CARD: 'Credit card',
  E_WALLET: 'E-wallet',
};

const paymentMethodIcons: Record<string, LucideIcon> = {
  CASH: Banknote,
  QRIS: QrCode,
  DEBIT_CARD: CreditCard,
  CREDIT_CARD: CreditCard,
  E_WALLET: Wallet,
};

function getInitials(name: string) {
  if (name === 'Walk-in') return '';
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function PanelMotion({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

function SalesTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-md">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{payload[0].value}</p>
    </div>
  );
}

export default function DashboardPage() {
  const [activeTab, setActiveTab] = React.useState('overview');
  const [dateRange, setDateRange] = React.useState('today');

  const recentTransactionsTotal = mockRecentTransactions.reduce((sum, txn) => sum + txn.amount, 0);
  const refundedTransactions = mockRecentTransactions.filter((txn) => txn.status === 'REFUNDED').length;
  const topProductsByRevenue = [...mockTopProducts].sort((a, b) => b.revenue - a.revenue);
  const maxProductRevenue = Math.max(...mockTopProducts.map((product) => product.revenue));
  const totalPaymentsAmount = mockPaymentBreakdown.reduce((sum, payment) => sum + payment.amount, 0);
  const totalPaymentsCount = mockPaymentBreakdown.reduce((sum, payment) => sum + payment.count, 0);
  const employeeSalesTotal = mockEmployeePerformance.reduce((sum, employee) => sum + employee.sales, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Overview of your business performance</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="pos-input w-auto"
          >
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="year">This Year</option>
          </select>
          <Button variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <section aria-label="Key performance indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {mockKPIs.map((kpi, index) => (
          <KpiCard key={kpi.title} kpi={kpi} index={index} resetKey={dateRange} />
        ))}
      </section>

      {/* Main Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="employees">Employees</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <PanelMotion>
            <div className="space-y-6">
              {/* Recent Transactions */}
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                  <div>
                    <CardTitle>Recent Transactions</CardTitle>
                    <CardDescription>Latest sales activity</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" className="group shrink-0">
                    View All
                    <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                  </Button>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[110px]">Time</TableHead>
                        <TableHead>Transaction</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Payment</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mockRecentTransactions.map((txn) => {
                        const MethodIcon = paymentMethodIcons[txn.method] ?? CreditCard;
                        return (
                          <TableRow key={txn.id}>
                            <TableCell className="tabular-nums text-muted-foreground">{txn.time}</TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs">{txn.number}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar className="h-8 w-8">
                                  <AvatarFallback className="text-[11px] font-semibold">
                                    {getInitials(txn.customer) || <User className="h-4 w-4" aria-hidden="true" />}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="whitespace-nowrap font-medium">{txn.customer}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center gap-2 whitespace-nowrap text-muted-foreground">
                                <MethodIcon className="h-4 w-4" aria-hidden="true" />
                                {paymentMethodLabels[txn.method] ?? txn.method}
                              </span>
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(txn.amount)}</TableCell>
                            <TableCell className="text-right">
                              <Badge variant={txn.status === 'COMPLETED' ? 'success' : txn.status === 'REFUNDED' ? 'destructive' : 'secondary'}>
                                <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                                {txn.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <Separator className="mt-4" />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
                    <span>{mockRecentTransactions.length} latest transactions</span>
                    <span>
                      {formatCurrency(recentTransactionsTotal)} listed · {refundedTransactions} refunded
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Top Products & Payment Breakdown */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader className="space-y-1">
                    <CardTitle>Top Selling Products</CardTitle>
                    <CardDescription>Revenue share for the listed products</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y">
                      {topProductsByRevenue.map((product, index) => (
                        <li key={product.name} className="group rounded-lg px-2 py-3 transition-colors duration-200 hover:bg-muted/40 motion-reduce:transition-none">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex min-w-0 items-start gap-3">
                              <span className="w-5 shrink-0 pt-0.5 text-sm font-medium tabular-nums text-muted-foreground">{index + 1}</span>
                              <div className="min-w-0">
                                <p className="truncate font-medium">{product.name}</p>
                                <p className="text-sm text-muted-foreground tabular-nums">{product.qty} sold</p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-semibold tabular-nums">{formatCurrency(product.revenue)}</p>
                              <p className="text-xs text-muted-foreground tabular-nums">{((product.revenue / 12450000) * 100).toFixed(1)}% of revenue</p>
                            </div>
                          </div>
                          <Progress
                            className="mt-3 h-1.5 bg-muted"
                            value={(product.revenue / maxProductRevenue) * 100}
                            indicatorClassName="bg-primary"
                            aria-label={`${product.name} revenue relative to top product`}
                          />
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="space-y-1">
                    <CardTitle>Payment Methods</CardTitle>
                    <CardDescription>Revenue and transaction count by tender type</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y">
                      {mockPaymentBreakdown.map((payment) => {
                        const MethodIcon = paymentMethodIcons[payment.method] ?? CreditCard;
                        const share = (payment.amount / totalPaymentsAmount) * 100;
                        return (
                          <li key={payment.method} className="group rounded-lg px-2 py-3 transition-colors duration-200 hover:bg-muted/40 motion-reduce:transition-none">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                  <MethodIcon className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                  <p className="flex items-center gap-2 font-medium">
                                    <span className={cn('h-2 w-2 shrink-0 rounded-full', payment.color)} aria-hidden="true" />
                                    {paymentMethodLabels[payment.method] ?? payment.method}
                                  </p>
                                  <p className="text-sm text-muted-foreground tabular-nums">{payment.count} transactions</p>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-semibold tabular-nums">{formatCurrency(payment.amount)}</p>
                                <p className="text-xs text-muted-foreground tabular-nums">{share.toFixed(1)}% of listed revenue</p>
                              </div>
                            </div>
                            <Progress
                              className="mt-3 h-1.5 bg-muted"
                              value={share}
                              indicatorClassName={payment.color}
                              aria-label={`${paymentMethodLabels[payment.method] ?? payment.method} revenue share`}
                            />
                          </li>
                        );
                      })}
                    </ul>
                    <Separator className="mt-4" />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
                      <span>Total listed</span>
                      <span>
                        {formatCurrency(totalPaymentsAmount)} · {totalPaymentsCount} transactions
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Low Stock Alerts */}
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      Low Stock Alerts
                    </CardTitle>
                    <CardDescription>Items below their reorder threshold</CardDescription>
                  </div>
                  <Badge variant="warning" className="shrink-0 tabular-nums">{mockLowStockAlerts.length} items</Badge>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y">
                    {mockLowStockAlerts.map((alert) => {
                      const stockRatio = Math.min((alert.current / alert.threshold) * 100, 100);
                      return (
                        <li key={alert.sku} className="flex items-start justify-between gap-4 rounded-lg px-2 py-4 transition-colors duration-200 hover:bg-muted/40 motion-reduce:transition-none">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium">{alert.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {alert.sku} · {alert.category}
                              </p>
                              <Progress
                                className="mt-2 h-1.5 max-w-sm bg-amber-500/15"
                                value={stockRatio}
                                indicatorClassName="bg-amber-500"
                                aria-label={`${alert.name} stock level relative to threshold`}
                              />
                              <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{alert.threshold - alert.current} below threshold</p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">{alert.current} in stock</p>
                            <p className="text-xs text-muted-foreground tabular-nums">Threshold: {alert.threshold}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            </div>
          </PanelMotion>
        </TabsContent>

        <TabsContent value="sales">
          <PanelMotion>
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <CardTitle>Sales Chart</CardTitle>
                  <CardDescription>Sales by day</CardDescription>
                </div>
                <Badge variant="secondary" className="shrink-0 tabular-nums">{salesSeries.length} periods</Badge>
              </CardHeader>
              <CardContent>
                <div className="h-80 w-full" role="img" aria-label="Bar chart of sales by day">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        tickMargin={12}
                      />
                      <YAxis
                        width={36}
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        domain={[0, 'dataMax + 5']}
                      />
                      <Tooltip content={<SalesTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.45 }} />
                      <Bar dataKey="value" name="Sales" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={44} animationDuration={700} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </PanelMotion>
        </TabsContent>

        <TabsContent value="inventory">
          <PanelMotion>
            <Card>
              <CardHeader className="space-y-1">
                <CardTitle>Inventory Overview</CardTitle>
                <CardDescription>Current stock position</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
                  <div>
                    <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Package className="h-4 w-4" aria-hidden="true" />
                      Total Products
                    </dt>
                    <dd className="mt-2 text-2xl font-bold tabular-nums">156</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Layers className="h-4 w-4" aria-hidden="true" />
                      Total Variants
                    </dt>
                    <dd className="mt-2 text-2xl font-bold tabular-nums">89</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CircleDollarSign className="h-4 w-4" aria-hidden="true" />
                      Inventory Value
                    </dt>
                    <dd className="mt-2 text-xl font-bold tabular-nums sm:text-2xl">{formatCurrency(45000000)}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      Low Stock Items
                    </dt>
                    <dd className="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{mockLowStockAlerts.length}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </PanelMotion>
        </TabsContent>

        <TabsContent value="employees">
          <PanelMotion>
            <Card>
              <CardHeader className="space-y-1">
                <CardTitle>Employee Performance</CardTitle>
                <CardDescription>Transactions and sales by employee</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Employee</TableHead>
                      <TableHead className="text-right">Transactions</TableHead>
                      <TableHead className="text-right">Sales</TableHead>
                      <TableHead className="text-right">Avg/Transaction</TableHead>
                      <TableHead className="text-right">Hours</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mockEmployeePerformance.map((emp) => (
                      <TableRow key={emp.code}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarFallback className="text-xs font-semibold">{getInitials(emp.name)}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium">{emp.name}</p>
                              <p className="text-xs text-muted-foreground">{emp.code}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{emp.transactions}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatCurrency(emp.sales)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(emp.avg)}</TableCell>
                        <TableCell className="text-right tabular-nums">{emp.hours}h</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Separator className="mt-4" />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
                  <span>{mockEmployeePerformance.length} employees</span>
                  <span>{formatCurrency(employeeSalesTotal)} listed sales</span>
                </div>
              </CardContent>
            </Card>
          </PanelMotion>
        </TabsContent>
      </Tabs>
    </div>
  );
}