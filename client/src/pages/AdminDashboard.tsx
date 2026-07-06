import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertCircle, ArrowDownRight, ArrowUpRight, Banknote, Clock, Landmark, Receipt } from 'lucide-react'
import dayjs from 'dayjs'
import { api, errMsg } from '../lib/api'
import { peso, num, todayStr, fmtTime, fmtDate } from '../lib/format'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Spinner,
  StatCard,
  StatusBadge,
  TableShell,
  Td,
  Th,
  cx,
} from '../components/ui'
import type { BranchDayRow } from '../lib/types'

interface DashData {
  date: string
  totals: {
    grossSales: number
    collections: number
    deposits: number
    transactions: number
    pendingToday: number
    pendingAll: number
    missing: number
    branches: number
  }
  byBranch: BranchDayRow[]
  topBranch: BranchDayRow | null
  bottomBranch: BranchDayRow | null
  missing: { id: string; code: string; name: string }[]
}

export default function AdminDashboard() {
  const [date, setDate] = useState(todayStr())
  const [data, setData] = useState<DashData | null>(null)
  const [daily, setDaily] = useState<{ date: string; grossSales: number }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reminded, setReminded] = useState<Set<string>>(new Set())

  useEffect(() => {
    setError(null)
    api
      .get('/dashboard/admin', { params: { date } })
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [date])

  useEffect(() => {
    api
      .get('/dashboard/admin/charts')
      .then((r) => setDaily(r.data.daily))
      .catch(() => {})
  }, [])

  const remind = async (branchId: string) => {
    try {
      await api.post('/notifications/remind', { branchId })
      setReminded((s) => new Set(s).add(branchId))
    } catch (e) {
      setError(errMsg(e))
    }
  }

  const isToday = date === todayStr()

  return (
    <div>
      <PageHeader
        title="Main Office Dashboard"
        sub={isToday ? "Live view of today's branch submissions" : `Viewing ${fmtDate(date)}`}
        actions={<Input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className="w-auto" />}
      />
      <ErrorBanner message={error} />

      {!data ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
            <StatCard label="Gross Sales" value={peso(data.totals.grossSales)} icon={<Banknote size={18} />} />
            <StatCard label="Deposits" value={peso(data.totals.deposits)} icon={<Landmark size={18} />} />
            <StatCard label="Transactions" value={num(data.totals.transactions)} icon={<Receipt size={18} />} />
            <StatCard
              label="Pending Review"
              value={num(data.totals.pendingToday)}
              sub={`${num(data.totals.pendingAll)} pending overall`}
              icon={<Clock size={18} />}
              tone="gold"
            />
            <StatCard
              label="Missing Reports"
              value={num(data.totals.missing)}
              sub={`of ${data.totals.branches} branches`}
              icon={<AlertCircle size={18} />}
              tone={data.totals.missing > 0 ? 'red' : 'pine'}
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card title={`Branch submissions — ${fmtDate(data.date)}`} className="lg:col-span-2">
              <TableShell>
                <thead>
                  <tr>
                    <Th>Branch</Th>
                    <Th>Status</Th>
                    <Th right>Gross Sales</Th>
                    <Th right>Deposit</Th>
                    <Th right>Difference</Th>
                    <Th>Slip</Th>
                    <Th>Submitted</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine-900/5">
                  {data.byBranch.map((b) => (
                    <tr key={b.branchId} className="hover:bg-pine-50/60">
                      <Td>
                        <span className="font-semibold text-pine-900">{b.code}</span>{' '}
                        <span className="hidden text-inkmuted sm:inline">{b.name}</span>
                      </Td>
                      <Td>
                        <StatusBadge status={b.status} />
                      </Td>
                      <Td right>{b.reportId ? peso(b.grossSales) : '—'}</Td>
                      <Td right>{peso(b.depositAmount)}</Td>
                      <Td
                        right
                        className={cx(
                          b.depositAmount != null && Math.abs(b.depositDifference) >= 0.01
                            ? 'font-semibold text-clay-600'
                            : 'text-inkmuted',
                        )}
                      >
                        {b.depositAmount == null ? '—' : Math.abs(b.depositDifference) < 0.01 ? '✓' : peso(b.depositDifference)}
                      </Td>
                      <Td>{b.hasSlip ? <Badge tone="green">Uploaded</Badge> : b.reportId ? <Badge tone="amber">None</Badge> : '—'}</Td>
                      <Td>{b.submittedAt ? fmtTime(b.submittedAt) : '—'}</Td>
                      <Td right>
                        {b.reportId ? (
                          <Link to={`/reports/${b.reportId}`}>
                            <Button variant="secondary" size="sm">
                              View
                            </Button>
                          </Link>
                        ) : isToday ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={reminded.has(b.branchId)}
                            onClick={() => remind(b.branchId)}
                          >
                            {reminded.has(b.branchId) ? 'Reminded ✓' : 'Remind'}
                          </Button>
                        ) : null}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            </Card>

            <div className="space-y-5">
              <Card title="Branch performance">
                {data.topBranch ? (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2 rounded-lg bg-pine-50 p-3">
                      <div>
                        <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-pine-700">
                          <ArrowUpRight size={13} /> Highest today
                        </p>
                        <p className="mt-0.5 font-semibold text-pine-900">{data.topBranch.name}</p>
                      </div>
                      <p className="tnum text-lg font-semibold text-pine-800">{peso(data.topBranch.grossSales)}</p>
                    </div>
                    {data.bottomBranch && (
                      <div className="flex items-start justify-between gap-2 rounded-lg bg-marigold-100/50 p-3">
                        <div>
                          <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-marigold-600">
                            <ArrowDownRight size={13} /> Lowest today
                          </p>
                          <p className="mt-0.5 font-semibold text-pine-900">{data.bottomBranch.name}</p>
                        </div>
                        <p className="tnum text-lg font-semibold text-marigold-600">{peso(data.bottomBranch.grossSales)}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <EmptyState title="No submissions yet" hint="Branch rankings appear once reports come in." />
                )}
              </Card>

              <Card title="Needs attention">
                {data.missing.length === 0 && data.totals.pendingToday === 0 ? (
                  <p className="text-sm text-inkmuted">All caught up — every branch has submitted and nothing is waiting for review. 🎉</p>
                ) : (
                  <ul className="space-y-2.5">
                    {data.missing.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                        <span>
                          <span className="font-semibold text-pine-900">{m.name}</span>{' '}
                          <span className="text-inkmuted">has not submitted</span>
                        </span>
                        {isToday && (
                          <Button variant="secondary" size="sm" disabled={reminded.has(m.id)} onClick={() => remind(m.id)}>
                            {reminded.has(m.id) ? 'Sent ✓' : 'Remind'}
                          </Button>
                        )}
                      </li>
                    ))}
                    {data.totals.pendingToday > 0 && (
                      <li className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-inkmuted">
                          <span className="font-semibold text-pine-900">{data.totals.pendingToday}</span> report
                          {data.totals.pendingToday > 1 ? 's' : ''} awaiting review
                        </span>
                        <Link to="/reports?status=PENDING">
                          <Button variant="secondary" size="sm">
                            Review
                          </Button>
                        </Link>
                      </li>
                    )}
                  </ul>
                )}
              </Card>
            </div>
          </div>

          <Card title="Daily gross sales — last 30 days (all branches)">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="gGross" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1f4e37" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#1f4e37" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(13,59,46,0.08)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d: string) => dayjs(d).format('M/D')}
                    tick={{ fontSize: 11, fill: '#5d6a62' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tickFormatter={(n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))}
                    tick={{ fontSize: 11, fill: '#5d6a62' }}
                    tickLine={false}
                    axisLine={false}
                    width={40}
                  />
                  <Tooltip
                    formatter={(v: number) => [peso(v), 'Gross sales']}
                    labelFormatter={(d: string) => fmtDate(d)}
                    contentStyle={{ borderRadius: 10, border: '1px solid rgba(13,59,46,0.15)', background: '#fdfbf5', fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="grossSales" stroke="#1f4e37" strokeWidth={2} fill="url(#gGross)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
