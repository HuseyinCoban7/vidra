import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import { app, BrowserWindow, session as electronSession, type Session } from 'electron'
import { fromElectronDetails, type ElectronBlocker } from '@ghostery/adblocker-electron'
import type { SniffedStream } from '../../shared/types'
import { classifyStream, contentLengthFrom } from './classify'

type Captured = {
  stream: SniffedStream
  headers: Record<string, string>
  pageUrl: string
  /** Sayfanın başlığı: akışın kendi adı ("master", "index") yerine dosya adına temel olur. */
  pageTitle: string
}

const MAX_STREAMS = 200 // düşman bir sayfa listeyi ve renderer'a giden bildirimi şişirmesin

const PARTITION = 'sniffer' // "persist:" öneki yok → bellekte, diske yazılmaz
const KEPT_HEADERS = ['referer', 'origin', 'user-agent', 'cookie']
const MAX_PENDING_REQUESTS = 5000

function headerValue(headers: Record<string, string | string[]>, name: string): string | null {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name) return Array.isArray(value) ? (value[0] ?? null) : value
  }
  return null
}

/**
 * Siteden bağımsız akış yakalama. Hiçbir siteye özel kural içermez: izole pencerede sayfa açılır,
 * ağ trafiğindeki .m3u8/.mpd/video dosyaları listelenir. Başlıklar (Cookie, Referer…) yalnız bellekte.
 */
export class Sniffer extends EventEmitter {
  private win: BrowserWindow | null = null
  private ses: Session | null = null
  private pageUrl = ''
  private readonly byUrl = new Map<string, Captured>()
  private readonly byId = new Map<string, Captured>()
  private readonly sentHeaders = new Map<number, Record<string, string>>()
  private pageTitle = ''

  constructor(private readonly blocker: ElectronBlocker | null) {
    super()
  }

  open(pageUrl: string): void {
    this.close()
    this.pageUrl = pageUrl
    this.pageTitle = ''
    this.byUrl.clear()
    this.byId.clear()
    this.sentHeaders.clear()
    this.emit('streams', [])

    const ses = this.ensureSession()
    const win = new BrowserWindow({
      width: 1100,
      height: 760,
      title: 'Vidra — Sayfada video ara',
      autoHideMenuBar: true,
      webPreferences: {
        partition: PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    this.win = win

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    const httpOnly = (e: { preventDefault(): void }, url: string): void => {
      if (!/^https?:/i.test(url)) e.preventDefault()
    }
    win.webContents.on('will-navigate', httpOnly)
    win.webContents.on('will-redirect', httpOnly)
    win.webContents.on('page-title-updated', (_e, title) => {
      this.pageTitle = title
      for (const c of this.byId.values()) if (c.pageUrl === pageUrl) c.pageTitle = title
    })
    win.on('closed', () => {
      // Eski pencerenin gecikmiş 'closed' olayı, aradan açılan yeni pencereyi (ve ortak oturumu) bozmasın.
      if (this.win !== win) return
      this.win = null
      void ses.clearStorageData()
      void ses.clearCache()
      void ses.clearAuthCache()
      this.emit('closed')
    })

    void win.loadURL(pageUrl).catch((err) => {
      console.warn('[sniffer] sayfa yüklenemedi:', err)
    })
  }

  close(): void {
    if (this.win && !this.win.isDestroyed()) this.win.close()
  }

  list(): SniffedStream[] {
    return [...this.byId.values()].map((c) => c.stream)
  }

  get(
    streamId: string
  ):
    | { url: string; headers: Record<string, string>; pageUrl: string; pageTitle: string }
    | undefined {
    const c = this.byId.get(streamId)
    if (!c) return undefined
    return {
      url: c.stream.url,
      headers: { ...c.headers },
      pageUrl: c.pageUrl,
      pageTitle: c.pageTitle
    }
  }

  private ensureSession(): Session {
    if (this.ses) return this.ses
    const ses = electronSession.fromPartition(PARTITION)
    this.ses = ses
    ses.setUserAgent(app.userAgentFallback.replace(/\s(Electron|vidra)\/\S+/gi, ''))

    // Sayfanın hiçbir izni ve hiçbir dosya indirmesi yok.
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
    ses.setPermissionCheckHandler(() => false)
    ses.setDevicePermissionHandler(() => false)
    ses.on('will-download', (e) => e.preventDefault())

    const filter = { urls: ['*://*/*'] }
    ses.webRequest.onBeforeRequest(filter, (details, callback) => {
      if (this.blocker && details.resourceType !== 'mainFrame') {
        const verdict = this.blocker.match(fromElectronDetails(details))
        if (verdict.match) {
          if (verdict.redirect !== undefined) callback({ redirectURL: verdict.redirect.dataUrl })
          else callback({ cancel: true })
          return
        }
      }
      callback({})
    })
    ses.webRequest.onSendHeaders(filter, (details) => {
      if (this.sentHeaders.size > MAX_PENDING_REQUESTS) this.sentHeaders.clear()
      this.sentHeaders.set(details.id, details.requestHeaders)
    })
    ses.webRequest.onErrorOccurred(filter, (details) => {
      this.sentHeaders.delete(details.id)
    })
    ses.webRequest.onResponseStarted(filter, (details) => {
      const sent = this.sentHeaders.get(details.id) ?? {}
      this.sentHeaders.delete(details.id)
      if (details.statusCode >= 400) return
      const responseHeaders = details.responseHeaders ?? {}
      const kind = classifyStream(
        details.url,
        headerValue(responseHeaders, 'content-type'),
        contentLengthFrom(responseHeaders)
      )
      if (!kind || this.byUrl.has(details.url) || this.byId.size >= MAX_STREAMS) return

      const headers: Record<string, string> = {}
      for (const name of KEPT_HEADERS) {
        const value = headerValue(sent, name)
        if (value)
          headers[name === 'user-agent' ? 'User-Agent' : name[0].toUpperCase() + name.slice(1)] =
            value
      }
      if (!headers.Referer) headers.Referer = this.pageUrl

      const captured: Captured = {
        stream: {
          id: randomUUID(),
          url: details.url,
          kind,
          sizeBytes: contentLengthFrom(responseHeaders)
        },
        headers,
        pageUrl: this.pageUrl,
        pageTitle: this.pageTitle
      }
      this.byUrl.set(details.url, captured)
      this.byId.set(captured.stream.id, captured)
      this.emit('streams', this.list())
    })
    return ses
  }
}
