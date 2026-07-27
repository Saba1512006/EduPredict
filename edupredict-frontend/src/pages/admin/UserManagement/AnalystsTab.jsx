import React, { useState, useEffect } from 'react'
import DataTable from '../../../components/data/DataTable'
import Button from '../../../components/ui/Button'
import Drawer from '../../../components/ui/Drawer'
import FormGroup from '../../../components/forms/FormGroup'
import FormLabel from '../../../components/forms/FormLabel'
import Input from '../../../components/ui/Input'
import Select from '../../../components/ui/Select'
import StatusBadge from '../../../components/data/StatusBadge'
import showToast from '../../../components/ui/Toast'

export function AnalystsTab() {
  const [analysts, setAnalysts] = useState([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  // Form states
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [analystId, setAnalystId] = useState('')
  const [dept, setDept] = useState('Analytics Ops')
  const [status, setStatus] = useState('Active')

  const mockAnalysts = [
    { analystId: 'AN1001', name: 'Prof. Marcus Vance', email: 'analyst@edupredict.com', department: 'Analytics Ops', status: 'Active' },
    { analystId: 'AN1002', name: 'Dr. Elena Rostova', email: 'elena@edupredict.com', department: 'Data Science & AI', status: 'Active' }
  ]

  const loadAnalysts = async () => {
    setLoading(true)
    try {
      setAnalysts(mockAnalysts)
    } catch (e) {
      setAnalysts(mockAnalysts)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAnalysts()
  }, [])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name || !email || !analystId) {
      showToast.error('Please fill in required fields.')
      return
    }

    const newAnalyst = { analystId, name, email, department: dept, status }
    setAnalysts(prev => [newAnalyst, ...prev])
    setIsDrawerOpen(false)
    showToast.success(`Analyst account registered for ${name}.`)
    setName('')
    setEmail('')
    setAnalystId('')
  }

  const filteredAnalysts = analysts.filter(a => 
    a.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    a.analystId.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const columns = [
    { accessorKey: 'analystId', header: 'Analyst ID' },
    { accessorKey: 'name', header: 'Analyst Name', cell: info => <span style={{ fontWeight: '700' }}>{info.getValue()}</span> },
    { accessorKey: 'email', header: 'Email Address' },
    { accessorKey: 'department', header: 'Department' },
    { accessorKey: 'status', header: 'Status', cell: info => <StatusBadge status={info.getValue()} /> }
  ]

  return (
    <div>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '240px' }}>
          <Input 
            placeholder="Search data analysts by name or ID..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <Button onClick={() => setIsDrawerOpen(true)}>
          Add Analyst
        </Button>
      </div>

      <DataTable columns={columns} data={filteredAnalysts} />

      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="Add Data Analyst / Scientist"
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <FormGroup>
            <FormLabel required>Analyst Name</FormLabel>
            <Input placeholder="Prof. Marcus Vance" value={name} onChange={e => setName(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Email Address</FormLabel>
            <Input type="email" placeholder="marcus@edupredict.com" value={email} onChange={e => setEmail(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Analyst ID</FormLabel>
            <Input placeholder="AN3024" value={analystId} onChange={e => setAnalystId(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Department</FormLabel>
            <Select value={dept} onChange={e => setDept(e.target.value)}>
              <option value="Analytics Ops">Analytics Ops</option>
              <option value="Data Science & AI">Data Science & AI</option>
              <option value="Information Technology">Information Technology</option>
            </Select>
          </FormGroup>

          <FormGroup>
            <FormLabel required>Status</FormLabel>
            <Select value={status} onChange={e => setStatus(e.target.value)}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </FormGroup>

          <Button type="submit" style={{ marginTop: '12px' }}>
            Register Analyst
          </Button>
        </form>
      </Drawer>
    </div>
  )
}

export default AnalystsTab
