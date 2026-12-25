import { access } from 'node:fs/promises'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import {
  dialog,
  ipcMain,
  nativeTheme,
  shell,
  type BrowserWindow,
  type IpcMainInvokeEvent
} from 'electron'
import { CH } from '../shared/ipc'
import type { BinaryName, BinaryStatus, DownloadRequest, QueueDelta } from '../shared/types'
import { RELEASE_PAGE } from './appUpdate'
import type { Analyzer } from './analyzer'
import { ChecksumError, type BinaryManager } from './binaries/manager'
import type { runCollect } from './process'
import type { DownloadQueue } from './queue'
import type { Sniffer } from './sniffer/sniffer'
import type { Store } from './store'
import { assertHttpUrl, assertId, sanitizeRequest, sanitizeSettingsPatch } from './validate'
import { literalTemplate, pickFreeName, resolveTemplate } from './ytdlp/args'

export type IpcDeps = {
  getWindow: () => BrowserWindow | null
  store: Store
  queue: DownloadQueue
  analyzer: Analyzer
  binaries: BinaryManager
  sniffer: Sniffer
  runCollect: typeof runCollect
  /** yt-dlp indirme arşivi (archive.txt): "geçmişi temizle" isteğe bağlı olarak bunu da sıfırlar. */
  archivePath: string
}

const BINARY_NAMES: readonly BinaryName[] = ['yt-dlp', 'ffmpeg', 'deno', 'aria2c']
const MAX_BATCH = 5000 // büyük kanal/listede "tümünü seç" tek istekte kuyruğa girebilsin
/** Yalnız bu türler "Aç" ile çalıştırılır: indirilen dosya program olarak açılamaz. */
const MEDIA_EXT = /^\.(mkv|mp4|webm|mov|avi|flv|ts|m4v|3gp|mp3|m4a|aac|opus|ogg|flac|wav)$/i
const EXT_TAIL = '.%(ext)s'

/**
 * Sniffer'dan gelen indirme adı: kullanıcının başlığı; klasörde ya da kuyrukta aynı ad varsa "(2)", "(3)"…
 * (yt-dlp aynı adlı dosyayı "zaten indirilmiş" sayıp eski yolu başarıyla bildirirdi).
 */
function freeLiteralTemplate(title: string, outputDir: string, pendingStems: string[]): string {
  mkdirSync(outputDir, { recursive: true })
  const stem = literalTemplate(title).slice(0, -EXT_TAIL.length).replace(/%%/g, '%')
  const taken = [...readdirSync(outputDir), ...pendingStems.map((s) => `${s}.pending`)]
  const free = pickFreeName(stem, taken)
  pendingStems.push(free)
  return free.replace(/%/g, '%%') + EXT_TAIL
}

const SAMPLE_INFO = {
  id: 'abc123',
  title: 'Bölüm Adı',
  ext: 'mkv',
  url: 'https://example.com/video.mkv',
  webpage_url: 'https://example.com/watch',
  extractor: 'generic',
  extractor_key: 'Generic',
  playlist: 'Dizi Adı',
  playlist_title: 'Dizi Adı',
  playlist_index: 3,
  series: 'Dizi Adı',
  season_number: 1,
  episode_number: 3,
  episode: 'Bölüm',
  formats: [{ format_id: '0', url: 'https://example.com/video.mkv', ext: 'mkv' }]
}

/** Son değeri ms aralıkla ileten sıkıştırıcı (kuyruk ve indirme ilerlemesi için). */
function throttle<T>(ms: number, fn: (v: T) => void): (v: T) => void {
  let timer: NodeJS.Timeout | null = null
  let latest: T
  return (v) => {
    latest = v
    if (timer) return
    timer = setTimeout(() => {
      timer = null
      fn(latest)
    }, ms)
  }
}

function binaryName(v: unknown): BinaryName {
  if (typeof v === 'string' && (BINARY_NAMES as readonly string[]).includes(v)) {
    return v as BinaryName
  }
  throw new Error('Geçersiz bileşen')
}

