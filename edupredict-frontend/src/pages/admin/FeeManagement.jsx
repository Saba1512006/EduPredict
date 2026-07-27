import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function FeeManagement() {
  const [fees, setFees] = useState([
    { id: 'TX-901', name: 'Zainab Ahmed', studentId: 'ST1001', amount: 1500, balance: 0, status: 'Success' },
    { id: 'TX-902', name: 'Bilal Hassan', studentId: 'ST1002', amount: 1500, balance: 1500, status: 'Pending' },
    { id: 'TX-903', name: 'Sara Ali', studentId: 'ST1003', amount: 1500, balance: 0, status: 'Success' }
  ])

  const handleInvoiceVerify = (id) => {
    setFees(prev => prev.map(f => f.id === id ? { ...f, balance: 0, status: 'Success' } : f))
    showToast.success(`Invoice transaction ${id} checked off and settled.`)
  }

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="Institutional Financial Ledger" 
        description="Verify weekly student invoice transactions, manage outstanding balances, and check off clearances."
      />

      <SectionCard title="Student Tuition invoices">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Transaction ID</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Student ID</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Name</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Term Invoice</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Remaining Balance</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {fees.map((fee) => (
                <tr key={fee.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '700' }}>{fee.id}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{fee.studentId}</td>
                  <td style={{ padding: '12px 16px' }}>{fee.name}</td>
                  <td style={{ padding: '12px 16px' }}>${fee.amount}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '700', color: fee.balance > 0 ? 'var(--status-high)' : 'var(--primary)' }}>
                    ${fee.balance}
                  </td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={fee.status} /></td>
                  <td style={{ padding: '12px 16px' }}>
                    {fee.balance > 0 && (
                      <Button variant="secondary" size="sm" onClick={() => handleInvoiceVerify(fee.id)}>
                        Clear Invoice Balance
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default FeeManagement
