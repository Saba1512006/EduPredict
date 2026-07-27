import React from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { IconBuildingCommunity, IconEdit, IconFileImport, IconPlus, IconSearch, IconShieldCheck, IconUpload } from '@tabler/icons-react'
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
import { API_BASE_URL } from '../../services/api'

const DIRECTORY = {
  teachers: { singular: 'Teacher', plural: 'Teachers', path: '/admin/users', recordsKey: 'teachers', identifier: 'employee_id', identifierLabel: 'Employee ID', add: 'addTeacher', update: 'updateTeacher' },
  students: { singular: 'Student', plural: 'Students', path: '/admin/users/students', recordsKey: 'students', identifier: 'student_id', identifierLabel: 'Student ID', add: 'addStudent', update: 'updateStudent' },
  analysts: { singular: 'Analyst', plural: 'Analysts', path: '/admin/users/analysts', recordsKey: 'analysts', identifier: 'analyst_id', identifierLabel: 'Analyst ID', add: 'addAnalyst', update: 'updateAnalyst' }
}

const EMPTY_FORM_OPTIONS = { departments: [], subjects: [], classes: [], semesters: [], student_statuses: [] }

const INITIAL_FORM = {
  name: '', email: '', password: '', department: '', status: 'Active',
  student_id: '', gender: 'Not specified', age: '', semester: '', attendance: '',
  gpa: '', lms_logins: '', study_hours: '', employee_id: '', subject: '', classes: '', analyst_id: '',
  contact_number: '', start_date: '', enrollment_date: '', batch: '', guardian_contact: '',
  performance_notes: '', extracurriculars: '', profile_notes: '', access_scope: 'department',
  assigned_tasks: '', notify_predictions: true, notify_students: true, notify_system: true,
  notify_datasets: true, photo_url: '', role_permissions: [], enrolled_courses: '',
  class_assignments: [],
  risk_level: '', risk_score: '', model_version: '', prediction_created_at: '',
  last_login_at: '', login_count: 0, audit_tracking_id: '', created_by_email: '', updated_by_email: ''
}

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function valueFor(record, ...keys) {
  for (const key of keys) if (record?.[key] !== null && record?.[key] !== undefined && record?.[key] !== '') return record[key]
  return 'Not recorded'
}

