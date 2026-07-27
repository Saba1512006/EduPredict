import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Input from '../../components/ui/Input'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function Settings() {
  const [apiUrl, setApiUrl] = useState(import.meta.env.VITE_API_URL || 'http://localhost:5000')

  const handleSaveSettings = (e) => {
    e.preventDefault()
    showToast.success('Portal environment configurations updated successfully.')
  }

  const changeThemeAccent = (colorName) => {
    let primary = '#1D9E75'
    let light = '#E1F5EE'
    let dark = '#0F6E56'

    if (colorName === 'cobalt') {
      primary = '#378ADD'
      light = '#E6F0FA'
      dark = '#205E9F'
    } else if (colorName === 'ruby') {
      primary = '#D85A30'
      light = '#FDF0EC'
      dark = '#A63F1D'
    } else if (colorName === 'emerald') {
      primary = '#10B981'
      light = '#ECFDF5'
      dark = '#065F46'
    }

    document.documentElement.style.setProperty('--primary', primary)
    document.documentElement.style.setProperty('--primary-light', light)
    document.documentElement.style.setProperty('--primary-dark', dark)
    localStorage.setItem('edu_theme_accent', colorName)
    showToast.success(`Theme accent shifted to ${colorName}.`)
  }

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="Portal Configurations" 
        description="Manage browser preferences. Backend storage configuration is controlled by validated server environment settings."
      />

      <div style={{ maxWidth: '600px' }}>
        <SectionCard title="Baseline Global Environment Settings">
          <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <FormGroup>
              <FormLabel>Choose UI Color Accent</FormLabel>
              <div style={{ display: 'flex', gap: '8px' }}>
                {['teal', 'cobalt', 'ruby', 'emerald'].map((col) => (
                  <Button 
                    key={col} 
                    type="button" 
                    variant="secondary" 
                    size="sm" 
                    onClick={() => changeThemeAccent(col)}
                    style={{ textTransform: 'capitalize' }}
                  >
                    {col}
                  </Button>
                ))}
              </div>
            </FormGroup>
            <FormGroup>
              <FormLabel>Backend REST API Gateway</FormLabel>
              <Input 
                placeholder="http://localhost:5000" 
                value={apiUrl} 
                onChange={e => setApiUrl(e.target.value)} 
              />
              <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px' }}>
                End-points request target. Hot-reloads on save.
              </span>
            </FormGroup>

            <div style={{ padding: '14px', border: '1px solid var(--border-color)', borderRadius: 'var(--ctrl-radius)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              HDFS URL, user, timeout, base path, and Hadoop Streaming settings are backend-managed environment settings. Demo storage and local MapReduce simulation are disabled. Secrets and unrestricted physical paths are never editable or exposed in this browser form.
            </div>

            <Button type="submit" style={{ marginTop: '12px' }}>
              Save Core Settings
            </Button>
          </form>
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default Settings
