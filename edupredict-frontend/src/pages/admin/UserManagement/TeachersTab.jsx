import React, { useState, useEffect } from 'react'
import { adminService } from '../../../services/adminService'
import DataTable from '../../../components/data/DataTable'
import Button from '../../../components/ui/Button'
import Drawer from '../../../components/ui/Drawer'
import FormGroup from '../../../components/forms/FormGroup'
import FormLabel from '../../../components/forms/FormLabel'
import Input from '../../../components/ui/Input'
import Select from '../../../components/ui/Select'
import showToast from '../../../components/ui/Toast'
import { DEPARTMENTS } from '../../../utils/constants'

export function TeachersTab() {
  const [teachers, setTeachers] = useState([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  // Form states
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [dept, setDept] = useState('Computer Science')
  const [subject, setSubject] = useState('')
  const [classes, setClasses] = useState('')

  const mockTeachers = [
    { teacherId: 'TE1001', name: 'Dr. Sarah Jenkins', email: 'teacher@edupredict.com', department: 'Computer Science', subject: 'Machine Learning', classes: 'CS-402, CS-408' },
    { teacherId: 'TE1002', name: 'Prof. Albert Pierce', email: 'albert@edupredict.com', department: 'Software Engineering', subject: 'Software Architecture', classes: 'SE-302, SE-304' }
  ]

  const loadTeachers = async () => {
    setLoading(true)
    try {
      // Mock loading integration
      setTeachers(mockTeachers)
    } catch (e) {
      setTeachers(mockTeachers)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTeachers()
  }, [])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name || !email || !teacherId) {
      showToast.error('Please fill in required fields.')
      return
    }

    const newTeacher = { teacherId, name, email, department: dept, subject, classes }
    setTeachers(prev => [newTeacher, ...prev])
    setIsDrawerOpen(false)
    showToast.success(`Teacher profile created for ${name}.`)
    // Clear forms
    setName('')
    setEmail('')
    setTeacherId('')
    setSubject('')
    setClasses('')
  }

  const filteredTeachers = teachers.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    t.teacherId.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const columns = [
    { accessorKey: 'teacherId', header: 'Teacher ID' },
    { accessorKey: 'name', header: 'Instructor Name', cell: info => <span style={{ fontWeight: '700' }}>{info.getValue()}</span> },
    { accessorKey: 'email', header: 'Email Address' },
    { accessorKey: 'department', header: 'Department' },
    { accessorKey: 'subject', header: 'Core Specialty' },
    { accessorKey: 'classes', header: 'Assigned Classes' }
  ]

  return (
    <div>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '240px' }}>
          <Input 
            placeholder="Search instructors by name or ID..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <Button onClick={() => setIsDrawerOpen(true)}>
          Add Instructor
        </Button>
      </div>

      <DataTable columns={columns} data={filteredTeachers} />

      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="Add Faculty Instructor"
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <FormGroup>
            <FormLabel required>Instructor Name</FormLabel>
            <Input placeholder="Dr. Jane Smith" value={name} onChange={e => setName(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Email Address</FormLabel>
            <Input type="email" placeholder="jane@edupredict.com" value={email} onChange={e => setEmail(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Instructor ID</FormLabel>
            <Input placeholder="TE2048" value={teacherId} onChange={e => setTeacherId(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Department</FormLabel>
            <Select value={dept} onChange={e => setDept(e.target.value)}>
              {DEPARTMENTS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </Select>
          </FormGroup>

          <FormGroup>
            <FormLabel>Specialty Subject</FormLabel>
            <Input placeholder="Natural Language Processing" value={subject} onChange={e => setSubject(e.target.value)} />
          </FormGroup>

          <FormGroup>
            <FormLabel>Assigned Classes (Comma separated)</FormLabel>
            <Input placeholder="CS-402, CS-411" value={classes} onChange={e => setClasses(e.target.value)} />
          </FormGroup>

          <Button type="submit" style={{ marginTop: '12px' }}>
            Register Instructor
          </Button>
        </form>
      </Drawer>
    </div>
  )
}

export default TeachersTab