function formatDirectoryDate(value) {
  if (!value) return 'Not recorded'
  const normalized = String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

function passwordChecks(password) {
  return [
    { label: '12+ characters', met: password.length >= 12 },
    { label: 'Uppercase', met: /[A-Z]/.test(password) },
    { label: 'Lowercase', met: /[a-z]/.test(password) },
    { label: 'Number', met: /\d/.test(password) },
    { label: 'Special character', met: /[^A-Za-z0-9]/.test(password) }
  ]
}

function PasswordStrength({ password }) {
  const checks = passwordChecks(password)
  const score = checks.filter((item) => item.met).length
  const label = score <= 2 ? 'Weak' : score < 5 ? 'Improving' : 'Strong'
  return <div className="directory-password-strength" aria-live="polite">
    <div><span>Password strength: <strong>{label}</strong></span><span>{score}/5 rules</span></div>
    <progress max="5" value={score} aria-label={`Password strength ${score} of 5`} />
    <ul>{checks.map((item) => <li key={item.label} className={item.met ? 'is-met' : ''}>{item.met ? '✓' : '○'} {item.label}</li>)}</ul>
  </div>
}

function AccountForm({ type, form, setForm, editing, saving, onSubmit, onClose, photoFile, setPhotoFile, options }) {
  const navigate = useNavigate()
  const config = DIRECTORY[type]
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const toggle = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.checked }))
  const toggleAssignment = (value) => setForm((current) => ({
    ...current,
    class_assignments: current.class_assignments.includes(value)
      ? current.class_assignments.filter((item) => item !== value)
      : [...current.class_assignments, value]
  }))
  const permissions = Array.isArray(form.role_permissions) ? form.role_permissions : []
  const photoSource = form.photo_url ? `${API_BASE_URL.replace(/\/api$/i, '')}${form.photo_url}` : ''
  const selectedStudentStatus = options.student_statuses.find((item) => item.label === form.status)
  const selectedDeptCode = options.departments.find((item) => item.name === form.department)?.code
  const subjectsInDept = selectedDeptCode
    ? options.subjects.filter((item) => item.dept_code === selectedDeptCode)
    : options.subjects
  const currentSubjectMissing = Boolean(form.subject) && !subjectsInDept.some((item) => item.name === form.subject)

  return <form className="directory-form" onSubmit={onSubmit} onInvalid={(event) => event.target.setAttribute('aria-invalid', 'true')} onInput={(event) => { if (event.target.checkValidity?.()) event.target.removeAttribute('aria-invalid') }}>
    <p className="directory-form-note">{editing ? `Update this ${config.singular.toLowerCase()} profile. Password changes use the secure account-password flow.` : `Create one real ${config.singular.toLowerCase()} login and linked profile in the database.`}</p>

    <fieldset className="directory-form-section"><legend>Account identity</legend><div className="directory-form-grid">
      <FormGroup><FormLabel htmlFor="person-name" required hint="Official portal and audit display name.">Full name</FormLabel><Input id="person-name" value={form.name} onChange={change('name')} required minLength={2} autoComplete="name" maxLength={255} /></FormGroup>
      <FormGroup><FormLabel htmlFor="person-email" required hint="Must be unique; normalized and validated by the backend.">Email address</FormLabel><Input id="person-email" type="email" value={form.email} onChange={change('email')} required autoComplete="email" /></FormGroup>
      {!editing && <FormGroup className="directory-form-span-2"><FormLabel htmlFor="person-password" required hint="Hashed by the backend and never returned.">Temporary password</FormLabel><Input id="person-password" type="password" value={form.password} onChange={change('password')} required minLength={12} maxLength={128} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{12,128}" title="Use 12 or more characters with uppercase, lowercase, a number and a special character." autoComplete="new-password" /><PasswordStrength password={form.password} /></FormGroup>}
      <FormGroup><FormLabel htmlFor="person-identifier" required hint={`Unique ${config.identifierLabel.toLowerCase()} checked server-side.`}>{config.identifierLabel}</FormLabel><Input id="person-identifier" value={form[config.identifier]} onChange={change(config.identifier)} required minLength={2} maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]{1,63}" title="Use letters, numbers, dots, underscores or hyphens; start with a letter or number." /></FormGroup>
      <FormGroup><FormLabel htmlFor="person-department" required hint="Loaded from recorded departments to prevent spelling-based filtering errors.">Department</FormLabel><Select id="person-department" value={form.department} onChange={change('department')} required><option value="" disabled>Select department</option>{options.departments.map((item) => <option key={`${item.code || 'recorded'}-${item.name}`} value={item.name}>{item.name}{item.code ? ` (${item.code})` : ''}</option>)}</Select></FormGroup>
      <FormGroup><FormLabel htmlFor="person-contact" hint="Optional number for configured notification workflows.">Contact number</FormLabel><Input id="person-contact" type="tel" value={form.contact_number} onChange={change('contact_number')} placeholder="+92 300 1234567" minLength={7} maxLength={32} pattern="[+0-9() .-]{7,32}" title="Use 7 to 32 phone characters: numbers, spaces, +, parentheses, dots or hyphens." autoComplete="tel" /></FormGroup>
      <FormGroup><FormLabel htmlFor="person-start-date" hint={type === 'students' ? 'Recorded cohort enrollment date.' : 'Employment or joining date for audit context.'}>{type === 'students' ? 'Enrollment date' : 'Employment start date'}</FormLabel><Input id="person-start-date" type="date" value={type === 'students' ? form.enrollment_date : form.start_date} onChange={change(type === 'students' ? 'enrollment_date' : 'start_date')} /></FormGroup>
    </div></fieldset>

    {type === 'students' && <fieldset className="directory-form-section"><legend>Academic and support profile</legend><div className="directory-form-grid">
      <FormGroup><FormLabel htmlFor="student-gender" hint="Optional demographic value shown only to authorized roles.">Gender</FormLabel><Select id="student-gender" value={form.gender} onChange={change('gender')}><option>Not specified</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Other</option></Select></FormGroup>
      <FormGroup><FormLabel htmlFor="student-age" required hint="Validated from 10 through 100.">Age</FormLabel><Input id="student-age" type="number" min="10" max="100" value={form.age} onChange={change('age')} required /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-semester" required hint="Loaded from the active semester-level catalogue.">Semester</FormLabel><Select id="student-semester" value={form.semester} onChange={change('semester')} required><option value="" disabled>Select semester</option>{options.semesters.map((item) => <option key={item.code} value={item.label}>{item.label}</option>)}</Select></FormGroup>
      <FormGroup><FormLabel htmlFor="student-batch" hint="Cohort label such as 2026-Spring.">Batch / cohort</FormLabel><Input id="student-batch" value={form.batch} onChange={change('batch')} maxLength={64} placeholder="2026-Spring" /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-attendance" required hint="Current recorded summary from 0 to 100.">Attendance %</FormLabel><Input id="student-attendance" type="number" min="0" max="100" value={form.attendance} onChange={change('attendance')} required /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-gpa" required hint="Current GPA summary from 0 to 4.">GPA (0–4)</FormLabel><Input id="student-gpa" type="number" min="0" max="4" step="0.01" value={form.gpa} onChange={change('gpa')} required /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-logins" hint="Non-negative LMS login summary.">LMS logins</FormLabel><Input id="student-logins" type="number" min="0" value={form.lms_logins} onChange={change('lms_logins')} /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-study-hours" hint="Optional weekly study estimate.">Weekly study hours</FormLabel><Input id="student-study-hours" type="number" min="0" step="0.5" value={form.study_hours} onChange={change('study_hours')} /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-guardian" hint="Optional guardian contact for authorized support workflows.">Parent / guardian contact</FormLabel><Input id="student-guardian" type="tel" value={form.guardian_contact} onChange={change('guardian_contact')} minLength={7} maxLength={32} pattern="[+0-9() .-]{7,32}" title="Use 7 to 32 phone characters: numbers, spaces, +, parentheses, dots or hyphens." /></FormGroup>
      <FormGroup><FormLabel htmlFor="student-status" hint="Academic lifecycle only; sign-in access still uses Deactivate/Reactivate with a reason.">Profile status</FormLabel><Select id="student-status" value={form.status} onChange={change('status')} required>{options.student_statuses.map((item) => <option key={item.code} value={item.label}>{item.label}</option>)}</Select><small className="directory-field-help">{selectedStudentStatus?.description || 'Select a recorded student lifecycle status.'}</small></FormGroup>
      <FormGroup className="directory-form-span-2"><FormLabel htmlFor="student-extra" hint="Optional activities; not treated as formal enrollment.">Extra-curricular / optional activities</FormLabel><textarea id="student-extra" className="form-input directory-textarea" value={form.extracurriculars} onChange={change('extracurriculars')} maxLength={500} /></FormGroup>
      <FormGroup className="directory-form-span-2"><FormLabel htmlFor="student-notes" hint="Authorized observation notes; never converted into a prediction automatically.">Performance notes</FormLabel><textarea id="student-notes" className="form-input directory-textarea" value={form.performance_notes} onChange={change('performance_notes')} maxLength={1000} /></FormGroup>
    </div>{editing && <div className="directory-evidence-grid"><div><span>Enrolled subjects</span><strong>{form.enrolled_courses || 'Not recorded'}</strong><small>Read from formal enrollment records.</small></div><div><span>Latest ML risk</span><strong>{form.risk_level || 'Not recorded'}{form.risk_score !== '' && form.risk_score != null ? ` · ${Number(form.risk_score).toFixed(1)}` : ''}</strong><small>{form.model_version ? `${form.model_version} · ${formatDirectoryDate(form.prediction_created_at)}` : 'No saved prediction; not manually editable.'}</small></div><div><span>Login activity</span><strong>{form.login_count || 0} successful sessions</strong><small>Last login: {formatDirectoryDate(form.last_login_at)}</small></div></div>}</fieldset>}

    {type === 'teachers' && <fieldset className="directory-form-section"><legend>Teaching assignment</legend><div className="directory-form-grid">
      <FormGroup>
        <div className="directory-field-heading">
          <FormLabel htmlFor="teacher-subject" hint="Filtered to active subjects in the selected department.">Primary subject</FormLabel>
          <button type="button" className="directory-manage-link" onClick={() => navigate('/admin/subjects')}>Manage subjects</button>
        </div>
        <Select id="teacher-subject" value={form.subject} onChange={change('subject')}>
          <option value="">Not assigned</option>
          {currentSubjectMissing && <option value={form.subject}>{form.subject} (not in this department)</option>}
          {subjectsInDept.map((item) => <option key={item.code} value={item.name}>{item.name} ({item.code})</option>)}
        </Select>
        {!subjectsInDept.length && <small className="directory-field-help">No active subjects are recorded for this department yet.</small>}
      </FormGroup>
      <FormGroup>
        <div className="directory-field-heading">
          <FormLabel hint="Choose one or more recorded class sections. Each option comes from the persisted class-section catalog.">Assigned classes</FormLabel>
          <button type="button" className="directory-manage-link" onClick={() => navigate('/admin/classes')}>Manage classes</button>
        </div>
        <div className="directory-class-options" role="group" aria-label="Assigned class sections">{options.classes.length ? options.classes.map((item) => <label key={item.value} className={form.class_assignments.includes(item.value) ? 'is-selected' : ''}><input type="checkbox" checked={form.class_assignments.includes(item.value)} onChange={() => toggleAssignment(item.value)} /><span><strong>{item.course_code} - Section {item.section}</strong><small>{item.course_name} - {item.semester_label}</small></span></label>) : <p>No class sections are recorded yet. Use Manage classes to create one.</p>}</div>
        <small>{form.class_assignments.length ? `${form.class_assignments.length} recorded class section(s) selected` : 'No class section assigned'}</small>
      </FormGroup>
    </div></fieldset>}

    {type === 'analysts' && <fieldset className="directory-form-section"><legend>Analytics assignment</legend><div className="directory-form-grid">
      <FormGroup><FormLabel htmlFor="analyst-status" hint="Profile state; backend authorization stays separately enforced.">Profile status</FormLabel><Select id="analyst-status" value={form.status} onChange={change('status')}><option>Active</option><option>Inactive</option></Select></FormGroup>
      <FormGroup><FormLabel htmlFor="analyst-scope" hint="Organizational scope; never overrides RBAC.">Access scope</FormLabel><Select id="analyst-scope" value={form.access_scope} onChange={change('access_scope')}><option value="department">Assigned department</option><option value="all_authorized_datasets">All RBAC-authorized datasets</option></Select></FormGroup>
      <FormGroup className="directory-form-span-2"><FormLabel htmlFor="analyst-tasks" hint="Optional assigned predictive tasks or reports.">Assigned tasks / reports</FormLabel><textarea id="analyst-tasks" className="form-input directory-textarea" value={form.assigned_tasks} onChange={change('assigned_tasks')} maxLength={1000} /></FormGroup>
    </div></fieldset>}

    <fieldset className="directory-form-section"><legend>Permissions, notifications and audit</legend>
      <div className="directory-permission-panel"><IconShieldCheck size={20} /><div><strong>Backend-enforced {config.singular} permissions</strong><p>{permissions.length ? permissions.join(' · ') : 'No granular permission key is recorded for this role.'}</p><small>RBAC matrix controls these permissions; this form cannot override them.</small></div></div>
      <div className="directory-notification-grid">
        <label><input type="checkbox" checked={form.notify_predictions} onChange={toggle('notify_predictions')} /> {type === 'students' ? 'Personal prediction/support updates' : 'Prediction and risk alerts'}</label>
        {type === 'teachers' && <label><input type="checkbox" checked={form.notify_students} onChange={toggle('notify_students')} /> Student updates</label>}
        {type === 'analysts' && <label><input type="checkbox" checked={form.notify_datasets} onChange={toggle('notify_datasets')} /> Dataset and job updates</label>}
        <label><input type="checkbox" checked={form.notify_system} onChange={toggle('notify_system')} /> System notifications</label>
      </div>
      <FormGroup><FormLabel htmlFor="profile-notes" hint="Private administrator assignment notes; maximum 1000 characters.">Role / account notes</FormLabel><textarea id="profile-notes" className="form-input directory-textarea" value={form.profile_notes} onChange={change('profile_notes')} maxLength={1000} /></FormGroup>
      {editing && <div className="directory-audit-metadata"><span><b>Audit tracking ID:</b> {form.audit_tracking_id || 'Not recorded'}</span><span><b>Created by:</b> {form.created_by_email || 'Legacy / not recorded'}</span><span><b>Last updated by:</b> {form.updated_by_email || 'Not recorded'}</span></div>}
    </fieldset>

    <fieldset className="directory-form-section"><legend>Profile photo</legend><div className="directory-photo-field">{photoSource ? <img src={photoSource} alt={`${form.name || config.singular} profile`} /> : <div className="directory-photo-placeholder" aria-hidden="true">{(form.name || config.singular).slice(0, 1).toUpperCase()}</div>}<div><FormLabel htmlFor="profile-photo" hint="Optional genuine PNG, JPEG or WebP; content checked server-side."><IconUpload size={15} /> Upload profile photo</FormLabel><Input id="profile-photo" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setPhotoFile(event.target.files?.[0] || null)} /><small>{photoFile?.name || 'No new file selected'} · maximum 2 MB{!editing && photoFile ? ' · uploaded once the account is created' : ''}</small></div></div></fieldset>

    <div className="directory-form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : `${editing ? 'Save' : 'Create'} ${config.singular}`}</Button></div>
  </form>
}

