import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import Select from '../../components/ui/Select'
import Input from '../../components/ui/Input'
import DataTable from '../../components/data/DataTable'
import RiskBadge from '../../components/data/RiskBadge'
import showToast from '../../components/ui/Toast'

export function DataExplorationStudio() {
  const [selectedDept, setSelectedDept] = useState('')
  const [selectedSemester, setSelectedSemester] = useState('2026-SPRING')
  const [minGpa, setMinGpa] = useState('0.0')
  const [maxGpa, setMaxGpa] = useState('4.0')
  
  const [records, setRecords] = useState([
    { studentId: 'ST1001', name: 'Zainab Ahmed', department: 'Software Engineering', gpa: 3.82, attendance: 95, risk: 18 },
    { studentId: 'ST1002', name: 'Bilal Hassan', department: 'Computer Science', gpa: 2.30, attendance: 65, risk: 78 }
  ])

  const handleQuery = (e) => {
    e.preventDefault()
    showToast.success('Ingesting filters criteria to NameNode mapping...')
  }

  const columns = [
    { accessorKey: 'studentId', header: 'Student ID' },
    { accessorKey: 'name', header: 'Name', cell: info => <span style={{ fontWeight: '700' }}>{info.getValue()}</span> },
    { accessorKey: 'department', header: 'Department' },
    { accessorKey: 'gpa', header: 'GPA', cell: info => info.getValue().toFixed(2) },
    { accessorKey: 'attendance', header: 'Attendance', cell: info => <span>{info.getValue()}%</span> },
    { accessorKey: 'risk', header: 'ML Risk', cell: info => <RiskBadge probability={info.getValue()} /> }
  ]

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Data Exploration Studio" 
        description="Write custom filters to query sharded student records databases."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 3fr', gap: '24px', alignItems: 'flex-start' }}>
        {/* Filters */}
        <SectionCard title="Query Filters Engine">
          <form onSubmit={handleQuery} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <FormGroup style={{ marginBottom: 0 }}>
              <FormLabel>Semester</FormLabel>
              <Select value={selectedSemester} onChange={e => setSelectedSemester(e.target.value)}>
                <option value="2026-FALL">2026-FALL</option>
                <option value="2026-SPRING">2026-SPRING</option>
              </Select>
            </FormGroup>

            <FormGroup style={{ marginBottom: 0 }}>
              <FormLabel>Department</FormLabel>
              <Select value={selectedDept} onChange={e => setSelectedDept(e.target.value)}>
                <option value="">All Departments</option>
                <option value="Software Engineering">Software Engineering</option>
                <option value="Computer Science">Computer Science</option>
              </Select>
            </FormGroup>

            <div style={{ display: 'flex', gap: '8px' }}>
              <FormGroup style={{ flex: 1, marginBottom: 0 }}>
                <FormLabel>Min GPA</FormLabel>
                <Input value={minGpa} onChange={e => setMinGpa(e.target.value)} />
              </FormGroup>
              <FormGroup style={{ flex: 1, marginBottom: 0 }}>
                <FormLabel>Max GPA</FormLabel>
                <Input value={maxGpa} onChange={e => setMaxGpa(e.target.value)} />
              </FormGroup>
            </div>

            <Button type="submit">
              Run Filter Query
            </Button>
          </form>
        </SectionCard>

        {/* Results */}
        <SectionCard title="Query Results Matrix">
          <DataTable columns={columns} data={records} />
        </SectionCard>
      </div>
    </PageLayout>
  )
}

// Inline label wrapper
import FormLabel from '../../components/forms/FormLabel'
import FormGroup from '../../components/forms/FormGroup'

export default DataExplorationStudio
