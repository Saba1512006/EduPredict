import React, { useEffect, useMemo, useState, useCallback } from 'react'
import {
  IconBook2,
  IconExternalLink,
  IconHeadset,
  IconInfoCircle,
  IconServer,
  IconChevronLeft,
  IconChevronRight
} from '@tabler/icons-react'
import PublicHeader from '../../components/public/PublicHeader'
import PublicFooter from '../../components/public/PublicFooter'
import { landingService } from '../../services/landingService'
import './LandingPage.css'

const diagrams = [
  { file: '01_architecture.png', title: 'System architecture', caption: 'Four-tier web architecture with a Hadoop big-data backend.' },
  { file: '02_dfd0.png', title: 'Data-flow diagram — context', caption: 'Level-0 view of every actor and external system EduPredict talks to.' },
  { file: '03_dfd1.png', title: 'Data-flow diagram — detail', caption: 'Level-1 breakdown of the eight core processes and their data stores.' },
  { file: '04_er.png', title: 'Entity-relationship model', caption: 'Core tables and relationships behind the 24-table SQLite schema.' },
  { file: '05_ml_pipeline.png', title: 'ML pipeline & quality gate', caption: 'Training, held-out evaluation, and the gate that blocks a weak model from going live.' },
  { file: '06_ingestion.png', title: 'Two-step ingestion flow', caption: 'Validate-then-confirm dataset ingestion, with an honest rejection path.' }
]

const pipeline = [
  { label: 'Data Sources', detail: 'SQLite and CSV', state: 'available' },
  { label: 'Validation', detail: 'Row, schema, alias, and duplicate checks', state: 'available' },
  { label: 'Artifact Storage', detail: 'Genuine WebHDFS', state: 'optional' },
  { label: 'MapReduce Features', detail: 'Hadoop Streaming', state: 'optional' },
  { label: 'ML Prediction', detail: 'Random Forest artifact', state: 'available' },
  { label: 'Dashboards & Alerts', detail: 'Protected role views and persisted alerts', state: 'available' }
]

const technologies = [
  ['Python', 'Backend, data processing, and machine learning'],
  ['Flask', 'HTTP API and route protection'],
  ['React + Vite', 'Responsive role-based web application'],
  ['SQLite', 'Application relational database'],
  ['scikit-learn', 'Serialized Random Forest classifier'],
  ['Python hdfs client', 'Genuine WebHDFS integration layer']
]

function formatMetric(value, kind) {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  if (['accuracy', 'precision', 'recall', 'f1_score', 'roc_auc'].includes(kind) && typeof value === 'number') {
    return `${(value * 100).toFixed(1)}%`
  }
  return value.toLocaleString?.() ?? String(value)
}