function DirectoryTable({ rows, type, onEdit, onStatusChange }) {
  const config = DIRECTORY[type]
  if (!rows.length) return <div className="directory-empty">No matching {config.plural.toLowerCase()} were found.</div>
  return <div className="directory-table-scroll"><table className="directory-table"><thead><tr><th>{config.identifierLabel}</th><th>Name / audit ID</th><th>Email</th><th>Department</th><th>{type === 'teachers' ? 'Subject / classes' : 'Status / last login'}</th><th className="directory-actions-heading">Actions</th></tr></thead><tbody>{rows.map((row) => {
    const accountActive = row.account_active !== 0 && row.account_active !== false
    const stableRowKey = `${type}:${row.id ?? 'profile'}:${row.user_id ?? 'legacy'}:${row[config.identifier] ?? 'record'}`
    return <tr key={stableRowKey}><td><strong>{valueFor(row, config.identifier)}</strong></td><td>{valueFor(row, 'name', 'full_name')}<small className="directory-cell-note">{row.audit_tracking_id || 'Legacy account'}</small></td><td>{valueFor(row, 'email')}</td><td>{valueFor(row, 'department', 'course')}</td><td>{type === 'teachers' ? <><span>{valueFor(row, 'subject')}</span><small className="directory-cell-note">{valueFor(row, 'classes')}</small></> : type === 'students' ? <><span>{valueFor(row, 'status')}</span><small className="directory-cell-note">Account access: {accountActive ? 'Active' : 'Inactive'} · Last login: {formatDirectoryDate(row.last_login_at)}</small></> : <><span>{accountActive ? valueFor(row, 'status') : 'Inactive'}</span><small className="directory-cell-note">Last login: {formatDirectoryDate(row.last_login_at)}</small></>}</td><td><div className="directory-row-actions"><Button type="button" variant="secondary" size="sm" onClick={() => onEdit(row)} aria-label={`Edit ${row.name}`}><IconEdit size={15} /> Edit</Button><Button type="button" variant={accountActive ? 'danger' : 'secondary'} size="sm" onClick={() => onStatusChange({ row, active: !accountActive })} aria-label={`${accountActive ? 'Deactivate' : 'Reactivate'} ${row.name}`}>{accountActive ? 'Deactivate' : 'Reactivate'}</Button></div></td></tr>
  })}</tbody></table></div>
}

