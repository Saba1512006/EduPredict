import React from 'react'
import { useNavigate } from 'react-router-dom'
import { IconArrowRight, IconHeadset, IconInfoCircle } from '@tabler/icons-react'
import PublicHeader from '../../components/public/PublicHeader'
import PublicFooter from '../../components/public/PublicFooter'
import './LandingPage.css'

const faqs = [
  {
    q: 'Is this connected to a real Hadoop cluster?',
    a: 'When a NameNode and Hadoop Streaming are configured and reachable, storage and MapReduce run for real — verified live on the Architecture page. If no cluster is connected, the system falls back to an honestly-labelled local simulation instead of pretending a cluster exists.'
  },
  {
    q: 'Is any of the student data real?',
    a: 'No. This project uses synthetic educational data end-to-end. Do not upload real student records without institutional approval and a completed security review.'
  },
  {
    q: 'Can I try it without creating an account?',
    a: 'Yes — the Demo page shows live, read-only platform data with no sign-in required. Role-specific dashboards, data entry, and predictions require an authenticated account.'
  },
  {
    q: 'Why SQLite instead of MongoDB, or Recharts instead of Tableau?',
    a: 'Both were deliberate substitutions: SQLite gives transactional integrity and additive migrations for structured student records, and Recharts keeps dashboards interactive and embedded in-app rather than a separate exported report.'
  },
  {
    q: 'I found a bug, or want to give feedback — what do I do?',
    a: 'Sign in and use Support & Feedback (student accounts) or the Support Inbox (administrator accounts). This public page intentionally does not collect anonymous submissions, so nothing here is silently discarded.'
  }
]

export function ContactPage() {
  const navigate = useNavigate()

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to main content</a>
      <PublicHeader />

      <main id="main-content">
        <section className="landing-section" aria-labelledby="contact-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Contact &amp; support</p>
            <h2 id="contact-title">Answers first, then how to reach us</h2>
            <p>An academic project doesn't have a staffed support line — so here's what's actually true instead of a form that goes nowhere.</p>
          </div>

          <div className="landing-faq-list">
            {faqs.map((item) => (
              <details className="landing-faq-item" key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="landing-section landing-contact-panels" aria-labelledby="reach-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Reach us</p>
            <h2 id="reach-title">Two honest paths, no anonymous black hole</h2>
          </div>
          <div className="landing-contact-grid">
            <article className="landing-contact-card">
              <IconHeadset aria-hidden="true" />
              <div>
                <h3>In-app support</h3>
                <p>Signed-in students and staff can open a real, tracked ticket — visible to administrators in the Support Inbox with a full audit trail.</p>
                <button type="button" className="landing-button landing-button-primary" onClick={() => navigate('/login')}>
                  Sign in to open a ticket <IconArrowRight aria-hidden="true" />
                </button>
              </div>
            </article>
            <article className="landing-contact-card">
              <IconInfoCircle aria-hidden="true" />
              <div>
                <h3>Project documentation</h3>
                <p>Architecture, requirement coverage, and known limitations are documented in the repository's <code>docs/</code> folder for anyone reviewing the project directly.</p>
                <button type="button" className="landing-button landing-button-secondary" onClick={() => navigate('/architecture')}>
                  View architecture &amp; evidence <IconArrowRight aria-hidden="true" />
                </button>
              </div>
            </article>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}

export default ContactPage
