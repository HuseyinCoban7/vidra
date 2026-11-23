import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type { Settings } from '../shared/types'
import { Analyzer } from './analyzer'
import { BinaryManager } from './binaries/manager'
import { notifyOutdated, registerIpc, type IpcDeps } from './ipc'
import { getAppPaths } from './paths'
import { runCollect, runProcess } from './process'
import { DownloadQueue } from './queue'
import { loadBlocker } from './sniffer/adblock'
import { Sniffer } from './sniffer/sniffer'
import { Store } from './store'
import { buildDownloadArgs } from './ytdlp/args'

let mainWindow: BrowserWindow | null = null

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    title: 'Vidra',
    show: false,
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
    connections: 8
  }
  const store = new Store(paths.db, defaults)
  const binaries = new BinaryManager(paths.bin)
  const analyzer = new Analyzer({ ytdlp: binaries.paths.ytdlp, denoPath: binaries.paths.deno })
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

  const blocker = await loadBlocker(join(app.getAppPath(), 'resources', 'adblock.bin'))
  const sniffer = new Sniffer(blocker)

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
  win.on('closed', () => sniffer.close())
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      notifyOutdated(deps).catch((err) =>
        console.warn('[binaries] güncelleme denetimi başarısız:', err)
      )
    }, 1500)
  })

  // Çıkarken çalışan indirmeleri duraklat: yt-dlp/ffmpeg alt süreçleri arkada kalmasın.
  let quitting = false
  app.on('before-quit', (e) => {
    if (quitting) return
    e.preventDefault()
    quitting = true
    // shutdown(): çalışanları duraklatır ve sıradakileri başlatmaz; sonra Store kapanır.
    void queue.shutdown().finally(() => {
      store.close()
      app.quit()
    })
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(start)

  app.on('window-all-closed', () => {
    app.quit()
  })
}
