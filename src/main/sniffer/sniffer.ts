import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import {
  app,
  session as electronSession,
  WebContentsView,
  type BrowserWindow,
  type Rectangle,
  type Session
} from 'electron'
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
 * Siteden bağımsız akış yakalama. Hiçbir siteye özel kural içermez: sayfa ana pencerenin İÇİNDE,
 * izole bir görünümde (WebContentsView) açılır; ağ trafiğindeki .m3u8/.mpd/video dosyaları listelenir.
 * Başlıklar (Cookie, Referer…) yalnız bellekte. Görünümün yeri ve boyutu renderer'daki panelden gelir.
 */
export class Sniffer extends EventEmitter {
  private view: WebContentsView | null = null
  private bounds: Rectangle = { x: 0, y: 0, width: 0, height: 0 }
  private visible = false
  private ses: Session | null = null
  private pageUrl = ''
  private readonly byUrl = new Map<string, Captured>()
  private readonly byId = new Map<string, Captured>()
  private readonly sentHeaders = new Map<number, Record<string, string>>()
  private pageTitle = ''
  private blocker: ElectronBlocker | null = null
  private blockerReady: Promise<void> | null = null

  constructor(
    private readonly loadBlocker: () => Promise<ElectronBlocker | null>,
    /** Görünümün ekleneceği ana pencere. */
    private readonly getHost: () => BrowserWindow | null
  ) {
    super()
  }

  /** Renderer'daki panelin ekrandaki yeri; görünmüyorsa (sekme değişti, kaydırıldı) gizlenir. */
  setBounds(bounds: Rectangle, visible: boolean): void {
    this.bounds = bounds
    this.visible = visible && bounds.width > 0 && bounds.height > 0
    if (!this.view) return
    this.view.setBounds(this.bounds)
    this.view.setVisible(this.visible)
  }

  isOpen(): boolean {
    return this.view !== null
  }

  back(): void {
    const h = this.view?.webContents.navigationHistory
    if (h?.canGoBack()) h.goBack()
  }

  forward(): void {
    const h = this.view?.webContents.navigationHistory
    if (h?.canGoForward()) h.goForward()
  }

  reload(): void {
    this.view?.webContents.reload()
  }

  /** Gömülü tarayıcı çubuğu için: adres, başlık, yükleniyor mu, geri/ileri gidilebilir mi. */
  private emitNav(loading?: boolean): void {
    const wc = this.view?.webContents
    if (!wc || wc.isDestroyed()) return
    this.emit('nav', {
      url: wc.getURL() || this.pageUrl,
      title: wc.getTitle(),
      loading: loading ?? wc.isLoading(),
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward()
    })
  }

  open(pageUrl: string): void {
    this.close()
    this.pageUrl = pageUrl
    this.pageTitle = ''
    this.byUrl.clear()
    this.byId.clear()
    this.sentHeaders.clear()
    this.emit('streams', [])

    const host = this.getHost()
    if (!host || host.isDestroyed()) return
    this.ensureSession()
    const view = new WebContentsView({
      webPreferences: {
        partition: PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    this.view = view
    view.setBackgroundColor('#ffffff') // arka planı tanımsız sayfalar tarayıcıdaki gibi beyaz zeminde
    host.contentView.addChildView(view)
    view.setBounds(this.bounds)
    view.setVisible(this.visible)

    const wc = view.webContents
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    const httpOnly = (e: { preventDefault(): void }, url: string): void => {
      if (!/^https?:/i.test(url)) e.preventDefault()
    }
    wc.on('will-navigate', httpOnly)
    wc.on('will-redirect', httpOnly)
    wc.on('page-title-updated', (_e, title) => {
      this.pageTitle = title
      for (const c of this.byId.values()) if (c.pageUrl === this.pageUrl) c.pageTitle = title
      this.emitNav()
    })
    wc.on('did-start-loading', () => this.emitNav(true))
    wc.on('did-stop-loading', () => this.emitNav(false))
    // Kullanıcı sayfa içinde başka bölüme geçerse yakalanan akışların sayfa adresi (Referer) o olur.
    const navigated = (_e: unknown, url: string): void => {
      if (/^https?:/i.test(url)) this.pageUrl = url
      this.emitNav()
    }
    wc.on('did-navigate', navigated)
    wc.on('did-navigate-in-page', navigated)

    // Reklam engelleyici hazır olmadan sayfa yüklenmez.
    this.blockerReady ??= this.loadBlocker().then((b) => {
      this.blocker = b
    })
    void this.blockerReady
      .then(() => {
        if (this.view === view && !wc.isDestroyed()) return wc.loadURL(pageUrl)
        return undefined
      })
      .catch((err) => {
        console.warn('[sniffer] sayfa yüklenemedi:', err)
      })
  }

  /** Görünümü kaldırır ve oturumu temizler. Yakalanan akışlar bellekte kalır (indirme için gerekir). */
  close(): void {
    const view = this.view
    if (!view) return
    this.view = null
    const host = this.getHost()
    if (host && !host.isDestroyed()) host.contentView.removeChildView(view)
    if (!view.webContents.isDestroyed()) view.webContents.close()
    const ses = this.ses
    if (ses) {
      void ses.clearStorageData()
      void ses.clearCache()
      void ses.clearAuthCache()
    }
    this.emit('closed')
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
