import { spawn } from 'node:child_process'
import { access, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

const APP_URL = process.env.VERIFY_APP_URL || 'http://localhost:3000'
const SAMPLE_PATH = resolve(
  process.env.VERIFY_SAMPLE_PATH || '../samples/synthetic_educational_ingestion.csv'
)
const VIEWPORTS = [320, 768, 1024, 1440]
const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean)

const delay = (milliseconds) => new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds))

async function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    try {
      await access(candidate)
      return candidate
    } catch {
      // Try the next supported browser.
    }
  }
  throw new Error('No supported Edge or Chrome executable was found. Set BROWSER_PATH to continue.')
}

async function waitForDebugger(port) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) return
    } catch {
      // The browser process is still starting.
    }
    await delay(250)
  }
  throw new Error(`Browser debugging endpoint did not start on port ${port}.`)
}

class CdpSession {
  constructor(webSocketUrl) {
    this.socket = new WebSocket(webSocketUrl)
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
  }

  async connect() {
    await new Promise((resolveConnection, rejectConnection) => {
      const timeout = setTimeout(
        () => rejectConnection(new Error('Timed out connecting to the browser.')),
        10000
      )
      this.socket.addEventListener('open', () => {
        clearTimeout(timeout)
        resolveConnection()
      }, { once: true })
      this.socket.addEventListener('error', () => {
        clearTimeout(timeout)
        rejectConnection(new Error('Browser WebSocket connection failed.'))
      }, { once: true })
    })

    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id) {
        const pending = this.pending.get(message.id)
        if (!pending) return
        this.pending.delete(message.id)
        if (message.error) pending.reject(new Error(message.error.message))
        else pending.resolve(message.result)
        return
      }
      for (const listener of this.listeners.get(message.method) || []) listener(message.params)
    })
  }

  send(method, params = {}) {
    const id = this.nextId
    this.nextId += 1
    return new Promise((resolveMessage, rejectMessage) => {
      this.pending.set(id, { resolve: resolveMessage, reject: rejectMessage })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method, listener) {
    this.listeners.set(method, [...(this.listeners.get(method) || []), listener])
  }

  close() {
    this.socket.close()
  }
}

async function evaluate(session, expression, awaitPromise = false) {
  const response = await session.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true
  })
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text)
  }
  return response.result.value
}

async function waitForExpression(session, expression, message, timeoutMs = 30000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (await evaluate(session, expression)) return
    await delay(200)
  }
  throw new Error(message)
}

async function readResponseBody(session, requestId) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      return await session.send('Network.getResponseBody', { requestId })
    } catch {
      await delay(150)
    }
  }
  return null
}

async function waitForResponse(responses, startIndex, path, method, timeoutMs = 30000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    const matching = responses.slice(startIndex).filter(
      (item) => item.url.includes(path) && item.method === method
    )
    if (matching.length) return matching.at(-1)
    await delay(150)
  }
  throw new Error(`Timed out waiting for ${method} ${path}.`)
}

function parseJsonBody(body) {
  if (!body?.body) return null
  try {
    return JSON.parse(body.body)
  } catch {
    return { parse_error: true, preview: body.body.slice(0, 200) }
  }
}

async function clickButton(session, label, withinTitle = null) {
  const clicked = await evaluate(session, `(() => {
    const normalized = ${JSON.stringify(label)}
    let root = document
    const title = ${JSON.stringify(withinTitle)}
    if (title) {
      const heading = [...document.querySelectorAll('h1,h2,h3')]
        .find((element) => element.textContent.trim() === title)
      root = heading?.closest('.glass-panel') || null
    }
    const button = root && [...root.querySelectorAll('button')]
      .find((element) => element.textContent.trim() === normalized && !element.disabled)
    if (!button) return false
    button.click()
    return true
  })()`)
  if (!clicked) throw new Error(`Enabled button not found: ${label}`)
}

