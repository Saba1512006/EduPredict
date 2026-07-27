import { spawn } from 'node:child_process'
import { access, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP_URL = process.env.VERIFY_APP_URL || 'http://localhost:3000'
const VIEWPORTS = [320, 768, 1024, 1440]
const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean)

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

async function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    try {
      await access(candidate)
      return candidate
    } catch {
      // Try the next installed browser.
    }
  }
  throw new Error('No supported Edge or Chrome executable was found. Set BROWSER_PATH to continue.')
}

async function waitForDebugger(port) {
  const endpoint = `http://127.0.0.1:${port}/json/version`
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(endpoint)
      if (response.ok) return
    } catch {
      // Browser process is still starting.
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
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out connecting to the browser.')), 10000)
      this.socket.addEventListener('open', () => {
        clearTimeout(timeout)
        resolve()
      }, { once: true })
      this.socket.addEventListener('error', () => {
        clearTimeout(timeout)
        reject(new Error('Browser WebSocket connection failed.'))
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

      for (const listener of this.listeners.get(message.method) || []) {
        listener(message.params)
      }
    })
  }

  send(method, params = {}) {
    const id = this.nextId
    this.nextId += 1
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method, listener) {
    const current = this.listeners.get(method) || []
    current.push(listener)
    this.listeners.set(method, current)
  }

  close() {
    this.socket.close()
  }
}

async function readResponseBody(session, requestId) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      return await session.send('Network.getResponseBody', { requestId })
    } catch {
      await delay(200)
    }
  }
  return null
}

function summarizeOverviewBody(rawBody) {
  if (!rawBody) return null
  try {
    const payload = JSON.parse(rawBody)
    return {
      status: payload.status,
      studentsAnalyzed: payload.data?.statistics?.students_analyzed?.value ?? null,
      modelAlgorithm: payload.data?.model?.algorithm ?? null,
      integrationStatus: payload.data?.integration?.status ?? null,
      hdfs: payload.data?.integration?.hdfs?.label ?? null,
      kafka: payload.data?.integration?.kafka?.label ?? null,
      spark: payload.data?.integration?.spark?.label ?? null
    }
  } catch {
    return { parseError: true, preview: rawBody.slice(0, 160) }
  }
}

