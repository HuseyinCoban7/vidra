import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import type { DownloadRequest, QueueItem, Source } from '../shared/types'
import type { RunHandle } from './process'
import type { Store } from './store'
import { urlHash } from './store'
import { removePartials, stemOf } from './partials'
import { classifyError, parseOutputLine } from './ytdlp/output'

type Headers = Record<string, string>

type Deps = {
  store: Store
  run: (args: string[]) => RunHandle
  buildArgs: (req: DownloadRequest, headers?: Headers, opts?: { noArchive?: boolean }) => string[]
  concurrency: () => number
  /** Kaldırılan yarım indirmenin dosyalarını siler (testte değiştirilir). */
  cleanup?: (destPath: string, formatIds: string[]) => Promise<void>
  now?: () => number
  newId?: () => string
  /** Gecikmeli iş (testte elle tetiklenir). Varsayılan setTimeout. */
  schedule?: (fn: () => void, ms: number) => void
}

/** Ağ hatasında otomatik yeniden deneme gecikmeleri (deneme başına). */
const RETRY_DELAYS_MS = [5000, 15000, 45000]

type Running = { handle: RunHandle; intent: 'pause' | 'remove' | null; file: string | null }

const KILL_WAIT_MS = 5000

/** Sniffer başlıkları yalnız bellekte tutulur; diske (Store) hiç yazılmaz. */
export class DownloadQueue extends EventEmitter {
  private readonly items = new Map<string, QueueItem>()
  private readonly headers = new Map<string, Headers>()
  private readonly running = new Map<string, Running>()
  /** Atlanmış (arşivde bulunan) öğeyi bilerek yeniden indirmek için: bir sonraki başlatmada arşiv kullanılmaz. */
  private readonly force = new Set<string>()
  /** Ağ hatasından sonra yeniden deneme bekleyenler: zamanlayıcı dolana kadar başlatılmaz. */
  private readonly waiting = new Set<string>()
  private readonly attempts = new Map<string, number>()
  private closing = false

  constructor(private readonly deps: Deps) {
    super()
  }

  list(): QueueItem[] {
    return [...this.items.values()].map((i) => ({ ...i }))
  }

  get(id: string): QueueItem | undefined {
    const item = this.items.get(id)
    return item && { ...item }
  }

  /** Çalışan ya da sırada bekleyen indirme var mı (kapatınca tepsiye küçültme kararı için). */
  hasActive(): boolean {
    return [...this.items.values()].some((i) => i.status === 'running' || i.status === 'queued')
  }

  /** Eşzamanlı indirme sayısı artırıldığında yeni indirmeleri hemen başlatır. */
  kick(): void {
    this.tick()
  }

  restore(): void {
    for (const stored of this.deps.store.listQueue()) {
      const item: QueueItem = { ...stored }
      if (item.status === 'running') item.status = 'paused'
      const needsHeaders =
        item.request.source.kind === 'sniffed' &&
        !this.headers.has(item.id) &&
        (item.status === 'queued' || item.status === 'paused')
      if (needsHeaders) item.status = 'needs-recapture'
      this.items.set(item.id, item)
      if (item.status !== stored.status) this.persist(item)
      this.changed(item.id)
    }
    this.tick()
  }

  add(req: DownloadRequest, headers?: Headers): QueueItem {
    return this.addMany([{ req, headers }])[0]
  }

  /** Hepsi tek veritabanı işleminde yazılır, indirmeler en sonda başlatılır. */
  addMany(reqs: { req: DownloadRequest; headers?: Headers }[]): QueueItem[] {
    const added = reqs.map(({ req, headers }) => this.create(req, headers))
    this.deps.store.batch(() => added.forEach((item) => this.persist(item)))
    for (const item of added) this.changed(item.id)
    this.tick()
    return added
  }

  private create(req: DownloadRequest, headers?: Headers): QueueItem {
    const id = (this.deps.newId ?? randomUUID)()
    const item: QueueItem = {
      id,
      request: req,
      status: 'queued',
      progress: null,
      error: null,
      filePath: null,
      createdAt: (this.deps.now ?? Date.now)()
    }
    if (headers) this.headers.set(id, headers)
    if (req.source.kind === 'sniffed' && this.deps.store.hasUrlHash(urlHash(req.source.pageUrl))) {
      item.status = 'skipped'
    }
    this.items.set(id, item)
    return item
  }

