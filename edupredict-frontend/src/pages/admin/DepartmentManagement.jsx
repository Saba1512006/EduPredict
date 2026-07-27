import React from 'react'
import { IconBuildingCommunity, IconEdit, IconPlus, IconRefresh } from '@tabler/icons-react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import showToast from '../../components/ui/Toast'
import { adminService } from '../../services/adminService'
import './DepartmentManagement.css'

const EMPTY = { code: '', name: '', faculty: '', head_name: '', description: '' }

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const date = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export function DepartmentManagement() {
  const [state, setState] = React.useState({ loading: true, error: '', rows: [] })
  const [editor, setEditor] = React.useState({ open: false, row: null })
  const [form, setForm] = React.useState(EMPTY)
  const [saving, setSaving] = React.useState(false)
  const [statusChange, setStatusChange] = React.useState(null)

  const load = React.useCallback(async ({ notify = false } = {}) => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await adminService.getDepartments()
      setState({ loading: false, error: '', rows: response?.data?.departments || [] })
      if (notify) showToast.success('Department catalog refreshed from the database.')
    } catch (error) {
      const message = cleanError(error, 'Department catalog could not be loaded.')
      setState((current) => ({ ...current, loading: false, error: message }))
      if (notify) showToast.error(message)
    }
  }, [])

  React.useEffect(() => { load() }, [load])

  const openCreate = () => { setForm(EMPTY); setEditor({ open: true, row: null }) }
  const openEdit = (row) => {
    setForm({ code: row.dept_code, name: row.dept_name, faculty: row.faculty, head_name: row.head_name || '', description: row.description || '' })
    setEditor({ open: true, row })
  }
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: key === 'code' ? event.target.value.toUpperCase() : event.target.value }))

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    const payload = { code: form.code.trim(), name: form.name.trim(), faculty: form.faculty.trim(), head_name: form.head_name.trim(), description: form.description.trim() }
    try {
      const response = editor.row ? await adminService.updateDepartment(editor.row.dept_code, payload) : await adminService.createDepartment(payload)
      setEditor({ open: false, row: null })
      await load()
      showToast.success(response?.message || `Department ${editor.row ? 'updated' : 'created'} successfully.`)
    } catch (error) {
      showToast.error(cleanError(error, 'Department could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async () => {
    if (!statusChange) return
    try {
      const response = await adminService.setDepartmentStatus(statusChange.dept_code, !Boolean(statusChange.is_active))
      setStatusChange(null)
      await load()
      showToast.success(response?.message || 'Department status updated.')
    } catch (error) {
      showToast.error(cleanError(error, 'Department status could not be changed.'))
    }
  }

  const active = state.rows.filter((row) => row.is_active).length
  const linked = state.rows.reduce((sum, row) => sum + Number(row.user_count || 0), 0)

  return <PageLayout role="admin">
    <PageHeader title="Department Management" description="Create and maintain the real department master list used by teacher, student, analyst and administrator forms." actions={<div className="department-page-actions"><Button type="button" variant="secondary" onClick={() => load({ notify: true })} disabled={state.loading}><IconRefresh size={17} /> Refresh</Button><Button type="button" onClick={openCreate}><IconPlus size={17} /> Add department</Button></div>} />

    <div className="department-summary"><article><span>Total departments</span><strong>{state.rows.length}</strong><small>Persisted master records</small></article><article><span>Active choices</span><strong>{active}</strong><small>Available in account forms</small></article><article><span>Linked accounts</span><strong>{linked}</strong><small>Existing user assignments</small></article></div>

    <div className="department-governance-note" role="note"><IconBuildingCommunity size={20} /><div><strong>One controlled source for department names</strong><p>Deactivation removes a department from new-account dropdowns without deleting or rewriting historical accounts. Renaming synchronizes linked role profiles transactionally.</p></div></div>

    <SectionCard title="Persisted department catalog">
      {state.loading && <div className="department-state" role="status">Loading department records...</div>}
      {state.error && <div className="department-state is-error" role="alert"><span>{state.error}</span><Button size="sm" onClick={load}>Retry</Button></div>}
      {!state.loading && !state.error && state.rows.length === 0 && <div className="department-state">No department has been recorded yet. Use Add department to create the first master record.</div>}
      {!state.loading && !state.error && state.rows.length > 0 && <div className="department-table-wrap"><table className="department-table"><thead><tr><th>Code / department</th><th>Faculty and head</th><th>Linked records</th><th>Status / audit</th><th>Actions</th></tr></thead><tbody>{state.rows.map((row) => <tr key={row.dept_code}><td><strong>{row.dept_code} · {row.dept_name}</strong><small>{row.description || 'No description recorded'}</small></td><td><span>{row.faculty}</span><small>{row.head_name || 'Head not recorded'}</small></td><td><span>{row.user_count} user account(s)</span><small>{row.student_count} students · {row.teacher_count} teachers · {row.analyst_count} analysts</small></td><td><span className={`department-status ${row.is_active ? 'is-active' : 'is-inactive'}`}>{row.is_active ? 'Active' : 'Inactive'}</span><small>Updated: {formatDate(row.updated_at || row.created_at)}</small></td><td><div className="department-row-actions"><Button type="button" size="sm" variant="secondary" onClick={() => openEdit(row)}><IconEdit size={15} /> Edit</Button><Button type="button" size="sm" variant={row.is_active ? 'danger' : 'secondary'} onClick={() => setStatusChange(row)}>{row.is_active ? 'Deactivate' : 'Reactivate'}</Button></div></td></tr>)}</tbody></table></div>}
    </SectionCard>

    <Modal isOpen={editor.open} onClose={() => !saving && setEditor({ open: false, row: null })} title={`${editor.row ? 'Edit' : 'Add'} department`} maxWidth="720px"><form className="department-form" onSubmit={save}><div className="department-form-grid"><FormGroup><FormLabel htmlFor="department-code" required hint={editor.row ? 'Codes are permanent because courses may reference them.' : '2–16 uppercase letters, numbers or hyphens.'}>Department code</FormLabel><Input id="department-code" value={form.code} onChange={change('code')} required minLength={2} maxLength={16} pattern="[A-Z][A-Z0-9-]{1,15}" disabled={Boolean(editor.row)} placeholder="e.g. BBA" /></FormGroup><FormGroup><FormLabel htmlFor="department-name" required>Department name</FormLabel><Input id="department-name" value={form.name} onChange={change('name')} required minLength={2} maxLength={120} placeholder="e.g. Business Administration" /></FormGroup><FormGroup><FormLabel htmlFor="department-faculty" required>Faculty / school</FormLabel><Input id="department-faculty" value={form.faculty} onChange={change('faculty')} required minLength={2} maxLength={120} placeholder="e.g. Faculty of Management" /></FormGroup><FormGroup><FormLabel htmlFor="department-head">Department head</FormLabel><Input id="department-head" value={form.head_name} onChange={change('head_name')} maxLength={255} placeholder="Optional recorded name" /></FormGroup></div><FormGroup><FormLabel htmlFor="department-description">Description</FormLabel><textarea id="department-description" className="form-input department-description" value={form.description} onChange={change('description')} maxLength={1000} placeholder="Scope, programme or governance note" /></FormGroup><div className="department-form-actions"><Button type="button" variant="secondary" onClick={() => setEditor({ open: false, row: null })} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving...' : editor.row ? 'Save department' : 'Create department'}</Button></div></form></Modal>

    <ConfirmDialog isOpen={Boolean(statusChange)} onClose={() => setStatusChange(null)} onConfirm={changeStatus} title={`${statusChange?.is_active ? 'Deactivate' : 'Reactivate'} department?`} message={`${statusChange?.is_active ? 'Remove' : 'Restore'} ${statusChange?.dept_name || 'this department'} ${statusChange?.is_active ? 'from new account dropdowns' : 'as an active account-form choice'}? Existing users and academic history remain preserved.`} confirmText={`${statusChange?.is_active ? 'Deactivate' : 'Reactivate'} department`} />
  </PageLayout>
}

export default DepartmentManagement