async function main() {
  const browserPath = await findBrowser()
  const profileDirectory = await mkdtemp(join(tmpdir(), 'edupredict-live-check-'))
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
      `http://127.0.0.1:${debuggerPort}/json/new?${encodeURIComponent(APP_URL)}`,
      { method: 'PUT' }
    )
    if (!targetResponse.ok) throw new Error(`Unable to create browser tab: HTTP ${targetResponse.status}`)
    const target = await targetResponse.json()
    session = new CdpSession(target.webSocketDebuggerUrl)
    await session.connect()

    const overviewResponses = []
    const loginResponses = []
    const consoleProblems = []

    session.on('Network.responseReceived', ({ requestId, response }) => {
      const record = { requestId, url: response.url, status: response.status, mimeType: response.mimeType }
      if (response.url.includes('/api/public/platform-overview')) overviewResponses.push(record)
      if (response.url.includes('/api/auth/login')) loginResponses.push(record)
    })
    session.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
      consoleProblems.push({ type: 'exception', text: exceptionDetails.text })
    })
    session.on('Runtime.consoleAPICalled', ({ type, args }) => {
      if (type === 'error' || type === 'warning') {
        consoleProblems.push({
          type,
          text: args.map((argument) => argument.value || argument.description || '').join(' ')
        })
      }
    })
    session.on('Log.entryAdded', ({ entry }) => {
      if (entry.level === 'error' || entry.level === 'warning') {
        consoleProblems.push({ type: entry.level, text: entry.text, source: entry.source })
      }
    })

    await Promise.all([
      session.send('Page.enable'),
      session.send('Runtime.enable'),
      session.send('Network.enable'),
      session.send('Log.enable'),
      session.send('Network.setCacheDisabled', { cacheDisabled: true })
    ])

    const responsive = []
    for (const width of VIEWPORTS) {
      const responseStart = overviewResponses.length
      const consoleStart = consoleProblems.length
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width <= 768
      })
      await session.send('Page.navigate', { url: `${APP_URL}/?live-check=${width}-${Date.now()}` })
      await delay(2500)

      const { result } = await session.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => {
          const visible = (element) => {
            if (!element) return false
            const style = getComputedStyle(element)
            const box = element.getBoundingClientRect()
            return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0
          }
          const bodyText = document.body.innerText
          return {
            innerWidth,
            navigationVisible: visible(document.querySelector('.landing-navigation')),
            hamburgerVisible: visible(document.querySelector('.landing-menu-button')),
            snapshotErrorVisible: bodyText.includes('Live snapshot unavailable'),
            hdfsText: document.querySelector('.landing-service-state')?.innerText || null,
            studentsCardVisible: bodyText.includes('Complete student records'),
            horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
          }
        })()`
      })

      const viewportResponses = overviewResponses.slice(responseStart)
      const overviewResponse = viewportResponses.at(-1)
      const body = overviewResponse
        ? await readResponseBody(session, overviewResponse.requestId)
        : null
      const expectedDesktop = width > 860
      const checks = {
        apiStatus200: overviewResponse?.status === 200,
        snapshotLoaded: !result.value.snapshotErrorVisible && result.value.studentsCardVisible,
        correctHeaderMode: expectedDesktop
          ? result.value.navigationVisible && !result.value.hamburgerVisible
          : !result.value.navigationVisible && result.value.hamburgerVisible,
        noHorizontalOverflow: !result.value.horizontalOverflow,
        noNewConsoleProblems: consoleProblems.length === consoleStart
      }

      responsive.push({
        width,
        browser: result.value,
        network: overviewResponse
          ? {
              url: overviewResponse.url,
              status: overviewResponse.status,
              body: summarizeOverviewBody(body?.body)
            }
          : null,
        checks,
        passed: Object.values(checks).every(Boolean)
      })
    }

    let login = { skipped: true, reason: 'Set VERIFY_EMAIL and VERIFY_PASSWORD to run the browser login check.' }
    if (process.env.VERIFY_EMAIL && process.env.VERIFY_PASSWORD) {
      const responseStart = loginResponses.length
      const consoleStart = consoleProblems.length
      await session.send('Page.navigate', { url: `${APP_URL}/login?live-check=${Date.now()}` })
      await delay(1200)
      const credentials = JSON.stringify({
        email: process.env.VERIFY_EMAIL,
        password: process.env.VERIFY_PASSWORD
      })
      await session.send('Runtime.evaluate', {
        awaitPromise: true,
        expression: `(async () => {
          const credentials = ${credentials}
          const setInputValue = (selector, value) => {
            const input = document.querySelector(selector)
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
            setter.call(input, value)
            input.dispatchEvent(new Event('input', { bubbles: true }))
            input.dispatchEvent(new Event('change', { bubbles: true }))
          }
          setInputValue('input[type="email"]', credentials.email)
          setInputValue('input[type="password"]', credentials.password)
          document.querySelector('form').requestSubmit()
        })()`
      })
      await delay(3000)

      const response = loginResponses.slice(responseStart).at(-1)
      const body = response ? await readResponseBody(session, response.requestId) : null
      let bodySummary = null
      try {
        const payload = JSON.parse(body?.body || '{}')
        bodySummary = {
          status: payload.status,
          role: payload.user?.role ?? null,
          hasToken: Boolean(payload.token)
        }
      } catch {
        bodySummary = { parseError: true }
      }
      const { result } = await session.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `({ url: location.href, pathname: location.pathname })`
      })
      login = {
        request: response ? { url: response.url, status: response.status, body: bodySummary } : null,
        destination: result.value,
        noNewConsoleProblems: consoleProblems.length === consoleStart,
        passed: response?.status === 200 && bodySummary?.status === 'success' &&
          bodySummary?.hasToken && result.value.pathname === '/admin'
      }
    }

    const report = {
      appUrl: APP_URL,
      browserPath,
      responsive,
      login,
      consoleProblems,
      passed: responsive.every((result) => result.passed) && (login.skipped || login.passed) &&
        consoleProblems.length === 0
    }
    console.log(JSON.stringify(report, null, 2))
    if (!report.passed) process.exitCode = 1
  } finally {
    session?.close()
    browser.kill()
    await Promise.race([
      new Promise((resolve) => browser.once('exit', resolve)),
      delay(3000)
    ])
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await rm(profileDirectory, { recursive: true, force: true })
        break
      } catch (error) {
        if (attempt === 4) throw error
        await delay(400)
      }
    }
  }
}

main().catch((error) => {
  console.error(error.stack || error.message)
  process.exitCode = 1
})
