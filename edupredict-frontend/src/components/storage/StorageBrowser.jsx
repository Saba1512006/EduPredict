import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  IconActivity,
  IconAlertTriangle,
  IconChevronRight,
  IconDatabase,
  IconDownload,
  IconFile,
  IconFolder,
  IconFolderPlus,
  IconPencil,
  IconRefresh,
  IconRoute,
  IconSearch,
  IconServer,
  IconShieldCheck,
  IconTrash,
  IconUpload
} from '@tabler/icons-react'
import PageLayout from '../layout/PageLayout'
import PageHeader from '../layout/PageHeader'
import Button from '../ui/Button'
import ConfirmDialog from '../ui/ConfirmDialog'
import EmptyState from '../ui/EmptyState'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import showToast from '../ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import ingestionService from '../../services/ingestionService'
import storageService from '../../services/storageService'
import './StorageBrowser.css'

const BASE_PATH = '/edupredict'

function formatBytes(value) {
  if (value === null || value === undefined) return 'Not recorded'
  if (value < 1024) return `${value} B`
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 ** 3) return `${(value / 1024 ** 2).toFixed(1)} MB`
  return `${(value / 1024 ** 3).toFixed(2)} GB`
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? 'Not recorded' : parsed.toLocaleString()
}

function cleanMessage(error, fallback) {
  return error?.response?.data?.error?.message || fallback
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function statusCopy(health) {
  switch (health?.status) {
    case 'connected': return 'A genuine WebHDFS request succeeded.'
    case 'local_demo': return 'Files are stored in a restricted local development directory. This is not Hadoop or distributed storage.'
    case 'disabled': return 'External storage is disabled by configuration.'
    case 'unavailable': return health?.error || 'The configured storage service is unavailable.'
    case 'degraded': return health?.error || 'Storage is responding with reduced capability.'
    default: return 'Storage status has not been checked.'
  }
}

function backendLabel(health) {
  if (health?.selected_backend === 'hdfs' && health?.status === 'connected') return 'HDFS'
  return health?.display_name || 'Storage'
}

function notifyHealthResult(health) {
  switch (health?.status) {
    case 'connected':
      showToast.success('Health check passed: genuine WebHDFS is connected and responding.')
      break
    case 'local_demo':
      showToast.success('Health check passed: Local Demo Storage is active and project folders are ready.')
      break
    case 'disabled':
      showToast.info('Health check complete: external storage is disabled by configuration.')
      break
    case 'degraded':
      showToast.info(health?.error || 'Health check complete: storage is running with reduced capability.')
      break
    default:
      showToast.error(health?.error || 'Health check failed: the selected storage backend is unavailable.')
  }
}

function metricValue(value, suffix = '') {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  return `${value}${suffix}`
}

function StorageTreeNode({ node, onOpen, onInspectDataset }) {
  const children = Array.isArray(node.children) ? node.children : []
  return (
    <li className="storage-tree-node">
      <div className="storage-tree-row">
        <button type="button" onClick={() => onOpen(node)}>
          {node.type === 'directory' ? <IconFolder size={17} aria-hidden="true" /> : <IconFile size={17} aria-hidden="true" />}
          <strong>{node.name}</strong>
        </button>
        <span>{node.type}</span>
        <span>{formatBytes(node.size_bytes)}</span>
        <span>{formatDate(node.modified_at)}</span>
        {(node.dataset_links || []).map((dataset) => (
          <button key={dataset.dataset_id} type="button" className="storage-dataset-link" onClick={() => onInspectDataset(dataset.dataset_id)}>
            Dataset #{dataset.dataset_id} {dataset.version_label}
          </button>
        ))}
      </div>
      {children.length > 0 && (
        <ul>{children.map((child) => <StorageTreeNode key={child.path} node={child} onOpen={onOpen} onInspectDataset={onInspectDataset} />)}</ul>
      )}
    </li>
  )
}
export function StorageBrowser() {
  const { user } = useAuth()
  const role = ['analyst', 'analyst_agent'].includes(user?.role) ? 'analyst' : 'admin'
  const canDestroyFromRole = user?.role === 'super_admin'
  const uploadRef = useRef(null)
  const [health, setHealth] = useState(null)
  const [metrics, setMetrics] = useState(null)
  const [tree, setTree] = useState(null)
  const [currentPath, setCurrentPath] = useState(BASE_PATH)
  const [entries, setEntries] = useState([])
  const [selected, setSelected] = useState(null)
  const [selectedStatus, setSelectedStatus] = useState(null)
  const [filters, setFilters] = useState({ search: '', type: '', minSize: '', dateFrom: '' })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [directoryOpen, setDirectoryOpen] = useState(false)
  const [directoryName, setDirectoryName] = useState('')
  const [moveOpen, setMoveOpen] = useState(false)
  const [moveMode, setMoveMode] = useState('move')
  const [moveDestination, setMoveDestination] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [datasetDetail, setDatasetDetail] = useState(null)
  const [datasetLoading, setDatasetLoading] = useState(false)

  const storageReady = ['connected', 'local_demo'].includes(health?.status)
  const canMove = health?.permissions?.can_move ?? canDestroyFromRole
  const canDestroy = health?.permissions?.can_delete ?? canDestroyFromRole
  const canWrite = health?.permissions?.can_upload ?? false

  const breadcrumbs = useMemo(() => {
    const relative = currentPath.replace(/^\/edupredict\/?/, '')
    const parts = relative ? relative.split('/') : []
    return [
      { label: 'edupredict', path: BASE_PATH },
      ...parts.map((part, index) => ({
        label: part,
        path: `${BASE_PATH}/${parts.slice(0, index + 1).join('/')}`
      }))
    ]
  }, [currentPath])

  const filteredEntries = useMemo(() => entries.filter((entry) => {
    const search = filters.search.trim().toLowerCase()
    if (search && !`${entry.name} ${entry.path}`.toLowerCase().includes(search)) return false
    if (filters.type && entry.type !== filters.type) return false
    if (filters.minSize && (entry.size_bytes ?? 0) < Number(filters.minSize)) return false
    if (filters.dateFrom) {
      const modified = entry.modified_at ? new Date(entry.modified_at).getTime() : 0
      const threshold = new Date(`${filters.dateFrom}T00:00:00`).getTime()
      if (!modified || modified < threshold) return false
    }
    return true
  }), [entries, filters])

  const loadDirectory = useCallback(async (path, refreshHealth = false, notify = false) => {
    setLoading(true)
    setError(null)
    setSelected(null)
    setSelectedStatus(null)
    try {
      const statusResponse = await storageService.getStatus(refreshHealth)
      const nextHealth = statusResponse.data
      setHealth(nextHealth)
      const ready = ['connected', 'local_demo'].includes(nextHealth.status)
      if (!ready) {
        setEntries([])
        setMetrics(null)
        setTree(null)
        setCurrentPath(nextHealth.base_logical_path || BASE_PATH)
        if (notify) notifyHealthResult(nextHealth)
        return
      }
      const [listing, metricResponse, treeResponse] = await Promise.all([
        storageService.browse(path),
        storageService.getMetrics(path),
        storageService.getTree(path, 2)
      ])
      setCurrentPath(listing.data.path)
      setEntries(listing.data.entries || [])
      setMetrics(metricResponse.data)
      setTree(treeResponse.data)
      if (notify) notifyHealthResult(nextHealth)
    } catch (requestError) {
      setEntries([])
      setError({
        status: requestError.response?.status,
        message: cleanMessage(requestError, 'Storage could not be loaded from the backend.')
      })
      if (notify) showToast.error(cleanMessage(requestError, 'Storage health check failed.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDirectory(BASE_PATH)
  }, [loadDirectory])

  const inspectEntry = async (entry) => {
    setSelected(entry)
    setSelectedStatus(null)
    if (entry.type !== 'file') return
    try {
      const response = await storageService.getFileStatus(entry.path)
      setSelectedStatus(response.data)
    } catch (requestError) {
      showToast.error(cleanMessage(requestError, 'File integrity details are unavailable.'))
    }
  }

  const openEntry = (entry) => {
    if (entry.type === 'directory') loadDirectory(entry.path)
    else inspectEntry(entry)
  }

  const inspectDataset = async (datasetId) => {
    setDatasetLoading(true)
    setDatasetDetail({ dataset_id: datasetId })
    try {
      const response = await ingestionService.getDataset(datasetId)
      setDatasetDetail(response.data)
    } catch (requestError) {
      setDatasetDetail(null)
      showToast.error(cleanMessage(requestError, 'Dataset validation details could not be loaded.'))
    } finally {
      setDatasetLoading(false)
    }
  }

  const openMoveDialog = (entry, mode) => {
    setSelected(entry)
    setMoveMode(mode)
    setMoveDestination(mode === 'rename' ? entry.name : entry.path)
    setMoveOpen(true)
  }

  const openDeleteDialog = (entry) => {
    setSelected(entry)
    setDeleteOpen(true)
  }

  const createDirectory = async () => {
    const name = directoryName.trim()
    if (!name) return
    setBusy(true)
    try {
      await storageService.createDirectory(`${currentPath}/${name}`)
      setDirectoryName('')
      setDirectoryOpen(false)
      showToast.success('Storage directory created.')
      await loadDirectory(currentPath, true)
    } catch (requestError) {
      showToast.error(cleanMessage(requestError, 'The directory could not be created.'))
    } finally {
      setBusy(false)
    }
  }

  const uploadFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      await storageService.upload(file, currentPath)
      showToast.success('File stored and verified.')
      await loadDirectory(currentPath, true)
    } catch (requestError) {
      showToast.error(cleanMessage(requestError, 'The file could not be stored.'))
    } finally {
      setBusy(false)
    }
  }

  const downloadSelected = async (entry = selected) => {
    if (!entry || entry.type !== 'file') return
    setSelected(entry)
    setBusy(true)
    try {
      const result = await storageService.download(entry.path)
      saveBlob(result.blob, result.filename)
      showToast.success('Stored file downloaded.')
    } catch (requestError) {
      showToast.error(cleanMessage(requestError, 'The stored file could not be downloaded.'))
    } finally {
      setBusy(false)
    }
  }

  const moveSelected = async () => {
    if (!selected || !moveDestination.trim()) return
    const parent = selected.path.slice(0, selected.path.lastIndexOf('/'))
    const destination = moveMode === 'rename' ? `${parent}/${moveDestination.trim()}` : moveDestination.trim()
    setBusy(true)
    try {
      await storageService.move(selected.path, destination)
      setMoveOpen(false)
      setMoveDestination('')
      showToast.success(moveMode === 'rename' ? 'Storage path renamed.' : 'Storage path moved.')
      await loadDirectory(currentPath, true)
    } catch (requestError) {
      showToast.error(cleanMessage(requestError, 'The storage path could not be moved.'))
    } finally {
      setBusy(false)
    }
  }

  const deleteSelected = async () => {
    if (!selected) return
    setBusy(true)
    try {
      await storageService.delete(selected.path, selected.type === 'directory')
      showToast.success('Storage path deleted.')
      await loadDirectory(currentPath, true)
    } catch (requestError) {
      showToast.error(cleanMessage(requestError, 'The storage path could not be deleted.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageLayout role={role}>
      <PageHeader
        title="Storage Browser"
        description="Browse the configured genuine WebHDFS backend. Every entry below comes from a real backend request."
        actions={
          <Button variant="secondary" size="sm" onClick={() => loadDirectory(currentPath, true, true)} disabled={loading || busy}>
            <IconRefresh size={16} aria-hidden="true" /> Retry health check
          </Button>
        }
      />

      <section className={`storage-health is-${health?.status || 'loading'}`} aria-live="polite">
        <div className="storage-health-main">
          <span className="storage-backend-badge">{backendLabel(health)}</span>
          <div>
            <strong>{health?.status ? health.status.replaceAll('_', ' ') : 'Checking storage'}</strong>
            <p>{statusCopy(health)}</p>
          </div>
        </div>
        <dl>
          <div><dt>Logical base</dt><dd>{health?.base_logical_path || 'Not recorded'}</dd></div>
          <div><dt>Last check</dt><dd>{formatDate(health?.last_check_at)}</dd></div>
          <div><dt>Latency</dt><dd>{health?.response_latency_ms === undefined ? 'Not recorded' : `${health.response_latency_ms} ms`}</dd></div>
          <div><dt>Project folders</dt><dd>{health?.project_directories_ready ? 'Ready' : 'Not ready'}</dd></div>
        </dl>
      </section>

      {metrics && storageReady && (
        <>
          <section className="storage-metrics" aria-label="Storage metrics">
            <article><IconServer size={20} aria-hidden="true" /><span>Total capacity</span><strong>{formatBytes(metrics.capacity?.total_bytes)}</strong></article>
            <article><IconActivity size={20} aria-hidden="true" /><span>Used storage</span><strong>{formatBytes(metrics.capacity?.used_bytes)}</strong><small>{metricValue(metrics.capacity?.percent_used, '%')}</small></article>
            <article><IconDatabase size={20} aria-hidden="true" /><span>Available storage</span><strong>{formatBytes(metrics.capacity?.available_bytes)}</strong></article>
            <article><IconFile size={20} aria-hidden="true" /><span>Files / directories</span><strong>{metricValue(metrics.content?.file_count)} / {metricValue(metrics.content?.directory_count)}</strong><small>{formatBytes(metrics.content?.logical_size_bytes)} logical data</small></article>
          </section>

          {metrics.cluster && (
            <section className="storage-monitor" aria-labelledby="storage-monitor-heading">
              <div><span className="storage-section-kicker">Genuine NameNode metrics</span><h2 id="storage-monitor-heading">HDFS health monitoring</h2><p>Collected from the configured NameNode JMX and WebHDFS endpoints at {formatDate(metrics.collected_at)}.</p></div>
              <dl>
                <div><dt>Live DataNodes</dt><dd>{metricValue(metrics.cluster.live_datanodes)}</dd></div>
                <div><dt>Dead DataNodes</dt><dd>{metricValue(metrics.cluster.dead_datanodes)}</dd></div>
                <div><dt>Replication setting</dt><dd>{metricValue(metrics.cluster.configured_replication)}</dd></div>
                <div><dt>SafeMode</dt><dd>{metrics.cluster.safemode || 'Not recorded'}</dd></div>
                <div><dt>Total blocks</dt><dd>{metricValue(metrics.cluster.blocks_total)}</dd></div>
                <div><dt>Missing blocks</dt><dd>{metricValue(metrics.cluster.missing_blocks)}</dd></div>
                <div><dt>Under-replicated</dt><dd>{metricValue(metrics.cluster.under_replicated_blocks)}</dd></div>
                <div><dt>Corrupt blocks</dt><dd>{metricValue(metrics.cluster.corrupt_blocks)}</dd></div>
              </dl>
              <div className="storage-health-alerts" aria-live="polite">
                {(metrics.alerts || []).length === 0 ? <span className="is-healthy"><IconShieldCheck size={17} /> No HDFS health warning was reported.</span> : metrics.alerts.map((alert) => <span key={alert.code} className={`is-${alert.severity}`}><IconAlertTriangle size={17} /> {alert.message}</span>)}
              </div>
            </section>
          )}
        </>
      )}

      {health?.status === 'local_demo' && (
        <div className="storage-demo-warning" role="note">
          <IconAlertTriangle size={20} aria-hidden="true" />
          <div><strong>Local Demo Storage is active</strong><span>Development fallback only. It is not Hadoop, replicated, distributed, fault tolerant, or production storage.</span></div>
        </div>
      )}

      {error && (
        <div className="storage-error" role="alert">
          <IconAlertTriangle size={20} aria-hidden="true" />
          <div><strong>{error.status === 403 ? 'Permission denied' : 'Storage request failed'}</strong><p>{error.message}</p></div>
        </div>
      )}


      {storageReady && tree?.root && (
        <section className="storage-tree-panel" aria-labelledby="storage-tree-heading">
          <div className="storage-tree-heading">
            <div><span className="storage-section-kicker">Directory structure</span><h2 id="storage-tree-heading">Files and folders</h2><p>Real entries from the selected backend, including type, size, timestamp and linked dataset versions.</p></div>
            <span>{tree.entry_count} entries loaded{tree.truncated ? ` (limited to ${tree.max_entries})` : ''}</span>
          </div>
          <ul className="storage-tree"><StorageTreeNode node={tree.root} onOpen={openEntry} onInspectDataset={inspectDataset} /></ul>
          <div className="storage-access-note"><IconShieldCheck size={17} /><span><strong>{health?.permissions?.role || user?.role} access:</strong> browse and download permitted. Write folders: {(health?.permissions?.approved_write_directories || []).join(', ') || 'none'}. Rename, move and delete are {canDestroy ? 'administrator-authorized' : 'restricted'}.</span></div>
        </section>
      )}
      <section className="storage-panel" aria-labelledby="storage-list-heading">
        <div className="storage-toolbar">
          <div>
            <h2 id="storage-list-heading">Stored artifacts</h2>
            <nav className="storage-breadcrumbs" aria-label="Storage breadcrumb">
              {breadcrumbs.map((crumb, index) => (
                <React.Fragment key={crumb.path}>
                  {index > 0 && <IconChevronRight size={14} aria-hidden="true" />}
                  <button type="button" onClick={() => loadDirectory(crumb.path)} disabled={!storageReady}>{crumb.label}</button>
                </React.Fragment>
              ))}
            </nav>
            <code className="storage-current-path">{currentPath}</code>
          </div>
          <div className="storage-toolbar-actions">
            <input ref={uploadRef} type="file" hidden onChange={uploadFile} />
            <Button variant="secondary" size="sm" onClick={() => setDirectoryOpen(true)} disabled={!storageReady || !canWrite || busy}>
              <IconFolderPlus size={16} aria-hidden="true" /> New directory
            </Button>
            <Button size="sm" onClick={() => uploadRef.current?.click()} disabled={!storageReady || !canWrite || busy}>
              <IconUpload size={16} aria-hidden="true" /> Upload file
            </Button>
          </div>
        </div>


        {storageReady && (
          <div className="storage-filters" aria-label="File filters">
            <label><span>Search name or path</span><div><IconSearch size={16} aria-hidden="true" /><input value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search current directory" /></div></label>
            <label><span>Type</span><select value={filters.type} onChange={(event) => setFilters((current) => ({ ...current, type: event.target.value }))}><option value="">All types</option><option value="directory">Directories</option><option value="file">Files</option></select></label>
            <label><span>Minimum file size</span><select value={filters.minSize} onChange={(event) => setFilters((current) => ({ ...current, minSize: event.target.value }))}><option value="">Any size</option><option value="1024">1 KB+</option><option value="1048576">1 MB+</option><option value="10485760">10 MB+</option></select></label>
            <label><span>Modified from</span><input type="date" value={filters.dateFrom} onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))} /></label>
            <Button className="storage-filters-clear" variant="ghost" size="sm" onClick={() => setFilters({ search: '', type: '', minSize: '', dateFrom: '' })}>Clear</Button>
          </div>
        )}
        {loading ? (
          <div className="storage-loading" role="status"><Spinner /> Loading real storage state…</div>
        ) : !storageReady ? (
          <EmptyState
            title={health?.status === 'disabled' ? 'Storage is disabled' : 'Storage is unavailable'}
            description={statusCopy(health)}
            icon={<IconAlertTriangle size={42} />}
          />
        ) : entries.length === 0 ? (
          <EmptyState title="This directory is empty" description="Create a directory or upload a file to the selected backend." icon={<IconFolder size={42} />} />
        ) : filteredEntries.length === 0 ? (
          <EmptyState title="No matching entries" description="Clear or adjust the current directory filters." icon={<IconSearch size={42} />} />
        ) : (
          <div className="storage-table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Type</th><th>Size</th><th>Modified</th><th>Integrity</th><th>Dataset link</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr key={entry.path} className={selected?.path === entry.path ? 'is-selected' : ''}>
                    <td data-label="Name">
                      <button className="storage-entry-name" type="button" onClick={() => openEntry(entry)}>
                        {entry.type === 'directory' ? <IconFolder size={19} aria-hidden="true" /> : <IconFile size={19} aria-hidden="true" />}
                        <strong>{entry.name}</strong>
                      </button>
                    </td>
                    <td data-label="Type"><span className="storage-type">{entry.type}</span></td>
                    <td data-label="Size">{formatBytes(entry.size_bytes)}</td>
                    <td data-label="Modified">{formatDate(entry.modified_at)}</td>
                    <td data-label="Integrity">{entry.integrity_status || 'Not recorded'}</td>
                    <td data-label="Dataset">
                      {(entry.dataset_links || []).length === 0 ? 'Not linked' : (entry.dataset_links || []).map((dataset) => (
                        <button key={dataset.dataset_id} type="button" className="storage-dataset-link" onClick={() => inspectDataset(dataset.dataset_id)}>
                          #{dataset.dataset_id} {dataset.version_label} ? {dataset.valid_rows} valid
                        </button>
                      ))}
                    </td>
                    <td data-label="Actions">
                      <div className="storage-row-actions">
                        {entry.type === 'directory' && <Button variant="ghost" size="sm" onClick={() => loadDirectory(entry.path)}>Open</Button>}
                        {entry.type === 'file' && <Button variant="ghost" size="sm" onClick={() => inspectEntry(entry)}>Details</Button>}
                        {entry.type === 'file' && <Button variant="secondary" size="sm" onClick={() => downloadSelected(entry)} disabled={busy}><IconDownload size={15} /> Download</Button>}
                        {canMove && <Button variant="secondary" size="sm" onClick={() => openMoveDialog(entry, 'rename')} disabled={busy}><IconPencil size={15} /> Rename</Button>}
                        {canMove && <Button variant="secondary" size="sm" onClick={() => openMoveDialog(entry, 'move')} disabled={busy}><IconRoute size={15} /> Move</Button>}
                        {canDestroy && <Button variant="danger" size="sm" onClick={() => openDeleteDialog(entry)} disabled={busy}><IconTrash size={15} /> Delete</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <section className="storage-selection" aria-label="Selected storage path">
          <div>
            <span>Selected {selected.type}</span>
            <strong>{selected.path}</strong>
            {selectedStatus?.checksum && <code>SHA-256 {selectedStatus.checksum}</code>}
          </div>
          <div>
            {selected.type === 'file' && <Button variant="secondary" size="sm" onClick={downloadSelected} disabled={busy}><IconDownload size={16} /> Download</Button>}
            {canMove && <Button variant="secondary" size="sm" onClick={() => openMoveDialog(selected, 'move')} disabled={busy}><IconRoute size={16} /> Move</Button>}
            {canDestroy && <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)} disabled={busy}><IconTrash size={16} /> Delete</Button>}
          </div>
          {selectedStatus && <span className="storage-integrity"><IconShieldCheck size={16} /> Integrity: {selectedStatus.integrity_status || 'unverified'}</span>}
        </section>
      )}

      <Modal isOpen={directoryOpen} onClose={() => setDirectoryOpen(false)} title="Create storage directory">
        <div className="storage-modal-form">
          <label htmlFor="storage-directory-name">Directory name</label>
          <input id="storage-directory-name" value={directoryName} onChange={(event) => setDirectoryName(event.target.value)} placeholder="example-folder" autoFocus />
          <small>Created beneath {currentPath}. Parent traversal and local filesystem paths are rejected.</small>
          <div><Button variant="secondary" onClick={() => setDirectoryOpen(false)}>Cancel</Button><Button onClick={createDirectory} disabled={!directoryName.trim() || busy}>Create</Button></div>
        </div>
      </Modal>

      <Modal isOpen={moveOpen} onClose={() => setMoveOpen(false)} title={moveMode === 'rename' ? 'Rename storage path' : 'Move storage path'}>
        <div className="storage-modal-form">
          <label htmlFor="storage-move-destination">{moveMode === 'rename' ? 'New name' : 'Destination logical path'}</label>
          <input id="storage-move-destination" value={moveDestination} onChange={(event) => setMoveDestination(event.target.value)} />
          <small>{moveMode === 'rename' ? 'The item remains in its current directory. Unsafe path syntax is rejected.' : `Use a path within ${health?.base_logical_path || BASE_PATH}. Moving the root is prohibited.`}</small>
          <div><Button variant="secondary" onClick={() => setMoveOpen(false)}>Cancel</Button><Button onClick={moveSelected} disabled={!moveDestination.trim() || busy}>{moveMode === 'rename' ? 'Rename' : 'Move'}</Button></div>
        </div>
      </Modal>


      <Modal isOpen={Boolean(datasetDetail) || datasetLoading} onClose={() => { setDatasetDetail(null); setDatasetLoading(false) }} title="Dataset and validation details">
        {datasetLoading ? <div className="storage-loading" role="status"><Spinner /> Loading persisted dataset details?</div> : datasetDetail && (
          <div className="storage-dataset-detail">
            <div className="storage-dataset-title"><IconDatabase size={22} /><div><strong>Dataset #{datasetDetail.dataset_id} ? {datasetDetail.version_label || `v${datasetDetail.version_number || 1}`}</strong><span>{datasetDetail.original_filename}</span></div></div>
            <dl>
              <div><dt>Source</dt><dd>{datasetDetail.source_label || datasetDetail.source_type || 'Not recorded'}</dd></div>
              <div><dt>Status</dt><dd>{datasetDetail.status || 'Not recorded'}</dd></div>
              <div><dt>Uploaded by</dt><dd>{datasetDetail.uploaded_by?.name || datasetDetail.uploaded_by?.email || 'Not recorded'}</dd></div>
              <div><dt>Created</dt><dd>{formatDate(datasetDetail.created_at)}</dd></div>
              <div><dt>Valid rows</dt><dd>{metricValue(datasetDetail.valid_rows)}</dd></div>
              <div><dt>Invalid rows</dt><dd>{metricValue(datasetDetail.invalid_rows)}</dd></div>
              <div><dt>Duplicate rows</dt><dd>{metricValue(datasetDetail.duplicate_rows)}</dd></div>
              <div><dt>Integrity</dt><dd>{datasetDetail.integrity_status || 'Not recorded'}</dd></div>
            </dl>
            <section><h3>Version history</h3><p><strong>Current:</strong> {datasetDetail.version_label || `v${datasetDetail.version_number || 1}`}</p><p><strong>Previous dataset:</strong> {datasetDetail.previous_dataset_id ? `#${datasetDetail.previous_dataset_id}` : 'First recorded version'}</p><p><strong>Change log:</strong> {datasetDetail.change_log || 'Not recorded'}</p></section>
            <section><h3>Validation summary</h3><p>Detected columns: {datasetDetail.validation_summary?.detected_columns?.join(', ') || 'Not recorded'}</p><p>Missing required columns: {datasetDetail.validation_summary?.missing_required_columns?.join(', ') || 'None reported'}</p><p>Warnings: {datasetDetail.validation_summary?.warnings?.join(' ? ') || 'None reported'}</p></section>
            <a className="storage-history-link" href="/admin/datasets">Open full ingestion and validation history</a>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={deleteSelected}
        title="Delete stored path"
        message={`Delete ${selected?.path || 'this path'}? Directory deletion is recursive only after this explicit administrator confirmation.`}
        confirmText="Delete path"
      />
    </PageLayout>
  )
}

export default StorageBrowser
