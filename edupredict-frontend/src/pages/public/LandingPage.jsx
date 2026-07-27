import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IconAlertTriangle,
  IconArrowRight,
  IconBellRinging,
  IconBrain,
  IconChartBar,
  IconInfoCircle,
  IconLayoutDashboard,
  IconSchool,
  IconShieldCheck,
  IconUserCheck
} from '@tabler/icons-react'
import PublicHeader from '../../components/public/PublicHeader'
import PublicFooter from '../../components/public/PublicFooter'
import { landingService } from '../../services/landingService'
import { API_BASE_URL } from '../../services/api'
import useVerifiedSession from '../../hooks/useVerifiedSession'
import { dashboardPathForRole } from '../../navigation/navigationConfig'
import './LandingPage.css'

const highlightCapabilities = [
  {
    title: 'Student Retention Prediction',
    description: 'Protected single and batch endpoints use the current serialized Random Forest model artifact.',
    status: 'Available',
    tone: 'available',
    icon: IconBrain
  },
  {
    title: 'Role-Based Analytics',
    description: 'Administrator, teacher, student, and analyst portals use backend-enforced roles and verified role dashboards.',
    status: 'Available',
    tone: 'available',
    icon: IconLayoutDashboard
  },
  {
    title: 'Academic Risk Alerts',
    description: 'Persisted predictions can create role-scoped academic-risk alerts with read and resolution state.',
    status: 'Available',
    tone: 'available',
    icon: IconBellRinging
  }
]

const roleTeasers = [
  { title: 'Administrator', icon: IconShieldCheck },
  { title: 'Teacher', icon: IconSchool },
  { title: 'Student', icon: IconUserCheck },
  { title: 'Analyst', icon: IconChartBar }
]

const statisticDefinitions = [
  ['students_analyzed', 'Students analyzed'],
  ['active_risk_alerts', 'Active risk alerts'],
  ['datasets_processed', 'Datasets processed'],
  ['model_version', 'Model version'],
  ['latest_model_accuracy', 'Latest accuracy']
]

function formatMetric(value, kind) {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  if (['latest_model_accuracy', 'accuracy', 'precision', 'recall', 'f1_score', 'roc_auc'].includes(kind) && typeof value === 'number') {
    return `${(value * 100).toFixed(1)}%`
  }
  return value.toLocaleString?.() ?? String(value)
}

