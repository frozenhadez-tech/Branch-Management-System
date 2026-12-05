import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FileSpreadsheet, FileText } from 'lucide-react'
import dayjs from 'dayjs'
import { api, downloadFile, errMsg } from '../lib/api'
import { CATEGORY_LABELS, CHART_COLORS } from '../lib/constants'
import { peso, num, thisMonth } from '../lib/format'
import { Button, Card, ErrorBanner, PageHeader, Select, Spinner, StatCard } from '../components/ui'

interface Charts {
  daily: { date: string; grossSales: number; deposits: number }[]
  monthly: { month: string; grossSales: number; transactions: number }[]
  byBranch: { code: string; name: string; grossSales: number; transactions: number }[]
  categories: { category: string; transactions: number; income: number; volume: number }[]
  currentMonth: string
}

const tooltipStyle = {
  borderRadius: 10,
  border: '1px solid rgba(13,59,46,0.15)',
  background: '#fdfbf5',
  fontSize: 12,
}

export default function Analytics() {
  const [data, setData] = useState<Charts | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expCategory, setExpCategory] = useState('NBI')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    api
      .get('/dashboard/admin/charts')
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [])

  const exportCategory = async (format: 'xlsx' | 'pdf') => {
    setExporting(true)
    try {
      await downloadFile('/exports/category', { category: expCategory, format, month: thisMonth() })
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setExporting(false)
    }
  }

  const cat = (key: string) => data?.categories.find((c) => c.category === key)

  return (
    <div>
      <PageHeader title="Analytics" sub="Trends across branches and service lines" />
      <ErrorBanner message={error} />

      {!data ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              label="NBI Clearance (this month)"
              value={num(cat('NBI')?.transactions ?? 0)}
              sub={`${peso(cat('NBI')?.income ?? 0)} income`}
            />
            <StatCard
              label="Bills Payment (this month)"
              value={num(cat('BILLS')?.transactions ?? 0)}
              sub={`${peso(cat('BILLS')?.volume ?? 0)} collected`}
            />
            <StatCard
              label="Encoders — heads (this month)"
              value={num(cat('TICKETING')?.transactions ?? 0)}
              sub={`${peso(cat('TICKETING')?.income ?? 0)} sales`}
            />
            <StatCard
              label="Printing (this month)"
              value={num(cat('PRINTING')?.transactions ?? 0)}
              sub={`${peso(cat('PRINTING')?.income ?? 0)} sales`}
            />
            <StatCard
              label="Driving School (this month)"
              value={num(cat('DRIVING')?.transactions ?? 0)}
              sub={`${peso(cat('DRIVING')?.income ?? 0)} course fees`}
            />
            <StatCard
              label="Salon (this month)"
              value={num(cat('SALON')?.transactions ?? 0)}
              sub={`${peso(cat('SALON')?.income ?? 0)} sales`}
            />
            <StatCard
              label="Food & Beverage — orders (this month)"
              value={num(cat('FOOD')?.transactions ?? 0)}
              sub={`${peso(cat('FOOD')?.income ?? 0)} sales`}
            />
          </div>

          <Card title="Monthly gross sales — last 12 months">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthly} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(13,59,46,0.08)" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(m: string) => dayjs(`${m}-01`).format("MMM 'YY")}
                    tick={{ fontSize: 11, fill: '#5d6a62' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tickFormatter={(n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))}
                    tick={{ fontSize: 11, fill: '#5d6a62' }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <Tooltip
                    formatter={(v: number) => [peso(v), 'Gross sales']}
                    labelFormatter={(m: string) => dayjs(`${m}-01`).format('MMMM YYYY')}
                    contentStyle={tooltipStyle}
                    cursor={{ fill: 'rgba(13,59,46,0.06)' }}
                  />
                  <Bar dataKey="grossSales" fill="#1f4e37" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title={`Sales per branch — ${dayjs(`${data.currentMonth}-01`).format('MMMM YYYY')}`}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byBranch} layout="vertical" margin={{ top: 5, right: 10, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(13,59,46,0.08)" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))}
                      tick={{ fontSize: 11, fill: '#5d6a62' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis type="category" dataKey="code" tick={{ fontSize: 12, fill: '#1d2521' }} tickLine={false} axisLine={false} width={52} />
                    <Tooltip
                      formatter={(v: number) => [peso(v), 'Gross sales']}
                      labelFormatter={(code: string) => data.byBranch.find((b) => b.code === code)?.name ?? code}
                      contentStyle={tooltipStyle}
                      cursor={{ fill: 'rgba(13,59,46,0.06)' }}
                    />
                    <Bar dataKey="grossSales" radius={[0, 4, 4, 0]}>
                      {data.byBranch.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={`Transactions by service — ${dayjs(`${data.currentMonth}-01`).format('MMMM YYYY')}`}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.categories} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(13,59,46,0.08)" vertical={false} />
                    <XAxis
                      dataKey="category"
                      tickFormatter={(c: string) => CATEGORY_LABELS[c] ?? c}
                      tick={{ fontSize: 10, fill: '#5d6a62' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#5d6a62' }} tickLine={false} axisLine={false} width={40} />
                    <Tooltip
                      formatter={(v: number) => [num(v), 'Transactions']}
                      labelFormatter={(c: string) => CATEGORY_LABELS[c] ?? c}
                      contentStyle={tooltipStyle}
                      cursor={{ fill: 'rgba(13,59,46,0.06)' }}
                    />
                    <Bar dataKey="transactions" fill="#e8a33d" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card title="Service line reports" action={<span className="text-xs text-inkmuted">Current month, all branches</span>}>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className="w-auto">
                <option value="NBI">NBI Clearance Report</option>
                <option value="BILLS">Bills Payment Report</option>
                <option value="TICKETING">Encoders Report</option>
                <option value="PRINTING">Printing Report</option>
                <option value="DRIVING">Driving School Report</option>
                <option value="SALON">Salon Report</option>
                <option value="FOOD">Food &amp; Beverage Report</option>
                <option value="OTHER">Other Income Report</option>
              </Select>
              <Button variant="secondary" disabled={exporting} onClick={() => exportCategory('xlsx')}>
                <FileSpreadsheet size={15} /> Excel
              </Button>
              <Button variant="secondary" disabled={exporting} onClick={() => exportCategory('pdf')}>
                <FileText size={15} /> PDF
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
