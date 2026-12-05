import { FormEvent, useState } from 'react'
import { api, errMsg, TOKEN_KEY } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { Badge, Button, Card, ErrorBanner, Field, Input, PageHeader, SuccessBanner } from '../components/ui'

export default function SettingsPage() {
  const { user } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (next !== confirm) return setError('New passwords do not match.')
    setBusy(true)
    try {
      const r = await api.post('/auth/change-password', { currentPassword: current, newPassword: next })
      // Old tokens are revoked on the server; continue this session with the new one.
      if (r.data.token) localStorage.setItem(TOKEN_KEY, r.data.token)
      setSuccess('Password updated. Other devices have been signed out.')
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader title="Settings" sub="Your account details and security" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title="Profile">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-inkmuted">Full name</dt>
              <dd className="font-medium">{user?.fullName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-inkmuted">Username</dt>
              <dd className="tnum font-medium">{user?.username}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-inkmuted">Email</dt>
              <dd className="font-medium">{user?.email}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-inkmuted">Role</dt>
              <dd>{user?.role === 'ADMIN' ? <Badge tone="gold">Main Office · Super Admin</Badge> : <Badge tone="green">Branch User</Badge>}</dd>
            </div>
            {user?.branchName && (
              <div className="flex justify-between gap-3">
                <dt className="text-inkmuted">Branch</dt>
                <dd className="font-medium">{user.branchName}</dd>
              </div>
            )}
          </dl>
          <p className="mt-4 rounded-lg bg-pine-50 p-3 text-xs text-pine-800">
            Profile details are managed by the Main Office. Contact your administrator to change your name, email, or
            branch assignment.
          </p>
        </Card>

        <Card title="Change password">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} />
          <form onSubmit={submit} className="space-y-4">
            <Field label="Current password" required>
              <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" />
            </Field>
            <Field label="New password" required hint="At least 8 characters">
              <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" />
            </Field>
            <Field label="Confirm new password" required>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" />
            </Field>
            <Button type="submit" busy={busy}>
              Update password
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
