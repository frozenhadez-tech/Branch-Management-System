import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Camera, Plus, Trash2 } from 'lucide-react'
import { api, errMsg } from '../lib/api'
import { openSlip } from '../lib/slip'
import { useAuth } from '../context/AuthContext'
import { BANKS, EXPENSE_CATEGORIES, categoriesFor, type CategoryMeta } from '../lib/constants'
import { peso, todayStr, fmtDate } from '../lib/format'
import type { Category, Report, ReportItem } from '../lib/types'
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatusBadge,
  Textarea,
  cx,
} from '../components/ui'

interface Row {
  service: string
  transactions: string
  amount: string
  serviceFee: string
}
interface ExpRow {
  category: string
  description: string
  amount: string
}
interface FtjsRow {
  fullName: string
  contactNumber: string
  address: string
}

const parseNum = (s: string) => {
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : 0
}
const r2 = (n: number) => Math.round(n * 100) / 100

const toRow = (i: ReportItem): Row => ({
  service: i.service,
  transactions: i.transactions ? String(i.transactions) : '',
  amount: i.amount ? String(i.amount) : '',
  serviceFee: i.serviceFee ? String(i.serviceFee) : '',
})
const blankRow = (service = ''): Row => ({ service, transactions: '', amount: '', serviceFee: '' })

function buildRows(rep: Report | null, metas: CategoryMeta[]): Record<Category, Row[]> {
  const out = {} as Record<Category, Row[]>
  for (const meta of metas) {
    const items = rep?.items?.filter((i) => i.category === meta.key) ?? []
    if (meta.allowCustom) {
      const defaults = meta.services.length ? meta.services.map((s) => blankRow(s)) : [blankRow()]
      out[meta.key] = items.length ? items.map(toRow) : defaults
    } else {
      const base = meta.services.map((s) => {
        const it = items.find((i) => i.service === s)
        return it ? toRow(it) : blankRow(s)
      })
      const extra = items.filter((i) => !meta.services.includes(i.service)).map(toRow)
      out[meta.key] = [...base, ...extra]
    }
  }
  return out
}

