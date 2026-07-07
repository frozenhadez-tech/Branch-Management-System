import { FormEvent, useEffect, useState } from 'react'
import { Building2, Plus } from 'lucide-react'
import { api, errMsg } from '../lib/api'
import { BUSINESS_TYPES, BUSINESS_TYPE_LABELS } from '../lib/constants'
import type { Branch, BusinessType } from '../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  TableShell,
  Td,
  Th,
} from '../components/ui'

const emptyForm = { code: '', name: '', businessType: 'TICKETING' as BusinessType, address: '', phone: '' }

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Branch | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [busy, setBusy] = useState(false)

  const load = () => {
    api
      .get('/branches')
      .then((r) => setBranches(r.data))
      .catch((e) => setError(errMsg(e)))
  }
  useEffect(load, [])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setModalError(null)
    setOpen(true)
  }
  const openEdit = (b: Branch) => {
    setEditing(b)
    setForm({ code: b.code, name: b.name, businessType: b.businessType ?? 'TICKETING', address: b.address ?? '', phone: b.phone ?? '' })
    setModalError(null)
    setOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setModalError(null)
    try {
      const payload = { ...form, address: form.address || null, phone: form.phone || null }
      if (editing) await api.put(`/branches/${editing.id}`, payload)
      else await api.post('/branches', payload)
      setOpen(false)
      load()
    } catch (err) {
      setModalError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const toggleActive = async (b: Branch) => {
    try {
      await api.put(`/branches/${b.id}`, { isActive: !b.isActive })
      load()
    } catch (err) {
      setError(errMsg(err))
    }
  }

  return (
    <div>
      <PageHeader
        title="Branches"
        sub="Manage branch locations and their status"
        actions={
          <Button onClick={openCreate}>
            <Plus size={15} /> Add branch
          </Button>
        }
      />
      <ErrorBanner message={error} />

      <Card>
        {!branches ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-7 w-7" />
          </div>
        ) : branches.length === 0 ? (
          <EmptyState title="No branches yet" hint="Add your first branch to start collecting daily reports." />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Branch</Th>
                <Th>Business</Th>
                <Th>Address</Th>
                <Th>Phone</Th>
                <Th right>Users</Th>
                <Th right>Reports</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody className="divide-y divide-pine-900/5">
              {branches.map((b) => (
                <tr key={b.id} className="hover:bg-pine-50/60">
                  <Td className="font-semibold text-pine-900">{b.code}</Td>
                  <Td>
                    <span className="flex items-center gap-2 font-medium">
                      <Building2 size={15} className="text-pine-400" /> {b.name}
                    </span>
                  </Td>
                  <Td>
                    <Badge tone="gray">{BUSINESS_TYPE_LABELS[b.businessType] ?? b.businessType}</Badge>
                  </Td>
                  <Td className="text-inkmuted">{b.address || '—'}</Td>
                  <Td className="tnum text-inkmuted">{b.phone || '—'}</Td>
                  <Td right>{b._count?.users ?? 0}</Td>
                  <Td right>{b._count?.reports ?? 0}</Td>
                  <Td>{b.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>}</Td>
                  <Td right>
                    <div className="flex justify-end gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(b)}>
                        Edit
                      </Button>
                      <Button variant={b.isActive ? 'ghost' : 'primary'} size="sm" onClick={() => toggleActive(b)}>
                        {b.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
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
        title={editing ? `Edit ${editing.name}` : 'Add branch'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button busy={busy} onClick={submit}>
              {editing ? 'Save changes' : 'Create branch'}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <ErrorBanner message={modalError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Branch code" required hint="Short unique code, e.g. BR04">
              <Input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} required minLength={2} maxLength={10} />
            </Field>
            <Field label="Branch name" required>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            </Field>
          </div>
          <Field label="Business type" required hint="Controls which services this branch reports daily">
            <Select value={form.businessType} onChange={(e) => setForm((f) => ({ ...f, businessType: e.target.value as BusinessType }))}>
              {BUSINESS_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Address">
            <Input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
