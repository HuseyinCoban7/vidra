import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import { Store, urlHash } from '../../src/main/store'
import type { HistoryEntry, QueueItem, Settings } from '../../src/shared/types'

const defaults: Settings = {
  outputDir: 'D:\\Videos',
  container: 'mkv',
  audioFormat: 'mp3',
  concurrency: 2,
  templatePreset: 'default',
  customTemplate: '',
  subtitleLangs: ['tr', 'en'],
  autoSubs: false
}

const item = (id: string, createdAt: number): QueueItem => ({
  id,
  request: {
    source: { kind: 'url', url: `https://x/${id}` },
    title: id,
    mode: 'av',
    videoFormatId: null,
    audioFormatId: null,
    maxHeight: null,
    container: 'mkv',
    audioFormat: 'mp3',
    subtitleLangs: [],
    autoSubs: false,
    outputDir: 'D',
    template: 't'
  },
  status: 'queued',
  progress: null,
  error: null,
  filePath: null,
  createdAt
})

const entry = (id: string, finishedAt: number, url = 'https://site.com/v'): HistoryEntry => ({
  id,
  title: id,
  site: 'site.com',
  url,
  filePath: `D:\\${id}.mkv`,
  urlHash: urlHash(url),
  finishedAt
})

let s: Store
beforeEach(() => {
  s = new Store(':memory:', defaults)
})
afterEach(() => s.close())

test('settings default and merge', () => {
  expect(s.getSettings()).toEqual(defaults)
  const next = s.setSettings({ container: 'mp4', subtitleLangs: ['de'] })
  expect(next).toEqual({ ...defaults, container: 'mp4', subtitleLangs: ['de'] })
  expect(s.getSettings().container).toBe('mp4')
})

test('concurrency is clamped to 1..5', () => {
  expect(s.setSettings({ concurrency: 9 }).concurrency).toBe(5)
  expect(s.setSettings({ concurrency: 0 }).concurrency).toBe(1)
  expect(s.getSettings().concurrency).toBe(1)
})

test('queue roundtrip in creation order, upsert keeps position', () => {
  s.upsertQueueItem(item('b', 2))
  s.upsertQueueItem(item('a', 1))
  s.upsertQueueItem({ ...item('a', 1), status: 'done' })
  expect(s.listQueue().map((i) => [i.id, i.status])).toEqual([
    ['a', 'done'],
    ['b', 'queued']
  ])
  s.deleteQueueItem('a')
  expect(s.listQueue().map((i) => i.id)).toEqual(['b'])
})

test('history is newest first and limited', () => {
  s.addHistory(entry('old', 1))
  s.addHistory(entry('new', 3))
  s.addHistory(entry('mid', 2))
  expect(s.listHistory().map((e) => e.id)).toEqual(['new', 'mid', 'old'])
  expect(s.listHistory(2).map((e) => e.id)).toEqual(['new', 'mid'])
})

test('history lookup by url hash ignores fragment and host case', () => {
  s.addHistory(entry('x', 1, 'https://Site.com/v#t=3'))
  expect(s.hasUrlHash(urlHash('https://site.com/v'))).toBe(true)
  expect(s.hasUrlHash(urlHash('https://site.com/other'))).toBe(false)
})

test('urlHash is a sha256 hex digest and tolerates non-urls', () => {
  expect(urlHash('https://site.com/v')).toMatch(/^[0-9a-f]{64}$/)
  expect(urlHash('not a url')).toMatch(/^[0-9a-f]{64}$/)
})

test('data persists across reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vidra-db-'))
  try {
    const path = join(dir, 'vidra.db')
    const a = new Store(path, defaults)
    a.setSettings({ container: 'mp4' })
    a.upsertQueueItem(item('q', 1))
    a.close()
    const b = new Store(path, defaults)
    expect(b.getSettings().container).toBe('mp4')
    expect(b.listQueue().map((i) => i.id)).toEqual(['q'])
    b.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a history table from an older version gains the thumbnail column and keeps its rows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vidra-db-'))
  try {
    const path = join(dir, 'vidra.db')
    const old = new Database(path)
    old.exec(`CREATE TABLE history (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, site TEXT NOT NULL, url TEXT NOT NULL,
      file_path TEXT NOT NULL, url_hash TEXT NOT NULL, finished_at INTEGER NOT NULL);
      INSERT INTO history VALUES ('old', 'Eski', 's', 'u', 'f', 'h', 1)`)
    old.close()
    for (let i = 0; i < 2; i++) new Store(path, defaults).close() // ikinci açılış da sorunsuz
    const b = new Store(path, defaults)
    b.addHistory({ ...entry('new', 2), thumbnail: 'https://i.x/a.jpg' })
    expect(b.listHistory().map((e) => [e.id, e.thumbnail])).toEqual([
      ['new', 'https://i.x/a.jpg'],
      ['old', undefined]
    ])
    b.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('connections are clamped to 1..16', () => {
  expect(s.setSettings({ connections: 99 }).connections).toBe(16)
  expect(s.setSettings({ connections: 0 }).connections).toBe(1)
})

test('clearHistory removes every history row and frees url hashes', () => {
  s.addHistory(entry('a', 1, 'https://site.com/a'))
  s.addHistory(entry('b', 2, 'https://site.com/b'))
  s.clearHistory()
  expect(s.listHistory()).toEqual([])
  expect(s.hasUrlHash(urlHash('https://site.com/a'))).toBe(false)
})