function formatAlgorithm(value) {
  if (!value) return 'Model not loaded'
  return value
    .replace(/Classifier$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
}

function formatServiceStatus(service) {
  if (!service) return 'Not recorded'
  return service.label || (service.status === 'available' ? 'Available' : 'Unavailable')
}

function friendlyStatus(value) {
  return String(value || 'not recorded').replaceAll('_', ' ')
}

function StatSkeleton() {
  return (
    <div className="landing-stat-card landing-skeleton" aria-hidden="true">
      <span />
      <strong />
      <small />
    </div>
  )
}

export function LandingPage() {
  const navigate = useNavigate()
  const { user, token, sessionStatus, isVerified } = useVerifiedSession()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOverview = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await landingService.getOverview()
      setOverview(response.data)
    } catch (requestError) {
      setOverview(null)
      setError(
        requestError.response?.data?.message ||
        (requestError.response
          ? `Platform API returned HTTP ${requestError.response.status}.`
          : `No readable response from ${API_BASE_URL}. Verify VITE_API_URL, backend availability, and CORS.`)
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOverview()
  }, [])

  const model = overview?.model
  const statistics = overview?.statistics
  const featureImportance = model?.feature_importance || []
  const maxImportance = useMemo(
    () => Math.max(...featureImportance.map((item) => item.importance), 0),
    [featureImportance]
  )

  const sessionChecking = Boolean(token && sessionStatus !== 'verified')
  const goPortal = () => navigate(isVerified ? dashboardPathForRole(user?.role) : '/login')

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to main content</a>

      <PublicHeader />

      <main id="main-content">
        <section className="landing-hero" id="top" aria-labelledby="landing-hero-title">
          <div className="landing-hero-copy">
            <p className="landing-eyebrow">Educational analytics · transparent system status</p>
            <h1 id="landing-hero-title">Turn academic signals into timely student support.</h1>
            <p className="landing-hero-summary">
              EduPredict brings student records, role-based analysis, and machine-learning
              risk support into one demonstrable platform—without presenting unverified
              infrastructure or model metrics as real.
            </p>
            <div className="landing-hero-actions">
              <button className="landing-button landing-button-primary" type="button" onClick={goPortal} disabled={sessionChecking}>
                {isVerified ? 'Return to Dashboard' : 'Access Platform'} <IconArrowRight aria-hidden="true" />
              </button>
              <button className="landing-button landing-button-secondary" type="button" onClick={() => navigate('/demo')}>
                View Demo
              </button>
            </div>
            <p className="landing-cta-note">
              <IconInfoCircle aria-hidden="true" /> Risk prediction requires sign-in and uses the protected Python API.
            </p>
          </div>

          <div className="landing-preview" aria-label="Live application data preview">
            <div className="landing-preview-header">
              <div>
                <span className="landing-preview-kicker">Application preview</span>
                <strong>Platform snapshot</strong>
              </div>
              <span className="landing-status-pill is-local">
                <span aria-hidden="true" /> {overview?.integration?.storage_mode || 'Local database'}
              </span>
            </div>

            {loading ? (
              <div className="landing-preview-loading" aria-label="Loading platform snapshot">
                <StatSkeleton />
                <StatSkeleton />
                <div className="landing-preview-panel landing-skeleton"><span /><strong /><small /></div>
              </div>
            ) : error ? (
              <div className="landing-inline-error" role="status">
                <IconAlertTriangle aria-hidden="true" />
                <div>
                  <strong>Live snapshot unavailable</strong>
                  <p>{error}</p>
                </div>
              </div>
            ) : (
              <>
                <div className="landing-preview-metrics">
                  <div>
                    <span>Complete student records</span>
                    <strong>{formatMetric(statistics?.students_analyzed?.value)}</strong>
                  </div>
                  <div>
                    <span>Current classifier</span>
                    <strong>{formatAlgorithm(model?.algorithm)}</strong>
                  </div>
                </div>
                <div className="landing-preview-panel">
                  <div>
                    <span>Model evidence</span>
                    <strong>{model?.version ? `${model.version} ${friendlyStatus(model.version_status)}` : 'Version not recorded'}</strong>
                  </div>
                  <span className="landing-evidence-badge">
                    {model?.version_status === 'verified_training_artifact' ? 'Metrics verified' : 'Metrics unverified'}
                  </span>
                </div>
                <div className="landing-preview-panel landing-service-health">
                  <div>
                    <span>Selected storage</span>
                    <strong>{overview?.integration?.storage?.display_name || 'Storage'}</strong>
                  </div>
                  <span className={`landing-service-state is-${overview?.integration?.storage?.status || 'unknown'}`}>
                    {formatServiceStatus(overview?.integration?.storage)}
                  </span>
                </div>
                <div className="landing-preview-bars" aria-label="Current model feature importance">
                  {featureImportance.slice(0, 3).map((item) => (
                    <div key={item.feature}>
                      <span>{item.feature}</span>
                      <div><i style={{ width: `${maxImportance ? (item.importance / maxImportance) * 100 : 0}%` }} /></div>
                    </div>
                  ))}
                  {!featureImportance.length && <p>Feature importance is not available.</p>}
                </div>
              </>
            )}
          </div>
        </section>

        <section className="landing-section landing-statistics" id="platform" aria-labelledby="statistics-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Backend-sourced facts</p>
            <h2 id="statistics-title">What the platform can verify today</h2>
            <p>Unavailable values stay unavailable; the public page does not substitute sample numbers.</p>
          </div>

          {error && !loading && (
            <div className="landing-error-banner" role="status">
              <IconAlertTriangle aria-hidden="true" />
              <span>{error}</span>
              <button type="button" onClick={loadOverview}>Retry</button>
            </div>
          )}

          <div className="landing-stat-grid">
            {loading
              ? statisticDefinitions.map(([key]) => <StatSkeleton key={key} />)
              : statisticDefinitions.map(([key, label]) => {
                  const item = statistics?.[key]
                  const hasValue = item?.value !== null && item?.value !== undefined
                  return (
                    <article className={`landing-stat-card ${hasValue ? '' : 'is-empty'}`} key={key}>
                      <span>{label}</span>
                      <strong>{formatMetric(item?.value, key)}</strong>
                      <small>{item?.note || 'Start the backend API to load this value.'}</small>
                    </article>
                  )
                })}
          </div>
        </section>

        <section className="landing-section" id="capabilities" aria-labelledby="capabilities-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Core capabilities</p>
            <h2 id="capabilities-title">Three things it does today, proven live</h2>
            <p>The full capability list — including infrastructure-dependent features — lives on the Platform page.</p>
          </div>
          <div className="landing-capability-grid">
            {highlightCapabilities.map(({ title, description, status, tone, icon: Icon }) => (
              <article className="landing-capability-card" key={title}>
                <div className="landing-card-icon"><Icon aria-hidden="true" /></div>
                <span className={`landing-maturity is-${tone}`}>{status}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <div className="landing-see-more">
            <button type="button" className="landing-button landing-button-secondary" onClick={() => navigate('/features')}>
              See all features <IconArrowRight aria-hidden="true" />
            </button>
          </div>
        </section>

        <section className="landing-section landing-role-teaser" aria-labelledby="role-teaser-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Role-based access</p>
            <h2 id="role-teaser-title">A focused portal for every participant</h2>
            <p>Administrator, teacher, student, and analyst — each with a backend-enforced workspace.</p>
          </div>
          <div className="landing-role-teaser-grid">
            {roleTeasers.map(({ title, icon: Icon }) => (
              <button type="button" className="landing-role-teaser-card" key={title} onClick={() => navigate('/login')}>
                <Icon aria-hidden="true" />
                <span>{title}</span>
              </button>
            ))}
          </div>
          <div className="landing-see-more">
            <button type="button" className="landing-button landing-button-primary" onClick={() => navigate('/login')}>
              Sign in to your portal <IconArrowRight aria-hidden="true" />
            </button>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}

export default LandingPage
