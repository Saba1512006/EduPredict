import React, { useRef, useState } from 'react'
import { IconUpload, IconFile } from '@tabler/icons-react'
import Button from '../ui/Button'

export function FileUpload({ onFileSelect, accept = '*', label = 'Drag & drop files here, or click to upload' }) {
  const fileInputRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      setSelectedFile(file)
      if (onFileSelect) onFileSelect(file)
    }
  }

  const triggerUpload = () => {
    fileInputRef.current.click()
  }

  const clearSelection = (e) => {
    e.stopPropagation()
    setSelectedFile(null)
    if (onFileSelect) onFileSelect(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <div
      style={{
        border: '2px dashed var(--border-color)',
        borderRadius: 'var(--card-radius)',
        padding: '24px',
        textAlign: 'center',
        background: 'var(--bg-surface)',
        cursor: 'pointer',
        transition: 'var(--transition-smooth)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '140px'
      }}
      onClick={triggerUpload}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept={accept}
        style={{ display: 'none' }}
      />
      {selectedFile ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <IconFile size={32} style={{ color: 'var(--primary)' }} />
          <span style={{ fontSize: 'var(--fs-sm)', fontWeight: '700', color: 'var(--text-primary)' }}>
            {selectedFile.name}
          </span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            {(selectedFile.size / 1024).toFixed(1)} KB
          </span>
          <Button variant="secondary" size="sm" onClick={clearSelection} style={{ marginTop: '4px', height: '26px' }}>
            Change File
          </Button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <IconUpload size={32} style={{ color: 'var(--text-muted)' }} />
          <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-main)', fontWeight: '600' }}>
            {label}
          </span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            Accepted: {accept}
          </span>
        </div>
      )}
    </div>
  )
}

export default FileUpload
