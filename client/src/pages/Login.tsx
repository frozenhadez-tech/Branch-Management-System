import { FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Banknote, FileCheck2, Landmark, ScanLine } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, errMsg } from '../lib/api'
import { Button, ErrorBanner, Field, Input, SuccessBanner } from '../components/ui'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [forgotMode, setForgotMode] = useState(false)
  const [email, setEmail] = useState('')
  const [resetInfo, setResetInfo] = useState<{ message: string; url?: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(identifier.trim(), password)
      navigate('/')
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const submitForgot = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const r = await api.post('/auth/forgot-password', { email: email.trim() })
      setResetInfo({ message: r.data.message, url: r.data.devResetUrl })
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.1fr_1fr]">
      {/* brand panel */}
      <div className="relative overflow-hidden bg-gradient-to-br from-pine-900 via-pine-900 to-pine-950 px-8 py-10 text-cream lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <span className="pointer-events-none absolute -right-10 -top-16 select-none font-display text-[16rem] font-bold leading-none text-pine-800/40">
          ₱
        </span>
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-marigold-400 font-display text-2xl font-bold text-pine-950">
            ₱
          </div>
          <div>
            <p className="font-display text-2xl font-semibold tracking-tight">Sentro</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-pine-300">Branch Operations</p>
          </div>
        </div>

        <div className="relative mt-10 hidden lg:block">
          <h1 className="max-w-md font-display text-4xl font-semibold leading-tight">
            One counter.
            <br />
            Every branch.
            <br />
            <span className="text-marigold-300">Balanced daily.</span>
          </h1>
          <ul className="mt-8 max-w-sm space-y-4 text-sm text-pine-100/90">
            <li className="flex items-start gap-3">
              <FileCheck2 size={18} className="mt-0.5 shrink-0 text-marigold-300" />
              Daily sales reports for ticketing, bills payment, NBI clearance and printing — submitted before closing.
            </li>
            <li className="flex items-start gap-3">
              <Landmark size={18} className="mt-0.5 shrink-0 text-marigold-300" />
              Deposit slips photographed, uploaded and matched against cash on hand.
            </li>
            <li className="flex items-start gap-3">
              <Banknote size={18} className="mt-0.5 shrink-0 text-marigold-300" />
              Cash reconciliation with required explanations for every shortage or overage.
            </li>
          </ul>
        </div>

        <p className="relative mt-10 hidden text-xs text-pine-400 lg:block">
          Main Office monitoring for ticketing &amp; payment centers
        </p>
      </div>

      {/* form panel */}
      <div className="flex items-start justify-center px-5 py-10 sm:items-center sm:py-14">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-2xl font-semibold text-pine-900">
            {forgotMode ? 'Reset your password' : 'Sign in'}
          </h2>
          <p className="mb-6 mt-1 text-sm text-inkmuted">
            {forgotMode
              ? 'Enter your account email to generate a reset link.'
              : 'Use your branch or Main Office account.'}
          </p>

          <ErrorBanner message={error} />

          {forgotMode ? (
            resetInfo ? (
              <div>
                <SuccessBanner message={resetInfo.message} />
                {resetInfo.url && (
                  <p className="mb-4 rounded-lg border border-pine-900/10 bg-pine-50 p-3 text-xs text-pine-800">
                    No email service is configured, so use this direct link:{' '}
                    <Link className="font-semibold underline" to={resetInfo.url}>
                      Open reset page
                    </Link>
                  </p>
                )}
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    setForgotMode(false)
                    setResetInfo(null)
                  }}
                >
                  Back to sign in
                </Button>
              </div>
            ) : (
              <form onSubmit={submitForgot} className="space-y-4">
                <Field label="Email address" required>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
                </Field>
                <Button type="submit" busy={busy} className="w-full">
                  Generate reset link
                </Button>
                <button
                  type="button"
                  onClick={() => setForgotMode(false)}
                  className="block w-full text-center text-xs font-semibold text-pine-600 hover:underline"
                >
                  Back to sign in
                </button>
              </form>
            )
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <Field label="Username or email" required>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. maria"
                  autoComplete="username"
                  autoFocus
                  required
                />
              </Field>
              <Field label="Password" required>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Button type="submit" busy={busy} className="w-full">
                Sign in
              </Button>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(true)
                  setError(null)
                }}
                className="block w-full text-center text-xs font-semibold text-pine-600 hover:underline"
              >
                Forgot password?
              </button>
            </form>
          )}

          {import.meta.env.DEV && !forgotMode && (
            <div className="mt-8 rounded-xl border border-dashed border-pine-900/20 bg-cream p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-inkmuted">
                <ScanLine size={13} /> Demo accounts
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-ink">
                <span className="font-semibold">Main Office</span>
                <span className="tnum">admin / admin123</span>
                <span className="font-semibold">Centro Branch</span>
                <span className="tnum">maria / branch123</span>
                <span className="font-semibold">Bagumbayan</span>
                <span className="tnum">jose / branch123</span>
                <span className="font-semibold">Riverside</span>
                <span className="tnum">ana / branch123</span>
                <span className="font-semibold">Plaza Food Hub</span>
                <span className="tnum">ben / branch123</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
