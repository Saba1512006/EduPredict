import React, { useEffect, useState } from 'react'
import Modal from '../ui/Modal'
import Input from '../ui/Input'
import { IconSearch } from '@tabler/icons-react'

export function GlobalSearch() {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setIsOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 12px',
          height: '32px',
          border: 'var(--border-width) solid var(--border-color)',
          borderRadius: '20px',
          color: 'var(--text-muted)',
          fontSize: 'var(--fs-sm)',
          cursor: 'pointer',
          background: 'var(--bg-surface)',
          width: '180px',
          justifyContent: 'space-between',
          transition: 'var(--transition-smooth)'
        }}
        onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <IconSearch size={14} />
          <span>Search...</span>
        </span>
        <kbd style={{
          fontSize: '10px',
          backgroundColor: 'var(--bg-hover)',
          padding: '1px 5px',
          borderRadius: '4px',
          border: 'var(--border-width) solid var(--border-color)',
          color: 'var(--text-muted)',
          fontFamily: 'monospace'
        }}>Ctrl+K</kbd>
      </button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Global Search Console">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '4px' }}>
          <div style={{ position: 'relative' }}>
            <IconSearch size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <Input
              placeholder="Search students, Hadoop metrics, or models..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '38px' }}
              autoFocus
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '240px', overflowY: 'auto' }}>
            {searchQuery ? (
              <div style={{ padding: '24px', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', textAlign: 'center' }}>
                No active records matched "{searchQuery}"
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 4px' }}>
                <p style={{ fontSize: 'var(--fs-xs)', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '700', letterSpacing: '0.04em', margin: 0 }}>Portal Hotlinks</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {['/admin/dashboard', '/teacher/gradebook', '/student/insights', '/analyst/explore'].map((link) => (
                    <span 
                      key={link} 
                      onClick={() => {
                        window.location.href = link
                        setIsOpen(false)
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--bg-hover)',
                        fontSize: 'var(--fs-xs)',
                        fontWeight: '600',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        transition: 'var(--transition-smooth)'
                      }}
                      onMouseEnter={e => e.currentTarget.style.color = 'var(--primary)'}
                      onMouseLeave={e => e.currentTarget.style.color = 'var(--text-main)'}
                    >
                      {link}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </>
  )
}

export default GlobalSearch
