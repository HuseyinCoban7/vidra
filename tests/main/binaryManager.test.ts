import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import { BinaryManager } from '../../src/main/binaries/manager'
import { ChecksumError } from '../../src/main/binaries/checksums'

const TAR = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
const FF = 'ffmpeg-master-latest-win64-gpl'
const sha = (b: Buffer): string => createHash('sha256').update(b).digest('hex')

let root: string
let dir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vidra-bin-'))
  dir = join(root, 'bin')
  mkdirSync(dir)
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function zip(files: Record<string, string>): Buffer {
  const src = mkdtempSync(join(root, 'zip-'))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(src, name)), { recursive: true })
    writeFileSync(join(src, name), text)
  }
  const out = `${src}.zip`
  execFileSync(TAR, ['-a', '-cf', out, '-C', src, '.'])
  return readFileSync(out)
}

const ytZip = (text: string): Buffer =>
  zip({ 'yt-dlp.exe': text, '_internal/python.dll': `dll ${text}` })

type Files = { version?: string; ytdlp?: Buffer; ffmpeg?: Buffer; deno?: Buffer; sums?: string }

function fakeFetch(f: Files, calls: string[] = []): typeof fetch {
  const body = (b: Buffer): Response =>
    new Response(new Uint8Array(b), { headers: { 'content-length': String(b.length) } })
  return (async (input: string | URL | Request) => {
    const url = String(input)
    calls.push(url)
    if (url.includes('api.github.com')) {
      return Response.json({
        tag_name: f.version ?? '2026.11.01',
        published_at: '2026-11-01T10:00:00Z'
      })
    }
    if (url.endsWith('/SHA2-256SUMS')) {
      return new Response(f.sums ?? `${sha(f.ytdlp!)}  yt-dlp_win.zip\n`)
    }
    if (url.endsWith('/checksums.sha256')) return new Response(`${sha(f.ffmpeg!)}  ${FF}.zip\n`)
    if (url.endsWith('.sha256sum')) return new Response(sha(f.deno!))
    if (url.endsWith('/yt-dlp_win.zip') && f.ytdlp) return body(f.ytdlp)
    if (url.endsWith(`/${FF}.zip`) && f.ffmpeg) return body(f.ffmpeg)
    if (url.endsWith('/deno-x86_64-pc-windows-msvc.zip') && f.deno) return body(f.deno)
    return new Response('not found', { status: 404 })
  }) as unknown as typeof fetch
}

const names = async (m: BinaryManager, name: string): Promise<unknown> =>
  (await m.status()).find((b) => b.name === name)

test('installs the yt-dlp folder build when the checksum matches', async () => {
  const progress: number[] = []
  const ytdlp = ytZip('v1')
  const mgr = new BinaryManager(dir, fakeFetch({ ytdlp }))
  await mgr.install('yt-dlp', (r) => progress.push(r))
  expect(mgr.paths.ytdlp).toBe(join(dir, 'yt-dlp-2026.11.01', 'yt-dlp.exe'))
  expect(readFileSync(mgr.paths.ytdlp, 'utf8')).toBe('v1')
  expect(existsSync(join(dir, 'yt-dlp-2026.11.01', '_internal', 'python.dll'))).toBe(true)
  expect(progress.at(-1)).toBe(ytdlp.length)
  expect(await names(mgr, 'yt-dlp')).toMatchObject({ installed: true, version: '2026.11.01' })
})

test('rejects and deletes on checksum mismatch', async () => {
  const sums = 'f'.repeat(64) + '  yt-dlp_win.zip\n'
  const mgr = new BinaryManager(dir, fakeFetch({ ytdlp: ytZip('v1'), sums }))
  await expect(mgr.install('yt-dlp')).rejects.toBeInstanceOf(ChecksumError)
  expect(await names(mgr, 'yt-dlp')).toMatchObject({ installed: false })
  expect(readdirSync(join(dir, '.staging'))).toHaveLength(0)
})

test('rejects when the sums file has no entry for the binary', async () => {
  const sums = 'f'.repeat(64) + '  other.zip\n'
  const mgr = new BinaryManager(dir, fakeFetch({ ytdlp: ytZip('v1'), sums }))
  await expect(mgr.install('yt-dlp')).rejects.toBeInstanceOf(ChecksumError)
})

test('rejects a version that could leave the bin folder', async () => {
  const mgr = new BinaryManager(dir, fakeFetch({ version: '../../x', ytdlp: ytZip('v1') }))
  await expect(mgr.install('yt-dlp')).rejects.toThrow('Beklenmeyen sürüm')
})

test('an update leaves the running version untouched until removeStale', async () => {
  await new BinaryManager(dir, fakeFetch({ version: '1.0', ytdlp: ytZip('v1') })).install('yt-dlp')
  const mgr = new BinaryManager(dir, fakeFetch({ version: '2.0', ytdlp: ytZip('v2') }))
  await mgr.install('yt-dlp')
  expect(readFileSync(mgr.paths.ytdlp, 'utf8')).toBe('v2')
  expect(readFileSync(join(dir, 'yt-dlp-1.0', 'yt-dlp.exe'), 'utf8')).toBe('v1')
  await mgr.removeStale()
  expect(existsSync(join(dir, 'yt-dlp-1.0'))).toBe(false)
  expect(readFileSync(mgr.paths.ytdlp, 'utf8')).toBe('v2')
})

