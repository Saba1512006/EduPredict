import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Input from '../../components/ui/Input'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function StudentSettings() {
  const [notifyEmail, setNotifyEmail] = useState(true)

  const handleSave = (e) => {
    e.preventDefault()
    showToast.success('Student notifications settings updated.')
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
    <PageLayout role="student">
      <PageHeader 
        title="Student Settings" 
        description="Configure advising emails and portal settings."
      />

      <div style={{ maxWidth: '600px' }}>
        <SectionCard title="Communication Settings">
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input 
                type="checkbox" 
                checked={notifyEmail} 
                onChange={e => setNotifyEmail(e.target.checked)} 
                style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
              />
              <span style={{ fontSize: 'var(--fs-base)', color: 'var(--text-primary)', fontWeight: '600' }}>
                Enable email alerts for early risk warnings and advisements
              </span>
            </div>

            <Button type="submit" style={{ marginTop: '12px', width: '100%' }}>
              Save Configurations
            </Button>
          </form>
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default StudentSettings