function formForRecord(row) {
  const preferences = row.notification_preferences || {}
  const dateOnly = (value) => value ? String(value).slice(0, 10) : ''
  const text = (key, fallback = '') => row[key] == null ? fallback : String(row[key])
  return {
    ...INITIAL_FORM, ...row,
    name: text('name', text('full_name')), email: text('email'), password: '',
    department: text('department', text('course', INITIAL_FORM.department)),
    status: text('status', INITIAL_FORM.status), gender: text('gender', INITIAL_FORM.gender),
    semester: text('semester', INITIAL_FORM.semester), contact_number: text('contact_number'),
    profile_notes: text('profile_notes'), student_id: text('student_id'),
    employee_id: text('employee_id'), analyst_id: text('analyst_id'),
    subject: text('subject'), classes: text('classes'), batch: text('batch'),
    guardian_contact: text('guardian_contact'), performance_notes: text('performance_notes'),
    extracurriculars: text('extracurriculars'), assigned_tasks: text('assigned_tasks'),
    access_scope: text('access_scope', INITIAL_FORM.access_scope),
    photo_url: text('photo_url'), enrolled_courses: text('enrolled_courses'),
    class_assignments: text('class_assignment_keys').split(',').map((value) => value.trim()).filter(Boolean),
    age: row.age == null ? '' : String(row.age),
    attendance: row.attendance == null ? '' : String(row.attendance), gpa: row.gpa == null ? '' : String(row.gpa),
    lms_logins: row.lms_logins == null ? '' : String(row.lms_logins), study_hours: row.study_hours == null ? '' : String(row.study_hours),
    start_date: dateOnly(row.start_date), enrollment_date: dateOnly(row.enrollment_date),
    notify_predictions: preferences.email_predictions ?? true,
    notify_students: preferences.email_students ?? true,
    notify_system: preferences.email_system ?? true,
    notify_datasets: preferences.email_datasets ?? true,
    role_permissions: row.role_permissions || []
  }
}

