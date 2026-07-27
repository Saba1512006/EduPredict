import React, { useState } from 'react';
import { useAuth } from '../App';

function Login({ onBackToSite }) {
  const { login, triggerAlert, API_BASE } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      triggerAlert('Please enter both email and password.', 'danger');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (data.status === 'success') {
        login(data.token, data.user);
      } else {
        triggerAlert(data.message || 'Login failed. Verify credentials.', 'danger');
      }
    } catch (err) {
      console.error(err);
      triggerAlert('Failed to connect to Python server. Verify Backend is online on port 5000.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handlePresetSelect = (presetEmail) => {
    setEmail(presetEmail);
    setPassword('');
    triggerAlert('Demo email selected. Enter the configured development password.', 'success');
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      padding: '20px',
      backgroundColor: '#f3f7f5',
      backgroundImage: `
        radial-gradient(circle at top right, rgba(5, 150, 105, 0.08), transparent),
        radial-gradient(circle at bottom left, rgba(15, 118, 110, 0.04), transparent)
      `,
      position: 'relative'
    }}>
      {/* Main Glassmorphic Panel */}
      <div className="glass-panel fade-in" style={{
        width: '100%',
        maxWidth: '460px',
        padding: '36px',
        zIndex: 1,
        position: 'relative'
      }}>
        {/* Back Link */}
        {onBackToSite && (
          <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '20px' }}>
            <button
              onClick={onBackToSite}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '0.85rem',
                fontWeight: '750',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--primary)'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
            >
              <span>←</span>
              <span>Back to Website</span>
            </button>
          </div>
        )}

        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            backgroundColor: 'var(--primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.5rem',
            marginBottom: '16px',
            boxShadow: '0 8px 16px rgba(5, 150, 105, 0.25)',
            color: '#ffffff'
          }}>
            🎓
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: '800', letterSpacing: '-0.03em', color: 'var(--text-main)' }}>
            EduPredict Login
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px', fontWeight: '500' }}>
            Big Data AI Student Retention Platform
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@edupredict.com"
              className="custom-input"
              required
            />
          </div>

          <div className="input-group" style={{ marginBottom: '24px' }}>
            <label className="input-label">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="custom-input"
              required
            />
          </div>

          <button type="submit" className="custom-button" style={{ width: '100%', padding: '14px' }} disabled={loading}>
            {loading ? 'Authenticating Session...' : 'Sign In'}
          </button>
        </form>

        {/* Testing Presets Component */}
        <div style={{
          marginTop: '28px',
          paddingTop: '20px',
          borderTop: '1px solid var(--border-color)'
        }}>
          <h4 style={{
            fontSize: '0.74rem',
            fontWeight: '800',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            marginBottom: '12px',
            textAlign: 'center'
          }}>
            Quick Authentication Presets
          </h4>
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <button
              onClick={() => handlePresetSelect('admin@edupredict.com')}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: 'rgba(5, 150, 105, 0.05)',
                border: '1px solid rgba(5, 150, 105, 0.1)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--primary)',
                fontSize: '0.82rem',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.1)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.05)' }}
            >
              <span>Super Admin Profile</span>
              <span style={{ opacity: 0.8, fontSize: '0.76rem' }}>admin@edupredict.com</span>
            </button>
            <button
              onClick={() => handlePresetSelect('teacher@edupredict.com')}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: 'rgba(5, 150, 105, 0.05)',
                border: '1px solid rgba(5, 150, 105, 0.1)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--primary)',
                fontSize: '0.82rem',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.1)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.05)' }}
            >
              <span>Faculty/Teacher Profile</span>
              <span style={{ opacity: 0.8, fontSize: '0.76rem' }}>teacher@edupredict.com</span>
            </button>
            <button
              onClick={() => handlePresetSelect('analyst@edupredict.com')}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: 'rgba(5, 150, 105, 0.05)',
                border: '1px solid rgba(5, 150, 105, 0.1)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--primary)',
                fontSize: '0.82rem',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.1)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.05)' }}
            >
              <span>Data Analyst Profile</span>
              <span style={{ opacity: 0.8, fontSize: '0.76rem' }}>analyst@edupredict.com</span>
            </button>
            <button
              onClick={() => handlePresetSelect('student@edupredict.com')}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: 'rgba(5, 150, 105, 0.05)',
                border: '1px solid rgba(5, 150, 105, 0.1)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--primary)',
                fontSize: '0.82rem',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.1)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(5, 150, 105, 0.05)' }}
            >
              <span>Student Self-Service</span>
              <span style={{ opacity: 0.8, fontSize: '0.76rem' }}>student@edupredict.com</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
