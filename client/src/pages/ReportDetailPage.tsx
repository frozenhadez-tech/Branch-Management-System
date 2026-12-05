import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CheckCircle2, PenSquare, XCircle, ZoomIn } from 'lucide-react'
import { api, errMsg } from '../lib/api'
import { openSlip, useSlipUrl } from '../lib/slip'
import { useAuth } from '../context/AuthContext'
import { CATEGORY_META } from '../lib/constants'
import { dateOnly, fmtDate, fmtDateTime, peso, num } from '../lib/format'
import type { Report } from '../lib/types'
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  Spinner,
  StatusBadge,
  SuccessBanner,
  TableShell,
  Td,
  Textarea,
  Th,
  cx,
} from '../components/ui'

export default function ReportDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const isAdmin = user?.role === 'ADMIN'

  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(
    (location.state as { saved?: boolean } | null)?.saved ? 'Report saved and submitted for review.' : null,
  )
  const [busy, setBusy] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [slipOpen, setSlipOpen] = useState(false)
  const slipIsImage = Boolean(report?.depositSlipPath && /\.(jpe?g|png)$/i.test(report.depositSlipPath))
  const slip = useSlipUrl(report?.id, slipIsImage, report?.depositUploadedAt)

  useEffect(() => {
    setReport(null)
    setError(null)
    api
      .get(`/reports/${id}`)
      .then((r) => setReport(r.data))
      .catch((e) => setError(errMsg(e)))
  }, [id])

  const grouped = useMemo(
    () =>
      CATEGORY_META.map((meta) => ({
        meta,
        items: report?.items?.filter((i) => i.category === meta.key) ?? [],
      })).filter((g) => g.items.length > 0),
    [report],
  )

  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api.post(`/reports/${report!.id}/approve`)
      setReport(r.data)
      setSuccess('Report approved.')
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const reject = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api.post(`/reports/${report!.id}/reject`, { reason: rejectReason })
      setReport(r.data)
      setRejectOpen(false)
      setSuccess('Report rejected — the branch has been notified.')
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  if (!report) {
    return (
      <div>
        <ErrorBanner message={error} />
        {!error && (
          <div className="flex justify-center py-20">
            <Spinner className="h-8 w-8" />
          </div>
        )}
      </div>
    )
  }

  const dateStr = dateOnly(report.reportDate)
  const isImageSlip = slipIsImage
  const balanced = report.depositAmount != null && Math.abs(report.depositDifference) < 0.01
  const canEdit = user?.role === 'BRANCH' && report.status !== 'APPROVED'

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {fmtDate(dateStr)} <StatusBadge status={report.status} />
          </span>
        }
        sub={
          <>
            {report.branch?.code} {report.branch?.name} · Staff: {report.staffName} · Submitted {fmtDateTime(report.submittedAt)}
          </>
        }
        actions={
          <>
            {canEdit && (
              <Link to={`/daily-report?date=${dateStr}`}>
                <Button variant="secondary">
                  <PenSquare size={15} /> Edit report
                </Button>
              </Link>
            )}
            {isAdmin && report.status === 'PENDING' && (
              <>
                <Button variant="danger" disabled={busy} onClick={() => setRejectOpen(true)}>
                  <XCircle size={15} /> Reject
                </Button>
                <Button variant="primary" busy={busy} onClick={approve}>
                  <CheckCircle2 size={15} /> Approve
                </Button>
              </>
            )}
          </>
        }
      />
      <SuccessBanner message={success} />
      <ErrorBanner message={error} />

      {report.status === 'REJECTED' && report.rejectionReason && (
        <div className="mb-4 rounded-xl border border-clay-500/40 bg-clay-100/70 px-4 py-3 text-sm text-clay-600">
          <span className="font-bold">Rejected{report.reviewedBy ? ` by ${report.reviewedBy.fullName}` : ''}:</span>{' '}
          {report.rejectionReason}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem] xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          {grouped.length === 0 && (
            <Card>
              <p className="text-sm text-inkmuted">No sales lines were recorded on this report.</p>
            </Card>
          )}
          {grouped.map(({ meta, items }) => (
            <Card key={meta.key} title={meta.label}>
              <TableShell>
                <thead>
                  <tr>
                    <Th>{meta.nameLabel ?? 'Service'}</Th>
                    <Th right>{meta.txnLabel}</Th>
                    <Th right>{meta.amountLabel}</Th>
                    {meta.feeLabel && <Th right>{meta.feeLabel}</Th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine-900/5">
                  {items.map((it, i) => (
                    <tr key={i}>
                      <Td className="font-medium">{it.service}</Td>
                      <Td right>{num(it.transactions)}</Td>
                      <Td right>{peso(it.amount)}</Td>
                      {meta.feeLabel && <Td right>{peso(it.serviceFee)}</Td>}
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            </Card>
          ))}

          {(report.ftjsApplicants?.length ?? 0) > 0 && (
            <Card
              title={
                <span>
                  First Time Job Seekers{' '}
                  <span className="ml-1 text-xs font-normal text-inkmuted">Free NBI clearance (RA 11261)</span>
                </span>
              }
            >
              <TableShell>
                <thead>
                  <tr>
                    <Th>Applicant name</Th>
                    <Th>Contact number</Th>
                    <Th>Address</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine-900/5">
                  {report.ftjsApplicants!.map((f, i) => (
                    <tr key={i}>
                      <Td className="font-medium">{f.fullName}</Td>
                      <Td className="tnum">{f.contactNumber || '—'}</Td>
                      <Td className="text-inkmuted">{f.address || '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
              <p className="mt-2 text-right text-xs font-semibold text-pine-800">
                {report.ftjsApplicants!.length} applicant{report.ftjsApplicants!.length === 1 ? '' : 's'} — ₱0.00 (free)
              </p>
            </Card>
          )}

          {(report.expenses?.length ?? 0) > 0 && (
            <Card title="Expenses">
              <TableShell>
                <thead>
                  <tr>
                    <Th>Category</Th>
                    <Th>Description</Th>
                    <Th right>Amount</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine-900/5">
                  {report.expenses!.map((e, i) => (
                    <tr key={i}>
                      <Td>
                        <Badge tone="gray">{e.category}</Badge>
                      </Td>
                      <Td>{e.description}</Td>
                      <Td right>{peso(e.amount)}</Td>
                    </tr>
                  ))}
                  <tr>
                    <Td className="font-semibold">Total</Td>
                    <Td />
                    <Td right className="font-semibold">
                      {peso(report.totalExpenses)}
                    </Td>
                  </tr>
                </tbody>
              </TableShell>
            </Card>
          )}

          {report.remarks && (
            <Card title="Daily remarks">
              <p className="whitespace-pre-wrap text-sm text-ink">{report.remarks}</p>
            </Card>
          )}
        </div>

        <div className="space-y-5 lg:sticky lg:top-20">
          <div className="receipt-edge rounded-xl border border-pine-900/10 bg-cream p-5 shadow-[0_1px_3px_rgba(13,59,46,0.07)]">
            <p className="mb-3 border-b border-dashed border-pine-900/20 pb-2 text-center font-display text-sm font-semibold uppercase tracking-[0.2em] text-pine-900">
              Daily Summary
            </p>
            {[
              ['Gross Sales', peso(report.grossSales)],
              ['Service Fees', peso(report.totalServiceFees)],
              ['Collections', peso(report.totalCollections)],
              ['Transactions', num(report.totalTransactions)],
              ['Cash on Hand', peso(report.cashOnHand)],
              ['Less Expenses', `- ${peso(report.totalExpenses)}`],
            ].map(([l, v]) => (
              <div key={l as string} className="flex items-baseline justify-between gap-2 py-1">
                <span className="text-xs uppercase tracking-wide text-inkmuted">{l}</span>
                <span className="tnum text-sm">{v}</span>
              </div>
            ))}
            <div className="my-2 border-t border-dashed border-pine-900/20" />
            <div className="flex items-baseline justify-between gap-2 py-1 font-semibold text-pine-950">
              <span className="text-xs uppercase tracking-wide">Cash to Deposit</span>
              <span className="tnum text-sm">{peso(report.cashToDeposit)}</span>
            </div>
            {report.depositAmount != null && (
              <>
                <div className="flex items-baseline justify-between gap-2 py-1">
                  <span className="text-xs uppercase tracking-wide text-inkmuted">Actual Deposit</span>
                  <span className="tnum text-sm">{peso(report.depositAmount)}</span>
                </div>
                <div
                  className={cx(
                    'flex items-baseline justify-between gap-2 py-1 font-semibold',
                    balanced ? 'text-pine-700' : 'text-clay-600',
                  )}
                >
                  <span className="text-xs uppercase tracking-wide">
                    {balanced ? 'Difference' : report.depositDifference < 0 ? 'Shortage' : 'Overage'}
                  </span>
                  <span className="tnum text-sm">{balanced ? '₱0.00 ✓' : peso(report.depositDifference)}</span>
                </div>
                {report.discrepancyReason && (
                  <p className="mt-2 rounded-lg bg-marigold-100/60 p-2.5 text-xs text-marigold-600">
                    <span className="font-bold">Reason:</span> {report.discrepancyReason}
                  </p>
                )}
              </>
            )}
          </div>

          <Card title="Bank deposit">
            {report.depositAmount == null ? (
              <p className="text-sm text-inkmuted">No deposit was recorded with this report.</p>
            ) : (
              <dl className="space-y-2 text-sm">
                {[
                  ['Amount', peso(report.depositAmount)],
                  ['Bank', report.bankName ?? '—'],
                  ['Date', report.depositDate ? fmtDate(dateOnly(report.depositDate)) : '—'],
                  ['Time', report.depositTime || '—'],
                  ['Reference', report.depositReference || '—'],
                ].map(([l, v]) => (
                  <div key={l as string} className="flex justify-between gap-3">
                    <dt className="text-inkmuted">{l}</dt>
                    <dd className="tnum font-medium text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-4 border-t border-pine-900/8 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-inkmuted">Deposit slip</p>
              {!report.depositSlipPath ? (
                <Badge tone="amber">Not uploaded</Badge>
              ) : isImageSlip ? (
                <button type="button" onClick={() => setSlipOpen(true)} className="group relative block w-full overflow-hidden rounded-lg border border-pine-900/10">
                  {slip.url ? (
                    <img src={slip.url} alt="Deposit slip" className="max-h-48 w-full object-cover" />
                  ) : (
                    <span className="flex h-32 items-center justify-center text-xs text-inkmuted">
                      {slip.failed ? 'Could not load the slip.' : <Spinner className="h-5 w-5" />}
                    </span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-pine-950/0 text-cream opacity-0 transition group-hover:bg-pine-950/40 group-hover:opacity-100">
                    <ZoomIn size={22} />
                  </span>
                </button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openSlip(report.id).catch((e) => setError(errMsg(e)))}
                >
                  Open PDF slip
                </Button>
              )}
              {report.depositUploadedAt && (
                <p className="mt-1.5 text-[11px] text-inkmuted">Uploaded {fmtDateTime(report.depositUploadedAt)}</p>
              )}
            </div>
          </Card>

          <Card title="Review trail">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-inkmuted">Submitted by</dt>
                <dd className="font-medium">{report.submittedBy?.fullName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-inkmuted">Submitted at</dt>
                <dd className="font-medium">{fmtDateTime(report.submittedAt)}</dd>
              </div>
              {report.reviewedBy && (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-inkmuted">Reviewed by</dt>
                    <dd className="font-medium">{report.reviewedBy.fullName}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-inkmuted">Reviewed at</dt>
                    <dd className="font-medium">{fmtDateTime(report.reviewedAt)}</dd>
                  </div>
                </>
              )}
            </dl>
          </Card>
        </div>
      </div>

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject this report?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" busy={busy} disabled={rejectReason.trim().length < 3} onClick={reject}>
              Reject report
            </Button>
          </>
        }
      >
        <Field label="Reason (sent to the branch)" required>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Deposit slip is unreadable — please re-upload a clearer photo."
            autoFocus
          />
        </Field>
      </Modal>

      {isImageSlip && (
        <Modal open={slipOpen} onClose={() => setSlipOpen(false)} title={`Deposit slip — ${fmtDate(dateStr)}`} wide>
          {slip.url && <img src={slip.url} alt="Deposit slip enlarged" className="mx-auto max-h-[75vh] rounded-lg" />}
        </Modal>
      )}
    </div>
  )
}