  async pause(id: string): Promise<void> {
    const item = this.items.get(id)
    if (!item) return
    const run = this.running.get(id)
    if (run) {
      run.intent = 'pause'
      await this.stop(run)
    } else if (item.status === 'queued') {
      item.status = 'paused'
      this.save(item)
    }
  }

  resume(id: string): void {
    const item = this.items.get(id)
    if (item?.status === 'paused') this.requeue(item)
  }

  retry(id: string): void {
    const item = this.items.get(id)
    if (!item || this.running.has(id) || item.status === 'needs-recapture') return
    if (item.status === 'skipped') this.force.add(id)
    this.requeue(item)
  }

  /** Çıkışta: çalışanları duraklatır ve sıradakileri BAŞLATMAZ (aksi halde uygulama kapandıktan sonra arkada indirir). */
  async shutdown(): Promise<void> {
    this.closing = true
    await Promise.all([...this.running.keys()].map((id) => this.pause(id)))
  }

  async pauseAll(): Promise<void> {
    // Önce sıradakiler: çalışanlar durunca yerlerine yenisi başlamasın.
    const items = [...this.items.values()]
    for (const i of items) if (i.status === 'queued') await this.pause(i.id)
    await Promise.all([...this.running.keys()].map((id) => this.pause(id)))
  }

  resumeAll(): void {
    for (const i of [...this.items.values()]) if (i.status === 'paused') this.resume(i.id)
  }

  /** Tamamlanan ve zaten indirilmiş öğeleri listeden kaldırır; dosyalar kalır. */
  clearFinished(): void {
    const ids = [...this.items.values()]
      .filter((i) => i.status === 'done' || i.status === 'skipped')
      .map((i) => i.id)
    this.deps.store.batch(() => ids.forEach((id) => this.deps.store.deleteQueueItem(id)))
    for (const id of ids) this.forget(id)
  }

  async remove(id: string): Promise<void> {
    const run = this.running.get(id)
    if (run) {
      run.intent = 'remove'
      await this.stop(run)
    }
    const item = this.items.get(id)
    this.deps.store.deleteQueueItem(id)
    this.forget(id)
    this.tick()
    if (item) await this.cleanPartials(item)
  }

  private forget(id: string): void {
    this.items.delete(id)
    this.headers.delete(id)
    this.waiting.delete(id)
    this.attempts.delete(id)
    this.force.delete(id)
    this.changed(id)
  }

  /** Bitmemiş öğenin yarım dosyalarını siler; aynı adla inen başka bir öğe varsa dokunmaz. */
  private async cleanPartials(item: QueueItem): Promise<void> {
    if (!item.destPath || item.status === 'done') return
    const stem = stemOf(item.destPath)
    const shared = [...this.items.values()].some(
      (o) => o.id !== item.id && o.status !== 'done' && o.destPath && stemOf(o.destPath) === stem
    )
    if (shared) return
    const ids = [item.request.videoFormatId, item.request.audioFormatId].filter((v) => v !== null)
    await (this.deps.cleanup ?? removePartials)(item.destPath, ids)
  }

  replaceSource(id: string, source: Source, headers: Headers): void {
    const item = this.items.get(id)
    if (!item) return
    item.request = { ...item.request, source }
    this.headers.set(id, headers)
    this.requeue(item)
  }

  private requeue(item: QueueItem): void {
    // Elle yeniden kuyruğa alma otomatik deneme sayacını sıfırlar.
    this.waiting.delete(item.id)
    this.attempts.delete(item.id)
    item.status = 'queued'
    item.error = null
    item.progress = null
    this.save(item)
    this.tick()
  }

  private async stop(run: Running): Promise<void> {
    await run.handle.kill()
    let timer: NodeJS.Timeout | undefined
    await Promise.race([run.handle.done, new Promise((r) => (timer = setTimeout(r, KILL_WAIT_MS)))])
    clearTimeout(timer)
  }

  private tick(): void {
    if (this.closing) return
    while (this.running.size < this.deps.concurrency()) {
      const next = [...this.items.values()].find(
        (i) => i.status === 'queued' && !this.waiting.has(i.id)
      )
      if (!next) return
      this.start(next)
    }
  }

