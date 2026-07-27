import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Input from '../../components/ui/Input'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function TeacherSettings() {
  const [officeHours, setOfficeHours] = useState('Mon / Wed 14:00 - 16:00')
  const [phone, setPhone] = useState('+92-300-1234567')

  const handleSave = (e) => {
    e.preventDefault()
    showToast.success('Instructor settings updated.')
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
    <PageLayout role="teacher">
      <PageHeader 
        title="Instructor Settings" 
        description="Configure class communication preferences and active office hours slots."
      />

      <div style={{ maxWidth: '600px' }}>
        <SectionCard title="Update Profile Details">
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
              <FormLabel>Instructor Office Hours</FormLabel>
              <Input value={officeHours} onChange={e => setOfficeHours(e.target.value)} />
            </FormGroup>
            <FormGroup>
              <FormLabel>Contact Phone Number</FormLabel>
              <Input value={phone} onChange={e => setPhone(e.target.value)} />
            </FormGroup>
            <Button type="submit" style={{ marginTop: '12px' }}>
              Save Preferences
            </Button>
          </form>
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default TeacherSettings
