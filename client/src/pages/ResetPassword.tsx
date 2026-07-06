import { FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errMsg } from '../lib/api'
import { Button, ErrorBanner, Field, Input, SuccessBanner } from '../components/ui'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password !== confirm) return setError('Passwords do not match.')
    setBusy(true)
    try {
      await api.post('/auth/reset-password', { token, password })
      setDone(true)
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-2xl border border-pine-900/10 bg-cream p-6 shadow-sm">
        <h1 className="font-display text-2xl font-semibold text-pine-900">Set a new password</h1>
        <p className="mb-5 mt-1 text-sm text-inkmuted">Choose a password with at least 8 characters.</p>
        <ErrorBanner message={!token ? 'This reset link is missing its token.' : error} />
        {done ? (
          <div>
            <SuccessBanner message="Password updated. You can now sign in." />
            <Link to="/login">
              <Button className="w-full">Go to sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label="New password" required>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
            </Field>
            <Field label="Confirm new password" required>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} required />
            </Field>
            <Button type="submit" busy={busy} disabled={!token} className="w-full">
              Update password
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
