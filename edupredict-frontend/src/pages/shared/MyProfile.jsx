import React from 'react'
import { IconAt, IconCalendar, IconId, IconShieldCheck, IconUserCircle } from '@tabler/icons-react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import showToast from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { normalizeRole } from '../../navigation/navigationConfig'
import { profileService } from '../../services/profileService'
import { API_BASE_URL } from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import './MyProfile.css'

const MEDIA_ORIGIN = API_BASE_URL.replace(/\/api$/i, '')

const ROLE_LABELS = {
  super_admin: 'Administrator',
  faculty_teacher: 'Teacher',
  student: 'Student',
  analyst: 'Analyst',
  analyst_agent: 'Analyst'
}

const EMPTY_FORM = {
  name: '', department: '', contact_number: '', start_date: '',
  email_predictions: false, email_students: false, email_system: false, email_datasets: false
}

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function formatDate(value, dateOnly = false) {
  if (!value) return 'Not recorded'
  const source = dateOnly ? `${String(value).slice(0, 10)}T00:00:00` : (String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`)
  const parsed = new Date(source)
  return Number.isNaN(parsed.getTime()) ? String(value) : (dateOnly ? parsed.toLocaleDateString() : parsed.toLocaleString())
}

function formFromProfile(profile) {
  const preferences = profile?.notification_preferences || {}
  return {
    ...EMPTY_FORM,
    name: profile?.name || '',
    department: profile?.department || '',
    contact_number: profile?.contact_number || '',
    start_date: String(profile?.start_date || '').slice(0, 10),
    email_predictions: Boolean(preferences.email_predictions),
    email_students: Boolean(preferences.email_students),
    email_system: Boolean(preferences.email_system),
    email_datasets: Boolean(preferences.email_datasets)
  }
}

export function MyProfile() {
  const { user } = useAuth()
  const portalRole = normalizeRole(user?.role) || 'admin'
  const setUser = useAuthStore((state) => state.setUser)
  const [state, setState] = React.useState({ loading: true, saving: false, error: '', profile: null, departments: [] })
  const [form, setForm] = React.useState(EMPTY_FORM)

  const load = React.useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await profileService.getProfile()
      const profile = response?.data?.profile
      setState({ loading: false, saving: false, error: '', profile, departments: response?.data?.departments || [] })
      setForm(formFromProfile(profile))
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: cleanError(error, 'Your profile could not be loaded from the backend.') }))
    }
  }, [])

  React.useEffect(() => { load() }, [load])

  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }))
  const isAdmin = state.profile?.role === 'super_admin'
  const photoSrc = state.profile?.photo_url ? `${MEDIA_ORIGIN}${state.profile.photo_url}` : ''

  const save = async (event) => {
    event.preventDefault()
    if (!isAdmin) return
    setState((current) => ({ ...current, saving: true }))
    const payload = {
      contact_number: form.contact_number.trim(),
      start_date: form.start_date,
      notification_preferences: {
        email_predictions: form.email_predictions,
        email_students: form.email_students,
        email_system: form.email_system,
        email_datasets: form.email_datasets
      }
    }
    if (isAdmin) {
      payload.name = form.name.trim()
      payload.department = form.department
    }
    try {
      const response = await profileService.updateProfile(payload)
      const profile = response?.data?.profile
      setState((current) => ({ ...current, saving: false, profile }))
      setForm(formFromProfile(profile))
      setUser({ ...user, name: profile.name, department: profile.department })
      showToast.success(response?.message || 'Profile updated successfully.')
    } catch (error) {
      setState((current) => ({ ...current, saving: false }))
      showToast.error(cleanError(error, 'Your profile could not be updated.'))
    }
  }

  return <PageLayout role={portalRole}>
    <PageHeader title="My Profile" description="Your authenticated account identity, role assignment, login activity and notification preferences from the database." actions={<Button type="button" variant="secondary" onClick={load} disabled={state.loading}>Refresh profile</Button>} />

    {state.loading && <div className="profile-page-state" role="status">Loading your persisted account profile...</div>}
    {state.error && <div className="profile-page-state is-error" role="alert"><span>{state.error}</span><Button size="sm" onClick={load}>Retry</Button></div>}
    {!state.loading && !state.error && state.profile && <>
      <section className="profile-identity-card">
        <div className="profile-identity-avatar">
          {photoSrc
            ? <img src={photoSrc} alt={`${state.profile.name} profile photo`} className="profile-identity-photo" />
            : <span aria-hidden="true">{state.profile.name?.slice(0, 1).toUpperCase() || 'U'}</span>}
        </div>
        <div><span className="profile-verified"><IconShieldCheck size={16} /> Authenticated database account</span><h2>{state.profile.name}</h2><p>{ROLE_LABELS[state.profile.role] || state.profile.role} · {state.profile.department || 'Department not recorded'}</p></div>
        <span className={`profile-account-status ${state.profile.is_active ? 'is-active' : 'is-inactive'}`}>{state.profile.is_active ? 'Active account' : 'Inactive account'}</span>
      </section>

      <div className="profile-page-grid">
        <SectionCard title="Account evidence">
          <dl className="profile-evidence-list">
            <div><dt><IconAt size={17} /> Email</dt><dd>{state.profile.email}</dd></div>
            <div><dt><IconId size={17} /> Audit tracking ID</dt><dd>{state.profile.audit_tracking_id}</dd></div>
            <div><dt><IconUserCircle size={17} /> Role identifier</dt><dd>{state.profile.role_identifier || 'Not applicable'}</dd></div>
            <div><dt><IconCalendar size={17} /> Account created</dt><dd>{formatDate(state.profile.created_at)}</dd></div>
            <div><dt>Last successful login</dt><dd>{formatDate(state.profile.last_login_at)}</dd></div>
            <div><dt>Recorded login count</dt><dd>{state.profile.login_count ?? 0}</dd></div>
            <div><dt>Last profile update</dt><dd>{formatDate(state.profile.updated_at)}</dd></div>
            <div><dt>Created by</dt><dd>{state.profile.created_by_email || 'Legacy / not recorded'}</dd></div>
          </dl>
        </SectionCard>

        <SectionCard title={isAdmin ? 'Editable profile settings' : 'Profile details (administrator-managed)'}>
          {!isAdmin && <p className="profile-managed-note" role="note">This information is maintained by an administrator. To request a change to your details, contact an administrator through Support &amp; Feedback.</p>}
          <form className="profile-settings-form" onSubmit={save}>
            <FormGroup><FormLabel htmlFor="profile-name" hint={isAdmin ? 'Updates the administrator display name and audit attribution.' : 'Identity is managed by an administrator.'}>Full name</FormLabel><Input id="profile-name" value={form.name} onChange={change('name')} disabled={!isAdmin} required={isAdmin} minLength={2} maxLength={255} /></FormGroup>
            <FormGroup><FormLabel htmlFor="profile-email">Email address</FormLabel><Input id="profile-email" value={state.profile.email} disabled /></FormGroup>
            <FormGroup><FormLabel htmlFor="profile-department" hint={isAdmin ? 'Loaded from active department masters.' : 'Department assignment is administrator-managed.'}>Department</FormLabel>{isAdmin ? <Select id="profile-department" value={form.department} onChange={change('department')} required>{state.departments.map((item) => <option key={item.dept_code} value={item.dept_name}>{item.dept_name} ({item.dept_code})</option>)}</Select> : <Input id="profile-department" value={form.department || 'Not recorded'} disabled />}</FormGroup>
            <FormGroup><FormLabel htmlFor="profile-contact">Contact number</FormLabel><Input id="profile-contact" value={form.contact_number || (isAdmin ? '' : 'Not recorded')} onChange={change('contact_number')} placeholder="+92 300 1234567" maxLength={32} disabled={!isAdmin} /></FormGroup>
            <FormGroup className="profile-form-span-2"><FormLabel htmlFor="profile-start-date">{state.profile.role === 'student' ? 'Enrollment date' : 'Joining / start date'}</FormLabel><Input id="profile-start-date" type="date" value={form.start_date} onChange={change('start_date')} disabled={!isAdmin} /></FormGroup>
            <fieldset className="profile-notification-settings"><legend>Notification preferences</legend>{[
              ['email_system', 'System and account updates'],
              ['email_predictions', 'Prediction and risk updates'],
              ['email_students', 'Student activity updates'],
              ['email_datasets', 'Dataset and pipeline updates']
            ].map(([key, label]) => <label key={key}><input type="checkbox" checked={form[key]} onChange={change(key)} disabled={!isAdmin} /><span>{label}</span></label>)}</fieldset>
            {isAdmin
              ? <div className="profile-save-row"><p>Role, email and access status cannot be changed from this self-service page.</p><Button type="submit" disabled={state.saving}>{state.saving ? 'Saving...' : 'Save profile'}</Button></div>
              : <div className="profile-save-row"><p>Your account details and notification preferences are set by an administrator and are read-only here.</p></div>}
          </form>
        </SectionCard>
      </div>
    </>}
  </PageLayout>
}

export default MyProfile