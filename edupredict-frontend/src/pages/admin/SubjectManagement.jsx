import React from 'react'
import { IconBook2, IconEdit, IconPlus, IconRefresh } from '@tabler/icons-react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import showToast from '../../components/ui/Toast'
import { adminService } from '../../services/adminService'
import './SubjectManagement.css'

const EMPTY = { code: '', name: '', dept_code: '', credits: '3', level: '300', course_type: 'Core', max_seats: '', description: '' }
const LEVELS = ['100', '200', '300', '400', '500', '600']

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const date = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export function SubjectManagement() {
  const [state, setState] = React.useState({ loading: true, error: '', rows: [] })
  const [departments, setDepartments] = React.useState([])
  const [editor, setEditor] = React.useState({ open: false, row: null })
  const [form, setForm] = React.useState(EMPTY)
  const [saving, setSaving] = React.useState(false)
  const [statusChange, setStatusChange] = React.useState(null)

  const load = React.useCallback(async ({ notify = false } = {}) => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const [coursesRes, optionsRes] = await Promise.all([
        adminService.getCourses(),
        adminService.getAccountFormOptions(),
      ])
      setState({ loading: false, error: '', rows: coursesRes?.data?.courses || [] })
      setDepartments(optionsRes?.data?.departments || [])
      if (notify) showToast.success('Subject catalog refreshed from the database.')
    } catch (error) {
      const message = cleanError(error, 'Subject catalog could not be loaded.')
      setState((current) => ({ ...current, loading: false, error: message }))
      if (notify) showToast.error(message)
    }
  }, [])

  React.useEffect(() => { load() }, [load])

  const openCreate = () => { setForm({ ...EMPTY, dept_code: departments[0]?.code || '' }); setEditor({ open: true, row: null }) }
  const openEdit = (row) => {
    setForm({
      code: row.course_code, name: row.course_name, dept_code: row.dept_code || '',
      credits: String(row.credits ?? '3'), level: row.level ? String(row.level) : '300',
      course_type: row.course_type || '', max_seats: row.max_seats != null ? String(row.max_seats) : '',
      description: row.description || '',
    })
    setEditor({ open: true, row })
  }
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: key === 'code' ? event.target.value.toUpperCase() : event.target.value }))

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    const payload = {
      code: form.code.trim(), name: form.name.trim(), dept_code: form.dept_code,
      credits: form.credits, level: form.level, course_type: form.course_type.trim(),
      max_seats: form.max_seats === '' ? null : form.max_seats, description: form.description.trim(),
    }
    try {
      const response = editor.row ? await adminService.updateCourse(editor.row.course_code, payload) : await adminService.createCourse(payload)
      setEditor({ open: false, row: null })
      await load()
      showToast.success(response?.message || `Subject ${editor.row ? 'updated' : 'created'} successfully.`)
    } catch (error) {
      showToast.error(cleanError(error, 'Subject could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async () => {
    if (!statusChange) return
    try {
      const response = await adminService.setCourseStatus(statusChange.course_code, !Boolean(statusChange.is_active))
      setStatusChange(null)
      await load()
      showToast.success(response?.message || 'Subject status updated.')
    } catch (error) {
      showToast.error(cleanError(error, 'Subject status could not be changed.'))
    }
  }

  const active = state.rows.filter((row) => row.is_active).length
  const sections = state.rows.reduce((sum, row) => sum + Number(row.section_count || 0), 0)

  return <PageLayout role="admin">
    <PageHeader title="Subject Management" description="Create and maintain the department-linked subject (course) catalog used by the teacher directory and class sections." actions={<div className="subject-page-actions"><Button type="button" variant="secondary" onClick={() => load({ notify: true })} disabled={state.loading}><IconRefresh size={17} /> Refresh</Button><Button type="button" onClick={openCreate} disabled={!departments.length}><IconPlus size={17} /> Add subject</Button></div>} />

    <div className="subject-summary"><article><span>Total subjects</span><strong>{state.rows.length}</strong><small>Persisted master records</small></article><article><span>Active choices</span><strong>{active}</strong><small>Available in teacher forms</small></article><article><span>Class sections</span><strong>{sections}</strong><small>Linked across all subjects</small></article></div>

    <div className="subject-governance-note" role="note"><IconBook2 size={20} /><div><strong>Department-aware subject catalog</strong><p>Every subject belongs to one active department. The teacher form's Primary Subject list is filtered to the teacher's selected department automatically.</p></div></div>

    <SectionCard title="Persisted subject catalog">
      {state.loading && <div className="subject-state" role="status">Loading subject records...</div>}
      {state.error && <div className="subject-state is-error" role="alert"><span>{state.error}</span><Button size="sm" onClick={load}>Retry</Button></div>}
      {!state.loading && !state.error && state.rows.length === 0 && <div className="subject-state">No subject has been recorded yet. Use Add subject to create the first master record.</div>}
      {!state.loading && !state.error && state.rows.length > 0 && <div className="subject-table-wrap"><table className="subject-table"><thead><tr><th>Code / subject</th><th>Department</th><th>Credits / level</th><th>Sections / audit</th><th>Status</th><th>Actions</th></tr></thead><tbody>{state.rows.map((row) => <tr key={row.course_code}><td><strong>{row.course_code} · {row.course_name}</strong><small>{row.description || 'No description recorded'}</small></td><td><span>{row.dept_name || 'Not recorded'}</span><small>{row.dept_code}</small></td><td><span>{row.credits} credit(s)</span><small>{row.level ? `Level ${row.level}` : 'Level not recorded'} · {row.course_type || 'Type not recorded'}</small></td><td><span>{row.section_count} section(s)</span><small>Updated: {formatDate(row.updated_at || row.created_at)}</small></td><td><span className={`subject-status ${row.is_active ? 'is-active' : 'is-inactive'}`}>{row.is_active ? 'Active' : 'Inactive'}</span></td><td><div className="subject-row-actions"><Button type="button" size="sm" variant="secondary" onClick={() => openEdit(row)}><IconEdit size={15} /> Edit</Button><Button type="button" size="sm" variant={row.is_active ? 'danger' : 'secondary'} onClick={() => setStatusChange(row)}>{row.is_active ? 'Deactivate' : 'Reactivate'}</Button></div></td></tr>)}</tbody></table></div>}
    </SectionCard>

    <Modal isOpen={editor.open} onClose={() => !saving && setEditor({ open: false, row: null })} title={`${editor.row ? 'Edit' : 'Add'} subject`} maxWidth="720px">
      <form className="subject-form" onSubmit={save}>
        <div className="subject-form-grid">
          <FormGroup><FormLabel htmlFor="subject-code" required hint={editor.row ? 'Codes are permanent because class sections may reference them.' : 'e.g. CS-302 (letters, hyphen, digits).'}>Subject code</FormLabel><Input id="subject-code" value={form.code} onChange={change('code')} required minLength={4} maxLength={10} pattern="[A-Z]{2,6}-[0-9]{2,4}" disabled={Boolean(editor.row)} placeholder="e.g. CS-401" /></FormGroup>
          <FormGroup><FormLabel htmlFor="subject-name" required>Subject name</FormLabel><Input id="subject-name" value={form.name} onChange={change('name')} required minLength={2} maxLength={160} placeholder="e.g. Advanced Algorithms" /></FormGroup>
          <FormGroup><FormLabel htmlFor="subject-department" required hint="Loaded from active department masters.">Department</FormLabel><Select id="subject-department" value={form.dept_code} onChange={change('dept_code')} required><option value="" disabled>Select department</option>{departments.map((item) => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}</Select></FormGroup>
          <FormGroup><FormLabel htmlFor="subject-credits" required>Credits</FormLabel><Input id="subject-credits" type="number" min="1" max="12" value={form.credits} onChange={change('credits')} required /></FormGroup>
          <FormGroup><FormLabel htmlFor="subject-level" required>Level</FormLabel><Select id="subject-level" value={form.level} onChange={change('level')} required>{LEVELS.map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}</Select></FormGroup>
          <FormGroup><FormLabel htmlFor="subject-type" required>Course type</FormLabel><Input id="subject-type" value={form.course_type} onChange={change('course_type')} required minLength={2} maxLength={40} placeholder="e.g. Core, Elective" /></FormGroup>
          <FormGroup className="subject-form-span-2"><FormLabel htmlFor="subject-seats">Maximum seats</FormLabel><Input id="subject-seats" type="number" min="1" max="500" value={form.max_seats} onChange={change('max_seats')} placeholder="Optional" /></FormGroup>
        </div>
        <FormGroup><FormLabel htmlFor="subject-description">Description</FormLabel><textarea id="subject-description" className="form-input subject-description" value={form.description} onChange={change('description')} maxLength={1000} placeholder="Scope or syllabus note" /></FormGroup>
        <div className="subject-form-actions"><Button type="button" variant="secondary" onClick={() => setEditor({ open: false, row: null })} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving...' : editor.row ? 'Save subject' : 'Create subject'}</Button></div>
      </form>
    </Modal>

    <ConfirmDialog isOpen={Boolean(statusChange)} onClose={() => setStatusChange(null)} onConfirm={changeStatus} title={`${statusChange?.is_active ? 'Deactivate' : 'Reactivate'} subject?`} message={`${statusChange?.is_active ? 'Remove' : 'Restore'} ${statusChange?.course_name || 'this subject'} ${statusChange?.is_active ? 'from teacher-form dropdowns' : 'as an active subject choice'}? Existing class sections and history remain preserved.`} confirmText={`${statusChange?.is_active ? 'Deactivate' : 'Reactivate'} subject`} />
  </PageLayout>
}

export default SubjectManagement