function AccountImportPanel({ type, importer, setImporter, onValidate, onConfirm, onClose }) {
  const config = DIRECTORY[type]
  const accountType = type === 'teachers' ? 'teacher' : 'analyst'
  const validation = importer.validation
  const previewColumns = accountType === 'teacher'
    ? ['row_number', 'full_name', 'email', 'employee_id', 'department', 'subject']
    : ['row_number', 'full_name', 'email', 'analyst_id', 'department', 'status', 'access_scope']
  const required = accountType === 'teacher'
    ? 'full_name, email, temporary_password, employee_id, department'
    : 'full_name, email, temporary_password, analyst_id, department'

  return <div className="account-import-panel">
    <div className="account-import-notice"><IconFileImport size={20} /><div><strong>Real account CSV import</strong><p>This creates login accounts, not educational ML records. Student academic CSVs continue to use Data Ingestion.</p></div></div>
    <div className="account-import-requirements"><strong>Required columns</strong><code>{required}</code><span>UTF-8 CSV · maximum 5 MB · passwords are validated but never returned in preview or Audit Logs.</span>{accountType === 'teacher' && <span>Optional assigned_classes values must use recorded class keys; blank is allowed and classes can be assigned later.</span>}</div>
    <FormGroup><FormLabel htmlFor="account-import-file" required hint={`Select a ${accountType} account CSV. Unsupported files are rejected by the backend.`}>CSV file</FormLabel><Input id="account-import-file" type="file" accept=".csv,text/csv" onChange={(event) => setImporter((current) => ({ ...current, file: event.target.files?.[0] || null, validation: null }))} /></FormGroup>
    {importer.file && <div className="account-import-file"><strong>{importer.file.name}</strong><span>{(importer.file.size / 1024).toFixed(1)} KB</span></div>}
    <div className="directory-form-actions"><Button type="button" variant="secondary" onClick={onClose} disabled={importer.validating || importer.confirming}>Cancel</Button><Button type="button" onClick={onValidate} disabled={!importer.file || importer.validating || importer.confirming}>{importer.validating ? 'Validating…' : 'Validate CSV'}</Button></div>

    {validation && <div className="account-import-results">
      <div className="account-import-stats" aria-label="CSV validation counts"><div><span>Total</span><strong>{validation.total_rows}</strong></div><div className="is-valid"><span>Ready</span><strong>{validation.valid_rows}</strong></div><div className="is-invalid"><span>Rejected</span><strong>{validation.invalid_rows}</strong></div><div><span>Duplicates</span><strong>{validation.duplicate_rows}</strong></div><div><span>Existing</span><strong>{validation.existing_conflicts}</strong></div></div>
      {validation.mapped_aliases?.length > 0 && <div className="account-import-aliases"><strong>Column aliases applied</strong><span>{validation.mapped_aliases.map((item) => `${item.source} → ${item.normalized}`).join(' · ')}</span></div>}
      {validation.warnings?.map((warning) => <div key={warning} className="account-import-warning">{warning}</div>)}
      <div><h4>Valid account preview</h4>{validation.preview_rows?.length ? <div className="directory-table-scroll"><table className="directory-table"><thead><tr>{previewColumns.map((column) => <th key={column}>{column.replaceAll('_', ' ')}</th>)}</tr></thead><tbody>{validation.preview_rows.map((row) => <tr key={row.row_number}>{previewColumns.map((column) => <td key={column}>{row[column] || 'Not recorded'}</td>)}</tr>)}</tbody></table></div> : <p className="directory-empty">No valid accounts are ready to import.</p>}</div>
      {validation.rejected_rows?.length > 0 && <div><h4>Rejected-row preview</h4><div className="account-import-rejections">{validation.rejected_rows.map((row) => <article key={row.row_number}><strong>CSV row {row.row_number}</strong><span>{row.reasons.join(' ')}</span></article>)}</div></div>}
      <div className="account-import-confirm"><div><strong>Explicit confirmation required</strong><p>{validation.valid_rows} valid {config.plural.toLowerCase()} will be created in one database transaction. Rejected rows will not be inserted.</p></div><Button type="button" onClick={onConfirm} disabled={!validation.valid_rows || importer.confirming}>{importer.confirming ? 'Importing…' : `Confirm import ${validation.valid_rows}`}</Button></div>
    </div>}
  </div>
}

