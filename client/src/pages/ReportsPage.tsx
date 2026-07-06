import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { api, downloadFile, errMsg } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { peso, num, fmtDate, fmtDateTime, dateOnly } from '../lib/format'
import type { Branch, Report } from '../lib/types'
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Pager,
  Select,
  Spinner,
  StatusBadge,
  TableShell,
  Td,
  Th,
  cx,
} from '../components/ui'

export default function ReportsPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const [params] = useSearchParams()

  const [branches, setBranches] = useState<Branch[]>([])
  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [depositF, setDepositF] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ rows: Report[]; total: number; pageSize: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [groupBy, setGroupBy] = useState('none')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (isAdmin) api.get('/branches').then((r) => setBranches(r.data)).catch(() => {})
  }, [isAdmin])

  useEffect(() => {
    setError(null)
    setData(null)
    api
      .get('/reports', {
        params: {
          page,
          branchId: branchId || undefined,
          status: status || undefined,
          deposit: depositF || undefined,
          from: from || undefined,
          to: to || undefined,
        },
      })
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [page, branchId, status, depositF, from, to])

  const doExport = async (format: 'xlsx' | 'pdf') => {
    setExporting(true)
    try {
      await downloadFile('/exports/reports', {
        format,
        groupBy: groupBy === 'none' ? undefined : groupBy,
        branchId: branchId || undefined,
        status: status || undefined,
        from: from || undefined,
        to: to || undefined,
      })
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setExporting(false)
    }
  }

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setPage(1)
  }

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'All Reports' : 'My Reports'}
        sub="Search, review and export daily sales reports"
        actions={
          <>
            <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="w-auto">
              <option value="none">Detailed</option>
              <option value="day">Summary by day</option>
              <option value="month">Summary by month</option>
              <option value="branch">Summary by branch</option>
            </Select>
            <Button variant="secondary" size="md" disabled={exporting} onClick={() => doExport('xlsx')}>
              <FileSpreadsheet size={15} /> Excel
            </Button>
            <Button variant="secondary" size="md" disabled={exporting} onClick={() => doExport('pdf')}>
              <FileText size={15} /> PDF
            </Button>
          </>
        }
      />
      <ErrorBanner message={error} />

      <Card className="mb-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {isAdmin && (
            <Select value={branchId} onChange={(e) => resetPage(setBranchId)(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          )}
          <Select value={status} onChange={(e) => resetPage(setStatus)(e.target.value)}>
            <option value="">Any status</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </Select>
          <Select value={depositF} onChange={(e) => resetPage(setDepositF)(e.target.value)}>
            <option value="">Any deposit</option>
            <option value="with">With deposit</option>
            <option value="without">No deposit</option>
            <option value="mismatch">With difference</option>
          </Select>
          <Input type="date" value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} aria-label="From date" />
          <Input type="date" value={to} onChange={(e) => resetPage(setTo)(e.target.value)} aria-label="To date" />
        </div>
      </Card>

      <Card>
        {!data ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-7 w-7" />
          </div>
        ) : data.rows.length === 0 ? (
          <EmptyState title="No reports found" hint="Try widening the filters or clearing the date range." />
        ) : (
          <>
            <TableShell>
              <thead>
                <tr>
                  <Th>Date</Th>
                  {isAdmin && <Th>Branch</Th>}
                  <Th>Staff</Th>
                  <Th right>Gross Sales</Th>
                  <Th right>Fees</Th>
                  <Th right>Collections</Th>
                  <Th right>Txns</Th>
                  <Th right>Deposit</Th>
                  <Th right>Diff</Th>
                  <Th>Status</Th>
                  <Th>Submitted</Th>
                  <Th />
                </tr>
              </thead>
              <tbody className="divide-y divide-pine-900/5">
                {data.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-pine-50/60">
                    <Td className="whitespace-nowrap font-semibold text-pine-900">{fmtDate(dateOnly(r.reportDate))}</Td>
                    {isAdmin && (
                      <Td>
                        <span className="font-medium">{r.branch?.code}</span>{' '}
                        <span className="hidden text-inkmuted xl:inline">{r.branch?.name}</span>
                      </Td>
                    )}
                    <Td className="text-inkmuted">{r.staffName}</Td>
                    <Td right>{peso(r.grossSales)}</Td>
                    <Td right>{peso(r.totalServiceFees)}</Td>
                    <Td right>{peso(r.totalCollections)}</Td>
                    <Td right>{num(r.totalTransactions)}</Td>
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
                    <Td className="whitespace-nowrap text-xs text-inkmuted">{fmtDateTime(r.submittedAt)}</Td>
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
            <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
