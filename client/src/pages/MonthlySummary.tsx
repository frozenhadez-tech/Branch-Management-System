import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import dayjs from 'dayjs'
import { api, errMsg } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { peso, num, fmtDate, thisMonth } from '../lib/format'
import type { Branch } from '../lib/types'
import {
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  TableShell,
  Td,
  Th,
} from '../components/ui'

interface Summary {
  month: string
  days: {
    date: string
    grossSales: number
    totalServiceFees: number
    totalCollections: number
    totalTransactions: number
    deposits: number
    reports: number
  }[]
  totals: {
    grossSales: number
    totalServiceFees: number
    totalCollections: number
    totalTransactions: number
    deposits: number
    reports: number
  }
}

export default function MonthlySummary() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const [month, setMonth] = useState(thisMonth())
  const [branchId, setBranchId] = useState('')
  const [branches, setBranches] = useState<Branch[]>([])
  const [data, setData] = useState<Summary | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isAdmin) api.get('/branches').then((r) => setBranches(r.data)).catch(() => {})
  }, [isAdmin])

  useEffect(() => {
    setData(null)
    setError(null)
    api
      .get('/reports/monthly-summary', { params: { month, branchId: branchId || undefined } })
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [month, branchId])

  return (
    <div>
      <PageHeader
        title="Monthly Summary"
        sub={isAdmin ? 'Aggregated daily totals across branches' : `${user?.branchName} — daily totals`}
        actions={
          <>
            {isAdmin && (
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-auto">
                <option value="">All branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </Select>
            )}
            <Input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value)} className="w-auto" />
          </>
        }
      />
      <ErrorBanner message={error} />

      {!data ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard label="Gross Sales" value={peso(data.totals.grossSales)} />
            <StatCard label="Service Fees" value={peso(data.totals.totalServiceFees)} />
            <StatCard label="Transactions" value={num(data.totals.totalTransactions)} />
            <StatCard label="Deposits" value={peso(data.totals.deposits)} sub={`${data.totals.reports} reports filed`} />
          </div>

          <Card title={`Daily gross sales — ${dayjs(`${data.month}-01`).format('MMMM YYYY')}`}>
            {data.days.length === 0 ? (
              <EmptyState title="No reports this month" />
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.days} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(13,59,46,0.08)" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(d: string) => dayjs(d).format('D')}
                      tick={{ fontSize: 11, fill: '#5d6a62' }}
                      tickLine={false}
                      axisLine={false}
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
                      cursor={{ fill: 'rgba(13,59,46,0.06)' }}
                    />
                    <Bar dataKey="grossSales" fill="#1f4e37" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {data.days.length > 0 && (
            <Card title="Day by day">
              <TableShell>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    {isAdmin && !branchId && <Th right>Reports</Th>}
                    <Th right>Gross Sales</Th>
                    <Th right>Service Fees</Th>
                    <Th right>Collections</Th>
                    <Th right>Transactions</Th>
                    <Th right>Deposits</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine-900/5">
                  {data.days.map((d) => (
                    <tr key={d.date} className="hover:bg-pine-50/60">
                      <Td className="font-semibold text-pine-900">{fmtDate(d.date)}</Td>
                      {isAdmin && !branchId && <Td right>{d.reports}</Td>}
                      <Td right>{peso(d.grossSales)}</Td>
                      <Td right>{peso(d.totalServiceFees)}</Td>
                      <Td right>{peso(d.totalCollections)}</Td>
                      <Td right>{num(d.totalTransactions)}</Td>
                      <Td right>{peso(d.deposits)}</Td>
                    </tr>
                  ))}
                  <tr className="bg-pine-50/70 font-semibold">
                    <Td className="font-bold text-pine-900">Total</Td>
                    {isAdmin && !branchId && <Td right>{data.totals.reports}</Td>}
                    <Td right>{peso(data.totals.grossSales)}</Td>
                    <Td right>{peso(data.totals.totalServiceFees)}</Td>
                    <Td right>{peso(data.totals.totalCollections)}</Td>
                    <Td right>{num(data.totals.totalTransactions)}</Td>
                    <Td right>{peso(data.totals.deposits)}</Td>
                  </tr>
                </tbody>
              </TableShell>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
