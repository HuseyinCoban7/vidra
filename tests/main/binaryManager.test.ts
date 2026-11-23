import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import { BinaryManager } from '../../src/main/binaries/manager'
import { ChecksumError } from '../../src/main/binaries/checksums'

const ABC_HASH = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

function fakeFetch(sumsText: string): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input)
    if (url.includes('api.github.com')) return Response.json({ tag_name: '2026.11.01' })
    if (url.endsWith('/SHA2-256SUMS')) return new Response(sumsText)
    if (url.endsWith('/yt-dlp.exe')) {
      return new Response(Buffer.from('abc'), { headers: { 'content-length': '3' } })
    }
    return new Response('not found', { status: 404 })
  }) as unknown as typeof fetch
}

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vidra-bin-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

test('installs yt-dlp when checksum matches', async () => {
  const progress: number[] = []
  await new BinaryManager(dir, fakeFetch(`${ABC_HASH}  yt-dlp.exe\n`)).install('yt-dlp', (r) =>
    progress.push(r)
  )
  expect(readFileSync(join(dir, 'yt-dlp.exe'), 'utf8')).toBe('abc')
  const versions = JSON.parse(readFileSync(join(dir, 'versions.json'), 'utf8'))
  expect(versions['yt-dlp']).toBe('2026.11.01')
  expect(progress.at(-1)).toBe(3)
})

test('rejects and deletes on checksum mismatch', async () => {
  const mgr = new BinaryManager(dir, fakeFetch('f'.repeat(64) + '  yt-dlp.exe\n'))
  await expect(mgr.install('yt-dlp')).rejects.toBeInstanceOf(ChecksumError)
  expect(existsSync(join(dir, 'yt-dlp.exe'))).toBe(false)
  expect(readdirSync(join(dir, '.staging'))).toHaveLength(0)
})

test('rejects when the sums file has no entry for the binary', async () => {
  const mgr = new BinaryManager(dir, fakeFetch(`${ABC_HASH}  other.exe\n`))
  await expect(mgr.install('yt-dlp')).rejects.toBeInstanceOf(ChecksumError)
  expect(existsSync(join(dir, 'yt-dlp.exe'))).toBe(false)
})

test('replaces an existing binary and keeps a backup', async () => {
  const mgr = new BinaryManager(dir, fakeFetch(`${ABC_HASH}  yt-dlp.exe\n`))
  await mgr.install('yt-dlp')
  const second = new BinaryManager(dir, fakeFetch(`${ABC_HASH}  yt-dlp.exe\n`))
  await second.install('yt-dlp')
  expect(existsSync(join(dir, '.backup', 'yt-dlp.exe'))).toBe(true)
  expect(readFileSync(join(dir, 'yt-dlp.exe'), 'utf8')).toBe('abc')
})

test('status works offline', async () => {
  const offline = (() => {
    throw new Error('no network')
  }) as unknown as typeof fetch
  const s = await new BinaryManager(dir, offline).status()
  expect(s.map((b) => b.name)).toEqual(['yt-dlp', 'ffmpeg', 'deno', 'aria2c'])
  expect(s.every((b) => !b.installed && b.latest === null)).toBe(true)
})

test('status reports installed version after install', async () => {
  const mgr = new BinaryManager(dir, fakeFetch(`${ABC_HASH}  yt-dlp.exe\n`))
  await mgr.install('yt-dlp')
  const ytdlp = (await mgr.status()).find((b) => b.name === 'yt-dlp')
  expect(ytdlp).toMatchObject({ installed: true, version: '2026.11.01' })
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
