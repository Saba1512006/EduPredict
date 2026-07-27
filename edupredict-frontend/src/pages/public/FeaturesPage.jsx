import React from 'react'
import {
  IconBellRinging,
  IconBrain,
  IconDatabase,
  IconLayoutDashboard,
  IconServerCog,
  IconShieldCheck
} from '@tabler/icons-react'
import PublicHeader from '../../components/public/PublicHeader'
import PublicFooter from '../../components/public/PublicFooter'
import './LandingPage.css'

const features = [
  {
    title: 'Secure Role-Based Access',
    description: 'JWT authentication with four backend-enforced roles — administrator, teacher, student, analyst. Every route and every dataset is scoped server-side, not just hidden in the UI.',
    status: 'Available',
    tone: 'available',
    icon: IconShieldCheck
  },
  {
    title: 'Data Ingestion',
    description: 'Two-step validate-then-confirm pipeline for academic records, attendance, and LMS activity (CSV/XLSX) — with row-level error reporting and a rejected-rows export.',
    status: 'Available',
    tone: 'available',
    icon: IconDatabase
  },
  {
    title: 'Near-Real-Time & Batch Processing',
    description: 'An authenticated event ledger projects academic/LMS/attendance activity as it arrives; genuine HDFS storage and Hadoop MapReduce handle batch feature aggregation, with an honestly-labelled local simulation when no cluster is connected.',
    status: 'Available · cluster optional',
    tone: 'partial',
    icon: IconServerCog
  },
  {
    title: 'ML-Based Predictions',
    description: 'A reproducible Random Forest model scores dropout and retention risk, gated by a quality check that blocks a weak model from ever going live. Course demand uses a transparent statistical trend, not an unearned "AI" label.',
    status: 'Available',
    tone: 'available',
    icon: IconBrain
  },
  {
    title: 'Interactive Dashboards',
    description: 'Role-scoped, auto-refreshing charts — enrollment trends, risk distribution, pipeline health — built with Recharts and live backend data, no external BI license required.',
    status: 'Available',
    tone: 'available',
    icon: IconLayoutDashboard
  },
  {
    title: 'Alerts & Notifications',
    description: 'Persisted, actionable academic-risk alerts with a full read → resolve lifecycle, surfaced directly to the right role — no email gateway required for the classroom demo.',
    status: 'Available',
    tone: 'available',
    icon: IconBellRinging
  }
]

export function FeaturesPage() {
  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to main content</a>
      <PublicHeader />

      <main id="main-content">
        <section className="landing-section" aria-labelledby="features-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">What EduPredict does</p>
            <h2 id="features-title">Six features, each labelled by what's actually true today</h2>
            <p>No feature is claimed unless the backend can prove it right now — that's the whole point of a "verified" tag instead of a generic checkmark.</p>
          </div>
          <div className="landing-capability-grid">
            {features.map(({ title, description, status, tone, icon: Icon }) => (
              <article className="landing-capability-card" key={title}>
                <div className="landing-card-icon"><Icon aria-hidden="true" /></div>
                <span className={`landing-maturity is-${tone}`}>{status}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}

export default FeaturesPage
