import { FormEvent, useEffect, useState } from 'react'
import { KeyRound, Plus } from 'lucide-react'
import { api, errMsg } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import type { Branch, User } from '../lib/types'
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  SuccessBanner,
  TableShell,
  Td,
  Th,
} from '../components/ui'

const emptyForm = { username: '', email: '', fullName: '', password: '', role: 'BRANCH', branchId: '' }

export default function UsersPage() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<User[] | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [modalError, setModalError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [pwUser, setPwUser] = useState<User | null>(null)
  const [pwValue, setPwValue] = useState('')

  const load = () => {
    api
      .get('/users')
      .then((r) => setUsers(r.data))
      .catch((e) => setError(errMsg(e)))
  }
  useEffect(() => {
    load()
    api.get('/branches').then((r) => setBranches(r.data)).catch(() => {})
  }, [])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setModalError(null)
    setOpen(true)
  }
  const openEdit = (u: User) => {
    setEditing(u)
    setForm({ username: u.username, email: u.email, fullName: u.fullName, password: '', role: u.role, branchId: u.branchId ?? '' })
    setModalError(null)
    setOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setModalError(null)
    try {
      const base = {
        username: form.username.trim(),
        email: form.email.trim(),
        fullName: form.fullName.trim(),
        role: form.role,
        branchId: form.role === 'BRANCH' ? form.branchId || null : null,
      }
      if (editing) await api.put(`/users/${editing.id}`, base)
      else await api.post('/users', { ...base, password: form.password })
      setOpen(false)
      load()
    } catch (err) {
      setModalError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const toggleActive = async (u: User) => {
    setError(null)
    try {
      await api.put(`/users/${u.id}`, { isActive: !u.isActive })
      load()
    } catch (err) {
      setError(errMsg(err))
    }
  }

  const resetPassword = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setModalError(null)
    try {
      await api.post(`/users/${pwUser!.id}/password`, { password: pwValue })
      setSuccess(`Password updated for ${pwUser!.username}.`)
      setPwUser(null)
      setPwValue('')
    } catch (err) {
      setModalError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Users"
        sub="Main Office and branch account access"
        actions={
          <Button onClick={openCreate}>
            <Plus size={15} /> Add user
          </Button>
        }
      />
      <SuccessBanner message={success} />
      <ErrorBanner message={error} />

      <Card>
        {!users ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-7 w-7" />
          </div>
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Username</Th>
                <Th>Email</Th>
                <Th>Role</Th>
                <Th>Branch</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody className="divide-y divide-pine-900/5">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-pine-50/60">
                  <Td className="font-medium">
                    {u.fullName}
                    {u.id === me?.id && <span className="ml-1.5 text-xs text-inkmuted">(you)</span>}
                  </Td>
                  <Td className="tnum">{u.username}</Td>
                  <Td className="text-inkmuted">{u.email}</Td>
                  <Td>{u.role === 'ADMIN' ? <Badge tone="gold">Main Office</Badge> : <Badge tone="green">Branch</Badge>}</Td>
                  <Td className="text-inkmuted">{u.branch ? `${u.branch.code} — ${u.branch.name}` : '—'}</Td>
                  <Td>{u.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Deactivated</Badge>}</Td>
                  <Td right>
                    <div className="flex justify-end gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(u)}>
                        Edit
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => { setPwUser(u); setPwValue(''); setModalError(null) }}>
                        <KeyRound size={13} />
                      </Button>
                      {u.id !== me?.id && (
                        <Button variant={u.isActive ? 'ghost' : 'primary'} size="sm" onClick={() => toggleActive(u)}>
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.username}` : 'Add user'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button busy={busy} onClick={submit}>
              {editing ? 'Save changes' : 'Create user'}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <ErrorBanner message={modalError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required>
              <Input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} required />
            </Field>
            <Field label="Username" required>
              <Input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} required minLength={3} />
            </Field>
          </div>
          <Field label="Email" required>
            <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required />
          </Field>
          {!editing && (
            <Field label="Password" required hint="At least 8 characters">
              <Input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required minLength={8} />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Role" required>
              <Select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
                <option value="BRANCH">Branch user</option>
                <option value="ADMIN">Main Office (Super Admin)</option>
              </Select>
            </Field>
            {form.role === 'BRANCH' && (
              <Field label="Branch" required>
                <Select value={form.branchId} onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))} required>
                  <option value="">Select branch…</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        open={pwUser != null}
        onClose={() => setPwUser(null)}
        title={`Reset password — ${pwUser?.username ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPwUser(null)}>
              Cancel
            </Button>
            <Button busy={busy} disabled={pwValue.length < 8} onClick={resetPassword}>
              Set new password
            </Button>
          </>
        }
      >
        <form onSubmit={resetPassword}>
          <ErrorBanner message={modalError} />
          <Field label="New password" required hint="At least 8 characters — share it with the user securely.">
            <Input type="text" value={pwValue} onChange={(e) => setPwValue(e.target.value)} minLength={8} autoFocus />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
