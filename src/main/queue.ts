import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import type { DownloadRequest, QueueItem, Source } from '../shared/types'
import type { RunHandle } from './process'
import type { Store } from './store'
import { urlHash } from './store'
import { classifyError, parseOutputLine } from './ytdlp/output'

type Headers = Record<string, string>

type Deps = {
  store: Store
  run: (args: string[]) => RunHandle
  buildArgs: (req: DownloadRequest, headers?: Headers, opts?: { noArchive?: boolean }) => string[]
  concurrency: () => number
  now?: () => number
  newId?: () => string
}

type Running = { handle: RunHandle; intent: 'pause' | 'remove' | null; file: string | null }

const KILL_WAIT_MS = 5000

/** Sniffer başlıkları yalnız bellekte tutulur; diske (Store) hiç yazılmaz. */
export class DownloadQueue extends EventEmitter {
  private readonly items = new Map<string, QueueItem>()
  private readonly headers = new Map<string, Headers>()
  private readonly running = new Map<string, Running>()
  /** Atlanmış (arşivde bulunan) öğeyi bilerek yeniden indirmek için: bir sonraki başlatmada arşiv kullanılmaz. */
  private readonly force = new Set<string>()
  private closing = false

  constructor(private readonly deps: Deps) {
    super()
  }

  list(): QueueItem[] {
    return [...this.items.values()].map((i) => ({ ...i }))
  }

  restore(): void {
    for (const stored of this.deps.store.listQueue()) {
      const item: QueueItem = { ...stored, progress: null }
      if (item.status === 'running') item.status = 'paused'
      const needsHeaders =
        item.request.source.kind === 'sniffed' &&
        !this.headers.has(item.id) &&
        (item.status === 'queued' || item.status === 'paused')
      if (needsHeaders) item.status = 'needs-recapture'
      this.items.set(item.id, item)
      if (item.status !== stored.status) this.persist(item)
    }
    this.changed()
    this.tick()
  }

  add(req: DownloadRequest, headers?: Headers): QueueItem {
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
    this.persist(item)
    this.changed()
    this.tick()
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

  async remove(id: string): Promise<void> {
    const run = this.running.get(id)
    if (run) {
      run.intent = 'remove'
      await this.stop(run)
    }
    this.items.delete(id)
    this.headers.delete(id)
    this.deps.store.deleteQueueItem(id)
    this.changed()
    this.tick()
  }

  replaceSource(id: string, source: Source, headers: Headers): void {
    const item = this.items.get(id)
    if (!item) return
    item.request = { ...item.request, source }
    this.headers.set(id, headers)
    this.requeue(item)
  }

  private requeue(item: QueueItem): void {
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
      const next = [...this.items.values()].find((i) => i.status === 'queued')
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
        this.changed()
      } else if (ev?.type === 'file') {
        run.file = ev.path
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
    item.progress = null
    if (run.intent === 'pause') {
      item.status = 'paused'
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
      item.status = 'failed'
      item.error = classifyError(stderr)
    }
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
      finishedAt: (this.deps.now ?? Date.now)()
    })
  }

  private persist(item: QueueItem): void {
    try {
      this.deps.store.upsertQueueItem({ ...item, progress: null })
    } catch (err) {
      // Çıkışta Store kapandıktan sonra gelen geç yazımlar yutulur.
      if (!this.closing) throw err
    }
  }

  private save(item: QueueItem): void {
    this.persist(item)
    this.changed()
  }

  private changed(): void {
    this.emit('changed', this.list())
  }
}
