import React from 'react'
import { IconChalkboard, IconEdit, IconPlus, IconRefresh } from '@tabler/icons-react'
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
import './ClassManagement.css'

const EMPTY = { course_code: '', semester_id: '', section: '', room: '', max_seats: '' }

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const date = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export function ClassManagement() {
  const [state, setState] = React.useState({ loading: true, error: '', rows: [] })
  const [courses, setCourses] = React.useState([])
  const [terms, setTerms] = React.useState([])
  const [editor, setEditor] = React.useState({ open: false, row: null })
  const [form, setForm] = React.useState(EMPTY)
  const [saving, setSaving] = React.useState(false)
  const [statusChange, setStatusChange] = React.useState(null)

  const load = React.useCallback(async ({ notify = false } = {}) => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const [sectionsRes, coursesRes, termsRes] = await Promise.all([
        adminService.getClassSections(),
        adminService.getCourses(),
        adminService.getAcademicTerms(),
      ])
      setState({ loading: false, error: '', rows: sectionsRes?.data?.class_sections || [] })
      setCourses((coursesRes?.data?.courses || []).filter((c) => c.is_active))
      setTerms((termsRes?.data || []).filter((t) => t.is_active))
      if (notify) showToast.success('Class-section catalog refreshed from the database.')
    } catch (error) {
      const message = cleanError(error, 'Class-section catalog could not be loaded.')
      setState((current) => ({ ...current, loading: false, error: message }))
      if (notify) showToast.error(message)
    }
  }, [])

  React.useEffect(() => { load() }, [load])

  const openCreate = () => { setForm({ ...EMPTY, course_code: courses[0]?.course_code || '', semester_id: terms[0]?.semester_id || '' }); setEditor({ open: true, row: null }) }
  const openEdit = (row) => {
    setForm({
      course_code: row.course_code, semester_id: row.semester_id, section: row.section,
      room: row.room || '', max_seats: row.max_seats != null ? String(row.max_seats) : '',
    })
    setEditor({ open: true, row })
  }
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: key === 'section' ? event.target.value.toUpperCase() : event.target.value }))

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    const payload = {
      course_code: form.course_code, semester_id: form.semester_id, section: form.section.trim(),
      room: form.room.trim(), max_seats: form.max_seats === '' ? null : form.max_seats,
    }
    try {
      const response = editor.row ? await adminService.updateClassSection(editor.row.id, payload) : await adminService.createClassSection(payload)
      setEditor({ open: false, row: null })
      await load()
      showToast.success(response?.message || `Class section ${editor.row ? 'updated' : 'created'} successfully.`)
    } catch (error) {
      showToast.error(cleanError(error, 'Class section could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async () => {
    if (!statusChange) return
    try {
      const response = await adminService.setClassSectionStatus(statusChange.id, !Boolean(statusChange.is_active))
      setStatusChange(null)
      await load()
      showToast.success(response?.message || 'Class section status updated.')
    } catch (error) {
      showToast.error(cleanError(error, 'Class section status could not be changed.'))
    }
  }

  const active = state.rows.filter((row) => row.is_active).length
  const enrolled = state.rows.reduce((sum, row) => sum + Number(row.enrolled_count || 0), 0)

  return <PageLayout role="admin">
    <PageHeader title="Class Management" description="Create and maintain class sections (subject + semester + section) that teachers can be assigned to and students can enroll in." actions={<div className="class-page-actions"><Button type="button" variant="secondary" onClick={() => load({ notify: true })} disabled={state.loading}><IconRefresh size={17} /> Refresh</Button><Button type="button" onClick={openCreate} disabled={!courses.length || !terms.length}><IconPlus size={17} /> Add class</Button></div>} />

    <div className="class-summary"><article><span>Total class sections</span><strong>{state.rows.length}</strong><small>Persisted master records</small></article><article><span>Active choices</span><strong>{active}</strong><small>Available in teacher/student forms</small></article><article><span>Enrolled students</span><strong>{enrolled}</strong><small>Across all sections</small></article></div>

    {(!courses.length || !terms.length) && !state.loading && (
      <div className="class-governance-note" role="note"><IconChalkboard size={20} /><div><strong>{!courses.length ? 'Add a subject first' : 'No active academic term'}</strong><p>{!courses.length ? 'At least one active subject is required before a class section can be created.' : 'At least one active academic term (semester) is required before a class section can be created.'}</p></div></div>
    )}

    <SectionCard title="Persisted class-section catalog">
      {state.loading && <div className="class-state" role="status">Loading class-section records...</div>}
      {state.error && <div className="class-state is-error" role="alert"><span>{state.error}</span><Button size="sm" onClick={load}>Retry</Button></div>}
      {!state.loading && !state.error && state.rows.length === 0 && <div className="class-state">No class section has been recorded yet. Use Add class to create the first master record.</div>}
      {!state.loading && !state.error && state.rows.length > 0 && <div className="class-table-wrap"><table className="class-table"><thead><tr><th>Subject / section</th><th>Term</th><th>Room / seats</th><th>Enrollment / audit</th><th>Status</th><th>Actions</th></tr></thead><tbody>{state.rows.map((row) => <tr key={row.id}><td><strong>{row.course_code} · Section {row.section}</strong><small>{row.course_name} · {row.dept_name || 'Department not recorded'}</small></td><td><span>{row.semester_label || row.semester_id}</span></td><td><span>{row.room || 'Not recorded'}</span><small>{row.max_seats ? `${row.max_seats} max seats` : 'No seat limit recorded'}</small></td><td><span>{row.enrolled_count} enrolled · {row.assigned_teacher_count} teacher(s)</span><small>Updated: {formatDate(row.updated_at || row.created_at)}</small></td><td><span className={`class-status ${row.is_active ? 'is-active' : 'is-inactive'}`}>{row.is_active ? 'Active' : 'Inactive'}</span></td><td><div className="class-row-actions"><Button type="button" size="sm" variant="secondary" onClick={() => openEdit(row)}><IconEdit size={15} /> Edit</Button><Button type="button" size="sm" variant={row.is_active ? 'danger' : 'secondary'} onClick={() => setStatusChange(row)}>{row.is_active ? 'Deactivate' : 'Reactivate'}</Button></div></td></tr>)}</tbody></table></div>}
    </SectionCard>

    <Modal isOpen={editor.open} onClose={() => !saving && setEditor({ open: false, row: null })} title={`${editor.row ? 'Edit' : 'Add'} class section`} maxWidth="640px">
      <form className="class-form" onSubmit={save}>
        <div className="class-form-grid">
          <FormGroup><FormLabel htmlFor="class-course" required hint="Loaded from the active subject catalog.">Subject</FormLabel><Select id="class-course" value={form.course_code} onChange={change('course_code')} required><option value="" disabled>Select subject</option>{courses.map((item) => <option key={item.course_code} value={item.course_code}>{item.course_code} · {item.course_name}</option>)}</Select></FormGroup>
          <FormGroup><FormLabel htmlFor="class-term" required hint="Only active academic terms can be selected.">Academic term</FormLabel><Select id="class-term" value={form.semester_id} onChange={change('semester_id')} required><option value="" disabled>Select term</option>{terms.map((item) => <option key={item.semester_id} value={item.semester_id}>{item.label}</option>)}</Select></FormGroup>
          <FormGroup><FormLabel htmlFor="class-section" required hint="e.g. A, B or 1.">Section</FormLabel><Input id="class-section" value={form.section} onChange={change('section')} required minLength={1} maxLength={8} pattern="[A-Za-z0-9]{1,8}" placeholder="A" /></FormGroup>
          <FormGroup><FormLabel htmlFor="class-room">Room</FormLabel><Input id="class-room" value={form.room} onChange={change('room')} maxLength={64} placeholder="Optional, e.g. Room 301" /></FormGroup>
          <FormGroup className="class-form-span-2"><FormLabel htmlFor="class-seats">Maximum seats</FormLabel><Input id="class-seats" type="number" min="1" max="500" value={form.max_seats} onChange={change('max_seats')} placeholder="Optional" /></FormGroup>
        </div>
        <div className="class-form-actions"><Button type="button" variant="secondary" onClick={() => setEditor({ open: false, row: null })} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving...' : editor.row ? 'Save class' : 'Create class'}</Button></div>
      </form>
    </Modal>

    <ConfirmDialog isOpen={Boolean(statusChange)} onClose={() => setStatusChange(null)} onConfirm={changeStatus} title={`${statusChange?.is_active ? 'Deactivate' : 'Reactivate'} class section?`} message={`${statusChange?.is_active ? 'Remove' : 'Restore'} ${statusChange ? `${statusChange.course_code} Section ${statusChange.section}` : 'this class section'} ${statusChange?.is_active ? 'from assignment/enrollment dropdowns' : 'as an active choice'}? Existing enrollments and assignments remain preserved.`} confirmText={`${statusChange?.is_active ? 'Deactivate' : 'Reactivate'} class`} />
  </PageLayout>
}

export default ClassManagement
