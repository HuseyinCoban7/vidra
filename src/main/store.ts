import { createHash } from 'node:crypto'
import Database from 'better-sqlite3'
import type { HistoryEntry, QueueItem, Settings } from '../shared/types'

/** Aynı sayfanın tekrar indirilmesini önlemek için: host küçük harf, #fragment atılmış URL'nin sha256'sı. */
export function urlHash(u: string): string {
  let normalized = u.trim()
  try {
    const parsed = new URL(normalized)
    parsed.hash = ''
    normalized = parsed.toString()
  } catch {
    // URL değilse olduğu gibi hash'lenir
  }
  return createHash('sha256').update(normalized).digest('hex')
}

type HistoryRow = {
  id: string
  title: string
  site: string
  url: string
  file_path: string
  url_hash: string
  finished_at: number
  thumbnail: string | null
}

export class Store {
  readonly db: Database.Database

  constructor(
    dbPath: string,
    private readonly defaults: Settings
  ) {
    this.db = new Database(dbPath)
    this.db.pragma('journal_mode = WAL')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS queue (
        id TEXT PRIMARY KEY, payload TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS history (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, site TEXT NOT NULL, url TEXT NOT NULL,
        file_path TEXT NOT NULL, url_hash TEXT NOT NULL, finished_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS history_url_hash ON history (url_hash);
    `)
    // 1.1.0 ve öncesinin veritabanında küçük resim sütunu yoktur.
    const columns = this.db.pragma('table_info(history)') as { name: string }[]
    if (!columns.some((c) => c.name === 'thumbnail')) {
      this.db.exec('ALTER TABLE history ADD COLUMN thumbnail TEXT')
    }
  }

  getSettings(): Settings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as {
      key: string
      value: string
    }[]
    const stored: Record<string, unknown> = {}
    for (const r of rows) stored[r.key] = JSON.parse(r.value)
    return { ...this.defaults, ...stored }
  }

  setSettings(patch: Partial<Settings>): Settings {
    const next = { ...patch }
    if (next.concurrency !== undefined) {
      next.concurrency = Math.min(5, Math.max(1, Math.round(next.concurrency)))
    }
    if (next.connections !== undefined) {
      next.connections = Math.min(16, Math.max(1, Math.round(next.connections)))
    }
    const upsert = this.db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(next)) {
        if (value !== undefined) upsert.run(key, JSON.stringify(value))
      }
    })()
    return this.getSettings()
  }

  /** `fn` içindeki bütün yazımlar tek işlemde yapılır (çok öğe eklerken belirgin hızlanır). */
  batch(fn: () => void): void {
    this.db.transaction(fn)()
  }

  upsertQueueItem(item: QueueItem): void {
    this.db
      .prepare(
        'INSERT INTO queue (id, payload, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload'
      )
      .run(item.id, JSON.stringify(item), item.createdAt)
  }

  listQueue(): QueueItem[] {
    const rows = this.db
      .prepare('SELECT payload FROM queue ORDER BY created_at ASC, rowid ASC')
      .all() as { payload: string }[]
    return rows.map((r) => JSON.parse(r.payload) as QueueItem)
  }

  deleteQueueItem(id: string): void {
    this.db.prepare('DELETE FROM queue WHERE id = ?').run(id)
  }

  addHistory(e: HistoryEntry): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO history (id, title, site, url, file_path, url_hash, finished_at, thumbnail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(e.id, e.title, e.site, e.url, e.filePath, e.urlHash, e.finishedAt, e.thumbnail ?? null)
  }

  listHistory(limit = 5000): HistoryEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM history ORDER BY finished_at DESC LIMIT ?')
      .all(limit) as HistoryRow[]
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      site: r.site,
      url: r.url,
      filePath: r.file_path,
      urlHash: r.url_hash,
      finishedAt: r.finished_at,
      ...(r.thumbnail ? { thumbnail: r.thumbnail } : {})
    }))
  }

  deleteHistory(id: string): void {
    this.db.prepare('DELETE FROM history WHERE id = ?').run(id)
  }

  hasHistoryFile(filePath: string): boolean {
    return (
      this.db.prepare('SELECT 1 FROM history WHERE file_path = ? LIMIT 1').get(filePath) !==
      undefined
    )
  }

  /** Tüm geçmişi siler; sniffer'ın "zaten indirilmiş" kontrolü de böylece sıfırlanır. */
  clearHistory(): void {
    this.db.prepare('DELETE FROM history').run()
  }

  hasUrlHash(hash: string): boolean {
    return (
      this.db.prepare('SELECT 1 FROM history WHERE url_hash = ? LIMIT 1').get(hash) !== undefined
    )
  }

  close(): void {
    this.db.close()
  }
}