export default function DailyReportForm() {
  const { user } = useAuth()
  const metas = useMemo(() => categoriesFor(user?.branchType), [user?.branchType])
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const date = params.get('date') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('date')!) ? params.get('date')! : todayStr()

  const [loading, setLoading] = useState(true)
  const [existing, setExisting] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [staffName, setStaffName] = useState(user?.fullName ?? '')
  const [rows, setRows] = useState<Record<Category, Row[]>>(() => buildRows(null, metas))
  const [expenses, setExpenses] = useState<ExpRow[]>([])
  const [ftjs, setFtjs] = useState<FtjsRow[]>([])
  const [remarks, setRemarks] = useState('')
  const [withDeposit, setWithDeposit] = useState(true)
  const [deposit, setDeposit] = useState({ amount: '', bankName: '', depositDate: date, depositTime: '', referenceNumber: '' })
  const [discrepancyReason, setDiscrepancyReason] = useState('')
  const [slipFile, setSlipFile] = useState<File | null>(null)

  const hydrate = useCallback(
    (rep: Report | null) => {
      setExisting(rep)
      setRows(buildRows(rep, metas))
      setStaffName(rep?.staffName ?? user?.fullName ?? '')
      setRemarks(rep?.remarks ?? '')
      setExpenses(
        rep?.expenses?.map((e) => ({ category: e.category, description: e.description, amount: String(e.amount) })) ?? [],
      )
      setFtjs(
        rep?.ftjsApplicants?.map((f) => ({ fullName: f.fullName, contactNumber: f.contactNumber ?? '', address: f.address ?? '' })) ?? [],
      )
      setWithDeposit(rep ? rep.depositAmount != null : true)
      setDeposit({
        amount: rep?.depositAmount != null ? String(rep.depositAmount) : '',
        bankName: rep?.bankName ?? '',
        depositDate: rep?.depositDate ? rep.depositDate.slice(0, 10) : date,
        depositTime: rep?.depositTime ?? '',
        referenceNumber: rep?.depositReference ?? '',
      })
      setDiscrepancyReason(rep?.discrepancyReason ?? '')
      setSlipFile(null)
    },
    [date, user?.fullName, metas],
  )

  useEffect(() => {
    setLoading(true)
    setError(null)
    const load = async () => {
      if (date === todayStr()) {
        const r = await api.get('/reports/today')
        hydrate(r.data.report)
      } else {
        const list = await api.get('/reports', { params: { from: date, to: date } })
        const head = list.data.rows[0]
        hydrate(head ? (await api.get(`/reports/${head.id}`)).data : null)
      }
    }
    load()
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false))
  }, [date, hydrate])

  const setRow = (cat: Category, idx: number, patch: Partial<Row>) =>
    setRows((r) => ({ ...r, [cat]: r[cat].map((row, i) => (i === idx ? { ...row, ...patch } : row)) }))
  const addRow = (cat: Category) => setRows((r) => ({ ...r, [cat]: [...r[cat], blankRow()] }))
  const removeRow = (cat: Category, idx: number) =>
    setRows((r) => ({ ...r, [cat]: r[cat].filter((_, i) => i !== idx) }))

  const totals = useMemo(() => {
    let incomeSales = 0
    let collections = 0
    let fees = 0
    let txns = 0
    for (const meta of metas) {
      for (const row of rows[meta.key] ?? []) {
        const amt = parseNum(row.amount)
        const fee = parseNum(row.serviceFee)
        if (meta.key === 'BILLS' || meta.key === 'NBI') collections += amt
        else incomeSales += amt
        fees += fee
        txns += Math.round(parseNum(row.transactions))
      }
    }
    const expensesTotal = expenses.reduce((s, e) => s + parseNum(e.amount), 0)
    const gross = r2(incomeSales + fees)
    const cashOnHand = r2(incomeSales + collections + fees)
    const cashToDeposit = r2(cashOnHand - expensesTotal)
    return { gross, fees: r2(fees), collections: r2(collections), txns, cashOnHand, expensesTotal: r2(expensesTotal), cashToDeposit }
  }, [rows, expenses, metas])

  const depositAmt = withDeposit ? parseNum(deposit.amount) : null
  const difference = depositAmt == null ? 0 : r2(depositAmt - totals.cashToDeposit)
  const needsReason = withDeposit && Math.abs(difference) >= 0.01

  const locked = existing?.status === 'APPROVED'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (needsReason && !discrepancyReason.trim()) {
      setError('There is a cash difference — please explain it in the reconciliation panel before submitting.')
      return
    }
    setBusy(true)
    try {
      const items = metas.flatMap((meta) =>
        (rows[meta.key] ?? [])
          .filter((r) => r.service.trim() && (parseNum(r.transactions) > 0 || parseNum(r.amount) > 0 || parseNum(r.serviceFee) > 0))
          .map((r) => ({
            category: meta.key,
            service: r.service.trim(),
            transactions: Math.round(parseNum(r.transactions)),
            amount: r2(parseNum(r.amount)),
            serviceFee: r2(parseNum(r.serviceFee)),
          })),
      )
      const payload = {
        reportDate: date,
        staffName: staffName.trim(),
        remarks: remarks.trim() || null,
        items,
        expenses: expenses
          .filter((e) => e.description.trim() && parseNum(e.amount) > 0)
          .map((e) => ({ category: e.category || 'Miscellaneous', description: e.description.trim(), amount: r2(parseNum(e.amount)) })),
        ftjs: ftjs
          .filter((f) => f.fullName.trim())
          .map((f) => ({ fullName: f.fullName.trim(), contactNumber: f.contactNumber.trim() || null, address: f.address.trim() || null })),
        deposit: withDeposit
          ? {
              amount: r2(parseNum(deposit.amount)),
              bankName: deposit.bankName.trim(),
              depositDate: deposit.depositDate,
              depositTime: deposit.depositTime || null,
              referenceNumber: deposit.referenceNumber.trim() || null,
            }
          : null,
        discrepancyReason: needsReason ? discrepancyReason.trim() : null,
      }
      const rep: Report = existing
        ? (await api.put(`/reports/${existing.id}`, payload)).data
        : (await api.post('/reports', payload)).data
      if (slipFile) {
        const fd = new FormData()
        fd.append('file', slipFile)
        await api.post(`/reports/${rep.id}/slip`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      }
      navigate(`/reports/${rep.id}`, { state: { saved: true } })
    } catch (err) {
      setError(errMsg(err))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }

  if (locked) {
    return (
      <div>
        <PageHeader title="Daily Sales Report" sub={fmtDate(date)} />
        <Card>
          <p className="text-sm text-ink">
            The report for <span className="font-semibold">{fmtDate(date)}</span> has been{' '}
            <StatusBadge status="APPROVED" /> by the Main Office and can no longer be edited.
          </p>
          <div className="mt-4 flex gap-2">
            <Link to={`/reports/${existing!.id}`}>
              <Button variant="secondary">View report</Button>
            </Link>
            <Link to="/">
              <Button variant="ghost">Back to dashboard</Button>
            </Link>
          </div>
        </Card>
      </div>
    )
  }

  const receiptRow = (label: string, value: string, opts?: { bold?: boolean; danger?: boolean; good?: boolean }) => (
    <div
      className={cx(
        'flex items-baseline justify-between gap-2 py-1',
        opts?.bold && 'font-semibold text-pine-950',
        opts?.danger && 'font-semibold text-clay-600',
        opts?.good && 'font-semibold text-pine-700',
      )}
    >
      <span className="text-xs uppercase tracking-wide text-inkmuted">{label}</span>
      <span className="tnum text-sm">{value}</span>
    </div>
  )

  return (
    <form onSubmit={submit}>
      <PageHeader
        title="Daily Sales Report"
        sub={
          existing
            ? `Editing the ${fmtDate(date)} report — allowed until it is approved`
            : `New report for ${fmtDate(date)}`
        }
        actions={
          <Input
            type="date"
            value={date}
            max={todayStr()}
            disabled={Boolean(existing) && busy}
            onChange={(e) => setParams(e.target.value === todayStr() ? {} : { date: e.target.value })}
            className="w-auto"
          />
        }
      />
      <ErrorBanner message={error} />
      {existing?.status === 'REJECTED' && (
        <div className="mb-4 rounded-xl border border-clay-500/40 bg-clay-100/70 px-4 py-3 text-sm text-clay-600">
          <span className="font-bold">This report was rejected:</span> {existing.rejectionReason}
          <span className="block text-xs">Correct it below and submit again for review.</span>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem] xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <Card title="Basic information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Branch">
                <Input value={user?.branchName ?? ''} disabled />
              </Field>
              <Field label="Staff name" required>
                <Input value={staffName} onChange={(e) => setStaffName(e.target.value)} required />
              </Field>
            </div>
          </Card>

          {metas.map((meta) => (
            <Fragment key={meta.key}>
              <CategoryCard
                meta={meta}
                rows={rows[meta.key] ?? []}
                onChange={(idx, patch) => setRow(meta.key, idx, patch)}
                onAdd={() => addRow(meta.key)}
                onRemove={(idx) => removeRow(meta.key, idx)}
              />
              {meta.key === 'NBI' && (
                <Card
                  title={
                    <span>
                      First Time Job Seekers{' '}
                      <span className="ml-1 text-xs font-normal text-inkmuted">
                        Free NBI clearance (RA 11261) — record each applicant's details
                      </span>
                    </span>
                  }
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setFtjs((x) => [...x, { fullName: '', contactNumber: '', address: '' }])}
                    >
                      <Plus size={14} /> Add applicant
                    </Button>
                  }
                >
                  {ftjs.length === 0 ? (
                    <p className="text-sm text-inkmuted">No first-time jobseeker applicants today.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <div className="min-w-[30rem]">
                        <div className="mb-1.5 grid grid-cols-[1fr_9rem_1fr_2rem] items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-inkmuted">
                          <span>Applicant name</span>
                          <span>Contact number</span>
                          <span>Address</span>
                          <span />
                        </div>
                        <div className="space-y-1.5">
                          {ftjs.map((f, i) => (
                            <div key={i} className="grid grid-cols-[1fr_9rem_1fr_2rem] items-center gap-2">
                              <Input
                                placeholder="Full name"
                                value={f.fullName}
                                onChange={(e) => setFtjs((x) => x.map((row, j) => (j === i ? { ...row, fullName: e.target.value } : row)))}
                              />
                              <Input
                                placeholder="e.g. 0917 000 0000"
                                value={f.contactNumber}
                                onChange={(e) => setFtjs((x) => x.map((row, j) => (j === i ? { ...row, contactNumber: e.target.value } : row)))}
                              />
                              <Input
                                placeholder="Barangay / municipality"
                                value={f.address}
                                onChange={(e) => setFtjs((x) => x.map((row, j) => (j === i ? { ...row, address: e.target.value } : row)))}
                              />
                              <button
                                type="button"
                                onClick={() => setFtjs((x) => x.filter((_, j) => j !== i))}
                                className="rounded p-1.5 text-inkmuted hover:bg-clay-100 hover:text-clay-600"
                                aria-label="Remove applicant"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                        <p className="pt-2 text-right text-xs font-semibold text-pine-800">
                          {ftjs.filter((f) => f.fullName.trim()).length} first-time jobseeker
                          {ftjs.filter((f) => f.fullName.trim()).length === 1 ? '' : 's'} recorded — ₱0.00 (free)
                        </p>
                      </div>
                    </div>
                  )}
                </Card>
              )}
            </Fragment>
          ))}

          <Card
            title="Expenses (optional)"
            action={
              <Button type="button" variant="secondary" size="sm" onClick={() => setExpenses((x) => [...x, { category: 'Supplies', description: '', amount: '' }])}>
                <Plus size={14} /> Add expense
              </Button>
            }
          >
            {expenses.length === 0 ? (
              <p className="text-sm text-inkmuted">No expenses recorded for this day.</p>
            ) : (
              <div className="space-y-2">
                {expenses.map((e, i) => (
                  <div key={i} className="grid grid-cols-[7rem_1fr_6.5rem_2rem] items-center gap-2">
                    <Select value={e.category} onChange={(ev) => setExpenses((x) => x.map((row, j) => (j === i ? { ...row, category: ev.target.value } : row)))}>
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                    <Input
                      placeholder="Description"
                      value={e.description}
                      onChange={(ev) => setExpenses((x) => x.map((row, j) => (j === i ? { ...row, description: ev.target.value } : row)))}
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="0.00"
                      className="tnum text-right"
                      value={e.amount}
                      onChange={(ev) => setExpenses((x) => x.map((row, j) => (j === i ? { ...row, amount: ev.target.value } : row)))}
                    />
                    <button type="button" onClick={() => setExpenses((x) => x.filter((_, j) => j !== i))} className="rounded p-1.5 text-inkmuted hover:bg-clay-100 hover:text-clay-600" aria-label="Remove expense">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                <p className="pt-1 text-right text-sm font-semibold text-pine-900">
                  Total expenses: <span className="tnum">{peso(totals.expensesTotal)}</span>
                </p>
              </div>
            )}
          </Card>

          <Card title="Bank deposit">
            <label className="mb-4 flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={withDeposit}
                onChange={(e) => setWithDeposit(e.target.checked)}
                className="h-4 w-4 accent-pine-700"
              />
              Record today's bank deposit with this report
            </label>
            {withDeposit && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Deposit amount" required>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    className="tnum text-right"
                    value={deposit.amount}
                    onChange={(e) => setDeposit((d) => ({ ...d, amount: e.target.value }))}
                    required={withDeposit}
                  />
                </Field>
                <Field label="Bank" required>
                  <>
                    <Input
                      list="bank-options"
                      value={deposit.bankName}
                      onChange={(e) => setDeposit((d) => ({ ...d, bankName: e.target.value }))}
                      placeholder="e.g. BDO"
                      required={withDeposit}
                    />
                    <datalist id="bank-options">
                      {BANKS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </>
                </Field>
                <Field label="Deposit date" required>
                  <Input
                    type="date"
                    max={todayStr()}
                    value={deposit.depositDate}
                    onChange={(e) => setDeposit((d) => ({ ...d, depositDate: e.target.value }))}
                    required={withDeposit}
                  />
                </Field>
                <Field label="Deposit time">
                  <Input type="time" value={deposit.depositTime} onChange={(e) => setDeposit((d) => ({ ...d, depositTime: e.target.value }))} />
                </Field>
                <Field label="Reference number" className="sm:col-span-2">
                  <Input value={deposit.referenceNumber} onChange={(e) => setDeposit((d) => ({ ...d, referenceNumber: e.target.value }))} placeholder="From the deposit slip" />
                </Field>
                <Field label="Deposit slip photo (JPG, PNG or PDF)" className="sm:col-span-2" hint={existing?.depositSlipPath && !slipFile ? 'A slip is already uploaded — choosing a new file will replace it.' : undefined}>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-pine-900/25 bg-white px-3 py-2 text-sm font-medium text-pine-800 hover:bg-pine-50">
                      <Camera size={16} />
                      {slipFile ? 'Change file' : existing?.depositSlipPath ? 'Replace slip' : 'Choose file'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        className="hidden"
                        onChange={(e) => setSlipFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    {slipFile && <span className="text-xs text-inkmuted">{slipFile.name}</span>}
                    {!slipFile && existing?.depositSlipPath && (
                      <button
                        type="button"
                        onClick={() => openSlip(existing.id).catch((e) => setError(errMsg(e)))}
                        className="text-xs font-semibold text-pine-600 underline"
                      >
                        View current slip
                      </button>
                    )}
                  </div>
                  {slipFile && slipFile.type.startsWith('image/') && (
                    <img src={URL.createObjectURL(slipFile)} alt="Deposit slip preview" className="mt-3 max-h-44 rounded-lg border border-pine-900/10" />
                  )}
                </Field>
              </div>
            )}
          </Card>

          <Card title="Daily remarks">
            <Textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Internet was down 2–3 PM; printer malfunctioned; bank closed early…"
            />
          </Card>
        </div>

        {/* reconciliation receipt */}
        <div className="lg:sticky lg:top-20">
          <div className="receipt-edge rounded-xl border border-pine-900/10 bg-cream p-5 shadow-[0_1px_3px_rgba(13,59,46,0.07)]">
            <p className="mb-3 border-b border-dashed border-pine-900/20 pb-2 text-center font-display text-sm font-semibold uppercase tracking-[0.2em] text-pine-900">
              Daily Summary
            </p>
            {receiptRow('Gross Sales', peso(totals.gross))}
            {receiptRow('Service Fees', peso(totals.fees))}
            {receiptRow('Collections', peso(totals.collections))}
            {receiptRow('Transactions', String(totals.txns))}
            <div className="my-2 border-t border-dashed border-pine-900/20" />
            {receiptRow('Cash on Hand', peso(totals.cashOnHand))}
            {receiptRow('Less Expenses', `- ${peso(totals.expensesTotal)}`)}
            {receiptRow('Cash to Deposit', peso(totals.cashToDeposit), { bold: true })}
            {withDeposit && (
              <>
                {receiptRow('Actual Deposit', peso(depositAmt))}
                <div className="my-2 border-t border-dashed border-pine-900/20" />
                {Math.abs(difference) < 0.01 ? (
                  receiptRow('Difference', '₱0.00 ✓ Balanced', { good: true })
                ) : (
                  receiptRow(difference < 0 ? 'Shortage' : 'Overage', peso(difference), { danger: true })
                )}
                {needsReason && (
                  <Field label="Explain the difference" required className="mt-2">
                    <Textarea
                      value={discrepancyReason}
                      onChange={(e) => setDiscrepancyReason(e.target.value)}
                      placeholder="Required — e.g. ₱50 short due to counting difference, reported to supervisor."
                    />
                  </Field>
                )}
              </>
            )}
            <Button type="submit" busy={busy} className="mt-4 w-full" variant={existing ? 'primary' : 'gold'}>
              {existing ? 'Save changes & resubmit' : 'Submit daily report'}
            </Button>
            <p className="mt-2 text-center text-[11px] text-inkmuted">
              {existing ? 'Editing re-notifies the Main Office.' : 'The Main Office is notified on submission.'}
            </p>
          </div>
        </div>
      </div>
    </form>
  )
}

function CategoryCard({
  meta,
  rows,
  onChange,
  onAdd,
  onRemove,
}: {
  meta: CategoryMeta
  rows: Row[]
  onChange: (idx: number, patch: Partial<Row>) => void
  onAdd: () => void
  onRemove: (idx: number) => void
}) {
  const hasFee = meta.feeLabel != null
  const subtotal = rows.reduce((s, r) => s + parseNum(r.amount) + parseNum(r.serviceFee), 0)
  return (
    <Card
      title={
        <span>
          {meta.label} <span className="ml-1 text-xs font-normal text-inkmuted">{meta.hint}</span>
        </span>
      }
      action={
        meta.allowCustom ? (
          <Button type="button" variant="secondary" size="sm" onClick={onAdd}>
            <Plus size={14} /> Add {(meta.nameLabel ?? 'service').toLowerCase()}
          </Button>
        ) : undefined
      }
    >
      <div className="overflow-x-auto">
        <div className="min-w-[26rem]">
          <div
            className={cx(
              'mb-1.5 grid items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-inkmuted',
              hasFee ? 'grid-cols-[1fr_5rem_7rem_7rem_2rem]' : 'grid-cols-[1fr_5rem_7rem_2rem]',
            )}
          >
            <span>{meta.nameLabel ?? 'Service'}</span>
            <span className="text-right">{meta.txnLabel}</span>
            <span className="text-right">{meta.amountLabel}</span>
            {hasFee && <span className="text-right">{meta.feeLabel}</span>}
            <span />
          </div>
          <div className="space-y-1.5">
            {rows.map((row, i) => {
              const custom = meta.allowCustom || !meta.services.includes(row.service)
              return (
                <div
                  key={i}
                  className={cx(
                    'grid items-center gap-2',
                    hasFee ? 'grid-cols-[1fr_5rem_7rem_7rem_2rem]' : 'grid-cols-[1fr_5rem_7rem_2rem]',
                  )}
                >
                  {custom ? (
                    <Input value={row.service} placeholder={`${meta.nameLabel ?? 'Service'} name`} onChange={(e) => onChange(i, { service: e.target.value })} />
                  ) : (
                    <span className="truncate px-1 text-sm font-medium text-ink">{row.service}</span>
                  )}
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    placeholder="0"
                    className="tnum text-right"
                    value={row.transactions}
                    onChange={(e) => onChange(i, { transactions: e.target.value })}
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="tnum text-right"
                    value={row.amount}
                    onChange={(e) => onChange(i, { amount: e.target.value })}
                  />
                  {hasFee && (
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="0.00"
                      className="tnum text-right"
                      value={row.serviceFee}
                      onChange={(e) => onChange(i, { serviceFee: e.target.value })}
                    />
                  )}
                  {custom ? (
                    <button type="button" onClick={() => onRemove(i)} className="rounded p-1.5 text-inkmuted hover:bg-clay-100 hover:text-clay-600" aria-label="Remove row">
                      <Trash2 size={15} />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              )
            })}
          </div>
          {subtotal > 0 && (
            <p className="mt-2 text-right text-xs font-semibold text-pine-800">
              {meta.label} subtotal: <span className="tnum">{peso(r2(subtotal))}</span>
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}
