import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuthStore } from '../../store/authStore'
import { IconMessageChatbot, IconX, IconSend } from '@tabler/icons-react'
import Button from './Button'
import Input from './Input'

export function AdvisorChatbot() {
  const [isOpen, setIsOpen] = useState(false)
  const user = useAuthStore(state => state.user)
  const userRole = user?.role || 'student'

  const [messages, setMessages] = useState([
    { sender: 'AI Advisor', text: `Hello ${user?.name || 'User'}! I am your EduPredict assistant. How can I help you today?` }
  ])
  const [inputVal, setInputVal] = useState('')

  const getRoleQuestions = () => {
    if (userRole === 'admin' || userRole === 'super_admin') {
      return [
        'Storage backend status',
        'Any system alerts active?',
        'How to manage RBAC roles?'
      ]
    } else if (userRole === 'faculty_teacher') {
      return [
        'Check high-risk students list',
        'How to submit grade logs?',
        'Course materials guidelines'
      ]
    } else if (userRole === 'analyst' || userRole === 'analyst_agent') {
      return [
        'Production model validation accuracy',
        'Browse dataset storage artifacts',
        'Run ANOVA test statistical guidelines'
      ]
    } else {
      return [
        'How can I improve my GPA?',
        'Check my attendance warnings threshold',
        'Suggested LMS activities recommendations'
      ]
    }
  }

  const handleQuery = (queryText) => {
    const userMsg = { sender: user?.name || 'User', text: queryText }
    setMessages(prev => [...prev, userMsg])

    let reply = "I can explain this portal, but live facts must come from the backend screens."
    
    // Simple rule-based chatbot logic
    const lower = queryText.toLowerCase()
    if (lower.includes('gpa')) {
      reply = "Open your Academic Record to inspect the GPA and scores recorded for your account. This assistant does not invent grades or weighting rules."
    } else if (lower.includes('attendance')) {
      reply = "Open Attendance to inspect your backend-recorded attendance. This assistant does not estimate attendance or institutional eligibility rules."
    } else if (lower.includes('hadoop') || lower.includes('health') || lower.includes('storage')) {
      reply = "Open Storage Browser to run a real WebHDFS health check. It will report HDFS Connected only after a genuine request succeeds; otherwise it reports HDFS Unavailable without invented cluster metrics."
    } else if (lower.includes('alerts')) {
      reply = "Open the role-authorized Alert Centre to inspect current persisted alerts. This chat does not estimate an alert count."
    } else if (lower.includes('high-risk') || lower.includes('students')) {
      reply = "Open Predictions & Academic-Risk Alerts for the current backend-generated high-risk list. This chat does not fabricate student risk scores."
    } else if (lower.includes('accuracy') || lower.includes('model')) {
      reply = "Open ML Training & Models to inspect the active verified artifact and its real held-out metrics. This chat does not estimate model accuracy or drift."
    } else if (lower.includes('logins') || lower.includes('lms')) {
      reply = "Open the relevant academic or engagement screen to inspect recorded LMS activity. This assistant does not invent correlations or probability improvements."
    }

    setTimeout(() => {
      setMessages(prev => [...prev, { sender: 'AI Advisor', text: reply }])
    }, 600)
  }

  const handleSend = (e) => {
    e.preventDefault()
    if (!inputVal) return
    handleQuery(inputVal)
    setInputVal('')
  }

  return createPortal(
    <div
      style={{
        position: 'fixed',
        bottom: 'max(16px, env(safe-area-inset-bottom))',
        right: 'max(16px, env(safe-area-inset-right))',
        zIndex: 99999
      }}
    >
      {/* Floating Chat Bubble */}
      {!isOpen && (
        <button
          type="button"
          aria-label="Open EduPredict AI Advisor"
          onClick={() => setIsOpen(true)}
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: 'var(--primary)',
            color: '#ffffff',
            border: 'none',
            boxShadow: 'var(--shadow-lg)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'var(--transition-smooth)'
          }}
          onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1) rotate(10deg)'}
          onMouseLeave={e => e.currentTarget.style.transform = 'scale(1) rotate(0deg)'}
        >
          <IconMessageChatbot size={28} />
        </button>
      )}

      {/* Chat Windows Panel */}
      {isOpen && (
        <div
          style={{
            width: 'min(350px, calc(100vw - 32px))',
            height: 'min(460px, calc(100dvh - 32px))',
            backgroundColor: 'var(--bg-surface)',
            border: 'var(--border-width) solid var(--border-color)',
            borderRadius: 'var(--card-radius)',
            boxShadow: 'var(--shadow-xl)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            animation: 'fadeInUp 0.3s ease-out'
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--primary)',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <IconMessageChatbot size={24} />
              <div>
                <h4 style={{ margin: 0, fontSize: 'var(--fs-base)', fontWeight: '800' }}>EduPredict AI Advisor</h4>
                <span style={{ fontSize: '10px', opacity: 0.8 }}>Rule-based ML Assistant</span>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close EduPredict AI Advisor"
              onClick={() => setIsOpen(false)}
              style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer' }}
            >
              <IconX size={20} />
            </button>
          </div>

          {/* Messages Log */}
          <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {messages.map((msg, idx) => {
              const isAI = msg.sender === 'AI Advisor'
              return (
                <div
                  key={idx}
                  style={{
                    alignSelf: isAI ? 'flex-start' : 'flex-end',
                    backgroundColor: isAI ? 'var(--bg-hover)' : 'var(--primary-light)',
                    color: 'var(--text-primary)',
                    padding: '10px 14px',
                    borderRadius: 'var(--ctrl-radius)',
                    maxWidth: '85%',
                    fontSize: 'var(--fs-sm)',
                    lineHeight: '1.4',
                    boxShadow: 'var(--shadow-sm)'
                  }}
                >
                  <div style={{ fontSize: '9px', fontWeight: '800', color: isAI ? 'var(--primary)' : 'var(--text-muted)', marginBottom: '3px' }}>
                    {msg.sender}
                  </div>
                  <div>{msg.text}</div>
                </div>
              )
            })}
          </div>

          {/* Quick Query Options */}
          <div style={{ padding: '8px 16px', display: 'flex', gap: '6px', overflowX: 'auto', borderTop: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
            {getRoleQuestions().map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleQuery(q)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  fontSize: '10px',
                  color: 'var(--primary)',
                  fontWeight: '700',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  transition: 'var(--transition-smooth)'
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
              >
                {q}
              </button>
            ))}
          </div>

          {/* Chat Inputs */}
          <form onSubmit={handleSend} style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderTop: 'var(--border-width) solid var(--border-color)' }}>
            <Input
              placeholder="Ask anything..."
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              style={{ flex: 1, height: '36px', fontSize: 'var(--fs-sm)' }}
            />
            <Button type="submit" size="sm" style={{ width: '40px', height: '36px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <IconSend size={18} />
            </Button>
          </form>
        </div>
      )}
    </div>,
    document.body
  )
}

export default AdvisorChatbot