async function main() {
  if (!process.env.VERIFY_EMAIL || !process.env.VERIFY_PASSWORD) {
    throw new Error('VERIFY_EMAIL and VERIFY_PASSWORD are required for the authorized Phase 5 check.')
  }
  await access(SAMPLE_PATH)
  const browserPath = await findBrowser()
  const profileDirectory = await mkdtemp(join(tmpdir(), 'edupredict-phase5-browser-'))
  const downloadDirectory = await mkdtemp(join(tmpdir(), 'edupredict-phase5-download-'))
  const debuggerPort = 9300 + Math.floor(Math.random() * 500)
  const browser = spawn(browserPath, [
    '--headless=new',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${debuggerPort}`,
    `--user-data-dir=${profileDirectory}`,
    'about:blank'
  ], { stdio: 'ignore' })

  let session
  try {
    await waitForDebugger(debuggerPort)
    const targetResponse = await fetch(
      `http://127.0.0.1:${debuggerPort}/json/new?${encodeURIComponent(`${APP_URL}/login`)}`,
      { method: 'PUT' }
    )
    if (!targetResponse.ok) throw new Error(`Unable to create browser tab: HTTP ${targetResponse.status}`)
    const target = await targetResponse.json()
    session = new CdpSession(target.webSocketDebuggerUrl)
    await session.connect()

    const requests = new Map()
    const responses = []
    const consoleErrors = []
    session.on('Network.requestWillBeSent', ({ requestId, request }) => {
      requests.set(requestId, { method: request.method, url: request.url })
    })
    session.on('Network.responseReceived', ({ requestId, response }) => {
      const request = requests.get(requestId) || {}
      responses.push({
        requestId,
        method: request.method,
        url: response.url,
        status: response.status,
        mimeType: response.mimeType
      })
    })
    session.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
      consoleErrors.push({ type: 'exception', text: exceptionDetails.exception?.description || exceptionDetails.text })
    })
    session.on('Runtime.consoleAPICalled', ({ type, args }) => {
      if (type === 'error') {
        consoleErrors.push({
          type,
          text: args.map((argument) => argument.value || argument.description || '').join(' ')
        })
      }
    })
    session.on('Log.entryAdded', ({ entry }) => {
      if (entry.level === 'error') {
        consoleErrors.push({ type: entry.level, text: entry.text, source: entry.source, url: entry.url })
      }
    })

    await Promise.all([
      session.send('Page.enable'),
      session.send('DOM.enable'),
      session.send('Runtime.enable'),
      session.send('Network.enable'),
      session.send('Log.enable'),
      session.send('Network.setCacheDisabled', { cacheDisabled: true }),
      session.send('Browser.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: downloadDirectory,
        eventsEnabled: true
      })
    ])

    await waitForExpression(session, "Boolean(document.querySelector('form input[type=email]'))", 'Login form did not render.')
    const loginResponseStart = responses.length
    const credentials = JSON.stringify({
      email: process.env.VERIFY_EMAIL,
      password: process.env.VERIFY_PASSWORD
    })
    await evaluate(session, `(async () => {
      const credentials = ${credentials}
      const setValue = (selector, value) => {
        const input = document.querySelector(selector)
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
      }
      setValue('input[type=email]', credentials.email)
      setValue('input[type=password]', credentials.password)
      document.querySelector('form').requestSubmit()
    })()`, true)
    const loginResponse = await waitForResponse(responses, loginResponseStart, '/api/auth/login', 'POST')
    await waitForExpression(session, "location.pathname === '/admin'", 'Administrator login did not redirect to /admin.')
    const loginBody = parseJsonBody(await readResponseBody(session, loginResponse.requestId))

    await session.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false
    })
    const historyStart = responses.length
    await session.send('Page.navigate', { url: `${APP_URL}/admin/datasets?phase5=${Date.now()}` })
    try {
      await waitForExpression(
        session,
        "document.body.innerText.includes('Educational Data Ingestion') && document.body.innerText.includes('Datasets and ingestion jobs')",
        'The administrator ingestion page did not render.'
      )
    } catch (error) {
      const routeState = await evaluate(session, `({
        url: location.href,
        pathname: location.pathname,
        title: document.title,
        bodyText: document.body.innerText.slice(0, 1000),
        hasToken: Boolean(localStorage.getItem('edu_token')),
        storedRole: JSON.parse(localStorage.getItem('edu_user') || '{}').role || null
      })`)
      throw new Error(`${error.message} Route state: ${JSON.stringify(routeState)}. Console: ${JSON.stringify(consoleErrors)}`)
    }
    const initialDatasetsResponse = await waitForResponse(responses, historyStart, '/api/datasets', 'GET')
    const initialJobsResponse = await waitForResponse(responses, historyStart, '/api/ingestion-jobs', 'GET')

    if (process.env.VERIFY_HISTORY_ONLY === 'true') {
      const jobId = Number(process.env.VERIFY_EXISTING_JOB_ID || 1)
      const datasetsPayload = parseJsonBody(await readResponseBody(session, initialDatasetsResponse.requestId))
      const jobsPayload = parseJsonBody(await readResponseBody(session, initialJobsResponse.requestId))
      await waitForExpression(
        session,
        "document.body.innerText.includes('Dataset history') && !document.body.innerText.includes('Loading backend history')",
        'Persisted history did not render in the production browser.'
      )
      const initialHistoryUi = await evaluate(session, `({
        summary: document.querySelector('.ingestion-summary')?.innerText || '',
        history: document.querySelector('.ingestion-history-grid')?.innerText || ''
      })`)
      const browserApi = await evaluate(session, `(async () => {
        const headers = { Authorization: 'Bearer ' + localStorage.getItem('edu_token') }
        const base = 'http://localhost:5000/api'
        const read = async (path) => {
          const response = await fetch(base + path, { headers })
          return { path, status: response.status, text: await response.text(), disposition: response.headers.get('content-disposition') }
        }
        return {
          dataset: await read('/datasets/1'),
          job: await read('/ingestion-jobs/${jobId}'),
          rejectedJson: await read('/ingestion-jobs/${jobId}/rejected-rows'),
          rejectedCsv: await read('/ingestion-jobs/${jobId}/rejected-rows.csv')
        }
      })()`, true)
      const csvLines = browserApi.rejectedCsv.text.trimEnd().split(/\r?\n/)

      const reloadStart = responses.length
      await session.send('Page.reload', { ignoreCache: true })
      const reloadDatasetsResponse = await waitForResponse(responses, reloadStart, '/api/datasets', 'GET')
      const reloadJobsResponse = await waitForResponse(responses, reloadStart, '/api/ingestion-jobs', 'GET')
      await waitForExpression(
        session,
        "document.body.innerText.includes('Dataset history') && !document.body.innerText.includes('Loading backend history')",
        'History did not render after a full browser reload.'
      )
      const reloadedHistoryUi = await evaluate(session, `({
        pathname: location.pathname,
        summary: document.querySelector('.ingestion-summary')?.innerText || '',
        history: document.querySelector('.ingestion-history-grid')?.innerText || ''
      })`)

      const responsive = []
      for (const width of VIEWPORTS) {
        await session.send('Emulation.setDeviceMetricsOverride', {
          width,
          height: 1000,
          deviceScaleFactor: 1,
          mobile: width <= 768
        })
        await delay(300)
        const state = await evaluate(session, `(() => {
          const panel = document.querySelector('.ingestion-panel')
          const dropzone = document.querySelector('.ingestion-dropzone')
          dropzone?.focus()
          return {
            innerWidth,
            historyVisible: document.body.innerText.includes('Dataset history'),
            panelWidth: Math.round(panel?.getBoundingClientRect().width || 0),
            bodyHorizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            keyboardFocusVisible: document.activeElement === dropzone
          }
        })()`)
        responsive.push({
          width,
          state,
          passed: state.historyVisible && state.panelWidth > 0 &&
            !state.bodyHorizontalOverflow && state.keyboardFocusVisible
        })
      }

      const datasetRecords = datasetsPayload?.data?.datasets || []
      const jobRecords = jobsPayload?.data?.ingestion_jobs || []
      const checks = {
        login: loginResponse.status === 200 && loginBody?.status === 'success',
        historyRequests: initialDatasetsResponse.status === 200 && initialJobsResponse.status === 200 &&
          reloadDatasetsResponse.status === 200 && reloadJobsResponse.status === 200,
        persistedRecords: datasetRecords.some((item) => item.status === 'completed') &&
          jobRecords.some((item) => item.ingestion_job_id === jobId && item.status === 'completed'),
        detailRequests: browserApi.dataset.status === 200 && browserApi.job.status === 200 &&
          browserApi.rejectedJson.status === 200,
        rejectedDownload: browserApi.rejectedCsv.status === 200 && csvLines.length === 7 &&
          csvLines[0].startsWith('row_number,'),
        initialHistoryUi: initialHistoryUi.history.toLowerCase().includes('completed'),
        reloadedHistoryUi: reloadedHistoryUi.pathname === '/admin/datasets' &&
          reloadedHistoryUi.history.toLowerCase().includes('completed'),
        responsive: responsive.every((item) => item.passed),
        noConsoleErrors: consoleErrors.length === 0
      }
      const report = {
        mode: 'history_only',
        appUrl: APP_URL,
        browserPath,
        login: { url: loginResponse.url, status: loginResponse.status, role: loginBody?.user?.role },
        history: {
          initial: { datasetsStatus: initialDatasetsResponse.status, jobsStatus: initialJobsResponse.status },
          reload: { datasetsStatus: reloadDatasetsResponse.status, jobsStatus: reloadJobsResponse.status },
          datasetRecords,
          jobRecords,
          initialUi: initialHistoryUi,
          reloadedUi: reloadedHistoryUi
        },
        detailRequests: {
          dataset: { path: browserApi.dataset.path, status: browserApi.dataset.status },
          job: { path: browserApi.job.path, status: browserApi.job.status },
          rejectedJson: { path: browserApi.rejectedJson.path, status: browserApi.rejectedJson.status }
        },
        rejectedDownload: {
          path: browserApi.rejectedCsv.path,
          status: browserApi.rejectedCsv.status,
          disposition: browserApi.rejectedCsv.disposition,
          lineCount: csvLines.length,
          header: csvLines[0],
          byteLength: new TextEncoder().encode(browserApi.rejectedCsv.text).length
        },
        responsive,
        consoleErrors,
        checks,
        passed: Object.values(checks).every(Boolean)
      }
      console.log(JSON.stringify(report, null, 2))
      if (!report.passed) process.exitCode = 1
      return
    }

    const documentNode = await session.send('DOM.getDocument', { depth: -1, pierce: true })
    const fileInput = await session.send('DOM.querySelector', {
      nodeId: documentNode.root.nodeId,
      selector: '.ingestion-dropzone input[type=file]'
    })
    if (!fileInput.nodeId) throw new Error('Dataset file input was not found.')
    await session.send('DOM.setFileInputFiles', { nodeId: fileInput.nodeId, files: [SAMPLE_PATH] })
    await waitForExpression(
      session,
      `document.body.innerText.includes(${JSON.stringify(basename(SAMPLE_PATH))})`,
      'The selected CSV filename was not shown.'
    )

    const validateStart = responses.length
    await clickButton(session, 'Validate dataset')
    const validateResponse = await waitForResponse(responses, validateStart, '/api/datasets/validate', 'POST', 60000)
    const validatePayload = parseJsonBody(await readResponseBody(session, validateResponse.requestId))
    await waitForExpression(
      session,
      "document.body.innerText.includes('Backend preview') && document.body.innerText.includes('Rejected-row preview')",
      'Validation preview did not render.',
      60000
    )
    const validationUi = await evaluate(session, `(() => ({
      quality: [...document.querySelectorAll('.ingestion-quality-card')].map((card) => card.innerText),
      previewRows: document.querySelectorAll('.ingestion-table-section table tbody tr').length,
      rejectedCards: document.querySelectorAll('.ingestion-rejections article').length,
      rejectedText: document.querySelector('.ingestion-rejections')?.innerText || '',
      aliasText: [...document.querySelectorAll('.ingestion-detail-grid')].map((item) => item.innerText).join('\\n'),
      confirmEnabled: [...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Confirm ingestion' && !button.disabled)
    }))()`)

    const downloadStart = responses.length
    await clickButton(session, 'Download rejected CSV')
    const downloadResponse = await waitForResponse(
      responses,
      downloadStart,
      `/api/ingestion-jobs/${validatePayload?.data?.ingestion_job_id}/rejected-rows.csv`,
      'GET'
    )
    let downloadedFiles = []
    for (let attempt = 0; attempt < 80; attempt += 1) {
      downloadedFiles = (await readdir(downloadDirectory)).filter((name) => !name.endsWith('.crdownload'))
      if (downloadedFiles.length) break
      await delay(125)
    }
    if (!downloadedFiles.length) throw new Error('Rejected-row CSV was not downloaded by the browser.')
    const downloadedCsv = await readFile(join(downloadDirectory, downloadedFiles[0]), 'utf8')
    const downloadSummary = {
      filename: downloadedFiles[0],
      lineCount: downloadedCsv.trimEnd().split(/\r?\n/).length,
      hasHeader: downloadedCsv.startsWith('row_number,'),
      containsReasons: downloadedCsv.includes('reasons')
    }

    await clickButton(session, 'Confirm ingestion')
    await waitForExpression(
      session,
      "document.body.innerText.includes('Confirm educational data ingestion')",
      'The ingestion confirmation dialog did not open.'
    )
    const confirmStart = responses.length
    await clickButton(session, 'Confirm ingestion', 'Confirm educational data ingestion')
    const confirmResponse = await waitForResponse(
      responses,
      confirmStart,
      `/api/ingestion-jobs/${validatePayload?.data?.ingestion_job_id}/confirm`,
      'POST',
      60000
    )
    const confirmPayload = parseJsonBody(await readResponseBody(session, confirmResponse.requestId))
    await waitForExpression(
      session,
      "document.body.innerText.includes('Ingestion completed')",
      'The committed ingestion result did not render.',
      60000
    )
    const completionUi = await evaluate(session, `(() => ({
      result: document.querySelector('.ingestion-completion')?.innerText || '',
      datasetHistory: [...document.querySelectorAll('.ingestion-history-grid > div')][0]?.innerText || '',
      jobHistory: [...document.querySelectorAll('.ingestion-history-grid > div')][1]?.innerText || ''
    }))()`)

    const reloadStart = responses.length
    await session.send('Page.reload', { ignoreCache: true })
    await waitForExpression(
      session,
      "document.body.innerText.includes('Dataset history') && document.body.innerText.toLowerCase().includes('completed')",
      'Persistent history did not return after page reload.',
      30000
    )
    const reloadDatasetsResponse = await waitForResponse(responses, reloadStart, '/api/datasets', 'GET')
    const reloadJobsResponse = await waitForResponse(responses, reloadStart, '/api/ingestion-jobs', 'GET')
    const reloadedHistory = await evaluate(session, `(() => ({
      pathname: location.pathname,
      summary: document.querySelector('.ingestion-summary')?.innerText || '',
      history: document.querySelector('.ingestion-history-grid')?.innerText || ''
    }))()`)

    const responsive = []
    for (const width of VIEWPORTS) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 1000,
        deviceScaleFactor: 1,
        mobile: width <= 768
      })
      await delay(300)
      const state = await evaluate(session, `(() => {
        const main = document.querySelector('main')
        const panel = document.querySelector('.ingestion-panel')
        const focused = document.querySelector('.ingestion-dropzone')
        focused?.focus()
        return {
          innerWidth,
          headingVisible: Boolean(document.querySelector('h1')),
          panelWidth: Math.round(panel?.getBoundingClientRect().width || 0),
          mainWidth: Math.round(main?.getBoundingClientRect().width || 0),
          bodyHorizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          keyboardFocusVisible: document.activeElement === focused
        }
      })()`)
      responsive.push({
        width,
        state,
        passed: state.headingVisible && state.panelWidth > 0 && state.mainWidth > 0 &&
          !state.bodyHorizontalOverflow && state.keyboardFocusVisible
      })
    }

    const validationData = validatePayload?.data || {}
    const completionData = confirmPayload?.data || {}
    const checks = {
      login: loginResponse.status === 200 && loginBody?.status === 'success' && loginBody?.user?.role === 'super_admin',
      initialHistory: initialDatasetsResponse.status === 200 && initialJobsResponse.status === 200,
      validationRequest: validateResponse.status === 201 && validatePayload?.success === true,
      validationCounts: validationData.total_rows === 107 && validationData.valid_rows === 101 &&
        validationData.invalid_rows === 6 && validationData.duplicate_rows === 1 &&
        validationData.existing_record_conflicts === 0,
      validationUi: validationUi.confirmEnabled && validationUi.rejectedCards === 6 &&
        validationUi.rejectedText.includes('VALUE_OUT_OF_RANGE') &&
        validationUi.rejectedText.includes('MISSING_REQUIRED_VALUE') &&
        validationUi.rejectedText.includes('DUPLICATE_STUDENT_ID'),
      rejectedDownload: downloadResponse.status === 200 && downloadSummary.lineCount === 7 &&
        downloadSummary.hasHeader && downloadSummary.containsReasons,
      confirmationRequest: confirmResponse.status === 200 && confirmPayload?.success === true,
      persistedCounts: completionData.inserted === 101 && completionData.updated === 0 &&
        completionData.skipped === 0 && completionData.rejected === 6,
      completionUi: completionUi.result.includes('Inserted 101') &&
        completionUi.result.includes('Updated 0') && completionUi.result.includes('Rejected 6'),
      persistedHistory: completionUi.datasetHistory.toLowerCase().includes('completed') &&
        completionUi.jobHistory.toLowerCase().includes('completed') &&
        reloadedHistory.history.toLowerCase().includes('completed'),
      historyReloadRequests: reloadDatasetsResponse.status === 200 && reloadJobsResponse.status === 200,
      responsive: responsive.every((item) => item.passed),
      noConsoleErrors: consoleErrors.length === 0
    }

    const report = {
      appUrl: APP_URL,
      browserPath,
      samplePath: SAMPLE_PATH,
      login: { url: loginResponse.url, status: loginResponse.status, role: loginBody?.user?.role },
      validation: {
        request: { url: validateResponse.url, status: validateResponse.status },
        data: {
          datasetId: validationData.dataset_id,
          ingestionJobId: validationData.ingestion_job_id,
          checksum: validationData.checksum,
          totalRows: validationData.total_rows,
          validRows: validationData.valid_rows,
          invalidRows: validationData.invalid_rows,
          duplicateRows: validationData.duplicate_rows,
          existingRecordConflicts: validationData.existing_record_conflicts,
          previewRows: validationData.preview_rows?.length,
          rejectedPreviewRows: validationData.rejected_row_preview?.length,
          validationStatus: validationData.validation_status
        },
        ui: validationUi
      },
      rejectedDownload: {
        request: { url: downloadResponse.url, status: downloadResponse.status },
        file: downloadSummary
      },
      confirmation: {
        request: { url: confirmResponse.url, status: confirmResponse.status },
        data: {
          inserted: completionData.inserted,
          updated: completionData.updated,
          skipped: completionData.skipped,
          rejected: completionData.rejected,
          persistedRecords: completionData.persisted_records,
          completedAt: completionData.completed_at
        },
        ui: completionUi.result
      },
      history: {
        initial: { datasetsStatus: initialDatasetsResponse.status, jobsStatus: initialJobsResponse.status },
        reload: { datasetsStatus: reloadDatasetsResponse.status, jobsStatus: reloadJobsResponse.status },
        reloaded: reloadedHistory
      },
      responsive,
      consoleErrors,
      checks,
      passed: Object.values(checks).every(Boolean)
    }
    console.log(JSON.stringify(report, null, 2))
    if (!report.passed) process.exitCode = 1
  } finally {
    session?.close()
    browser.kill()
    await Promise.race([
      new Promise((resolveExit) => browser.once('exit', resolveExit)),
      delay(3000)
    ])
    for (const directory of [profileDirectory, downloadDirectory]) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await rm(directory, { recursive: true, force: true })
          break
        } catch (error) {
          if (attempt === 4) throw error
          await delay(400)
        }
      }
    }
  }
}

main().catch((error) => {
  console.error(error.stack || error.message)
  process.exitCode = 1
})
