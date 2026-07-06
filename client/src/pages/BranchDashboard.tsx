import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Banknote, CalendarCheck2, Landmark, PenSquare, Receipt } from 'lucide-react'
import { api, errMsg } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { peso, num, fmtDate, dateOnly } from '../lib/format'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Spinner,
  StatCard,
  StatusBadge,
  TableShell,
  Td,
  Th,
  cx,
} from '../components/ui'
import type { Report } from '../lib/types'

interface BranchDash {
  date: string
  today: Report | null
  month: { grossSales: number; transactions: number; deposits: number; serviceFees: number; reports: number }
  recent: Report[]
  pendingCount: number
  rejectedCount: number
}

export default function BranchDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState<BranchDash | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .get('/dashboard/branch')
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [])

  return (
    <div>
      <PageHeader
        title={user?.branchName ?? 'Branch Dashboard'}
        sub="Your daily reporting at a glance"
        actions={
          <Link to="/daily-report">
            <Button variant={data?.today ? 'secondary' : 'gold'}>
              <PenSquare size={15} />
              {data?.today ? "Edit today's report" : "Submit today's report"}
            </Button>
          </Link>
        }
      />
      <ErrorBanner message={error} />

      {!data ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <div className="space-y-5">
          {!data.today && (
            <div className="animate-rise flex flex-wrap items-center justify-between gap-3 rounded-xl border border-marigold-400/50 bg-marigold-100/70 px-4 py-3.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-marigold-600">
                <AlertTriangle size={17} />
                You haven't submitted today's report yet ({fmtDate(data.date)}). Submit it before closing.
              </p>
              <Link to="/daily-report">
                <Button variant="gold" size="sm">
                  Submit now
                </Button>
              </Link>
            </div>
          )}
          {data.rejectedCount > 0 && (
            <div className="animate-rise flex flex-wrap items-center justify-between gap-3 rounded-xl border border-clay-500/40 bg-clay-100/70 px-4 py-3.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-clay-600">
                <AlertTriangle size={17} />
                {data.rejectedCount} report{data.rejectedCount > 1 ? 's were' : ' was'} rejected and need
                {data.rejectedCount > 1 ? '' : 's'} to be corrected and resubmitted.
              </p>
              <Link to="/reports?status=REJECTED">
                <Button variant="danger" size="sm">
                  Review
                </Button>
              </Link>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              label="Today's Gross Sales"
              value={data.today ? peso(data.today.grossSales) : '—'}
              sub={data.today ? `${num(data.today.totalTransactions)} transactions` : 'Not yet submitted'}
              icon={<Banknote size={18} />}
            />
            <StatCard
              label="Report Status"
              value={data.today ? <StatusBadge status={data.today.status} /> : <StatusBadge status="MISSING" />}
              sub={data.today?.status === 'REJECTED' ? data.today.rejectionReason : undefined}
              icon={<CalendarCheck2 size={18} />}
              tone={!data.today || data.today.status === 'REJECTED' ? 'red' : data.today.status === 'PENDING' ? 'gold' : 'pine'}
            />
            <StatCard
              label="Today's Deposit"
              value={data.today?.depositAmount != null ? peso(data.today.depositAmount) : '—'}
              sub={
                data.today ? (
                  data.today.depositSlipPath ? (
                    <Badge tone="green">Slip uploaded</Badge>
                  ) : (
                    <Badge tone="amber">Slip missing</Badge>
                  )
                ) : undefined
              }
              icon={<Landmark size={18} />}
            />
            <StatCard
              label="This Month"
              value={peso(data.month.grossSales)}
              sub={`${num(data.month.transactions)} transactions · ${data.month.reports} reports`}
              icon={<Receipt size={18} />}
            />
          </div>

          <Card
            title="Recent reports"
            action={
              <Link to="/reports" className="text-xs font-semibold text-pine-600 hover:underline">
                View all
              </Link>
            }
          >
            {data.recent.length === 0 ? (
              <EmptyState title="No reports yet" hint="Your submitted daily reports will appear here." />
            ) : (
              <TableShell>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th right>Gross Sales</Th>
                    <Th right>Deposit</Th>
                    <Th right>Difference</Th>
                    <Th>Status</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine-900/5">
                  {data.recent.map((r) => (
                    <tr key={r.id} className="hover:bg-pine-50/60">
                      <Td className="font-semibold text-pine-900">{fmtDate(dateOnly(r.reportDate))}</Td>
                      <Td right>{peso(r.grossSales)}</Td>
                      <Td right>{peso(r.depositAmount)}</Td>
                      <Td
                        right
                        className={cx(
                          r.depositAmount != null && Math.abs(r.depositDifference) >= 0.01
                            ? 'font-semibold text-clay-600'
                            : 'text-inkmuted',
                        )}
                      >
                        {r.depositAmount == null ? '—' : Math.abs(r.depositDifference) < 0.01 ? '✓' : peso(r.depositDifference)}
                      </Td>
                      <Td>
                        <StatusBadge status={r.status} />
                      </Td>
                      <Td right>
                        <Link to={`/reports/${r.id}`}>
                          <Button variant="secondary" size="sm">
                            View
                          </Button>
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            )}
          </Card>

          <Card title="This month so far">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-inkmuted">Gross Sales</p>
                <p className="tnum mt-1 text-lg font-semibold text-pine-900">{peso(data.month.grossSales)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-inkmuted">Service Fees</p>
                <p className="tnum mt-1 text-lg font-semibold text-pine-900">{peso(data.month.serviceFees)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-inkmuted">Deposited</p>
                <p className="tnum mt-1 text-lg font-semibold text-pine-900">{peso(data.month.deposits)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-inkmuted">Reports Filed</p>
                <p className="tnum mt-1 text-lg font-semibold text-pine-900">{data.month.reports}</p>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