export function registerIpc(d: IpcDeps): void {
  const send = (channel: string, payload: unknown): void => {
    const win = d.getWindow()
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
  }

  /** Yalnız ana penceredeki arayüzün isteği kabul edilir (gömülü sayfa ya da alt çerçeve değil). */
  const handle = (
    channel: string,
    fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
  ): void => {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      const main = d.getWindow()?.webContents
      if (!main || event.sender !== main || event.senderFrame !== main.mainFrame) {
        throw new Error('İzin verilmeyen istek')
      }
      return fn(event, ...args)
    })
  }

  // Değişen öğeler toplanır ve 250 ms'de bir, yalnız onlar gönderilir.
  const dirty = new Set<string>()
  const flushQueue = throttle<void>(250, () => {
    const delta: QueueDelta = { items: [], removed: [] }
    for (const id of dirty) {
      const item = d.queue.get(id)
      if (item) delta.items.push(item)
      else delta.removed.push(id)
    }
    dirty.clear()
    send(CH.queueChanged, delta)
  })
  d.queue.on('changed', (id: string) => {
    dirty.add(id)
    flushQueue()
  })
  d.sniffer.on('streams', (streams) => send(CH.snifferStreams, streams))
  d.sniffer.on('nav', (nav) => send(CH.snifferNav, nav))

  // --- binaries
  handle(CH.binariesStatus, () => d.binaries.status())
  handle(CH.binariesCheckUpdates, () => d.binaries.checkUpdates())
  handle(CH.binariesInstall, async (_e, raw) => {
    const name = binaryName(raw)
    const progress = throttle(100, (p: { received: number; total: number | null }) =>
      send(CH.binariesInstallProgress, { name, ...p })
    )
    try {
      await d.binaries.install(name, (received, total) => progress({ received, total }))
    } catch (err) {
      // Renderer'a yalnız "checksum" işareti gider: arayüz kendi Türkçe mesajını gösterir.
      throw new Error(err instanceof ChecksumError ? 'checksum' : String(err), { cause: err })
    }
  })

  // --- analyze
  let analysis: AbortController | null = null
  handle(CH.analyze, (_e, url) => {
    analysis = new AbortController()
    return d.analyzer.analyze(assertHttpUrl(url), undefined, analysis.signal)
  })
  handle(CH.analyzeCancel, () => analysis?.abort())

  // --- uygulama sürümü
  handle(CH.appOpenReleasePage, () => shell.openExternal(RELEASE_PAGE))

  // --- sniffer
  handle(CH.snifferOpen, (_e, url) => d.sniffer.open(assertHttpUrl(url)))
  handle(CH.snifferClose, () => d.sniffer.close())
  handle(CH.snifferBack, () => d.sniffer.back())
  handle(CH.snifferForward, () => d.sniffer.forward())
  handle(CH.snifferReload, () => d.sniffer.reload())
  handle(CH.snifferSetBounds, (_e, rect, visible) => {
    const n = (v: unknown): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0
    const r = (rect ?? {}) as Record<string, unknown>
    d.sniffer.setBounds(
      { x: n(r.x), y: n(r.y), width: n(r.width), height: n(r.height) },
      visible === true
    )
  })
  handle(CH.snifferAnalyzeStream, async (_e, id) => {
    const stream = d.sniffer.get(assertId(id))
    if (!stream) return { kind: 'error', code: 'unknown', message: 'Akış bulunamadı' }
    const result = await d.analyzer.analyze(stream.url, stream.headers)
    // Akışın kendi adı genelde "master"/"index"tir; sayfa başlığı varsa onu öner.
    return result.kind === 'video' && stream.pageTitle
      ? { ...result, title: stream.pageTitle }
      : result
  })
  handle(CH.snifferUseForItem, (_e, itemId, streamId) => {
    const stream = d.sniffer.get(assertId(streamId))
    if (!stream) throw new Error('Akış bulunamadı')
    d.queue.replaceSource(
      assertId(itemId),
      { kind: 'sniffed', streamId: assertId(streamId), url: stream.url, pageUrl: stream.pageUrl },
      stream.headers
    )
  })

  // --- queue
  handle(CH.queueList, () => d.queue.list())
  handle(CH.queueAdd, (_e, raw) => {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_BATCH) {
      throw new Error('Geçersiz istek')
    }
    const settings = d.store.getSettings()
    // Kuyruktaki sabit (literal) adlar: yeni sniffer adı bunlarla çakışmasın.
    const pendingStems = d.queue
      .list()
      .map((i) => i.request.template)
      .filter((t) => t.endsWith(EXT_TAIL) && !t.slice(0, -EXT_TAIL.length).includes('%('))
      .map((t) => t.slice(0, -EXT_TAIL.length).replace(/%%/g, '%'))
    // Önce hepsini doğrula; biri geçersizse hiçbiri kuyruğa girmez.
    const prepared = raw.map((r) => {
      const req: DownloadRequest = sanitizeRequest(r)
      let headers: Record<string, string> | undefined
      if (req.source.kind === 'sniffed') {
        // Adres ve başlıklar renderer'dan değil, sniffer'ın kendi kaydından alınır.
        const stream = d.sniffer.get(req.source.streamId)
        if (!stream) throw new Error('Akış bulunamadı, sayfayı yeniden açın')
        req.source = {
          kind: 'sniffed',
          streamId: req.source.streamId,
          url: stream.url,
          pageUrl: stream.pageUrl
        }
        headers = stream.headers
      }
      req.outputDir = settings.outputDir
      req.template =
        req.source.kind === 'sniffed'
          ? freeLiteralTemplate(req.title, req.outputDir, pendingStems)
          : resolveTemplate(
              settings,
              req.source.playlistIndex !== undefined || req.source.playlist !== undefined
            )
      return { req, headers }
    })
    for (const dir of new Set(prepared.map((p) => p.req.outputDir))) {
      mkdirSync(dir, { recursive: true })
    }
    d.queue.addMany(prepared)
  })
  handle(CH.queuePause, (_e, id) => d.queue.pause(assertId(id)))
  handle(CH.queueResume, (_e, id) => d.queue.resume(assertId(id)))
  handle(CH.queueRetry, (_e, id) => d.queue.retry(assertId(id)))
  handle(CH.queueRemove, (_e, id) => d.queue.remove(assertId(id)))
  handle(CH.queuePauseAll, () => d.queue.pauseAll())
  handle(CH.queueResumeAll, () => d.queue.resumeAll())
  handle(CH.queueClearFinished, () => d.queue.clearFinished())
  handle(CH.queueRecapture, (_e, id) => {
    const item = d.queue.get(assertId(id))
    if (item?.request.source.kind === 'sniffed') d.sniffer.open(item.request.source.pageUrl)
  })

  // --- history
  handle(CH.historyList, () =>
    Promise.all(
      d.store.listHistory().map(async (h) => ({
        ...h,
        missing: await access(h.filePath).then(
          () => false,
          () => true
        )
      }))
    )
  )
  handle(CH.historyRemove, (_e, id) => d.store.deleteHistory(assertId(id)))
  handle(CH.historyClear, (_e, alsoArchive) => {
    d.store.clearHistory()
    // İsteğe bağlı: yt-dlp arşivi de silinirse aynı videolar yeniden indirilebilir.
    if (alsoArchive === true) rmSync(d.archivePath, { force: true })
  })
  /** Yalnız uygulamanın kendi kayıtlarındaki dosyalar gösterilebilir/açılabilir. */
  const isKnownFile = (p: unknown): p is string =>
    typeof p === 'string' &&
    (d.store.hasHistoryFile(p) || d.queue.list().some((i) => i.filePath === p))
  handle(CH.historyShowInFolder, (_e, filePath) => {
    if (isKnownFile(filePath)) shell.showItemInFolder(filePath)
  })
  handle(CH.historyOpenFile, async (_e, filePath) => {
    if (!isKnownFile(filePath) || !MEDIA_EXT.test(extname(filePath))) return false
    return (await shell.openPath(filePath)) === '' // '' = açıldı
  })

  // --- settings
  handle(CH.settingsGet, () => d.store.getSettings())
  handle(CH.settingsSet, (_e, patch) => {
    const next = d.store.setSettings(sanitizeSettingsPatch(patch))
    nativeTheme.themeSource = next.theme
    d.queue.kick() // eşzamanlı indirme sayısı artırıldıysa yeni indirmeler hemen başlasın
    return next
  })
  handle(CH.settingsChooseDir, async () => {
    const options = { properties: ['openDirectory', 'createDirectory'] } as const
    const win = d.getWindow()
    const result = win
      ? await dialog.showOpenDialog(win, { ...options, properties: [...options.properties] })
      : await dialog.showOpenDialog({ ...options, properties: [...options.properties] })
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  })
  handle(CH.settingsPreviewTemplate, async (_e, template) => {
    if (typeof template !== 'string' || template === '' || template.length > 500) return ''
    if (template.startsWith('-') || template.includes('\0')) return ''
    const dir = mkdtempSync(join(tmpdir(), 'vidra-tpl-'))
    try {
      const file = join(dir, 'info.json')
      writeFileSync(file, JSON.stringify(SAMPLE_INFO))
      const r = await d.runCollect(d.binaries.paths.ytdlp, [
        '--ignore-config',
        '--load-info-json',
        file,
        '--windows-filenames',
        '--trim-filenames',
        '180',
        '-o',
        template,
        '--print',
        '%(filename)j' // JSON: yt-dlp.exe stdout'u UTF-8 değil (bkz. args.ts)
      ])
      if (r.code !== 0) return ''
      try {
        const name: unknown = JSON.parse(r.stdout.trim().split(/\r?\n/)[0] ?? '')
        return typeof name === 'string' ? name : ''
      } catch {
        return ''
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
}

/**
 * Kurulu yt-dlp/deno için daha yeni sürüm varsa renderer'a haber verir.
 * ffmpeg bilerek hariç: yt-dlp'nin FFmpeg-Builds sürümü her gün yeniden yayımlanır, her gün uyarı çıkardı.
 */
export async function notifyOutdated(d: IpcDeps): Promise<void> {
  const statuses = await d.binaries.checkUpdates()
  const outdated: BinaryStatus[] = statuses.filter(
    (s) =>
      s.name !== 'ffmpeg' &&
      s.installed &&
      s.version !== null &&
      s.latest !== null &&
      s.version !== s.latest
  )
  if (outdated.length === 0) return
  const win = d.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(CH.binariesUpdatesAvailable, outdated)
}
