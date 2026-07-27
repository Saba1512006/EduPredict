import React, { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { loginSchema } from '../../utils/validators'
import { useAuth } from '../../hooks/useAuth'
import { authService } from '../../services/authService'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import FormError from '../../components/forms/FormError'
import showToast from '../../components/ui/Toast'
import { dashboardPathForRole, isSafeRoleDestination } from '../../navigation/navigationConfig'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [loading, setLoading] = useState(false)

  const { register, handleSubmit, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: ''
    }
  })

  const onSubmit = async (data) => {
    setLoading(true)
    try {
      // Direct integration with authService Axios endpoints
      const res = await authService.login(data.email, data.password)
      if (res.status === 'success') {
        login(res.token, res.user)
        showToast.success(`Welcome back, ${res.user.name || 'User'}!`)
        
        const role = res.user.role
        const intendedPath = location.state?.from
        const destination = isSafeRoleDestination(role, intendedPath)
          ? intendedPath
          : dashboardPathForRole(role)
        navigate(destination, { replace: true })
      } else {
        showToast.error(res.message || 'Login failed. Verify credentials.')
      }
    } catch (err) {
      console.error(err)
      showToast.error(
        err.response?.data?.message ||
        'Unable to reach the authentication service. Confirm that the backend is online.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div 
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '100vh',
        padding: '24px',
        backgroundColor: 'var(--bg-main)',
        backgroundImage: `
          radial-gradient(circle at 80% 20%, rgba(29, 158, 117, 0.07), transparent 50%),
          radial-gradient(circle at 20% 80%, rgba(22, 33, 62, 0.05), transparent 50%)
        `,
        position: 'relative'
      }}
    >
      {/* Back button */}
      <div style={{ position: 'absolute', top: '24px', left: '24px' }}>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => navigate('/')}
          style={{
            fontWeight: '700',
            color: 'var(--text-muted)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'var(--transition-fast)'
          }}
        >
          ← Back to Site
        </Button>
      </div>

      {/* Login Card Panel */}
      <div 
        className="glass-panel fade-in-scale" 
        style={{
          width: '100%',
          maxWidth: '460px',
          padding: '40px',
          backgroundColor: 'var(--bg-surface)',
          border: 'var(--border-width) solid var(--border-color)',
          borderRadius: '20px',
          boxShadow: 'var(--shadow-lg)'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div 
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              backgroundColor: 'var(--primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.75rem',
              marginBottom: '20px',
              color: '#ffffff',
              boxShadow: '0 8px 20px rgba(29, 158, 117, 0.25)'
            }}
          >
            🎓
          </div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '900', letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0, fontFamily: "'Outfit', sans-serif" }}>
            EduPredict Login
          </h2>
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: '6px', fontWeight: '600', margin: 0 }}>
            Big Data AI Student Retention Platform
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'grid', gap: '20px' }}>
          <FormGroup style={{ margin: 0 }}>
            <FormLabel required style={{ fontWeight: '700', fontSize: 'var(--fs-sm)' }}>Email Address</FormLabel>
            <Input
              type="email"
              placeholder="admin@edupredict.com"
              {...register('email')}
              style={{
                fontSize: 'var(--fs-base)',
                height: '42px'
              }}
            />
            <FormError error={errors.email} />
          </FormGroup>

          <FormGroup style={{ margin: 0 }}>
            <FormLabel required style={{ fontWeight: '700', fontSize: 'var(--fs-sm)' }}>Password</FormLabel>
            <Input
              type="password"
              placeholder="••••••••"
              {...register('password')}
              style={{
                fontSize: 'var(--fs-base)',
                height: '42px'
              }}
            />
            <FormError error={errors.password} />
          </FormGroup>

          <Button type="submit" size="lg" style={{ width: '100%', height: '46px', fontWeight: '800' }} disabled={loading}>
            {loading ? 'Authenticating...' : 'Sign In'}
          </Button>
        </form>

      </div>
    </div>
  )
}

export default LoginPage
