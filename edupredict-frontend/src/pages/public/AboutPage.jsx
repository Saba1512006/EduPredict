import React from 'react'
import { IconDatabase, IconGauge, IconScale, IconUsers } from '@tabler/icons-react'
import PublicHeader from '../../components/public/PublicHeader'
import PublicFooter from '../../components/public/PublicFooter'
import './LandingPage.css'

const challenges = [
  'Declining student retention rates across departments and semesters',
  'Inefficient allocation of academic and advisory resources',
  'Limited ability to personalize learning support at scale',
  'Risk signals (attendance, engagement, performance) scattered across disconnected records'
]

const whyBigData = [
  { icon: IconDatabase, title: 'Volume', text: 'Academic, attendance, and LMS activity records accumulate every semester — a relational database alone doesn\'t scale to years of institutional history.' },
  { icon: IconGauge, title: 'Processing', text: 'Hadoop\'s HDFS and MapReduce give the platform a genuine path to distributed storage and batch feature aggregation, not a simulated one.' },
  { icon: IconUsers, title: 'Multiple stakeholders', text: 'Administrators, teachers, students, and analysts each need a different, backend-enforced view of the same underlying data.' },
  { icon: IconScale, title: 'Scalability by design', text: 'The architecture is built to add nodes and data sources without a redesign — even though this classroom deployment runs on a single machine.' }
]

const scope = [
  'Uses synthetic educational data — no real student records are processed',
  'Runs as a single-node Hadoop deployment for demonstration, not a production cluster',
  'Falls back to an honestly-labelled local simulation when a distributed Hadoop cluster is not connected',
  'Course-demand forecasting is a transparent statistical trend, not a registered ML model',
  'Notifications are in-app only — no email or SMS gateway is configured'
]

export function AboutPage() {
  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to main content</a>
      <PublicHeader />

      <main id="main-content">
        <section className="landing-section" aria-labelledby="about-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">About the project</p>
            <h2 id="about-title">The problem EduPredict was built to answer</h2>
            <p>Education institutions worldwide face real, recurring challenges — this project targets a specific slice of them with verifiable tools, not slideware.</p>
          </div>

          <div className="landing-about-grid">
            <div className="landing-about-block">
              <h3>Background</h3>
              <ul className="landing-bullet-list">
                {challenges.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <p className="landing-about-lead">
                At the same time, advances in big-data technology and data availability create a real opportunity to
                address these challenges directly — which is the specific gap EduPredict targets.
              </p>
            </div>

            <div className="landing-about-block">
              <h3>Why Hadoop &amp; big data</h3>
              <div className="landing-why-grid">
                {whyBigData.map(({ icon: Icon, title, text }) => (
                  <div className="landing-why-card" key={title}>
                    <Icon aria-hidden="true" />
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="landing-section landing-scope" aria-labelledby="scope-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Scope &amp; assumptions</p>
            <h2 id="scope-title">Stated plainly, not buried in an appendix</h2>
            <p>Every limitation below is enforced in the running system — the UI will tell you the same thing if you look for it.</p>
          </div>
          <ul className="landing-bullet-list landing-bullet-list--scope">
            {scope.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}

export default AboutPage
