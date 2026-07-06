import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, Inbox, Loader2, X } from 'lucide-react'

export const cx = clsx

/* ---------- buttons ---------- */

type BtnVariant = 'primary' | 'gold' | 'secondary' | 'danger' | 'ghost'

const BTN_VARIANTS: Record<BtnVariant, string> = {
  primary: 'bg-pine-700 text-cream hover:bg-pine-600 active:bg-pine-800',
  gold: 'bg-marigold-400 text-pine-950 hover:bg-marigold-300 active:bg-marigold-500',
  secondary: 'border border-pine-900/15 bg-cream text-pine-800 hover:bg-pine-50',
  danger: 'bg-clay-500 text-white hover:bg-clay-600',
  ghost: 'text-pine-700 hover:bg-pine-900/5',
}

export function Button({
  variant = 'primary',
  size = 'md',
  busy = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; busy?: boolean }) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine-600',
        'disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm',
        BTN_VARIANTS[variant],
        className,
      )}
      disabled={disabled || busy}
      {...rest}
    >
      {busy && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  )
}

/* ---------- surfaces ---------- */

export function Card({
  className,
  children,
  title,
  action,
}: {
  className?: string
  children: ReactNode
  title?: ReactNode
  action?: ReactNode
}) {
  return (
    <section
      className={cx(
        'rounded-xl border border-pine-900/10 bg-cream shadow-[0_1px_3px_rgba(13,59,46,0.07)]',
        className,
      )}
    >
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-pine-900/8 px-4 py-3 sm:px-5">
          <h2 className="font-display text-base font-semibold text-pine-900">{title}</h2>
          {action}
        </header>
      )}
      <div className={cx(title || action ? 'p-4 sm:p-5' : 'p-4 sm:p-5')}>{children}</div>
    </section>
  )
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-pine-900 sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-inkmuted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'pine',
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  icon?: ReactNode
  tone?: 'pine' | 'gold' | 'red' | 'plain'
}) {
  const iconTone =
    tone === 'gold'
      ? 'bg-marigold-100 text-marigold-600'
      : tone === 'red'
        ? 'bg-clay-100 text-clay-600'
        : 'bg-pine-100 text-pine-700'
  return (
    <Card className="animate-rise">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-inkmuted">{label}</p>
          <p className="tnum mt-1.5 text-lg font-semibold text-pine-950 sm:text-xl">{value}</p>
          {sub && <div className="mt-1 text-xs text-inkmuted">{sub}</div>}
        </div>
        {icon && <div className={cx('shrink-0 rounded-lg p-2', iconTone)}>{icon}</div>}
      </div>
    </Card>
  )
}

/* ---------- form controls ---------- */

const CONTROL =
  'w-full rounded-lg border border-pine-900/15 bg-white px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-inkmuted/50 focus:border-pine-500 focus:ring-2 focus:ring-pine-100 disabled:bg-paper disabled:text-inkmuted'

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(CONTROL, className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(CONTROL, 'pr-8', className)} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(CONTROL, 'min-h-20', className)} {...rest} />
}

export function Field({
  label,
  children,
  error,
  hint,
  required,
  className,
}: {
  label: string
  children: ReactNode
  error?: string
  hint?: string
  required?: boolean
  className?: string
}) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-xs font-semibold text-pine-900">
        {label} {required && <span className="text-clay-500">*</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-inkmuted">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] font-medium text-clay-600">{error}</span>}
    </label>
  )
}

/* ---------- badges & status ---------- */

type Tone = 'green' | 'amber' | 'red' | 'gray' | 'gold' | 'outline-red'

const TONES: Record<Tone, string> = {
  green: 'bg-pine-100 text-pine-800',
  amber: 'bg-marigold-100 text-marigold-600',
  red: 'bg-clay-100 text-clay-600',
  gray: 'bg-ink/5 text-inkmuted',
  gold: 'bg-marigold-400 text-pine-950',
  'outline-red': 'border border-dashed border-clay-500/60 text-clay-600',
}

export function Badge({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: Tone; label: string }> = {
    PENDING: { tone: 'amber', label: 'Pending' },
    APPROVED: { tone: 'green', label: 'Approved' },
    REJECTED: { tone: 'red', label: 'Rejected' },
    MISSING: { tone: 'outline-red', label: 'Missing' },
  }
  const m = map[status] ?? { tone: 'gray' as Tone, label: status }
  return <Badge tone={m.tone}>{m.label}</Badge>
}

/* ---------- feedback ---------- */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('animate-spin text-pine-600', className)} />
}

export function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <Spinner className="h-8 w-8" />
    </div>
  )
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="mb-4 flex items-start gap-2 rounded-lg border border-clay-500/30 bg-clay-100 px-3 py-2.5 text-sm text-clay-600">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export function SuccessBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="mb-4 flex items-start gap-2 rounded-lg border border-pine-300 bg-pine-50 px-3 py-2.5 text-sm text-pine-800">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      <Inbox className="h-8 w-8 text-pine-300" />
      <p className="text-sm font-semibold text-pine-900">{title}</p>
      {hint && <p className="max-w-sm text-xs text-inkmuted">{hint}</p>}
    </div>
  )
}

/* ---------- modal ---------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-pine-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className={cx(
          'max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-cream shadow-2xl sm:rounded-2xl',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 flex items-center justify-between border-b border-pine-900/10 bg-cream px-5 py-3.5">
          <h3 className="font-display text-lg font-semibold text-pine-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-inkmuted hover:bg-pine-900/5" aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-pine-900/10 px-5 py-3.5">{footer}</footer>}
      </div>
    </div>
  )
}

/* ---------- table helpers ---------- */

export function Th({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return (
    <th
      className={cx(
        'whitespace-nowrap px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-inkmuted',
        right && 'text-right',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function Td({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return <td className={cx('px-3 py-2.5 text-sm text-ink', right && 'tnum text-right', className)}>{children}</td>
}

export function TableShell({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-pine-900/10">{children}</table>
    </div>
  )
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number
  pageSize: number
  total: number
  onPage: (p: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (total === 0) return null
  return (
    <div className="flex items-center justify-between gap-2 border-t border-pine-900/8 px-3 pt-3 text-xs text-inkmuted">
      <span>
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total.toLocaleString()}
      </span>
      <div className="flex gap-1.5">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  )
}
