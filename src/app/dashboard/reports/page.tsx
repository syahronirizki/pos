'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ArrowDownRight, ArrowUpRight, Loader2, Minus } from 'lucide-react';
import { getDashboardKPIs, getSalesChartData, getTopProducts } from '@/actions/dashboard';

type PeriodKey = 'today' | 'week' | 'month' | 'year';
type Kpis = Awaited<ReturnType<typeof getDashboardKPIs>>;
type SalesPoint = Awaited<ReturnType<typeof getSalesChartData>>[number];
type TopProduct = Awaited<ReturnType<typeof getTopProducts>>[number];

const paymentMethodLabels: Record<string, string> = {
  CASH: 'Cash',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Debit card',
  CREDIT_CARD: 'Credit card',
  BANK_TRANSFER: 'Bank transfer',
  E_WALLET: 'E-wallet',
  OTHER: 'Other',
};

function rangeFor(period: PeriodKey) {
  const now = new Date();
  switch (period) {
    case 'today':
      return { startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()), endDate: now, chartPeriod: 'hour' as const };
    case 'week': {
      const start = new Date(now);
      start.setDate(now.getDate() - now.getDay());
      start.setHours(0, 0, 0, 0);
      return { startDate: start, endDate: now, chartPeriod: 'day' as const };
    }
    case 'year':
      return { startDate: new Date(now.getFullYear(), 0, 1), endDate: now, chartPeriod: 'month' as const };
    case 'month':
    default:
      return { startDate: new Date(now.getFullYear(), now.getMonth(), 1), endDate: now, chartPeriod: 'day' as const };
  }
}

function periodLabel(point: SalesPoint, chartPeriod: 'hour' | 'day' | 'month') {
  if (chartPeriod === 'hour') return formatDate(point.period, { hour: '2-digit', minute: '2-digit' });
  if (chartPeriod === 'month') return formatDate(`${point.period}-01`, { month: 'short', year: 'numeric' });
  return formatDate(point.period, { weekday: 'short', day: 'numeric', month: 'short' });
}

function Growth({ value }: { value: number }) {
  if (value > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />+{value.toFixed(1)}%
      </span>
    );
  }
  if (value < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-medium text-rose-700 dark:text-rose-300 tabular-nums">
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
        {value.toFixed(1)}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-medium text-muted-foreground tabular-nums">
      <Minus className="h-3.5 w-3.5" aria-hidden="true" />0%
    </span>
  );
}

function RevenueTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload: SalesPoint & { displayLabel: string } }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-md">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatCurrency(point.revenue)}</p>
      <p className="text-xs text-muted-foreground tabular-nums">
        {point.transactions} transactions · {point.items} items
      </p>
    </div>
  );
}