export function AdminDirectory() {
  const navigate = useNavigate()
  const location = useLocation()
  const { tab = 'users' } = useParams()
  const selected = location.pathname.endsWith('/students') || tab === 'students' ? 'students' : tab === 'analysts' ? 'analysts' : 'teachers'
  const config = DIRECTORY[selected]
  const [state, setState] = React.useState({ loading: true, error: '', students: [], teachers: [], analysts: [] })
  const [formOptions, setFormOptions] = React.useState(EMPTY_FORM_OPTIONS)
  const [query, setQuery] = React.useState('')
  const [editor, setEditor] = React.useState({ open: false, row: null })
  const [form, setForm] = React.useState(INITIAL_FORM)
  const [photoFile, setPhotoFile] = React.useState(null)
  const [saving, setSaving] = React.useState(false)
  const [statusChange, setStatusChange] = React.useState(null)
  const [statusReason, setStatusReason] = React.useState('')
  const [importer, setImporter] = React.useState({ open: false, file: null, validation: null, validating: false, confirming: false })

  const load = React.useCallback(async ({ notify = false } = {}) => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    const [students, teachers, analysts, options] = await Promise.allSettled([adminService.getStudents(), adminService.getTeachers(), adminService.getAnalysts(), adminService.getAccountFormOptions()])
    const failures = [students, teachers, analysts].filter((result) => result.status === 'rejected')
    setState({ loading: false, error: failures.length === 3 ? cleanError(failures[0]?.reason, 'The user directory could not be loaded from the backend.') : '', students: students.status === 'fulfilled' ? students.value.data || [] : [], teachers: teachers.status === 'fulfilled' ? teachers.value.data || [] : [], analysts: analysts.status === 'fulfilled' ? analysts.value.data || [] : [] })
    setFormOptions(options.status === 'fulfilled' ? options.value.data || EMPTY_FORM_OPTIONS : EMPTY_FORM_OPTIONS)
    if (notify) {
      if (failures.length || options.status === 'rejected') showToast.error('Directory refresh incomplete. Some backend records could not be loaded.')
      else showToast.success('Directory refreshed from the backend successfully.')
    }
  }, [])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => {
    setQuery('')
    setEditor({ open: false, row: null })
    setStatusChange(null)
    setImporter({ open: false, file: null, validation: null, validating: false, confirming: false })
  }, [selected])

  const openCreate = () => {
    const preferred = formOptions.departments.find((item) => item.name === 'Computer Science')
    const activeStatus = formOptions.student_statuses.find((item) => item.code === 'ACTIVE')
    setPhotoFile(null)
    setForm({
      ...INITIAL_FORM,
      department: preferred?.name || formOptions.departments[0]?.name || '',
      semester: selected === 'students' ? formOptions.semesters[0]?.label || '' : '',
      status: selected === 'students' ? activeStatus?.label || '' : 'Active'
    })
    setEditor({ open: true, row: null })
  }
  const openEdit = (row) => { setPhotoFile(null); setForm(formForRecord(row)); setEditor({ open: true, row }) }
  const openStatusChange = (change) => { setStatusReason(change.active ? 'Access restored by administrator.' : ''); setStatusChange(change) }

  const notificationPreferences = () => ({ email_predictions: Boolean(form.notify_predictions), email_students: Boolean(form.notify_students), email_system: Boolean(form.notify_system), email_datasets: Boolean(form.notify_datasets) })
  const payload = () => {
    const numberOrNull = (value) => String(value ?? '').trim() === '' ? null : Number(value)
    const common = { name: form.name.trim(), email: form.email.trim(), department: form.department.trim(), contact_number: form.contact_number.trim(), start_date: form.start_date, profile_notes: form.profile_notes.trim(), notification_preferences: notificationPreferences() }
    if (!editor.row) common.password = form.password
    if (selected === 'students') return { ...common, student_id: form.student_id.trim(), gender: form.gender, age: numberOrNull(form.age), semester: form.semester, attendance: numberOrNull(form.attendance), gpa: numberOrNull(form.gpa), lms_logins: numberOrNull(form.lms_logins), study_hours: numberOrNull(form.study_hours), status: form.status, enrollment_date: form.enrollment_date, batch: form.batch.trim(), guardian_contact: form.guardian_contact.trim(), performance_notes: form.performance_notes.trim(), extracurriculars: form.extracurriculars.trim() }
    if (selected === 'teachers') {
      const labels = form.class_assignments.map((value) => formOptions.classes.find((item) => item.value === value)?.label).filter(Boolean)
      return { ...common, employee_id: form.employee_id.trim(), subject: form.subject.trim(), classes: labels.join(', '), class_assignments: form.class_assignments }
    }
    return { ...common, analyst_id: form.analyst_id.trim(), status: form.status, access_scope: form.access_scope, assigned_tasks: form.assigned_tasks.trim() }
  }

  const saveAccount = async (event) => {
    event.preventDefault()
    if (!editor.row && !passwordChecks(form.password).every((item) => item.met)) { showToast.error('Temporary password must satisfy all five security rules.'); return }
    if (photoFile && photoFile.size > 2 * 1024 * 1024) { showToast.error('Profile photo must be 2 MB or smaller.'); return }
    setSaving(true)
    try {
      const method = editor.row ? config.update : config.add
      const response = editor.row ? await adminService[method](editor.row.user_id, payload()) : await adminService[method](payload())
      if (response?.status && response.status !== 'success') throw new Error(response.message || 'The account could not be saved.')
      let photoError = null
      const targetUserId = editor.row ? editor.row.user_id : response?.user_id
      if (targetUserId && photoFile) {
        try { await adminService.uploadUserPhoto(targetUserId, photoFile) } catch (error) { photoError = cleanError(error, 'Profile saved, but the photo could not be uploaded.') }
      }
      const wasEditing = Boolean(editor.row)
      setEditor({ open: false, row: null }); setPhotoFile(null); await load()
      showToast.success(`${config.singular} ${wasEditing ? 'updated' : 'created'} successfully.`)
      if (photoError) showToast.error(photoError)
    } catch (error) { showToast.error(cleanError(error, `The ${config.singular.toLowerCase()} could not be saved.`)) } finally { setSaving(false) }
  }

  const updateAccountStatus = async () => {
    const change = statusChange
    const reason = statusReason.trim()
    if (!change || (!change.active && reason.length < 3)) return
    try {
      const response = await adminService.setUserStatus(change.row.user_id, change.active, reason)
      if (response?.status && response.status !== 'success') throw new Error(response.message || 'The account status could not be changed.')
      showToast.success(response?.message || `${config.singular} account updated successfully.`); await load()
    } catch (error) { showToast.error(cleanError(error, `The ${config.singular.toLowerCase()} account status could not be changed.`)) } finally { setStatusChange(null); setStatusReason('') }
  }

  const openImport = () => setImporter({ open: true, file: null, validation: null, validating: false, confirming: false })
  const closeImport = () => !importer.validating && !importer.confirming && setImporter({ open: false, file: null, validation: null, validating: false, confirming: false })
  const validateImport = async () => {
    if (!importer.file) return
    setImporter((current) => ({ ...current, validating: true, validation: null }))
    try {
      const response = await adminService.validateAccountImport(selected === 'teachers' ? 'teacher' : 'analyst', importer.file)
      setImporter((current) => ({ ...current, validating: false, validation: response.data }))
      showToast.success('CSV validation completed. Review the backend counts before confirming.')
    } catch (error) {
      setImporter((current) => ({ ...current, validating: false }))
      showToast.error(cleanError(error, 'The account CSV could not be validated.'))
    }
  }
  const confirmImport = async () => {
    if (!importer.file || !importer.validation?.checksum || !importer.validation?.valid_rows) return
    setImporter((current) => ({ ...current, confirming: true }))
    try {
      const response = await adminService.confirmAccountImport(selected === 'teachers' ? 'teacher' : 'analyst', importer.file, importer.validation.checksum)
      await load()
      setImporter({ open: false, file: null, validation: null, validating: false, confirming: false })
      showToast.success(response.message || `${response.data?.inserted || 0} accounts imported successfully.`)
    } catch (error) {
      setImporter((current) => ({ ...current, confirming: false }))
      showToast.error(cleanError(error, 'The account import failed. No partial accounts were saved.'))
    }
  }

  const records = state[config.recordsKey]
  const referencesReady = formOptions.departments.length > 0 && (
    selected !== 'students' || (formOptions.semesters.length > 0 && formOptions.student_statuses.length > 0)
  )
  const normalizedQuery = query.trim().toLowerCase()
  const filtered = records.filter((row) => !normalizedQuery || [row.name, row.email, row[config.identifier], row.department, row.audit_tracking_id].some((value) => String(value || '').toLowerCase().includes(normalizedQuery)))

  return <PageLayout role="admin">
    <PageHeader title={`${config.singular} Account Management`} description="Complete role profiles with backend validation, RBAC evidence, notification preferences, soft deactivation and searchable audit metadata." actions={<div className="directory-header-actions"><Button type="button" variant="secondary" onClick={() => navigate('/admin/departments')}><IconBuildingCommunity size={17} /> Manage departments</Button>{selected !== 'students' && <Button type="button" variant="secondary" onClick={openImport}><IconFileImport size={17} /> Import CSV</Button>}<Button type="button" onClick={openCreate} disabled={!referencesReady}><IconPlus size={17} /> Add {config.singular}</Button></div>} />
    <div className="directory-summary" aria-label="Account totals"><div><strong>{state.teachers.length}</strong><span>Teachers</span></div><div><strong>{state.students.length}</strong><span>Students</span></div><div><strong>{state.analysts.length}</strong><span>Analysts</span></div></div>
    <div className="directory-tabs" role="tablist" aria-label="Account type">{Object.entries(DIRECTORY).map(([key, item]) => <button key={key} type="button" role="tab" aria-selected={selected === key} onClick={() => navigate(item.path)}>{item.plural}</button>)}</div>
    <div className="directory-toolbar"><div className="directory-search"><IconSearch size={17} aria-hidden="true" /><Input aria-label={`Search ${config.plural.toLowerCase()}`} placeholder={`Search ${config.plural.toLowerCase()} by name, ID, email, department or audit ID`} value={query} onChange={(event) => setQuery(event.target.value)} /></div><Button type="button" variant="secondary" onClick={() => load({ notify: true })} disabled={state.loading}>Refresh directory</Button></div>
    {state.loading ? <div className="directory-state" role="status">Loading verified directory records…</div> : state.error ? <div className="directory-state is-error" role="alert"><span>{state.error}</span><Button size="sm" onClick={() => load({ notify: true })}>Retry</Button></div> : <SectionCard key={selected} title={`${config.plural} (${filtered.length})`}><DirectoryTable key={`directory-${selected}`} rows={filtered} type={selected} onEdit={openEdit} onStatusChange={openStatusChange} /></SectionCard>}
    <Modal isOpen={editor.open} onClose={() => !saving && setEditor({ open: false, row: null })} title={`${editor.row ? 'Edit' : 'Add'} ${config.singular}`} maxWidth="900px"><AccountForm type={selected} form={form} setForm={setForm} editing={Boolean(editor.row)} saving={saving} onSubmit={saveAccount} onClose={() => setEditor({ open: false, row: null })} photoFile={photoFile} setPhotoFile={setPhotoFile} options={formOptions} /></Modal>
    <Modal isOpen={importer.open} onClose={closeImport} title={`Import ${config.plural} from CSV`} maxWidth="1000px"><AccountImportPanel type={selected} importer={importer} setImporter={setImporter} onValidate={validateImport} onConfirm={confirmImport} onClose={closeImport} /></Modal>
    <ConfirmDialog isOpen={Boolean(statusChange)} onClose={() => { setStatusChange(null); setStatusReason('') }} onConfirm={updateAccountStatus} title={`${statusChange?.active ? 'Reactivate' : 'Deactivate'} ${config.singular} account?`} message={`${statusChange?.active ? 'Restore sign-in access for' : 'Block sign-in access for'} ${statusChange?.row?.name || 'this account'}? Existing profile, academic, prediction and audit history will be preserved.`} confirmText={`${statusChange?.active ? 'Reactivate' : 'Deactivate'} account`} confirmDisabled={!statusChange?.active && statusReason.trim().length < 3}>
      <label className="directory-status-reason"><span>{statusChange?.active ? 'Restoration note' : 'Deactivation reason'} <b>*</b></span><textarea value={statusReason} onChange={(event) => setStatusReason(event.target.value)} required={!statusChange?.active} minLength={3} maxLength={500} aria-invalid={Boolean(statusChange && !statusChange.active && statusReason.length > 0 && statusReason.trim().length < 3)} placeholder="Record the reason for this account status change" /><small>{statusReason.length}/500 · saved in the account and Audit Logs</small></label>
    </ConfirmDialog>
  </PageLayout>
}

export default AdminDirectory
