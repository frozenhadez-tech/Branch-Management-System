import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Minus, Plus } from 'lucide-react'
import { api, errMsg } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { STOCK_CHANGED_EVENT, STOCK_UNITS } from '../lib/constants'
import { fmtDateTime, num } from '../lib/format'
import type { Branch, Ingredient, StockCategory } from '../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  TableShell,
  Td,
  Th,
  cx,
} from '../components/ui'

const emptyForm = { name: '', unit: 'kg', quantity: '', lowStockAt: '' }

const TABS: { key: StockCategory; label: string; one: string; unit: string }[] = [
  { key: 'INGREDIENT', label: 'Ingredients', one: 'ingredient', unit: 'kg' },
  { key: 'EQUIPMENT', label: 'Equipment & Tools', one: 'equipment', unit: 'pcs' },
]
const qty = (n: number) => (Number.isInteger(n) ? num(n) : n.toLocaleString('en-PH', { maximumFractionDigits: 2 }))

export default function KitchenStockPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const [params, setParams] = useSearchParams()

  const [foodBranches, setFoodBranches] = useState<Branch[] | null>(isAdmin ? null : [])
  const branchId = isAdmin ? params.get('branchId') ?? foodBranches?.[0]?.id ?? '' : user?.branchId ?? ''

  const [items, setItems] = useState<Ingredient[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Ingredient | null>(null)
  const [removing, setRemoving] = useState<Ingredient | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [busy, setBusy] = useState(false)
  const [onlyLow, setOnlyLow] = useState(false)
  const [tab, setTab] = useState<StockCategory>('INGREDIENT')
  const tabMeta = TABS.find((t) => t.key === tab)!

  useEffect(() => {
    if (!isAdmin) return
    api
      .get('/branches')
      .then((r) => setFoodBranches((r.data as Branch[]).filter((b) => b.businessType === 'FOOD')))
      .catch((e) => setError(errMsg(e)))
  }, [isAdmin])

  const load = useCallback(() => {
    if (!branchId) return
    api
      .get('/inventory', { params: isAdmin ? { branchId } : undefined })
      .then((r) => {
        setItems(r.data.items)
        setError(null)
      })
      .catch((e) => setError(errMsg(e)))
  }, [branchId, isAdmin])

  useEffect(() => {
    setItems(null)
    load()
  }, [load])

  const changed = () => {
    load()
    window.dispatchEvent(new Event(STOCK_CHANGED_EVENT))
  }

  const low = useMemo(() => (items ?? []).filter((i) => i.isLow), [items])
  const inTab = useMemo(() => (items ?? []).filter((i) => i.category === tab), [items, tab])
  const shown = onlyLow ? inTab.filter((i) => i.isLow) : inTab

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, unit: tabMeta.unit, lowStockAt: tab === 'EQUIPMENT' ? '0' : '' })
    setModalError(null)
    setOpen(true)
  }
  const openEdit = (i: Ingredient) => {
    setEditing(i)
    setForm({ name: i.name, unit: i.unit, quantity: String(i.quantity), lowStockAt: String(i.lowStockAt) })
    setModalError(null)
    setOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setModalError(null)
    try {
      const payload = {
        name: form.name.trim(),
        unit: form.unit,
        quantity: Number(form.quantity || 0),
        lowStockAt: Number(form.lowStockAt || 0),
      }
      if (editing) await api.put(`/inventory/${editing.id}`, payload)
      else await api.post('/inventory', { ...payload, category: tab, branchId })
      setOpen(false)
      changed()
    } catch (err) {
      setModalError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const adjust = async (i: Ingredient, delta: number) => {
    try {
      const r = await api.post(`/inventory/${i.id}/adjust`, { delta })
      setItems((rows) => rows?.map((x) => (x.id === i.id ? { ...x, ...r.data } : x)) ?? rows)
      window.dispatchEvent(new Event(STOCK_CHANGED_EVENT))
    } catch (err) {
      setError(errMsg(err))
    }
  }

  const remove = async () => {
    if (!removing) return
    setBusy(true)
    try {
      await api.delete(`/inventory/${removing.id}`)
      setRemoving(null)
      changed()
    } catch (err) {
      setError(errMsg(err))
      setRemoving(null)
    } finally {
      setBusy(false)
    }
  }

  if (!isAdmin && user?.branchType !== 'FOOD') {
    return (
      <div>
        <PageHeader title="Kitchen Stock" sub="Ingredient inventory" />
        <Card>
          <EmptyState title="Not available for this branch" hint="Kitchen stock is only for Food & Beverage branches." />
        </Card>
      </div>
    )
  }

  const noFoodBranch = isAdmin && foodBranches !== null && foodBranches.length === 0

  return (
    <div>
      <PageHeader
        title="Kitchen Stock"
        sub="Ingredients and equipment on hand — you are alerted when an item reaches its low-stock level"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && foodBranches && foodBranches.length > 0 && (
              <Select value={branchId} onChange={(e) => setParams({ branchId: e.target.value })} className="w-auto">
                {foodBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            )}
            {!noFoodBranch && (
              <Button onClick={openCreate} disabled={!branchId}>
                <Plus size={15} /> Add {tabMeta.one}
              </Button>
            )}
          </div>
        }
      />
      <ErrorBanner message={error} />

      {low.length > 0 && (
        <div className="mb-5 rounded-xl border border-clay-500/30 bg-clay-500/8 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-clay-600">
            <AlertTriangle size={16} /> {low.length} item{low.length === 1 ? ' is' : 's are'} running short
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {low.map((i) => (
              <span
                key={i.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-clay-500/30 bg-cream px-2.5 py-1 text-xs font-semibold text-ink"
              >
                {i.name}
                <span className="tnum font-medium text-clay-600">
                  {i.isOut ? 'out of stock' : `${qty(i.quantity)} ${i.unit} left`}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      <Card
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex rounded-lg border border-pine-900/10 bg-pine-900/5 p-0.5">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={cx(
                    'rounded-md px-3 py-1 text-sm font-semibold transition-colors',
                    tab === t.key ? 'bg-cream text-pine-900 shadow-sm' : 'text-inkmuted hover:text-pine-900',
                  )}
                >
                  {t.label}
                  <span className="ml-1.5 text-xs font-medium text-inkmuted">
                    {(items ?? []).filter((i) => i.category === t.key).length}
                  </span>
                </button>
              ))}
            </span>
            {inTab.length > 0 && (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-inkmuted">
                <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />
                Show only low stock
              </label>
            )}
          </span>
        }
      >
        {noFoodBranch ? (
          <EmptyState title="No Food & Beverage branches yet" hint="Create a branch with the Food & Beverage business type to track its kitchen stock." />
        ) : !items ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-7 w-7" />
          </div>
        ) : inTab.length === 0 ? (
          <EmptyState
            title={tab === 'EQUIPMENT' ? 'No equipment yet' : 'No ingredients yet'}
            hint={
              tab === 'EQUIPMENT'
                ? 'Add the equipment and tools your kitchen has, so missing items are easy to spot.'
                : 'Add the ingredients your kitchen keeps, with the level at which you want to be alerted.'
            }
          />
        ) : shown.length === 0 ? (
          <EmptyState title="Nothing is low" hint="Everything here is above its low-stock level." />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>{tab === 'EQUIPMENT' ? 'Equipment / tool' : 'Ingredient'}</Th>
                <Th right>In stock</Th>
                <Th right>Alert at</Th>
                <Th>Status</Th>
                <Th>Quick update</Th>
                <Th>Last updated</Th>
                <Th />
              </tr>
            </thead>
            <tbody className="divide-y divide-pine-900/5">
              {shown.map((i) => (
                <tr key={i.id} className={cx('hover:bg-pine-50/60', i.isLow && 'bg-clay-500/5')}>
                  <Td className="font-semibold text-pine-900">{i.name}</Td>
                  <Td right className={cx('tnum font-semibold', i.isLow ? 'text-clay-600' : 'text-ink')}>
                    {qty(i.quantity)} <span className="font-normal text-inkmuted">{i.unit}</span>
                  </Td>
                  <Td right className="tnum text-inkmuted">
                    {qty(i.lowStockAt)} {i.unit}
                  </Td>
                  <Td>
                    {i.isOut ? <Badge tone="red">{i.category === 'EQUIPMENT' ? 'None left' : 'Out of stock'}</Badge> : i.isLow ? <Badge tone="amber">Low</Badge> : <Badge tone="green">OK</Badge>}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1">
                      <Button variant="secondary" size="sm" onClick={() => adjust(i, -1)} disabled={i.quantity <= 0} aria-label={`Use 1 ${i.unit} of ${i.name}`}>
                        <Minus size={13} />
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => adjust(i, 1)} aria-label={`Add 1 ${i.unit} of ${i.name}`}>
                        <Plus size={13} />
                      </Button>
                    </div>
                  </Td>
                  <Td className="text-xs text-inkmuted">
                    {fmtDateTime(i.updatedAt)}
                    {i.updatedByName ? ` · ${i.updatedByName}` : ''}
                  </Td>
                  <Td right>
                    <div className="flex justify-end gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(i)}>
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(i)}>
                        Remove
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : `Add ${tabMeta.one}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button busy={busy} onClick={submit}>
              {editing ? 'Save changes' : `Add ${tabMeta.one}`}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <ErrorBanner message={modalError} />
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Field label={(editing?.category ?? tab) === 'EQUIPMENT' ? 'Equipment / tool' : 'Ingredient'} required>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required maxLength={80} placeholder={(editing?.category ?? tab) === 'EQUIPMENT' ? 'e.g. Pizza Cutter' : 'e.g. Chicken'} autoFocus />
            </Field>
            <Field label="Unit" required>
              <Select value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}>
                {[...new Set([...STOCK_UNITS, form.unit])].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`In stock now (${form.unit})`} required>
              <Input type="number" min={0} step="any" value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} required />
            </Field>
            <Field label={`Alert me at (${form.unit})`} required hint="You are notified when stock is at or below this">
              <Input type="number" min={0} step="any" value={form.lowStockAt} onChange={(e) => setForm((f) => ({ ...f, lowStockAt: e.target.value }))} required />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title="Remove item"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button busy={busy} onClick={remove}>
              Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          Remove <span className="font-semibold">{removing?.name}</span> from the stock list? This cannot be undone.
        </p>
      </Modal>
    </div>
  )
}
