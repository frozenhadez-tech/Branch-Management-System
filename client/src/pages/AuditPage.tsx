import { useEffect, useState } from 'react'
import { api, errMsg } from '../lib/api'
import { fmtDateTime } from '../lib/format'
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Pager,
  Select,
  Spinner,
  TableShell,
  Td,
  Th,
} from '../components/ui'

interface AuditRow {
  id: string
  action: string
  details: string | null
  branchName: string | null
  createdAt: string
  user: { fullName: string; username: string; role: string } | null
}

const ACTION_TONES: Record<string, 'green' | 'amber' | 'red' | 'gray' | 'gold'> = {
  LOGIN: 'gray',
  LOGOUT: 'gray',
  REPORT_SUBMIT: 'green',
  REPORT_EDIT: 'amber',
  REPORT_APPROVE: 'green',
  REPORT_REJECT: 'red',
  DEPOSIT_UPLOAD: 'green',
  EXPORT: 'gold',
}

export default function AuditPage() {
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ rows: AuditRow[]; total: number; pageSize: number; actions: string[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setData(null)
    api
      .get('/audit', { params: { page, action: action || undefined, from: from || undefined, to: to || undefined } })
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [page, action, from, to])

  return (
    <div>
      <PageHeader title="Audit Log" sub="Every login, submission, approval and edit — with who and when" />
      <ErrorBanner message={error} />

      <Card className="mb-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-w-2xl">
          <Select
            value={action}
            onChange={(e) => {
              setAction(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All actions</option>
            {(data?.actions ?? []).map((a) => (
              <option key={a} value={a}>
                {a.replaceAll('_', ' ')}
              </option>
            ))}
          </Select>
          <Input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              setPage(1)
            }}
            aria-label="From date"
          />
          <Input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setPage(1)
            }}
            aria-label="To date"
          />
        </div>
      </Card>

      <Card>
        {!data ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-7 w-7" />
          </div>
        ) : data.rows.length === 0 ? (
          <EmptyState title="No audit entries" hint="Try clearing the filters." />
        ) : (
          <>
            <TableShell>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>User</Th>
                  <Th>Branch</Th>
                  <Th>Action</Th>
                  <Th>Details</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pine-900/5">
                {data.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-pine-50/60">
                    <Td className="whitespace-nowrap text-xs text-inkmuted">{fmtDateTime(r.createdAt)}</Td>
                    <Td className="whitespace-nowrap">
                      <span className="font-medium">{r.user?.fullName ?? 'System'}</span>{' '}
                      {r.user && <span className="text-xs text-inkmuted">@{r.user.username}</span>}
                    </Td>
                    <Td className="whitespace-nowrap text-inkmuted">{r.branchName ?? 'Main Office'}</Td>
                    <Td>
                      <Badge tone={ACTION_TONES[r.action] ?? 'gray'}>{r.action.replaceAll('_', ' ')}</Badge>
                    </Td>
                    <Td className="max-w-md text-inkmuted">{r.details}</Td>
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
