import { afterEach, beforeEach, vi } from 'vitest'
import { DownloadQueue } from '../../src/main/queue'
import type { RunHandle } from '../../src/main/process'
import { Store, urlHash } from '../../src/main/store'
import type { DownloadRequest, HistoryEntry, QueueItem, Settings } from '../../src/shared/types'

const defaults: Settings = {
  outputDir: 'D',
  container: 'mkv',
  audioFormat: 'mp3',
  concurrency: 2,
  templatePreset: 'default',
  customTemplate: '',
  subtitleLangs: [],
  autoSubs: false
}

type FakeRun = RunHandle & {
  args: string[]
  emit(line: string): void
  emitErr(line: string): void
  exit(code: number | null): void
  kill: ReturnType<typeof vi.fn>
}

let runs: FakeRun[]
let builtWith: Array<Record<string, string> | undefined>
let builtOpts: Array<{ noArchive?: boolean } | undefined>
let store: Store
let concurrency: number
let n: number

function fakeRun(args: string[]): FakeRun {
  let finish!: (v: { code: number | null; stderr: string }) => void
  const done = new Promise<{ code: number | null; stderr: string }>((r) => (finish = r))
  const listeners: Array<(l: string, s: 'stdout' | 'stderr') => void> = []
  let stderr = ''
  const h: FakeRun = {
    args,
    pid: 100 + runs.length,
    onLine: (cb) => {
      listeners.push(cb)
    },
    done,
    kill: vi.fn(async () => {}),
    emit: (l) => listeners.forEach((cb) => cb(l, 'stdout')),
    emitErr: (l) => {
      stderr += l + '\n'
      listeners.forEach((cb) => cb(l, 'stderr'))
    },
    exit: (code) => finish({ code, stderr })
  }
  runs.push(h)
  return h
}

const make = (extra: Partial<ConstructorParameters<typeof DownloadQueue>[0]> = {}): DownloadQueue =>
  new DownloadQueue({
    store,
    run: fakeRun,
    buildArgs: (_req, headers, opts) => {
      builtWith.push(headers)
      builtOpts.push(opts)
      return ['--fake']
    },
    concurrency: () => concurrency,
    now: () => ++n,
    newId: () => `id${n}`,
    ...extra
  })

const req = (i: number): DownloadRequest => ({
  source: { kind: 'url', url: `https://x/${i}` },
  title: `v${i}`,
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
})
const sniffedReq = (pageUrl: string): DownloadRequest => ({
  ...req(0),
  source: { kind: 'sniffed', streamId: 's1', url: 'https://cdn/m.m3u8', pageUrl }
})
const flush = (): Promise<void> => new Promise((r) => setImmediate(r))

beforeEach(() => {
  runs = []
  builtWith = []
  builtOpts = []
  n = 0
  concurrency = 2
  store = new Store(':memory:', defaults)
})
afterEach(() => store.close())

test('never exceeds concurrency', async () => {
  const q = make()
  for (let i = 0; i < 5; i++) q.add(req(i))
  expect(runs).toHaveLength(2)
  runs[0].emit('VIDRA_FILE "D:\\\\a.mkv"')
  runs[0].exit(0)
  await flush()
  expect(runs).toHaveLength(3)
  expect(q.list().filter((i) => i.status === 'running')).toHaveLength(2)
})

test('success records history', async () => {
  const q = make()
  const it = q.add(req(1))
  runs[0].emit('VIDRA_FILE "D:\\\\a.mkv"')
  runs[0].exit(0)
  await flush()
  expect(q.list().find((i) => i.id === it.id)).toMatchObject({
    status: 'done',
    filePath: 'D:\\a.mkv'
  })
  expect(store.listHistory()).toHaveLength(1)
  expect(store.listHistory()[0]).toMatchObject({ title: 'v1', site: 'x', filePath: 'D:\\a.mkv' })
})

test('exit 0 without file is skipped', async () => {
  const q = make()
  q.add(req(1))
  runs[0].exit(0)
  await flush()
  expect(q.list()[0].status).toBe('skipped')
})

test('failure is classified', async () => {
  const q = make()
  q.add(req(1))
  runs[0].emitErr('ERROR: Unsupported URL: x')
  runs[0].exit(1)
  await flush()
  expect(q.list()[0]).toMatchObject({ status: 'failed', error: { code: 'unsupported' } })
})

test('progress lines update the item', () => {
  const q = make()
  q.add(req(1))
  runs[0].emit('VIDRA_PROGRESS {"status":"downloading","downloaded_bytes":50,"total_bytes":200}')
  expect(q.list()[0].progress?.percent).toBe(25)
})

test('pause then resume', async () => {
  const q = make()
  const it = q.add(req(1))
  const p = q.pause(it.id)
  runs[0].exit(1)
  await p
  expect(runs[0].kill).toHaveBeenCalled()
  expect(q.list()[0].status).toBe('paused')
  q.resume(it.id)
  expect(runs).toHaveLength(2)
  expect(q.list()[0].status).toBe('running')
})

