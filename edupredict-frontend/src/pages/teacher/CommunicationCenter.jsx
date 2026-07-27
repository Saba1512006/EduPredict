import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Input from '../../components/ui/Input'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function CommunicationCenter() {
  const [messages, setMessages] = useState([
    { sender: 'Alex Rivera', text: 'Dr. Jenkins, I will be late for ML class today.', time: '03:10' },
    { sender: 'Dr. Sarah Jenkins', text: 'No problem Alex, check course handouts afterwards.', time: '03:15' }
  ])

  const [inputVal, setInputVal] = useState('')

  const handleSend = (e) => {
    e.preventDefault()
    if (!inputVal) return
    const newMsg = {
      sender: 'Dr. Sarah Jenkins',
      text: inputVal,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    setMessages(prev => [...prev, newMsg])
    setInputVal('')
    showToast.success('Message sent successfully.')
  }

  return (
    <PageLayout role="teacher">
      <PageHeader 
        title="Communication Center" 
        description="Receive direct communications from students and coordinate advising sessions."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '24px' }}>
        <SectionCard title="Active Inboxes">
          <div style={{ padding: '8px', borderRadius: 'var(--ctrl-radius)', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', fontWeight: '700', fontSize: 'var(--fs-sm)' }}>
            Alex Rivera (Student, CS-402)
          </div>
        </SectionCard>

        <SectionCard title="Messages Stream">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '300px', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', maxHeight: '240px' }}>
              {messages.map((m, idx) => {
                const isInstructor = m.sender.includes('Jenkins')
                return (
                  <div 
                    key={idx} 
                    style={{ 
                      alignSelf: isInstructor ? 'flex-end' : 'flex-start',
                      backgroundColor: isInstructor ? 'var(--primary-light)' : 'var(--bg-hover)',
                      color: 'var(--text-primary)',
                      padding: '10px 14px',
                      borderRadius: 'var(--ctrl-radius)',
                      maxWidth: '80%',
                      boxShadow: 'var(--shadow-sm)'
                    }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '700', marginBottom: '2px' }}>{m.sender}</div>
                    <div style={{ fontSize: 'var(--fs-base)' }}>{m.text}</div>
                    <div style={{ fontSize: '9px', color: 'var(--text-muted)', textAlign: 'right', marginTop: '2px' }}>{m.time}</div>
                  </div>
                )
              })}
            </div>

            <form onSubmit={handleSend} style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <Input 
                placeholder="Type your message reply..." 
                value={inputVal} 
                onChange={e => setInputVal(e.target.value)} 
              />
              <Button type="submit">Send</Button>
            </form>
          </div>
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default CommunicationCenter
