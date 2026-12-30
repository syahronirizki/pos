'use client';

import * as React from 'react';
import { cancelStockOpname, finalizeStockOpname, getActiveStockOpname, getInventory, saveStockOpname, startStockOpname } from '@/actions/inventory';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/useToast';

type Item = { id: string; productId: string; variantId: string | null; expectedQty: number; actualQty: number | null; product: { name: string; sku: string }; variant?: { name: string; sku: string } | null };
type Opname = { id: string; opnameNumber: string; status: string; branchId: string; items: Item[] };

export default function OpnamePage() {
  const { toast } = useToast();
  const [opname, setOpname] = React.useState<Opname | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [branchId, setBranchId] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const inventory = branchId ? null : await getInventory({ limit: 1 });
      const targetBranchId = branchId || inventory?.items[0]?.branchId || '';
      if (targetBranchId && !branchId) setBranchId(targetBranchId);
      const result = await getActiveStockOpname(targetBranchId || undefined);
      setOpname(result as Opname | null);
      if (result) setBranchId(result.branchId);
    }
    catch (error) { toast({ title: 'Unable to load opname', description: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setLoading(false); }
  }, [branchId, toast]);

  React.useEffect(() => { void load(); }, [load]);

  const start = async () => {
    if (!branchId) { toast({ title: 'No accessible branch', variant: 'destructive' }); return; }
    try { const result = await startStockOpname({ branchId }); setOpname({ ...(result as unknown as Opname), items: [] }); await load(); }
    catch (error) { toast({ title: 'Unable to start opname', description: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
  };

  const mutate = async (action: 'save' | 'finalize' | 'cancel') => {
    if (!opname) return;
    setSaving(true);
    try {
      if (action === 'save') await saveStockOpname({ opnameId: opname.id, items: opname.items.map((item) => ({ productId: item.productId, variantId: item.variantId, countedQty: Number(item.actualQty), notes: undefined })) });
      if (action === 'finalize') await finalizeStockOpname({ opnameId: opname.id });
      if (action === 'cancel') await cancelStockOpname({ opnameId: opname.id });
      toast({ title: action === 'finalize' ? 'Opname finalized' : action === 'cancel' ? 'Opname cancelled' : 'Draft saved' });
      await load();
    } catch (error) { toast({ title: 'Opname action failed', description: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  const editable = opname?.status === 'STARTED' || opname?.status === 'IN_PROGRESS';
  const incomplete = opname?.items.some((item) => item.actualQty === null) ?? true;

  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold tracking-tight">Physical Inventory (Opname)</h1><p className="text-muted-foreground">Count stock, review variances, then finalize adjustments.</p></div>
    <Card><CardHeader><CardTitle>{opname ? `${opname.opnameNumber} · ${opname.status}` : 'Inventory Count'}</CardTitle></CardHeader><CardContent className="space-y-4">
      {loading ? <p className="py-12 text-center text-sm text-muted-foreground">Loading inventory…</p> : !opname ? <div className="py-10 text-center"><p className="mb-4 text-sm text-muted-foreground">No active opname for this branch.</p><Button onClick={() => void start()}>Start New Opname</Button></div> : <>
        {!opname.items.length ? <p className="py-12 text-center text-sm text-muted-foreground">No inventory records found.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-2">Product</th><th className="p-2">SKU</th><th className="p-2">Expected</th><th className="p-2">Actual</th><th className="p-2">Variance</th></tr></thead><tbody>{opname.items.map((item) => <tr className="border-b" key={item.id}><td className="p-2">{item.product.name}{item.variant ? ` - ${item.variant.name}` : ''}</td><td className="p-2">{item.variant?.sku ?? item.product.sku}</td><td className="p-2">{item.expectedQty}</td><td className="p-2"><Input aria-label={`Actual count for ${item.product.name}`} disabled={!editable} className="w-28" type="number" min="0" value={item.actualQty ?? ''} onChange={(event) => setOpname((current) => current ? { ...current, items: current.items.map((candidate) => candidate.id === item.id ? { ...candidate, actualQty: event.target.value === '' ? null : Number(event.target.value) } : candidate) } : current)} /></td><td className="p-2">{item.actualQty === null ? '—' : item.actualQty - item.expectedQty}</td></tr>)}</tbody></table></div>}
        <div className="flex flex-wrap gap-2"><Button disabled={saving || !editable || incomplete} onClick={() => void mutate('save')}>Save Draft</Button><Button disabled={saving || !editable || incomplete} onClick={() => void mutate('finalize')}>Finalize Opname</Button><Button disabled={saving || !editable} variant="outline" onClick={() => void mutate('cancel')}>Cancel</Button></div>
      </>}
    </CardContent></Card>
  </div>;
}