test('a paused item keeps its percent, also after a restart, but not its speed', async () => {
  const q = make()
  const it = q.add(req(1))
  runs[0].emit('VIDRA_PROGRESS {"status":"downloading","downloaded_bytes":50,"total_bytes":200}')
  const before = q.get(it.id)?.progress?.percent
  runs[0].kill.mockImplementation(async () => runs[0].exit(null))
  await q.pause(it.id)
  await flush()
  expect(before).toBeGreaterThan(0)
  expect(q.get(it.id)?.progress).toMatchObject({ percent: before, speed: null, eta: null })
  const reopened = make()
  reopened.restore()
  expect(reopened.get(it.id)?.progress?.percent).toBe(before)
})

test('the thumbnail follows the item into history', async () => {
  const q = make()
  q.add({ ...req(1), thumbnail: 'https://i.x/a.jpg' })
  runs[0].emit('VIDRA_FILE "D:\\\\a.mkv"')
  runs[0].exit(0)
  await flush()
  expect(store.listHistory()[0].thumbnail).toBe('https://i.x/a.jpg')
})

test('remove kills a running item and forgets it', async () => {
  const q = make()
  const it = q.add(req(1))
  const p = q.remove(it.id)
  runs[0].exit(1)
  await p
  expect(runs[0].kill).toHaveBeenCalled()
  expect(q.list()).toHaveLength(0)
  expect(store.listQueue()).toHaveLength(0)
})

test('shutdown pauses running items and never starts queued ones', async () => {
  const q = make()
  for (let i = 0; i < 4; i++) q.add(req(i))
  expect(runs).toHaveLength(2)
  const p = q.shutdown()
  runs[0].exit(1)
  runs[1].exit(1)
  await p
  expect(runs).toHaveLength(2) // yeni yt-dlp başlamadı: uygulama kapandıktan sonra arkada kalırdı
  expect(runs[0].kill).toHaveBeenCalled()
  expect(runs[1].kill).toHaveBeenCalled()
  const expected = ['paused', 'paused', 'queued', 'queued']
  expect(q.list().map((i) => i.status)).toEqual(expected)
  expect(store.listQueue().map((i) => i.status)).toEqual(expected)
})

test('exit code 101 (match filter rejected) fails the item with a clear message', async () => {
  const q = make()
  q.add(req(1))
  runs[0].exit(101)
  await flush()
  expect(q.list()[0]).toMatchObject({ status: 'failed', error: { code: 'live' } })
  expect(q.list()[0].error?.message).toMatch(/canlı|liste/i)
})

test('retry of a skipped item forces a download without the archive', async () => {
  const q = make()
  const it = q.add(req(1))
  runs[0].exit(0)
  await flush()
  expect(q.list()[0].status).toBe('skipped')
  q.retry(it.id)
  expect(builtOpts.at(-1)).toEqual({ noArchive: true })
  expect(builtOpts[0]?.noArchive).toBeFalsy()
})

test('retry requeues a failed item', async () => {
  const q = make()
  const it = q.add(req(1))
  runs[0].exit(1)
  await flush()
  expect(q.list()[0].status).toBe('failed')
  q.retry(it.id)
  expect(runs).toHaveLength(2)
  expect(q.list()[0]).toMatchObject({ status: 'running', error: null })
})

test('queue state is persisted without progress', () => {
  const q = make()
  q.add(req(1))
  runs[0].emit('VIDRA_PROGRESS {"status":"downloading","downloaded_bytes":1,"total_bytes":2}')
  expect(store.listQueue()[0]).toMatchObject({ status: 'running', progress: null })
})

const stored = (id: string, request: DownloadRequest, createdAt: number): QueueItem => ({
  id,
  request,
  status: 'running',
  progress: null,
  error: null,
  filePath: null,
  createdAt
})

test('restore marks sniffed items for recapture', () => {
  store.upsertQueueItem(stored('s', sniffedReq('https://p/ep'), 1))
  store.upsertQueueItem(stored('u', req(2), 2))
  concurrency = 0
  const q = make()
  q.restore()
  expect(q.list().map((i) => i.status)).toEqual(['needs-recapture', 'paused'])
})

test('replaceSource requeues a recapture item with fresh headers', () => {
  store.upsertQueueItem(stored('s', sniffedReq('https://p/ep'), 1))
  concurrency = 0
  const q = make()
  q.restore()
  concurrency = 2
  q.replaceSource(
    's',
    { kind: 'sniffed', streamId: 's2', url: 'https://cdn/new.m3u8', pageUrl: 'https://p/ep' },
    { Referer: 'https://p/ep' }
  )
  expect(runs).toHaveLength(1)
  expect(builtWith[0]).toEqual({ Referer: 'https://p/ep' })
  expect(q.list()[0].request.source).toMatchObject({ streamId: 's2' })
})

