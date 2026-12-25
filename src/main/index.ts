import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  clipboard,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  Tray
} from 'electron'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { CH } from '../shared/ipc'
import type { QueueStatus, Settings } from '../shared/types'
import { findNewVersion } from './appUpdate'
import { Analyzer } from './analyzer'
import { BinaryManager } from './binaries/manager'
import { pickClipboardUrl } from './clipboard'
import { notifyOutdated, registerIpc, type IpcDeps } from './ipc'
import { detectFinished } from './notify'
import { getAppPaths } from './paths'
import { runCollect, runProcess } from './process'
import { DownloadQueue } from './queue'
import { loadBlocker } from './sniffer/adblock'
import { Sniffer } from './sniffer/sniffer'
import { Store } from './store'
import { buildDownloadArgs } from './ytdlp/args'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
/** before-quit geldi mi: true iken pencere kapatma isteği tepsiye saklanmaz, uygulama gerçekten kapanır. */
let quitting = false
/** Çarpıya basıldı ama indirmeler tepside sürüyor: bitince uygulama kendiliğinden kapanır. */
let closedToTray = false

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    title: 'Vidra',
    show: false,
    // Arayüz çizilene kadar görünen zemin: styles.css'teki --ink ile aynı.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#14132a' : '#eeedf7',
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  mainWindow = win

  win.on('ready-to-show', () => win.show())
  win.on('closed', () => {
    mainWindow = null
  })

  // Renderer hiçbir zaman başka bir sayfaya gitmez ve yeni pencere açamaz.
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

function showWindow(): void {
  if (!mainWindow) return
  closedToTray = false
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload)
}

function notify(title: string, body: string, onClick?: () => void): void {
  if (!Notification.isSupported()) return
  const n = new Notification({ title, body, icon })
  if (onClick) n.on('click', onClick)
  n.show()
}

function createTray(): void {
  tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 16, height: 16 }))
  tray.setToolTip('Vidra')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Vidra’yı göster', click: showWindow },
      { type: 'separator' },
      { label: 'Çık (indirmeler duraklatılır)', click: () => app.quit() }
    ])
  )
  tray.on('click', showWindow)
  tray.on('double-click', showWindow)
}