test('an old single-file yt-dlp keeps working and is offered as an update', async () => {
  writeFileSync(join(dir, 'yt-dlp.exe'), 'old')
  writeFileSync(join(dir, 'versions.json'), JSON.stringify({ 'yt-dlp': '2026.11.01' }))
  const mgr = new BinaryManager(dir, fakeFetch({ ytdlp: ytZip('new') }))
  await mgr.removeStale()
  expect(mgr.paths.ytdlp).toBe(join(dir, 'yt-dlp.exe'))
  const s = (await mgr.checkUpdates()).find((b) => b.name === 'yt-dlp')!
  expect(s.installed).toBe(true)
  expect(s.version).not.toBe(s.latest)
  await mgr.install('yt-dlp')
  await mgr.removeStale()
  expect(existsSync(join(dir, 'yt-dlp.exe'))).toBe(false)
  expect(readFileSync(mgr.paths.ytdlp, 'utf8')).toBe('new')
})

test('two installs started together do not delete each other’s files', async () => {
  const mgr = new BinaryManager(
    dir,
    fakeFetch({ ytdlp: ytZip('v1'), deno: zip({ 'deno.exe': 'deno' }) })
  )
  await Promise.all([mgr.install('yt-dlp'), mgr.install('deno')])
  expect(readFileSync(mgr.paths.ytdlp, 'utf8')).toBe('v1')
  expect(readFileSync(join(dir, 'deno.exe'), 'utf8')).toBe('deno')
})

test('a failed install does not block the next one', async () => {
  const mgr = new BinaryManager(dir, fakeFetch({ deno: zip({ 'deno.exe': 'deno' }), sums: '' }))
  const first = mgr.install('yt-dlp')
  const second = mgr.install('deno')
  await expect(first).rejects.toThrow()
  await second
  expect(existsSync(join(dir, 'deno.exe'))).toBe(true)
})

test('a half-finished update restores every old file', async () => {
  writeFileSync(join(dir, 'ffmpeg.exe'), 'old ffmpeg')
  writeFileSync(join(dir, 'ffprobe.exe'), 'old ffprobe')
  // Pakette ffprobe yok: ikinci taşıma başarısız olur.
  const ffmpeg = zip({ [`${FF}/bin/ffmpeg.exe`]: 'new ffmpeg' })
  const mgr = new BinaryManager(dir, fakeFetch({ ffmpeg }))
  await expect(mgr.install('ffmpeg')).rejects.toThrow()
  expect(readFileSync(join(dir, 'ffmpeg.exe'), 'utf8')).toBe('old ffmpeg')
  expect(readFileSync(join(dir, 'ffprobe.exe'), 'utf8')).toBe('old ffprobe')
})

test('replaces ffmpeg and ffprobe together', async () => {
  writeFileSync(join(dir, 'ffmpeg.exe'), 'old')
  const ffmpeg = zip({ [`${FF}/bin/ffmpeg.exe`]: 'new 1', [`${FF}/bin/ffprobe.exe`]: 'new 2' })
  await new BinaryManager(dir, fakeFetch({ ffmpeg })).install('ffmpeg')
  expect(readFileSync(join(dir, 'ffmpeg.exe'), 'utf8')).toBe('new 1')
  expect(readFileSync(join(dir, 'ffprobe.exe'), 'utf8')).toBe('new 2')
})

test('a download that stops sending data is given up', async () => {
  const ok = fakeFetch({ ytdlp: ytZip('v1') })
  const stalling = (async (input: string, init?: RequestInit) => {
    if (!String(input).endsWith('.zip')) return ok(input, init)
    return new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(3)) }))
  }) as unknown as typeof fetch
  await expect(new BinaryManager(dir, stalling, 200).install('yt-dlp')).rejects.toThrow()
  expect(readdirSync(join(dir, '.staging'))).toHaveLength(0)
})

test('status works offline', async () => {
  const offline = (() => {
    throw new Error('no network')
  }) as unknown as typeof fetch
  const s = await new BinaryManager(dir, offline).status()
  expect(s.map((b) => b.name)).toEqual(['yt-dlp', 'ffmpeg', 'deno', 'aria2c'])
  expect(s.every((b) => !b.installed && b.latest === null)).toBe(true)
})

test('aria2c uses a pinned version and hash: no GitHub API call, a wrong file is rejected', async () => {
  // aria2 sürümlerinde hash dosyası/özeti yok; hash Chocolatey ve Scoop manifestleriyle karşılaştırılıp sabitlendi.
  const calls: string[] = []
  const f = (async (input: string | URL | Request) => {
    const url = String(input)
    calls.push(url)
    if (url.endsWith('.zip')) return new Response(Buffer.from('not the real zip'))
    return new Response('not found', { status: 404 })
  }) as unknown as typeof fetch
  await expect(new BinaryManager(dir, f).install('aria2c')).rejects.toBeInstanceOf(ChecksumError)
  expect(calls).toEqual([
    'https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2-1.37.0-win-64bit-build1.zip'
  ])
  expect(existsSync(join(dir, 'aria2c.exe'))).toBe(false)
})