test('sniffed page already downloaded is skipped', () => {
  const done: HistoryEntry = {
    id: 'h',
    title: 't',
    site: 'p',
    url: 'https://p/ep1',
    filePath: 'D:\\a.mkv',
    urlHash: urlHash('https://p/ep1'),
    finishedAt: 1
  }
  store.addHistory(done)
  const q = make()
  const it = q.add(sniffedReq('https://p/ep1'), { Referer: 'https://p' })
  expect(it.status).toBe('skipped')
  expect(runs).toHaveLength(0)
})

test('network failures are retried automatically up to 3 times with growing delays', async () => {
  const timers: Array<{ fn: () => void; ms: number }> = []
  const q = make({ schedule: (fn, ms) => void timers.push({ fn, ms }) })
  q.add(req(1))
  for (let attempt = 1; attempt <= 3; attempt++) {
    runs.at(-1)!.emitErr('ERROR: Unable to download webpage: getaddrinfo failed')
    runs.at(-1)!.exit(1)
    await flush()
    expect(q.list()[0]).toMatchObject({ status: 'queued', error: { code: 'network' } })
    expect(runs).toHaveLength(attempt) // zamanlayıcı dolmadan yeniden başlamaz
    timers.at(-1)!.fn()
    expect(runs).toHaveLength(attempt + 1)
  }
  expect(timers.map((t) => t.ms)).toEqual([5000, 15000, 45000])
  runs.at(-1)!.emitErr('ERROR: Unable to download webpage: getaddrinfo failed')
  runs.at(-1)!.exit(1)
  await flush()
  expect(q.list()[0].status).toBe('failed')
})

test('non-network failures are not retried automatically', async () => {
  const timers: Array<{ fn: () => void; ms: number }> = []
  const q = make({ schedule: (fn, ms) => void timers.push({ fn, ms }) })
  q.add(req(1))
  runs[0].emitErr('ERROR: [generic] Unsupported URL: x')
  runs[0].exit(1)
  await flush()
  expect(q.list()[0].status).toBe('failed')
  expect(timers).toHaveLength(0)
})

test('kick starts more downloads after concurrency is raised', () => {
  concurrency = 1
  const q = make()
  q.add(req(1))
  q.add(req(2))
  expect(runs).toHaveLength(1)
  concurrency = 2
  q.kick()
  expect(runs).toHaveLength(2)
})

test('hasActive reports running or queued work', () => {
  concurrency = 0
  const q = make()
  expect(q.hasActive()).toBe(false)
  q.add(req(1))
  expect(q.hasActive()).toBe(true)
})

test('adding a large playlist is one quick step and announces only the changed ids', () => {
  const q = make({ now: undefined, newId: undefined })
  const seen: string[] = []
  q.on('changed', (id: string) => seen.push(id))
  const t0 = performance.now()
  const added = q.addMany(Array.from({ length: 5000 }, (_, i) => ({ req: req(i) })))
  expect(performance.now() - t0).toBeLessThan(2000)
  expect(store.listQueue()).toHaveLength(5000)
  expect(new Set(seen).size).toBe(5000)
  seen.length = 0
  runs[0].emit('VIDRA_PROGRESS {"status":"downloading","downloaded_bytes":1,"total_bytes":2}')
  expect(seen).toEqual([added[0].id])
})

test('pause all stops everything without starting the next one; resume all continues', async () => {
  const q = make()
  for (let i = 0; i < 4; i++) q.add(req(i))
  const p = q.pauseAll()
  await flush()
  runs[0].exit(1)
  runs[1].exit(1)
  await p
  expect(runs).toHaveLength(2)
  expect(q.list().every((i) => i.status === 'paused')).toBe(true)
  q.resumeAll()
  expect(runs).toHaveLength(4)
})

test('clear finished keeps unfinished items and history', async () => {
  const q = make()
  q.add(req(1))
  q.add(req(2))
  runs[0].emit('VIDRA_FILE "D:\\\\a.mkv"')
  runs[0].exit(0)
  await flush()
  q.clearFinished()
  expect(q.list().map((i) => i.request.title)).toEqual(['v2'])
  expect(store.listQueue()).toHaveLength(1)
  expect(store.listHistory()).toHaveLength(1)
})

test('removing an unfinished item deletes its partial files, a finished or shared one does not', async () => {
  const cleaned: string[] = []
  const q = make({ cleanup: async (p) => void cleaned.push(p) })
  const [a, b, c] = [q.add(req(1)), q.add(req(2)), q.add(req(3))]
  runs[0].emit('VIDRA_DEST "D:\\\\a.mp4"')
  runs[1].emit('VIDRA_DEST "D:\\\\a.webm"')
  let p = q.remove(a.id)
  runs[0].exit(1)
  await p
  expect(cleaned).toEqual([]) // b aynı ada iniyor
  p = q.remove(b.id)
  runs[1].exit(1)
  await p
  expect(cleaned).toEqual(['D:\\a.webm'])
  runs[2].emit('VIDRA_DEST "D:\\\\c.mp4"')
  runs[2].emit('VIDRA_FILE "D:\\\\c.mkv"')
  runs[2].exit(0)
  await flush()
  await q.remove(c.id)
  expect(cleaned).toHaveLength(1)
})