  private start(item: QueueItem): void {
    const opts = this.force.delete(item.id) ? { noArchive: true } : undefined
    const handle = this.deps.run(this.deps.buildArgs(item.request, this.headers.get(item.id), opts))
    const run: Running = { handle, intent: null, file: null }
    this.running.set(item.id, run)
    item.status = 'running'
    item.error = null
    item.progress = null
    this.save(item)

    handle.onLine((line, stream) => {
      if (stream !== 'stdout') return
      const ev = parseOutputLine(line)
      if (ev?.type === 'progress') {
        item.progress = ev.progress
        this.changed(item.id)
      } else if (ev?.type === 'file') {
        run.file = ev.path
      } else if (ev?.type === 'dest') {
        item.destPath = ev.path
        this.persist(item)
      }
    })
    void handle.done.then(({ code, stderr }) => this.finish(item, run, code, stderr))
  }

  private finish(item: QueueItem, run: Running, code: number | null, stderr: string): void {
    this.running.delete(item.id)
    if (run.intent === 'remove') {
      this.tick()
      return
    }
    const last = item.progress
    item.progress = null
    if (run.intent === 'pause') {
      item.status = 'paused'
      // Kaldığı yüzde görünsün; hız ve kalan süre artık geçersiz.
      if (last) item.progress = { ...last, speed: null, eta: null }
    } else if (code === 0 && run.file) {
      item.status = 'done'
      item.filePath = run.file
      this.recordHistory(item, run.file)
    } else if (code === 0) {
      item.status = 'skipped' // yt-dlp arşivde buldu, indirecek bir şey yok
    } else if (code === 101) {
      // --break-match-filters reddetti: canlı yayın ya da liste sırası değişmiş (beklenen video değil).
      item.status = 'failed'
      item.error = {
        code: 'live',
        message:
          'Canlı yayın ya da liste değişmiş: beklenen video bu sırada değil. Listeyi yeniden analiz edin.'
      }
    } else {
      const error = classifyError(stderr)
      const tried = this.attempts.get(item.id) ?? 0
      if (error.code === 'network' && tried < RETRY_DELAYS_MS.length && !this.closing) {
        // Ağ koptu: kısa bir beklemeden sonra kendiliğinden yeniden dene (yarım dosyadan sürer).
        const delay = RETRY_DELAYS_MS[tried]
        this.attempts.set(item.id, tried + 1)
        this.waiting.add(item.id)
        item.status = 'queued'
        item.error = {
          code: 'network',
          message: `Bağlantı koptu; ${delay / 1000} sn sonra yeniden denenecek (${tried + 1}/${RETRY_DELAYS_MS.length})`
        }
        const schedule = this.deps.schedule ?? ((fn, ms) => void setTimeout(fn, ms))
        schedule(() => {
          if (this.waiting.delete(item.id)) this.tick()
        }, delay)
      } else {
        item.status = 'failed'
        item.error = error
        this.attempts.delete(item.id)
      }
    }
    if (item.status === 'done') this.attempts.delete(item.id)
    this.save(item)
    this.tick()
  }

  private recordHistory(item: QueueItem, filePath: string): void {
    const src = item.request.source
    const url = src.kind === 'sniffed' ? src.pageUrl : src.url
    let site = ''
    try {
      site = new URL(url).host
    } catch {
      // geçersiz URL'de site boş kalır
    }
    this.deps.store.addHistory({
      id: item.id,
      title: item.request.title,
      site,
      url,
      filePath,
      urlHash: urlHash(url),
      finishedAt: (this.deps.now ?? Date.now)(),
      ...(item.request.thumbnail ? { thumbnail: item.request.thumbnail } : {})
    })
  }

  private persist(item: QueueItem): void {
    try {
      this.deps.store.upsertQueueItem(item.status === 'paused' ? item : { ...item, progress: null })
    } catch (err) {
      // Çıkışta Store kapandıktan sonra gelen geç yazımlar yutulur.
      if (!this.closing) throw err
    }
  }

  private save(item: QueueItem): void {
    this.persist(item)
    this.changed(item.id)
  }

  /** Yalnız kimlik yayılır; dinleyen, güncel öğeyi `get` ile okur (silindiyse undefined). */
  private changed(id: string): void {
    this.emit('changed', id)
  }
}
