import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  IconAlertTriangle,
  IconBrain,
  IconCheck,
  IconDatabase,
  IconDownload,
  IconPlayerPlay,
  IconRefresh,
  IconShieldCheck
} from '@tabler/icons-react'
import PageLayout from '../layout/PageLayout'
import PageHeader from '../layout/PageHeader'
import Button from '../ui/Button'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import Spinner from '../ui/Spinner'
import showToast from '../ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import modelTrainingService from '../../services/modelTrainingService'
import './ModelTraining.css'

function friendly(value) {
  return String(value || 'Not recorded').replaceAll('_', ' ')
}

function percent(value) {
  return typeof value === 'number' ? `${(value * 100).toFixed(2)}%` : 'Not recorded'
}

function dateValue(value) {
  return value ? new Date(value).toLocaleString() : 'Not recorded'
}

function shortChecksum(value) {
  return value ? `${value.slice(0, 14)}…${value.slice(-8)}` : 'Not recorded'
}

function StatusBadge({ value }) {
  return <span className={`ml-training-badge is-${value || 'unknown'}`}>{friendly(value)}</span>
}

export function ModelTraining() {
  const { user } = useAuth()
  const portalRole = ['analyst', 'analyst_agent'].includes(user?.role) ? 'analyst' : 'admin'
  const [runtime, setRuntime] = useState(null)
  const [datasets, setDatasets] = useState([])
  const [jobs, setJobs] = useState([])
  const [models, setModels] = useState([])
  const [selectedDataset, setSelectedDataset] = useState('')
  const [target, setTarget] = useState('dropout_status')
  const [strategy, setStrategy] = useState('baseline')
  const [selectedModel, setSelectedModel] = useState(null)
  const [loading, setLoading] = useState(true)
  const [training, setTraining] = useState(false)
  const [activating, setActivating] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState(null)

  const dataset = useMemo(
    () => datasets.find(item => String(item.id) === String(selectedDataset)),
    [datasets, selectedDataset]
  )

  const activeJob = useMemo(
    () => jobs.find(item => ['queued', 'running'].includes(item.status)) || null,
    [jobs]
  )
  const loadModel = useCallback(async (version) => {
    if (!version) {
      setSelectedModel(null)
      return
    }
    try {
      const response = await modelTrainingService.getModel(version)
      setSelectedModel(response.data)
    } catch (requestError) {
      showToast.error(requestError.response?.data?.error?.message || 'Model evidence could not be loaded.')
    }
  }, [])

  const load = useCallback(async (preferredVersion = null, { silent = false, notify = false } = {}) => {
    if (!silent) setLoading(true)
    setError(null)
    try {
      const [statusResponse, jobsResponse, modelsResponse] = await Promise.all([
        modelTrainingService.status(),
        modelTrainingService.listJobs(),
        modelTrainingService.listModels()
      ])
      const nextDatasets = statusResponse.data?.datasets || []
      const nextModels = modelsResponse.data?.models || []
      setRuntime(statusResponse.data?.status || null)
      setDatasets(nextDatasets)
      setJobs(jobsResponse.data?.jobs || [])
      setModels(nextModels)
      setSelectedDataset(current => current || String(nextDatasets.find(item => item.eligible_targets?.length)?.id || ''))
      const evidenceModel = nextModels.find(item => item.version === preferredVersion)
        || nextModels.find(item => item.is_active && item.evidence_status === 'verified')
        || nextModels.find(item => item.evidence_status === 'verified')
      if (evidenceModel) await loadModel(evidenceModel.version)
      else setSelectedModel(null)
      if (notify) showToast.success('Training evidence refreshed from persisted backend records.')
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The training service is unavailable.')
      if (notify) showToast.error(requestError.response?.data?.error?.message || 'Training evidence refresh failed.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [loadModel])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!activeJob) return undefined
    const intervalMs = Math.max(1, runtime?.poll_interval_seconds || 2) * 1000
    const timer = window.setInterval(() => {
      load(selectedModel?.version || null, { silent: true })
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [activeJob, load, runtime?.poll_interval_seconds, selectedModel?.version])


  useEffect(() => {
    if (dataset?.eligible_targets?.length && !dataset.eligible_targets.includes(target)) {
      setTarget(dataset.eligible_targets[0])
    }
  }, [dataset, target])

  const startTraining = async () => {
    if (!dataset) {
      showToast.error('Select a completed validated dataset first.')
      return
    }
    setTraining(true)
    try {
      const response = await modelTrainingService.train({ datasetId: dataset.id, target, strategy })
      setJobs(current => [response.data, ...current.filter(item => item.job_key !== response.data?.job_key)])
      showToast.success('Training job queued. Persisted lifecycle stages will update automatically.')
      await load(null, { silent: true })
    } catch (requestError) {
      const message = requestError.response?.data?.error?.message || 'Training failed safely.'
      showToast.error(message)
      await load()
    } finally {
      setTraining(false)
    }
  }

  const activate = async () => {
    if (!selectedModel?.version) return
    setActivating(true)
    try {
      await modelTrainingService.activate(selectedModel.version)
      showToast.success(`${selectedModel.version} is active in the verified training registry.`)
      await load(selectedModel.version)
    } catch (requestError) {
      showToast.error(requestError.response?.data?.error?.message || 'The model could not be activated.')
    } finally {
      setActivating(false)
    }
  }

  const downloadArtifact = async () => {
    if (!selectedModel?.version) return
    setDownloading(true)
    try {
      const response = await modelTrainingService.downloadArtifact(selectedModel.version)
      const url = window.URL.createObjectURL(response.data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `edupredict-${selectedModel.version}-pipeline.joblib`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.URL.revokeObjectURL(url)
      showToast.success('Checksum-verified model artifact downloaded.')
    } catch (requestError) {
      showToast.error(requestError.response?.data?.error?.message || 'Artifact download failed safely.')
    } finally {
      setDownloading(false)
    }
  }

  const metrics = selectedModel?.metrics || null
  const matrix = selectedModel?.confusion_matrix || metrics?.confusion_matrix
  const perClass = metrics?.per_class || {}
  const averages = metrics?.averages || {}
  const comparison = metrics?.model_comparison || null
  const preprocessing = metrics?.preprocessing || null

  return (
    <PageLayout role={portalRole}>
      <PageHeader
        title="Reproducible ML Training"
        description="Train and compare genuine classifiers on validated educational rows. Held-out metrics, lifecycle stages and artifacts come from the backend."
        actions={<Button variant="secondary" onClick={() => load(selectedModel?.version, { notify: true })} disabled={loading || training}><IconRefresh size={17} /> Refresh evidence</Button>}
      />

      {loading ? <div className="ml-training-loading"><Spinner /> Loading verified training state…</div> : null}
      {!loading && error ? <ErrorState title="Training unavailable" message={error} actionLabel="Retry" onAction={load} /> : null}

      {!loading && !error ? (
        <div className="ml-training-workspace">
          <section className="ml-training-hero" aria-labelledby="training-runtime-title">
            <div>
              <span className="ml-training-eyebrow">Reproducible classifier pipeline</span>
              <h2 id="training-runtime-title">Baseline or cross-validated comparison</h2>
              <p>Fixed random state {runtime?.random_state}; stratified {Math.round((runtime?.test_size || 0) * 100)}% test split; training-fold preprocessing and balanced class weights.</p>
            </div>
            <div className="ml-training-runtime-badges">
              <StatusBadge value={runtime?.storage_status} />
              <span className="ml-training-badge is-verified"><IconShieldCheck size={15} /> checksum verification</span>
            </div>
          </section>

          <section className="ml-training-grid" aria-label="Training setup and evidence">
            <article className="ml-training-card">
              <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Controlled job</span><h2>Train verified evidence</h2></div><IconPlayerPlay size={26} /></div>
              <label htmlFor="training-dataset">Completed dataset</label>
              <select id="training-dataset" value={selectedDataset} onChange={event => setSelectedDataset(event.target.value)} disabled={training}>
                <option value="">Select a dataset</option>
                {datasets.map(item => <option key={item.id} value={item.id} disabled={!item.eligible}>{item.name} · {item.row_count} valid rows{item.eligible ? '' : ' · not training-ready'}</option>)}
              </select>
              <label htmlFor="training-target">Target</label>
              <select id="training-target" value={target} onChange={event => setTarget(event.target.value)} disabled={training || !dataset}>
                {(dataset?.eligible_targets || runtime?.supported_targets || []).map(item => <option key={item} value={item}>{friendly(item)}</option>)}
              </select>
              <label htmlFor="training-strategy">Training strategy</label>
              <select id="training-strategy" value={strategy} onChange={event => setStrategy(event.target.value)} disabled={training || Boolean(activeJob)}>
                <option value="baseline">Random Forest baseline</option>
                <option value="model_comparison">Compare and tune 3 classifiers</option>
              </select>
              <p className="ml-training-note">
                Comparison mode uses stratified cross-validation on training rows only and selects by macro F1.
              </p>

              {dataset ? (
                <dl className="ml-training-facts">
                  <div><dt>Validated rows</dt><dd>{dataset.row_count}</dd></div>
                  <div><dt>Source</dt><dd>{friendly(dataset.source_kind)}</dd></div>
                  <div><dt>Checksum</dt><dd title={dataset.checksum}>{shortChecksum(dataset.checksum)}</dd></div>
                  <div><dt>Features</dt><dd>{dataset.feature_columns?.length || 0}</dd></div>
                  <div><dt>Recommended</dt><dd>{dataset.recommended_row_count ?? runtime?.recommended_rows ?? 'Not recorded'} rows</dd></div>
                  <div><dt>Coverage</dt><dd>{friendly(dataset.coverage_status)}</dd></div>
                </dl>
              ) : <p className="ml-training-muted">No eligible completed dataset selected.</p>}
              <div className="ml-training-feature-list" aria-label="Selected features">
                {(runtime?.features || []).map(feature => <span key={feature}>{friendly(feature)}</span>)}
              </div>
              {activeJob ? (
                <div className="ml-training-live-job" aria-live="polite">
                  <div><strong>{friendly(activeJob.stage)}</strong><StatusBadge value={activeJob.status} /></div>
                  <progress value={activeJob.progress?.completed_steps || 0} max={activeJob.progress?.total_steps || 6} />
                  <span>
                    {activeJob.progress?.completed_steps || 0}/{activeJob.progress?.total_steps || 6} completed lifecycle steps ({activeJob.progress?.lifecycle_percent ?? 0}%)
                    {' | '}heartbeat {dateValue(activeJob.heartbeat_at || activeJob.updated_at)}
                  </span>
                </div>
              ) : null}
              <Button onClick={startTraining} disabled={training || Boolean(activeJob) || !dataset?.eligible_targets?.includes(target)}>
                {training ? <><Spinner /> Queueing persisted job…</> : <><IconBrain size={18} /> Start reproducible training</>}
              </Button>
              <p className="ml-training-note">Queued → running → completed or failed are database states. Percentage means completed lifecycle steps only; estimator-internal progress is not invented.</p>
            </article>

            <article className="ml-training-card">
              <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Held-out evaluation</span><h2>{selectedModel?.version || 'No verified model'}</h2></div><IconBrain size={26} /></div>
              {selectedModel ? (
                <>
                  <div className="ml-training-metrics">
                    <div><span>Accuracy</span><strong>{percent(metrics?.accuracy)}</strong></div>
                    <div><span>Precision</span><strong>{percent(metrics?.precision)}</strong></div>
                    <div><span>Recall</span><strong>{percent(metrics?.recall)}</strong></div>
                    <div><span>F1 score</span><strong>{percent(metrics?.f1_score)}</strong></div>
                    <div><span>ROC-AUC</span><strong>{percent(metrics?.roc_auc)}</strong></div>
                    <div><span>Train / test</span><strong>{selectedModel.train_row_count ?? '—'} / {selectedModel.test_row_count ?? '—'}</strong></div>
                    <div className="ml-training-metric-wide"><span>Algorithm</span><strong>{selectedModel.algorithm || 'Not recorded'}</strong></div>
                  </div>
                  {metrics?.quality_warnings?.length ? (
                    <div className="ml-training-warnings" role="alert">
                      <strong>Model quality warnings</strong>
                      <ul>{metrics.quality_warnings.map(item => <li key={item}>{item}</li>)}</ul>
                    </div>
                  ) : null}
                  <h3 className="ml-training-subheading">Per-class and aggregate metrics</h3>
                  <div className="ml-training-table-wrap">
                    <table>
                      <thead><tr><th>Scope</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr></thead>
                      <tbody>
                        {['retained', 'at_risk'].map(label => (
                          <tr key={label}>
                            <td>{friendly(label)}</td>
                            <td>{percent(perClass[label]?.precision)}</td>
                            <td>{percent(perClass[label]?.recall)}</td>
                            <td>{percent(perClass[label]?.f1_score)}</td>
                            <td>{perClass[label]?.support ?? 'Not recorded'}</td>
                          </tr>
                        ))}
                        {['macro', 'micro', 'weighted'].map(label => (
                          <tr key={label}>
                            <td>{friendly(label)} average</td>
                            <td>{percent(averages[label]?.precision)}</td>
                            <td>{percent(averages[label]?.recall)}</td>
                            <td>{percent(averages[label]?.f1_score)}</td>
                            <td>Held-out set</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="ml-training-integrity"><IconCheck size={18} /><div><strong>Verified artifact</strong><span>{shortChecksum(selectedModel.artifact_checksum)} · {friendly(selectedModel.artifact_storage_backend)}</span></div></div>
                  <div className="ml-training-actions">
                    <StatusBadge value={selectedModel.is_active ? 'active' : selectedModel.evidence_status} />
                    {!selectedModel.is_active ? <Button variant="secondary" onClick={activate} disabled={activating || metrics?.activation_recommended === false}>{activating ? 'Verifying…' : 'Activate registry model'}</Button> : null}
                    <Button variant="secondary" onClick={downloadArtifact} disabled={downloading}><IconDownload size={17} /> {downloading ? 'Verifying...' : 'Download artifact'}</Button>
                  </div>
                  <p className="ml-training-note">The active checksum-verified pipeline is consumed by the prediction API. Activation is blocked when the persisted at-risk quality gate fails.</p>
                  {metrics?.activation_recommended === false ? (
                    <p className="ml-training-quality-gate"><IconAlertTriangle size={16} /> Activation unavailable until a trained version passes the at-risk precision and recall gate.</p>
                  ) : null}
                </>
              ) : <EmptyState title="No verified model yet" description="Train a completed dataset to create genuine evaluation evidence." />}
            </article>
          </section>

          {selectedModel ? (
            <section className="ml-training-grid" aria-label="Evaluation details">
              <article className="ml-training-card">
                <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Binary evaluation</span><h2>Confusion matrix</h2></div><IconDatabase size={25} /></div>
                {matrix?.length === 2 ? (
                  <div className="ml-training-matrix" role="table" aria-label="Confusion matrix">
                    <span></span><span>Pred retained</span><span>Pred at risk</span>
                    <strong>Actual retained</strong><b>{matrix[0][0]}</b><b>{matrix[0][1]}</b>
                    <strong>Actual at risk</strong><b>{matrix[1][0]}</b><b>{matrix[1][1]}</b>
                  </div>
                ) : <p className="ml-training-muted">Not recorded</p>}
              </article>
              <article className="ml-training-card">
                <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Aggregated source columns</span><h2>Feature importance</h2></div><IconBrain size={25} /></div>
                <div className="ml-training-importance">
                  {(selectedModel.feature_importance || []).map(item => (
                    <div key={item.feature}><span>{friendly(item.feature)}</span><div><i style={{ width: `${Math.max(2, item.importance * 100)}%` }} /></div><strong>{percent(item.importance)}</strong></div>
                  ))}
                </div>
              </article>
            </section>
          ) : null}

          {selectedModel ? (
            <section className="ml-training-grid" aria-label="Reproducibility and comparison evidence">
              <article className="ml-training-card">
                <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Feature engineering</span><h2>Preprocessing snapshot</h2></div><IconDatabase size={25} /></div>
                {preprocessing ? (
                  <div className="ml-training-evidence-list">
                    <div><strong>Numeric columns</strong><span>{(preprocessing.numeric?.columns || []).map(friendly).join(', ') || 'Not recorded'}</span></div>
                    <div><strong>Missing numeric values</strong><span>{preprocessing.numeric?.missing_values || 'Not recorded'}</span></div>
                    <div><strong>Numeric scaling</strong><span>{preprocessing.numeric?.scaling || 'Not recorded'}</span></div>
                    <div><strong>Categorical columns</strong><span>{(preprocessing.categorical?.columns || []).map(friendly).join(', ') || 'Not recorded'}</span></div>
                    <div><strong>Encoding</strong><span>{preprocessing.categorical?.encoding || 'Not recorded'}; unknown categories {preprocessing.categorical?.unknown_categories || 'Not recorded'}</span></div>
                    <div><strong>Leakage control</strong><span>{preprocessing.data_leakage_control || 'Not recorded'}</span></div>
                    <div><strong>Transformed features</strong><span>{preprocessing.transformed_feature_count ?? 'Available after a fitted run'}</span></div>
                    <div><strong>Derived features</strong><span>{preprocessing.derived_features?.length ? preprocessing.derived_features.join(', ') : 'None; no undocumented feature is invented.'}</span></div>
                  </div>
                ) : <p className="ml-training-muted">Preprocessing evidence was not recorded for this legacy version.</p>}
              </article>

              <article className="ml-training-card">
                <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Selection evidence</span><h2>Model comparison</h2></div><IconBrain size={25} /></div>
                <dl className="ml-training-facts">
                  <div><dt>Strategy</dt><dd>{friendly(comparison?.strategy || selectedModel.parameters?.strategy)}</dd></div>
                  <div><dt>Selected</dt><dd>{comparison?.selected_algorithm || selectedModel.algorithm || 'Not recorded'}</dd></div>
                  <div><dt>Selection metric</dt><dd>{friendly(comparison?.selection_metric)}</dd></div>
                  <div><dt>CV folds</dt><dd>{comparison?.cv_folds ?? 'Not used for baseline'}</dd></div>
                </dl>
                {comparison?.candidates?.length ? (
                  <div className="ml-training-table-wrap">
                    <table>
                      <thead><tr><th>Candidate</th><th>CV macro F1</th><th>Best parameters</th></tr></thead>
                      <tbody>{comparison.candidates.map(candidate => (
                        <tr key={candidate.algorithm}>
                          <td>{candidate.algorithm}</td>
                          <td>{percent(candidate.best_cv_macro_f1)}</td>
                          <td><code>{JSON.stringify(candidate.best_parameters)}</code></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <p className="ml-training-muted">This version is the configured Random Forest baseline; no comparison score is claimed.</p>}
              </article>
            </section>
          ) : null}

          {selectedModel ? (
            <section className="ml-training-card" aria-labelledby="training-artifact-metadata">
              <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Audit and integration</span><h2 id="training-artifact-metadata">Artifact metadata</h2></div><IconShieldCheck size={25} /></div>
              <dl className="ml-training-metadata">
                <div><dt>Model version</dt><dd>{selectedModel.version}</dd></div>
                <div><dt>Algorithm</dt><dd>{selectedModel.algorithm || 'Not recorded'}</dd></div>
                <div><dt>Dataset</dt><dd>#{selectedModel.dataset_id ?? 'Not recorded'}</dd></div>
                <div><dt>Target</dt><dd>{friendly(selectedModel.target)}</dd></div>
                <div><dt>Train/test split</dt><dd>{Math.round((selectedModel.test_size || 0) * 100)}% test; random state {selectedModel.random_state ?? 'Not recorded'}</dd></div>
                <div><dt>Trained</dt><dd>{dateValue(selectedModel.trained_at)}</dd></div>
                <div><dt>Pipeline size</dt><dd>{selectedModel.artifact_size_bytes != null ? `${selectedModel.artifact_size_bytes.toLocaleString()} bytes` : 'Not recorded'}</dd></div>
                <div><dt>Prediction integration</dt><dd>{friendly(runtime?.prediction_integration_status)}</dd></div>
                <div className="is-wide"><dt>Hyperparameters</dt><dd><code>{JSON.stringify(selectedModel.parameters || {})}</code></dd></div>
                <div className="is-wide"><dt>Dataset checksum</dt><dd><code>{selectedModel.dataset_checksum || 'Not recorded'}</code></dd></div>
                <div className="is-wide"><dt>Artifact checksum</dt><dd><code>{selectedModel.artifact_checksum || 'Not recorded'}</code></dd></div>
                <div className="is-wide"><dt>Library versions</dt><dd><code>{JSON.stringify(selectedModel.library_versions || {})}</code></dd></div>
              </dl>
            </section>
          ) : null}
          <section className="ml-training-card" aria-labelledby="training-model-history">
            <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Artifact registry</span><h2 id="training-model-history">Model versions</h2></div><IconShieldCheck size={25} /></div>
            {models.length ? (
              <div className="ml-training-table-wrap"><table><thead><tr><th>Version</th><th>Evidence</th><th>Dataset</th><th>Accuracy</th><th>F1</th><th>Trained</th><th>State</th></tr></thead><tbody>
                {models.map(model => <tr key={model.id} className={selectedModel?.version === model.version ? 'is-selected' : ''} onClick={() => model.evidence_status === 'verified' && loadModel(model.version)}>
                  <td><button className="ml-training-link" disabled={model.evidence_status !== 'verified'} onClick={() => model.evidence_status === 'verified' && loadModel(model.version)}>{model.version}</button></td>
                  <td><StatusBadge value={model.evidence_status} /></td><td>{model.dataset_id ?? 'Not recorded'}</td><td>{percent(model.metrics?.accuracy)}</td><td>{percent(model.metrics?.f1_score)}</td><td>{dateValue(model.trained_at)}</td><td>{model.is_active ? <StatusBadge value="active" /> : 'Inactive'}</td>
                </tr>)}
              </tbody></table></div>
            ) : <EmptyState title="No model versions" description="The verified registry is empty." />}
          </section>

          <section className="ml-training-card" aria-labelledby="training-job-history">
            <div className="ml-training-card-heading"><div><span className="ml-training-eyebrow">Persistent state</span><h2 id="training-job-history">Training jobs</h2></div><IconDatabase size={25} /></div>
            {jobs.length ? (
              <div className="ml-training-table-wrap"><table><thead><tr><th>Job</th><th>Dataset / strategy</th><th>Stage</th><th>Lifecycle</th><th>Started / ended</th><th>Safe result</th></tr></thead><tbody>
                {jobs.map(job => (
                  <tr key={job.job_key}>
                    <td><strong>{job.job_key}</strong><small>{friendly(job.target)}</small></td>
                    <td>#{job.dataset_id}<small>{friendly(job.training_strategy)}</small></td>
                    <td><StatusBadge value={job.status} /><small>{friendly(job.stage)}</small></td>
                    <td>
                      <progress className="ml-training-table-progress" value={job.progress?.completed_steps || 0} max={job.progress?.total_steps || 6} />
                      <small>{job.progress?.completed_steps || 0}/{job.progress?.total_steps || 6} persisted steps</small>
                    </td>
                    <td>{dateValue(job.started_at)}<small>Ended: {dateValue(job.completed_at)}</small></td>
                    <td>
                      {job.error ? <span className="ml-training-error"><IconAlertTriangle size={15} /> {job.failure_code ? `${job.failure_code}: ` : ''}{job.error}</span> : job.status === 'completed' ? 'Artifact verified' : 'Awaiting terminal state'}
                    </td>
                  </tr>
                ))}
              </tbody></table></div>
            ) : <EmptyState title="No training jobs" description="A real job record will appear after training is requested." />}
          </section>
        </div>
      ) : null}
    </PageLayout>
  )
}

export default ModelTraining