export default function ReportsPage() {
  const [period, setPeriod] = React.useState<PeriodKey>('month');
  const [kpis, setKpis] = React.useState<Kpis | null>(null);
  const [chartData, setChartData] = React.useState<Array<SalesPoint & { displayLabel: string }>>([]);
  const [topProducts, setTopProducts] = React.useState<TopProduct[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const range = rangeFor(period);
      const [kpiResult, salesResult, topResult] = await Promise.all([
        getDashboardKPIs({ period }),
        getSalesChartData({ period: range.chartPeriod, startDate: range.startDate, endDate: range.endDate }),
        getTopProducts({ startDate: range.startDate, endDate: range.endDate, limit: 5, metric: 'revenue' }),
      ]);
      setKpis(kpiResult);
      setChartData(
        salesResult.map((point) => ({ ...point, displayLabel: periodLabel(point, range.chartPeriod) }))
      );
      setTopProducts(topResult);
    } catch {
      setLoadError('Could not load reports. Your role may not include sales reporting access.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const maxTopRevenue = topProducts[0]?.revenue ?? 0;
  const paymentBreakdown = kpis?.paymentBreakdown ?? [];
  const totalPayments = paymentBreakdown.reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="space-y-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
          <p className="text-muted-foreground">Sales performance for the selected period.</p>
        </div>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as PeriodKey)}
          className="pos-input w-full sm:w-44"
          aria-label="Report period"
        >
          <option value="today">Today</option>
          <option value="week">This week</option>
          <option value="month">This month</option>
          <option value="year">This year</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading reports" />
        </div>
      ) : loadError || !kpis ? (
        <Card>
          <CardContent className="py-16 text-center" >
            <p className="text-sm text-destructive" role="alert">{loadError ?? 'No report data available.'}</p>
            <Button variant="outline" className="mt-4" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
            <div>
              <dt className="text-sm text-muted-foreground">Total revenue</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(kpis.revenue.value)}</dd>
              <dd className="mt-1 text-sm"><Growth value={kpis.revenue.growth} /> <span className="text-muted-foreground">vs previous period</span></dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Transactions</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{kpis.transactions.value.toLocaleString('en-US')}</dd>
              <dd className="mt-1 text-sm"><Growth value={kpis.transactions.growth} /> <span className="text-muted-foreground">vs previous period</span></dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Avg transaction</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(kpis.avgTransaction.value)}</dd>
              <dd className="mt-1 text-sm"><Growth value={kpis.avgTransaction.growth} /> <span className="text-muted-foreground">vs previous period</span></dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Items sold</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{kpis.itemsSold.value.toLocaleString('en-US')}</dd>
              <dd className="mt-1 text-sm"><Growth value={kpis.itemsSold.growth} /> <span className="text-muted-foreground">vs previous period</span></dd>
            </div>
          </dl>

          <Card>
            <CardHeader>
              <CardTitle>Revenue trend</CardTitle>
              <CardDescription>Completed sales in the selected period</CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">No completed sales in this period yet.</p>
              ) : (
                <div className="h-80 w-full" role="img" aria-label="Bar chart of revenue by period">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="displayLabel"
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        tickMargin={12}
                      />
                      <YAxis
                        width={64}
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value: number) => formatCurrency(value)}
                      />
                      <Tooltip content={<RevenueTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.45 }} />
                      <Bar dataKey="revenue" name="Revenue" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={44} animationDuration={700} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Top products</CardTitle>
                <CardDescription>By revenue in this period</CardDescription>
              </CardHeader>
              <CardContent>
                {topProducts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No product sales in this period yet.</p>
                ) : (
                  <ul className="divide-y">
                    {topProducts.map((product, index) => (
                      <li key={product.id} className="rounded-lg px-2 py-3 transition-colors duration-200 hover:bg-muted/40 motion-reduce:transition-none">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="w-5 shrink-0 pt-0.5 text-sm font-medium tabular-nums text-muted-foreground">{index + 1}</span>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{product.name}</p>
                              <p className="text-sm text-muted-foreground tabular-nums">{product.quantity} sold</p>
                            </div>
                          </div>
                          <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(product.revenue)}</p>
                        </div>
                        <Progress
                          className="mt-3 h-1.5 bg-muted"
                          value={maxTopRevenue > 0 ? (product.revenue / maxTopRevenue) * 100 : 0}
                          indicatorClassName="bg-primary"
                          aria-label={`${product.name} revenue relative to top product`}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payment methods</CardTitle>
                <CardDescription>Share of revenue by tender type</CardDescription>
              </CardHeader>
              <CardContent>
                {paymentBreakdown.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No payments recorded in this period yet.</p>
                ) : (
                  <>
                    <ul className="divide-y">
                      {paymentBreakdown.map((payment) => {
                        const share = totalPayments > 0 ? (Number(payment.amount) / totalPayments) * 100 : 0;
                        return (
                          <li key={payment.method} className="rounded-lg px-2 py-3 transition-colors duration-200 hover:bg-muted/40 motion-reduce:transition-none">
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <p className="font-medium">{paymentMethodLabels[payment.method] ?? payment.method}</p>
                                <p className="text-sm text-muted-foreground tabular-nums">{payment.count} transactions</p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-semibold tabular-nums">{formatCurrency(payment.amount)}</p>
                                <p className="text-xs text-muted-foreground tabular-nums">{share.toFixed(1)}%</p>
                              </div>
                            </div>
                            <Progress className="mt-3 h-1.5 bg-muted" value={share} indicatorClassName="bg-primary" aria-label={`${paymentMethodLabels[payment.method] ?? payment.method} revenue share`} />
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-4 text-sm text-muted-foreground tabular-nums">
                      Total payments {formatCurrency(totalPayments)}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </motion.div>
  );
}