function formatAlgorithm(value) {
  if (!value) return 'Model not loaded'
  return value.replace(/Classifier$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not recorded' : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function friendlyStatus(value) {
  return String(value || 'not recorded').replaceAll('_', ' ')
}

export function ArchitecturePage() {
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeDiagram, setActiveDiagram] = useState(null)

  const [showMagnifier, setShowMagnifier] = useState(false)
  const [[x, y], setXY] = useState([0, 0])
  const [[imgWidth, imgHeight], setSize] = useState([0, 0])

  const handleMouseMove = useCallback((e) => {
    const elem = e.currentTarget
    const rect = elem.getBoundingClientRect()
    const cursorX = e.clientX - rect.left
    const cursorY = e.clientY - rect.top
    setXY([cursorX, cursorY])
    setSize([rect.width, rect.height])
  }, [])

  const closeDiagram = useCallback(() => {
    setShowMagnifier(false)
    setActiveDiagram(null)
  }, [])

  const activeIndex = useMemo(() => {
    if (!activeDiagram) return -1
    return diagrams.findIndex((d) => d.file === activeDiagram.file)
  }, [activeDiagram])

  const handleNext = useCallback(() => {
    if (activeIndex === -1) return
    setShowMagnifier(false)
    setActiveDiagram(diagrams[(activeIndex + 1) % diagrams.length])
  }, [activeIndex])

  const handlePrev = useCallback(() => {
    if (activeIndex === -1) return
    setShowMagnifier(false)
    setActiveDiagram(diagrams[(activeIndex - 1 + diagrams.length) % diagrams.length])
  }, [activeIndex])

  useEffect(() => {
    if (!activeDiagram) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeDiagram()
      } else if (e.key === 'ArrowRight') {
        handleNext()
      } else if (e.key === 'ArrowLeft') {
        handlePrev()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeDiagram, handleNext, handlePrev, closeDiagram])

  useEffect(() => {
    let alive = true
    landingService.getOverview()
      .then((response) => { if (alive) setOverview(response.data) })
      .catch(() => { if (alive) setOverview(null) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const model = overview?.model
  const featureImportance = model?.feature_importance || []
  const maxImportance = useMemo(
    () => Math.max(...featureImportance.map((item) => item.importance), 0),
    [featureImportance]
  )

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">Skip to main content</a>
      <PublicHeader />

      <main id="main-content">
        <section className="landing-section" aria-labelledby="diagrams-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">How it works</p>
            <h2 id="diagrams-title">Architecture, data flow, and the ML pipeline</h2>
            <p>The same diagrams used in the formal project report — the system as it is actually built, not a simplified marketing version.</p>
          </div>
          <div className="landing-diagram-strip">
            {diagrams.map((d) => (
              <figure 
                className="landing-diagram-card" 
                key={d.file}
                onClick={() => setActiveDiagram(d)}
                role="button"
                tabIndex={0}
                aria-label={`View full-size diagram: ${d.title}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setActiveDiagram(d)
                  }
                }}
              >
                <img src={`/diagrams/${d.file}`} alt={d.title} />
                <div className="landing-diagram-card-overlay">
                  <span className="landing-diagram-zoom-badge">🔍 Click to zoom</span>
                </div>
                <figcaption className="landing-diagram-caption">
                  <strong>{d.title}</strong>
                  <span>{d.caption}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="landing-architecture" id="pipeline" aria-labelledby="architecture-title">
          <div className="landing-section landing-architecture-inner">
            <div className="landing-section-heading is-light">
              <p className="landing-eyebrow">Pipeline</p>
              <h2 id="architecture-title">Student-data decision pipeline</h2>
              <p>The intended flow is shown alongside the repository's present implementation state.</p>
            </div>
            <ol className="landing-pipeline">
              {pipeline.map((step, index) => (
                <li key={step.label}>
                  <span className="landing-pipeline-number">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{step.label}</strong>
                    <small>{step.detail}</small>
                  </div>
                  <span className={`landing-pipeline-state is-${step.state}`}>{step.state}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section landing-technology" aria-labelledby="technology-title">
          <div className="landing-technology-copy">
            <p className="landing-eyebrow">Technology in this repository</p>
            <h2 id="technology-title">A practical Python analytics stack</h2>
            <p>
              Only technologies present in source or dependency manifests are listed. Kafka and Spark are
              intentionally not presented as active integrations.
            </p>
            <div className="landing-technology-note">
              <IconServer aria-hidden="true" />
              <span>Current classroom mode uses Flask, SQLite, and the local model artifact. HDFS needs an external cluster.</span>
            </div>
          </div>
          <dl className="landing-technology-list">
            {technologies.map(([name, detail]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="landing-model-section" id="model-transparency" aria-labelledby="model-title">
          <div className="landing-section landing-model-inner">
            <div className="landing-section-heading">
              <p className="landing-eyebrow">Model transparency</p>
              <h2 id="model-title">Evidence before confidence</h2>
              <p>The page separates facts read from the artifact from metadata that the current training workflow does not preserve.</p>
            </div>

            {loading ? (
              <p className="landing-empty-state">Loading model evidence…</p>
            ) : (
              <div className="landing-model-layout">
                <div className="landing-model-facts">
                  <dl>
                    <div><dt>Algorithm</dt><dd>{formatAlgorithm(model?.algorithm)}</dd></div>
                    <div><dt>Model version</dt><dd>{model?.version ? `${model.version} (${friendlyStatus(model.version_status)})` : 'Not recorded'}</dd></div>
                    <div><dt>Training date</dt><dd>{formatDate(model?.training_date)}</dd></div>
                    <div><dt>Artifact modified</dt><dd>{formatDate(model?.artifact_modified_at)}</dd></div>
                    {['accuracy', 'precision', 'recall', 'f1_score'].map((key) => (
                      <div key={key}>
                        <dt>{key === 'f1_score' ? 'F1 score' : key}</dt>
                        <dd>{formatMetric(model?.metrics?.[key], key)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="landing-model-note">
                    <IconInfoCircle aria-hidden="true" />
                    {model?.transparency_note || 'Start the backend API to inspect the current model artifact.'}
                  </p>
                </div>

                <div className="landing-feature-card">
                  <h3>Feature importance</h3>
                  <p>Read from the verified reproducible training record when available.</p>
                  <div className="landing-feature-list">
                    {featureImportance.map((item) => (
                      <div key={item.feature}>
                        <div><span>{item.feature}</span><strong>{(item.importance * 100).toFixed(1)}%</strong></div>
                        <div className="landing-feature-track">
                          <span style={{ width: `${maxImportance ? (item.importance / maxImportance) * 100 : 0}%` }} />
                        </div>
                      </div>
                    ))}
                    {!featureImportance.length && (
                      <div className="landing-empty-state">No feature-importance data is currently available.</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <p className="landing-disclaimer">
              Predictions are decision-support signals, not absolute academic judgments. Educators should review context before taking action.
            </p>
          </div>
        </section>

        <section className="landing-section landing-documentation" id="documentation" aria-labelledby="documentation-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Documentation and support</p>
            <h2 id="documentation-title">Built to be inspected and demonstrated</h2>
            <p>Phase 1 evidence is kept with the project, while authenticated support workflows remain available inside the portal.</p>
          </div>
          <div className="landing-documentation-grid">
            <article>
              <IconBook2 aria-hidden="true" />
              <div>
                <h3>Repository audit</h3>
                <p>Architecture, route coverage, known mocks, test evidence, and requirement status are recorded in <code>docs/AUDIT_REPORT.md</code>.</p>
              </div>
            </article>
            <article>
              <IconHeadset aria-hidden="true" />
              <div>
                <h3>Support workflow</h3>
                <p>Students and staff can review role-scoped notifications, risk evidence, and recorded intervention information; external messaging services are not implied.</p>
              </div>
            </article>
            <article>
              <IconExternalLink aria-hidden="true" />
              <div>
                <h3>API evidence</h3>
                <p>The public overview endpoint exposes only non-sensitive, source-labelled facts. Operational APIs remain authenticated.</p>
              </div>
            </article>
          </div>
        </section>
      </main>

      <PublicFooter />

      {activeDiagram && (
        <div 
          className="landing-lightbox-overlay"
          onClick={closeDiagram}
          role="dialog"
          aria-modal="true"
          aria-label={activeDiagram.title}
        >
          <button
            className="landing-lightbox-arrow is-left"
            onClick={(e) => {
              e.stopPropagation()
              handlePrev()
            }}
            aria-label="Previous diagram"
          >
            <IconChevronLeft size={28} />
          </button>

          <div className="landing-lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button 
              className="landing-lightbox-close" 
              onClick={closeDiagram}
              aria-label="Close diagram"
            >
              &times;
            </button>
            <div 
              className="landing-lightbox-image-wrapper"
              onMouseEnter={() => setShowMagnifier(true)}
              onMouseLeave={() => setShowMagnifier(false)}
              onMouseMove={handleMouseMove}
            >
              <img src={`/diagrams/${activeDiagram.file}`} alt={activeDiagram.title} />
              {showMagnifier && (
                <div
                  className="landing-lightbox-magnifier"
                  style={{
                    left: `${x - 90}px`,
                    top: `${y - 90}px`,
                    backgroundImage: `url(/diagrams/${activeDiagram.file})`,
                    backgroundSize: `${imgWidth * 2.5}px ${imgHeight * 2.5}px`,
                    backgroundPosition: `${(x / imgWidth) * 100}% ${(y / imgHeight) * 100}%`
                  }}
                />
              )}
            </div>
            <div className="landing-lightbox-caption">
              <h3>{activeDiagram.title}</h3>
              <p>{activeDiagram.caption}</p>
            </div>
          </div>

          <button
            className="landing-lightbox-arrow is-right"
            onClick={(e) => {
              e.stopPropagation()
              handleNext()
            }}
            aria-label="Next diagram"
          >
            <IconChevronRight size={28} />
          </button>
        </div>
      )}
    </div>
  )
}

export default ArchitecturePage
