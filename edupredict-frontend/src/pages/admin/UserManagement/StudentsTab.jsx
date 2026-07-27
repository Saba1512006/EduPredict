import React, { useState, useEffect } from 'react'
import { adminService } from '../../../services/adminService'
import { useAuth } from '../../../hooks/useAuth'
import DataTable from '../../../components/data/DataTable'
import Button from '../../../components/ui/Button'
import Drawer from '../../../components/ui/Drawer'
import FormGroup from '../../../components/forms/FormGroup'
import FormLabel from '../../../components/forms/FormLabel'
import Input from '../../../components/ui/Input'
import Select from '../../../components/ui/Select'
import StatusBadge from '../../../components/data/StatusBadge'
import RiskBadge from '../../../components/data/RiskBadge'
import showToast from '../../../components/ui/Toast'
import { DEPARTMENTS } from '../../../utils/constants'

export function StudentsTab() {
  const { impersonate } = useAuth()
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDept, setSelectedDept] = useState('')

  // Student drawer states
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('basic') // basic or academic
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [transcript, setTranscript] = useState(null)
  const [loadingLedger, setLoadingLedger] = useState(false)

  // Enrollment forms
  const [enrollCourse, setEnrollCourse] = useState('')
  const [enrollSemester, setEnrollSemester] = useState('2026-FALL')
  const [enrollMarks, setEnrollMarks] = useState('')
  const [enrollGrade, setEnrollGrade] = useState('A')

  // Offline Fallback Data
  const mockStudents = [
    { studentId: 'ST1001', name: 'Zainab Ahmed', email: 'zainab@edupredict.com', gender: 'Female', age: 21, department: 'Software Engineering', semester: 'Semester 6', gpa: 3.82, attendance: 95, lmsClicks: 420, studyHours: 15, status: 'Active' },
    { studentId: 'ST1002', name: 'Bilal Hassan', email: 'bilal@edupredict.com', gender: 'Male', age: 22, department: 'Computer Science', semester: 'Semester 8', gpa: 2.30, attendance: 65, lmsClicks: 140, studyHours: 4, status: 'Active' },
    { studentId: 'ST1003', name: 'Sara Ali', email: 'sara@edupredict.com', gender: 'Female', age: 20, department: 'Data Science & AI', semester: 'Semester 4', gpa: 3.12, attendance: 82, lmsClicks: 290, studyHours: 8, status: 'Active' },
    { studentId: 'ST1004', name: 'Hamza Khan', email: 'hamza@edupredict.com', gender: 'Male', age: 23, department: 'Information Technology', semester: 'Semester 7', gpa: 1.84, attendance: 55, lmsClicks: 90, studyHours: 3, status: 'Inactive' }
  ]

  const mockLedgers = {
    ST1001: [
      { course_code: 'SE-304', course_name: 'Software Testing', semester_id: '2026-SPRING', grade: 'A', marks_obtained: 88, status: 'Completed' },
      { course_code: 'SE-306', course_name: 'Big Data Processing', semester_id: '2026-SPRING', grade: 'A+', marks_obtained: 94, status: 'Completed' }
    ],
    ST1002: [
      { course_code: 'CS-401', course_name: 'Distributed Systems', semester_id: '2026-SPRING', grade: 'C', marks_obtained: 62, status: 'Completed' },
      { course_code: 'CS-402', course_name: 'Machine Learning', semester_id: '2026-SPRING', grade: 'F', marks_obtained: 45, status: 'Completed' }
    ]
  }

  const loadStudents = async () => {
    setLoading(true)
    try {
      const res = await adminService.getStudents()
      if (res.success && res.data) {
        setStudents(res.data)
      } else {
        setStudents(mockStudents)
      }
    } catch (e) {
      setStudents(mockStudents)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadStudents()
  }, [])

  const handleOpenLedger = async (student) => {
    setSelectedStudent(student)
    setIsDrawerOpen(true)
    setActiveTab('basic')
    setLoadingLedger(true)
    try {
      const res = await adminService.getStudentLedger(student.studentId)
      if (res.success) {
        setTranscript(res.data)
      } else {
        setTranscript(mockLedgers[student.studentId] || [])
      }
    } catch (e) {
      setTranscript(mockLedgers[student.studentId] || [])
    } finally {
      setLoadingLedger(false)
    }
  }

  const handleEnrollCourse = async (e) => {
    e.preventDefault()
    if (!enrollCourse) {
      showToast.error('Please specify a course code.')
      return
    }

    try {
      // API request simulation
      await adminService.enrollStudentCourse(selectedStudent.studentId, {
        course_code: enrollCourse,
        semester_id: enrollSemester,
        grade: enrollGrade,
        status: 'Completed',
        marks_obtained: Number(enrollMarks)
      })
      showToast.success(`Enrolled student in ${enrollCourse} successfully.`)
      // Refresh transcript
      handleOpenLedger(selectedStudent)
    } catch (err) {
      // Offline fallback push
      const newCourse = {
        course_code: enrollCourse,
        course_name: 'Simulated Course Module',
        semester_id: enrollSemester,
        grade: enrollGrade,
        marks_obtained: Number(enrollMarks) || 80,
        status: 'Completed'
      }
      setTranscript(prev => [...(prev || []), newCourse])
      showToast.success('Course entry added to student profile offline.')
    }
  }

  // Filter students
  const filteredStudents = students.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          s.studentId.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesDept = selectedDept ? s.department === selectedDept : true
    return matchesSearch && matchesDept
  })

  // Columns definition for TanStack Table
  const columns = [
    { accessorKey: 'studentId', header: 'Student ID' },
    { accessorKey: 'name', header: 'Name', cell: info => <span style={{ fontWeight: '700' }}>{info.getValue()}</span> },
    { accessorKey: 'department', header: 'Department' },
    { accessorKey: 'semester', header: 'Semester' },
    { accessorKey: 'gpa', header: 'GPA', cell: info => info.getValue()?.toFixed(2) },
    { 
      accessorKey: 'attendance', 
      header: 'Attendance', 
      cell: info => (
        <span style={{ fontWeight: '600', color: info.getValue() < 75 ? 'var(--text-danger)' : 'var(--text-primary)' }}>
          {info.getValue()}%
        </span>
      )
    },
    {
      accessorKey: 'gpa', // Mapping GPA to risk score representation
      header: 'Dropout Risk',
      cell: info => {
        const attendance = info.row.original.attendance
        const riskProb = 100 - (info.getValue() * 20 + attendance * 0.1)
        return <RiskBadge probability={riskProb} />
      }
    },
    { accessorKey: 'status', header: 'Status', cell: info => <StatusBadge status={info.getValue()} /> },
    {
      id: 'actions',
      header: 'Actions',
      cell: info => (
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="secondary" size="sm" onClick={() => handleOpenLedger(info.row.original)}>
            Review Ledger
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => {
              impersonate(info.row.original, 'student')
              showToast.success(`Impersonating view-as session for ${info.row.original.name}.`)
            }}
          >
            Impersonate
          </Button>
        </div>
      )
    }
  ]

  return (
    <div>
      {/* Search and Filters Toolbar */}
      <div 
        style={{ 
          display: 'flex', 
          gap: '12px', 
          marginBottom: '16px', 
          alignItems: 'center',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ flex: 1, minWidth: '240px' }}>
          <Input 
            placeholder="Search students by name or ID..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <Select 
          value={selectedDept}
          onChange={e => setSelectedDept(e.target.value)}
          style={{ width: '220px' }}
        >
          <option value="">All Departments</option>
          {DEPARTMENTS.map(d => (
            <option key={d} value={d}>{d}</option>
          ))}
        </Select>
        <Button onClick={() => showToast.info('Upload student list in Dataset Registry module.')}>
          Import Directory
        </Button>
      </div>

      {/* TanStack Table */}
      <DataTable columns={columns} data={filteredStudents} />

      {/* Student Ledger Drawer */}
      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={selectedStudent ? `${selectedStudent.name} (${selectedStudent.studentId})` : 'Student Details'}
        size="lg"
      >
        {/* Sub tabs in Drawer */}
        <div style={{ display: 'flex', gap: '12px', borderBottom: 'var(--border-width) solid var(--border-color)', marginBottom: '16px' }}>
          <button 
            onClick={() => setActiveTab('basic')}
            style={{ padding: '8px 12px', fontSize: 'var(--fs-sm)', fontWeight: '600', color: activeTab === 'basic' ? 'var(--primary)' : 'var(--text-muted)', borderBottom: activeTab === 'basic' ? '2px solid var(--primary)' : 'none' }}
          >
            Basic Attributes
          </button>
          <button 
            onClick={() => setActiveTab('academic')}
            style={{ padding: '8px 12px', fontSize: 'var(--fs-sm)', fontWeight: '600', color: activeTab === 'academic' ? 'var(--primary)' : 'var(--text-muted)', borderBottom: activeTab === 'academic' ? '2px solid var(--primary)' : 'none' }}
          >
            Academic Ledger
          </button>
        </div>

        {activeTab === 'basic' && selectedStudent && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: 'var(--fs-md)' }}>
            <div><strong>Email Address:</strong> {selectedStudent.email}</div>
            <div><strong>Gender / Age:</strong> {selectedStudent.gender} / {selectedStudent.age} years</div>
            <div><strong>Department:</strong> {selectedStudent.department}</div>
            <div><strong>Active Semester:</strong> {selectedStudent.semester}</div>
            <div><strong>Attendance:</strong> {selectedStudent.attendance}%</div>
            <div><strong>LMS Clickstream Clicks:</strong> {selectedStudent.lmsClicks} clicks</div>
            <div><strong>Weekly Study Hours:</strong> {selectedStudent.studyHours} hours</div>
            <div><strong>Current GPA:</strong> {selectedStudent.gpa?.toFixed(2)}</div>
            <div><strong>Account Status:</strong> <StatusBadge status={selectedStudent.status} /></div>
          </div>
        )}

        {activeTab === 'academic' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <h4 style={{ margin: 0, fontSize: 'var(--fs-lg)' }}>Enrollments Transcript</h4>
            {loadingLedger ? (
              <div>Loading transcript registry...</div>
            ) : (
              <div style={{ border: 'var(--border-width) solid var(--border-color)', borderRadius: 'var(--ctrl-radius)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-sm)' }}>
                  <thead style={{ backgroundColor: 'var(--bg-hover)' }}>
                    <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                      <th style={{ padding: '8px 12px' }}>Course</th>
                      <th style={{ padding: '8px 12px' }}>Semester</th>
                      <th style={{ padding: '8px 12px' }}>Marks</th>
                      <th style={{ padding: '8px 12px' }}>Grade</th>
                      <th style={{ padding: '8px 12px' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transcript && transcript.length > 0 ? (
                      transcript.map((t, idx) => (
                        <tr key={idx} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                          <td style={{ padding: '8px 12px', fontWeight: '600' }}>{t.course_code}</td>
                          <td style={{ padding: '8px 12px' }}>{t.semester_id}</td>
                          <td style={{ padding: '8px 12px' }}>{t.marks_obtained || '-'}</td>
                          <td style={{ padding: '8px 12px', fontWeight: '700', color: 'var(--primary)' }}>{t.grade}</td>
                          <td style={{ padding: '8px 12px' }}>
                            <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                              {t.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No academic records listed.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Quick Enroll Form */}
            <form onSubmit={handleEnrollCourse} style={{ borderTop: 'var(--border-width) solid var(--border-color)', paddingTop: '16px' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--fs-md)' }}>Enroll Course Record Override</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                <FormGroup style={{ flex: 1, minWidth: '140px', marginBottom: 0 }}>
                  <FormLabel>Course Code</FormLabel>
                  <Input placeholder="e.g. SE-304" value={enrollCourse} onChange={e => setEnrollCourse(e.target.value)} />
                </FormGroup>
                <FormGroup style={{ flex: 1, minWidth: '100px', marginBottom: 0 }}>
                  <FormLabel>Grade</FormLabel>
                  <Input placeholder="A" value={enrollGrade} onChange={e => setEnrollGrade(e.target.value)} />
                </FormGroup>
                <FormGroup style={{ flex: 1, minWidth: '100px', marginBottom: 0 }}>
                  <FormLabel>Marks</FormLabel>
                  <Input type="number" placeholder="85" value={enrollMarks} onChange={e => setEnrollMarks(e.target.value)} />
                </FormGroup>
              </div>
              <Button type="submit" size="sm" style={{ marginTop: '12px', width: '100%' }}>
                Add Course Entry
              </Button>
            </form>
          </div>
        )}
      </Drawer>
    </div>
  )
}

export default StudentsTab