async function start(): Promise<void> {
  electronApp.setAppUserModelId('local.vidra.app')
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const paths = getAppPaths(
    process.env['LOCALAPPDATA'] ?? join(app.getPath('home'), 'AppData', 'Local')
  )
  mkdirSync(paths.root, { recursive: true })

  const defaults: Settings = {
    outputDir: join(app.getPath('videos'), 'Vidra'),
    container: 'mkv',
    audioFormat: 'mp3',
    concurrency: 2,
    templatePreset: 'default',
    customTemplate: '',
    subtitleLangs: ['tr', 'en'],
    autoSubs: false,
    speedBoost: true,
    connections: 8,
    backgroundDownloads: true,
    // Kullanıcı isteği: kopyalanan bağlantı arayüzde görünmesin. Ayarlar'dan açılabilir.
    clipboardSuggest: false,
    theme: 'system'
  }
  const store = new Store(paths.db, defaults)
  // Arayüz temayı prefers-color-scheme ile izler; başlık çubuğu da birlikte değişir.
  nativeTheme.themeSource = store.getSettings().theme
  const binaries = new BinaryManager(paths.bin)
  // Kuyruk başlamadan: eski yt-dlp sürümü hâlâ kullanımdayken silinmesin.
  await binaries
    .removeStale()
    .catch((err) => console.warn('[binaries] eski sürümler temizlenemedi:', err))
  const analyzer = new Analyzer({ paths: binaries.paths })
  const queue = new DownloadQueue({
    store,
    run: (args) => runProcess(binaries.paths.ytdlp, args),
    buildArgs: (req, headers, opts) =>
      buildDownloadArgs(req, {
        ffmpegDir: binaries.paths.ffmpegDir,
        denoPath: binaries.paths.deno,
        archivePath: paths.archive,
        headers,
        noArchive: opts?.noArchive,
        connections: store.getSettings().connections,
        // Hızlandırıcı: ayar açıksa ve aria2c kuruluysa dosya çok bağlantıyla iner.
        aria2c:
          store.getSettings().speedBoost && existsSync(binaries.paths.aria2c)
            ? binaries.paths.aria2c
            : undefined
      }),
    // yt-dlp henüz kurulmadıysa kuyruk bekler, hatalı "başarısız" kayıtları oluşturmaz.
    concurrency: () => (existsSync(binaries.paths.ytdlp) ? store.getSettings().concurrency : 0)
  })
  queue.restore()

  // 6,5 MB'lık filtre motoru açılışı bekletmesin: sayfa görünümü ilk açıldığında yüklenir.
  const sniffer = new Sniffer(
    () => loadBlocker(join(app.getAppPath(), 'resources', 'adblock.bin')),
    () => mainWindow
  )

  const deps: IpcDeps = {
    getWindow: () => mainWindow,
    store,
    queue,
    analyzer,
    binaries,
    sniffer,
    runCollect,
    archivePath: paths.archive
  }
  registerIpc(deps)

  const win = createWindow()
  createTray()

  // Bildirim: pencere gizli ya da arka plandayken biten/başarısız olan indirmeler.
  const lastStatus = new Map<string, QueueStatus>()
  detectFinished(lastStatus, queue.list()) // açılışta geri yüklenenlerin ilk durumu
  const quitWhenDone = (): void => {
    if (closedToTray && !queue.hasActive()) app.quit()
  }
  queue.on('changed', (id: string) => {
    // Kısa bekleme: son bildirim gösterilsin, bu arada pencere açılırsa vazgeçilsin.
    if (closedToTray && !queue.hasActive()) setTimeout(quitWhenDone, 5000)
    const item = queue.get(id)
    if (!item) {
      lastStatus.delete(id)
      return
    }
    const { done, failed } = detectFinished(lastStatus, [item])
    if (mainWindow?.isVisible() && mainWindow.isFocused()) return
    const openQueue = (): void => {
      showWindow()
      send(CH.appNavigate, 'queue')
    }
    for (const it of done) {
      notify('İndirme tamamlandı', it.request.title, openQueue)
    }
    for (const it of failed) {
      notify('İndirme başarısız', it.request.title, openQueue)
    }
  })

  // Çarpı: indirme sürüyorsa ve ayar açıksa pencere tepsiye saklanır, indirmeler devam eder.
  let toldAboutTray = false
  win.on('close', (e) => {
    if (quitting || !store.getSettings().backgroundDownloads || !queue.hasActive()) return
    e.preventDefault()
    sniffer.close()
    win.hide()
    closedToTray = true
    if (!toldAboutTray) {
      toldAboutTray = true
      notify(
        'Vidra arka planda çalışıyor',
        'İndirmeler bitince kapanacak. Açmak ya da çıkmak için görev çubuğundaki tepsi simgesini kullan.',
        showWindow
      )
    }
  })
  win.on('closed', () => sniffer.close())

  // Pano önerisi: yalnız pencere odaklanınca okunur, yalnız tek başına bir http(s) bağlantısıysa iletilir.
  let lastSuggested: string | null = null
  win.on('focus', () => {
    if (!store.getSettings().clipboardSuggest) return
    void Promise.resolve(clipboard.readText()).then((text) => {
      const url = pickClipboardUrl(text, lastSuggested)
      if (!url) return
      lastSuggested = url
      send(CH.appClipboardUrl, url)
    })
  })

  win.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      notifyOutdated(deps).catch((err) =>
        console.warn('[binaries] güncelleme denetimi başarısız:', err)
      )
      // Geliştirme ortamında sürüm numarası Electron'unkidir; yalnız paketlenmiş uygulamada sorulur.
      if (!app.isPackaged) return
      findNewVersion(app.getVersion())
        .then((version) => version && send(CH.appNewVersion, version))
        .catch((err) => console.warn('[app] sürüm denetimi başarısız:', err))
    }, 1500)
  })

  // Çıkarken çalışan indirmeleri duraklat: yt-dlp/ffmpeg/aria2c alt süreçleri arkada kalmasın.
  let shuttingDown = false
  app.on('before-quit', (e) => {
    quitting = true
    if (shuttingDown) return
    e.preventDefault()
    shuttingDown = true
    // shutdown(): çalışanları duraklatır ve sıradakileri başlatmaz; sonra Store kapanır.
    void queue.shutdown().finally(() => {
      store.close()
      tray?.destroy()
      app.quit()
    })
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)

  app.whenReady().then(start)

  app.on('window-all-closed', () => {
    app.quit()
  })
}
