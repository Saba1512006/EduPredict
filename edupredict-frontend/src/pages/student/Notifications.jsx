import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import useStudentDashboard from '../../hooks/useStudentDashboard'

function NoticeList({ rows, type }) {
  if (!rows.length) return <div className="student-record-empty">No {type.toLowerCase()} are currently recorded for your account.</div>
  return <div className="student-notice-list">{rows.map((row, index) => (
    <article key={row.id || row.alert_key || index}>
      <div><strong>{row.title || row.reason || 'Academic notice'}</strong><p>{row.body || row.reason || 'No further details were recorded.'}</p></div>
      <span>{row.created_at ? new Date(row.created_at).toLocaleString() : 'Time not recorded'} · {row.status || row.severity || (row.read_at ? 'Read' : 'Unread')}</span>
    </article>
  ))}</div>
}

export function Notifications() {
  const { data, loading, error, retry } = useStudentDashboard()
  return (
    <PageLayout role="student">
      <PageHeader title="Notifications" description="Personal notifications and academic-risk alerts authorized for your account." />
      {loading ? <div className="student-record-state" role="status">Loading your notifications...</div> : error ? (
        <div className="student-record-state is-error" role="alert"><span>{error}</span><Button size="sm" onClick={retry}>Retry</Button></div>
      ) : (
        <div className="student-record-grid">
          <SectionCard title={`Notifications (${data?.notifications?.length || 0})`}><NoticeList rows={data?.notifications || []} type="Notifications" /></SectionCard>
          <SectionCard title={`Risk alerts (${data?.alerts?.length || 0})`}><NoticeList rows={data?.alerts || []} type="Risk alerts" /></SectionCard>
        </div>
      )}
    </PageLayout>
  )
}

export default Notifications
