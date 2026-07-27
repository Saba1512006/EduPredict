import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { IconAlertTriangle, IconArrowRight, IconLock } from '@tabler/icons-react'
import PublicHeader from '../../components/public/PublicHeader'
import PublicFooter from '../../components/public/PublicFooter'
import { landingService } from '../../services/landingService'
import useVerifiedSession from '../../hooks/useVerifiedSession'
import { dashboardPathForRole } from '../../navigation/navigationConfig'
import './LandingPage.css'
import './DemoPage.css'

function formatMetric(value, kind) {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  if (kind === 'latest_model_accuracy' && typeof value === 'number') return `${(value * 100).toFixed(1)}%`
  return value.toLocaleString?.() ?? String(value)
}

const kpiDefinitions = [
  ['students_analyzed', 'Students analyzed'],
  ['active_risk_alerts', 'Active risk alerts'],
  ['datasets_processed', 'Datasets processed'],
  ['latest_model_accuracy', 'Model accuracy']
]

export function DemoPage() {
  const navigate = useNavigate()
  const { user, token, sessionStatus, isVerified } = useVerifiedSession()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    landingService.getOverview()
      .then((response) => { if (alive) setOverview(response.data) })
      .catch(() => { if (alive) setError('Live preview data is temporarily unavailable.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const sessionChecking = Boolean(token && sessionStatus !== 'verified')
  const openPortal = () => navigate(isVerified ? dashboardPathForRole(user?.role) : '/login')

  const statistics = overview?.statistics
  const chartData = (overview?.model?.feature_importance || [])
    .slice(0, 8)
    .map((item) => ({ name: item.feature, importance: Number((item.importance * 100).toFixed(1)) }))

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to main content</a>
      <PublicHeader />

      <main id="main-content">
        <section className="landing-section landing-demo-hero" aria-labelledby="demo-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Live preview · no sign-in required</p>
            <h2 id="demo-title">This is real data, not a mock-up</h2>
            <p>Everything below is read from the running backend right now. Signed-in dashboards go further — role-specific views, drill-downs, and the ability to act — but nothing here is invented for the demo.</p>
          </div>

          {error && (
            <div className="landing-error-banner" role="status">
              <IconAlertTriangle aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="landing-demo-kpis">
            {loading
              ? kpiDefinitions.map(([key]) => <div className="landing-demo-kpi landing-skeleton" key={key} />)
              : kpiDefinitions.map(([key, label]) => {
                  const item = statistics?.[key]
                  const hasValue = item?.value !== null && item?.value !== undefined
                  return (
                    <div className={`landing-demo-kpi ${hasValue ? '' : 'is-empty'}`} key={key}>
                      <span>{label}</span>
                      <strong>{formatMetric(item?.value, key)}</strong>
                    </div>
                  )
                })}
          </div>

          <div className="landing-demo-chart-card">
            <div className="landing-demo-chart-head">
              <div>
                <span className="landing-preview-kicker">Active model</span>
                <strong>Feature importance</strong>
              </div>
              <span className="landing-status-pill is-local"><span aria-hidden="true" /> Live from the model registry</span>
            </div>
            {loading ? (
              <div className="landing-demo-chart-loading" aria-label="Loading chart" />
            ) : chartData.length ? (
              <div className="landing-demo-chart">
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis type="number" unit="%" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12, fill: '#334155' }} />
                    <Tooltip formatter={(value) => [`${value}%`, 'Importance']} />
                    <Bar dataKey="importance" fill="#1D9E75" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="landing-empty-state">No verified model is active, so no feature-importance chart can be shown honestly.</div>
            )}
          </div>

          <div className="landing-demo-cta">
            <IconLock aria-hidden="true" />
            <div>
              <strong>Want to see it work with your own data?</strong>
              <p>Sign in to upload a dataset, run a prediction, and watch an alert appear — the full loop, not just the numbers.</p>
            </div>
            <button type="button" className="landing-button landing-button-primary" onClick={openPortal} disabled={sessionChecking}>
              {isVerified ? 'Return to Dashboard' : 'Sign In'} <IconArrowRight aria-hidden="true" />
            </button>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}

export default DemoPage
