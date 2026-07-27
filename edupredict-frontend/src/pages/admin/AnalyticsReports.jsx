import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import DataExportButton from '../../components/data/DataExportButton'
import Select from '../../components/ui/Select'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import showToast from '../../components/ui/Toast'

export function AnalyticsReports() {
  const [reportType, setReportType] = useState('student_risk')

  const reportData = [
    { studentId: 'ST1001', name: 'Zainab Ahmed', gpa: 3.82, attendance: 95, clicks: 420, risk: 'Low' },
    { studentId: 'ST1002', name: 'Bilal Hassan', gpa: 2.30, attendance: 65, clicks: 140, risk: 'High' },
    { studentId: 'ST1003', name: 'Sara Ali', gpa: 3.12, attendance: 82, clicks: 290, risk: 'Medium' }
  ]

  const reportHeaders = {
    studentId: 'Student ID',
    name: 'Student Name',
    gpa: 'GPA',
    attendance: 'Attendance',
    clicks: 'LMS Clicks',
    risk: 'Risk Flag'
  }

  return (
    <PageLayout role="admin">
      <div id="report-view-container">
        <PageHeader 
          title="Analytics & Report Builder" 
          description="Build customized student academic reports and download metrics in CSV spreadsheets or print-ready PDF formats."
          actions={
            <DataExportButton 
              data={reportData} 
              headers={reportHeaders} 
              elementId="report-view-container" 
              filename={`${reportType}_telemetry`} 
            />
          }
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 3fr', gap: '24px', alignItems: 'flex-start' }}>
          {/* Query sidebar */}
          <SectionCard title="Report Query Settings">
            <FormGroup>
              <FormLabel>Select Report Type</FormLabel>
              <Select value={reportType} onChange={e => setReportType(e.target.value)}>
                <option value="student_risk">Student Risk Flag Ledger</option>
                <option value="model_accuracies">ML Random Forest Log Loss</option>
              </Select>
            </FormGroup>

            <FormGroup>
              <FormLabel>Filter Semester</FormLabel>
              <Select>
                <option>2026-FALL</option>
                <option>2026-SPRING</option>
              </Select>
            </FormGroup>

            <FormGroup>
              <FormLabel>Target Department</FormLabel>
              <Select>
                <option>All Departments</option>
                <option>Software Engineering</option>
                <option>Computer Science</option>
              </Select>
            </FormGroup>
          </SectionCard>

          {/* Report Preview */}
          <SectionCard title="Report Document Preview">
            <div style={{ padding: '16px', border: '1px solid var(--border-color)', borderRadius: 'var(--ctrl-radius)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px', borderBottom: '1.5px solid var(--border-color)', paddingBottom: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>EduPredict Nexus Analytical Report</h3>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Generated: {new Date().toLocaleDateString()}</span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: 'var(--fs-sm)', fontWeight: '700', color: 'var(--primary)' }}>Role: System Admin</span>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
                  <thead>
                    <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                      {Object.values(reportHeaders).map((h, idx) => (
                        <th key={idx} style={{ padding: '12px 16px', fontWeight: '750' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                        <td style={{ padding: '12px 16px', fontWeight: '600' }}>{row.studentId}</td>
                        <td style={{ padding: '12px 16px' }}>{row.name}</td>
                        <td style={{ padding: '12px 16px' }}>{row.gpa.toFixed(2)}</td>
                        <td style={{ padding: '12px 16px' }}>{row.attendance}%</td>
                        <td style={{ padding: '12px 16px' }}>{row.clicks}</td>
                        <td style={{ padding: '12px 16px', fontWeight: '700', color: row.risk === 'High' ? 'var(--text-danger)' : row.risk === 'Medium' ? 'var(--text-warning)' : 'var(--primary)' }}>
                          {row.risk} Risk
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </PageLayout>
  )
}

export default AnalyticsReports
