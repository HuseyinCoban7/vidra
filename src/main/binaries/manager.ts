import { execFile } from 'node:child_process'
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import type { BinaryName, BinaryStatus } from '../../shared/types'
import { ChecksumError, extractSha256, parseSumsFile, sha256File } from './checksums'

export { ChecksumError }

const NAMES: BinaryName[] = ['yt-dlp', 'ffmpeg', 'deno', 'aria2c']

type Source = {
  apiUrl: string
  version: (json: Record<string, unknown>) => string
  asset: (version: string) => { url: string; file: string }
  /** Hash dosyasının adresi ve beklenen hash'i ondan çıkaran işlev. */
  sums: (
    version: string,
    file: string
  ) => { url: string; pick: (text: string) => string | null | undefined }
  /** İndirilen/çıkarılan dosyadan (staging'e göreli) bin klasörüne taşınacak dosyalar. */
  targets: (file: string) => { from: string; to: string }[]
  /** Paket zip ise tar ile açılır. */
  zip: boolean
  /** Sabit sürüm + hash: yayımcı hash dosyası sunmuyorsa (aria2). API çağrısı yapılmaz. */
  pinned?: { version: string; sha256: string }
}

const FFMPEG_ZIP = 'ffmpeg-master-latest-win64-gpl.zip'
const DENO_ZIP = 'deno-x86_64-pc-windows-msvc.zip'
const ARIA2_DIR = 'aria2-1.37.0-win-64bit-build1'

const SOURCES: Record<BinaryName, Source> = {
  'yt-dlp': {
    apiUrl: 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest',
    version: (j) => String(j.tag_name),
    asset: (v) => ({
      url: `https://github.com/yt-dlp/yt-dlp/releases/download/${v}/yt-dlp.exe`,
      file: 'yt-dlp.exe'
    }),
    sums: (v, file) => ({
      url: `https://github.com/yt-dlp/yt-dlp/releases/download/${v}/SHA2-256SUMS`,
      pick: (t) => parseSumsFile(t).get(file)
    }),
    targets: () => [{ from: 'yt-dlp.exe', to: 'yt-dlp.exe' }],
    zip: false
  },
  ffmpeg: {
    apiUrl: 'https://api.github.com/repos/yt-dlp/FFmpeg-Builds/releases/tags/latest',
    version: (j) => String(j.published_at),
    asset: () => ({
      url: `https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/${FFMPEG_ZIP}`,
      file: FFMPEG_ZIP
    }),
    sums: (_v, file) => ({
      url: 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/checksums.sha256',
      pick: (t) => parseSumsFile(t).get(file)
    }),
    targets: () => [
      { from: 'ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe', to: 'ffmpeg.exe' },
      { from: 'ffmpeg-master-latest-win64-gpl/bin/ffprobe.exe', to: 'ffprobe.exe' }
    ],
    zip: true
  },
  deno: {
    apiUrl: 'https://api.github.com/repos/denoland/deno/releases/latest',
    version: (j) => String(j.tag_name),
    asset: (v) => ({
      url: `https://github.com/denoland/deno/releases/download/${v}/${DENO_ZIP}`,
      file: DENO_ZIP
    }),
    sums: (v, file) => ({
      url: `https://github.com/denoland/deno/releases/download/${v}/${file}.sha256sum`,
      pick: extractSha256
    }),
    targets: () => [{ from: 'deno.exe', to: 'deno.exe' }],
    zip: true
  },
  // aria2 (1.37.0, 2023) sürümlerinde hash dosyası ya da GitHub özeti yok. Hash resmî zip'ten hesaplandı ve
  // Chocolatey (aria2 1.37.0 checksum64) ile Scoop (bucket/aria2.json) manifestleriyle birebir doğrulandı.
  aria2c: {
    apiUrl: '',
    version: () => 'release-1.37.0',
    asset: () => ({
      url: `https://github.com/aria2/aria2/releases/download/release-1.37.0/${ARIA2_DIR}.zip`,
      file: `${ARIA2_DIR}.zip`
    }),
    sums: () => ({ url: '', pick: () => null }),
    targets: () => [{ from: `${ARIA2_DIR}/aria2c.exe`, to: 'aria2c.exe' }],
    zip: true,
    pinned: {
      version: 'release-1.37.0',
      sha256: '67d015301eef0b612191212d564c5bb0a14b5b9c4796b76454276a4d28d9b288'
    }
  }
}

const GITHUB_HEADERS = { 'User-Agent': 'Vidra', Accept: 'application/vnd.github+json' }

export class BinaryManager {
  readonly paths: { ytdlp: string; ffmpegDir: string; deno: string; aria2c: string }
  private readonly staging: string
  private readonly backup: string
  private readonly versionsFile: string

  constructor(
    private readonly binDir: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {
    this.paths = {
      ytdlp: join(binDir, 'yt-dlp.exe'),
      ffmpegDir: binDir,
      deno: join(binDir, 'deno.exe'),
      aria2c: join(binDir, 'aria2c.exe')
    }
    this.staging = join(binDir, '.staging')
    this.backup = join(binDir, '.backup')
    this.versionsFile = join(binDir, 'versions.json')
  }

  /** Ağ kullanmaz: dosya varlığı ve versions.json'a bakar. */
  async status(): Promise<BinaryStatus[]> {
    const versions = this.readVersions()
    return NAMES.map((name) => ({
      name,
      installed: SOURCES[name].targets('').every((t) => existsSync(join(this.binDir, t.to))),
      version: versions[name] ?? null,
      latest: null
    }))
  }

  async checkUpdates(): Promise<BinaryStatus[]> {
    const current = await this.status()
    return Promise.all(
      current.map(async (s) => {
        try {
          return { ...s, latest: await this.latestVersion(s.name) }
        } catch (err) {
          console.warn(`[binaries] ${s.name} sürüm sorgusu başarısız:`, err)
          return s
        }
      })
    )
  }

  async install(
    name: BinaryName,
    onProgress?: (received: number, total: number | null) => void
  ): Promise<void> {
    const src = SOURCES[name]
    mkdirSync(this.binDir, { recursive: true })
    this.cleanStaging()
    try {
      const version = await this.latestVersion(name)
      const asset = src.asset(version)
      const file = join(this.staging, asset.file)

      let expected: string | null | undefined = src.pinned?.sha256
      if (!expected) {
        const sums = src.sums(version, asset.file)
        expected = sums.pick(await (await this.get(sums.url, GITHUB_HEADERS)).text())
      }
      if (!expected) throw new ChecksumError(`${asset.file} için hash bulunamadı`)

      await this.download(asset.url, file, onProgress)
      const actual = await sha256File(file)
      if (actual !== expected.toLowerCase()) {
        throw new ChecksumError(`${asset.file} hash doğrulaması başarısız`)
      }

      if (src.zip) await this.extract(file)
      this.moveIntoPlace(src.targets(asset.file))
      this.writeVersion(name, version)
    } finally {
      this.cleanStaging()
    }
  }

  private async latestVersion(name: BinaryName): Promise<string> {
    const pinned = SOURCES[name].pinned
    if (pinned) return pinned.version
    const res = await this.get(SOURCES[name].apiUrl, GITHUB_HEADERS)
    return SOURCES[name].version((await res.json()) as Record<string, unknown>)
  }

  private async get(url: string, headers: Record<string, string> = {}): Promise<Response> {
    const res = await this.fetchImpl(url, { headers: { 'User-Agent': 'Vidra', ...headers } })
    if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
    return res
  }

  private async download(
    url: string,
    dest: string,
    onProgress?: (received: number, total: number | null) => void
  ): Promise<void> {
    const res = await this.get(url)
    if (!res.body) throw new Error(`${url} → boş yanıt`)
    const length = Number(res.headers.get('content-length'))
    const total = Number.isFinite(length) && length > 0 ? length : null
    const out = createWriteStream(dest)
    let received = 0
    try {
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        received += value.byteLength
        if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()))
        onProgress?.(received, total)
      }
    } finally {
      await new Promise<void>((resolve) => out.end(resolve))
    }
  }

  private extract(zip: string): Promise<void> {
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    return new Promise((resolve, reject) => {
      execFile(tar, ['-xf', zip, '-C', this.staging], { windowsHide: true }, (err) =>
        err ? reject(err) : resolve()
      )
    })
  }

  private moveIntoPlace(targets: { from: string; to: string }[]): void {
    mkdirSync(this.backup, { recursive: true })
    for (const t of targets) {
      const dest = join(this.binDir, t.to)
      if (existsSync(dest)) renameSync(dest, join(this.backup, t.to))
      renameSync(join(this.staging, t.from), dest)
    }
  }

  private cleanStaging(): void {
    rmSync(this.staging, { recursive: true, force: true })
    mkdirSync(this.staging, { recursive: true })
  }

  private readVersions(): Partial<Record<BinaryName, string>> {
    try {
      return JSON.parse(readFileSync(this.versionsFile, 'utf8'))
    } catch {
      return {}
    }
  }

  private writeVersion(name: BinaryName, version: string): void {
    writeFileSync(this.versionsFile, JSON.stringify({ ...this.readVersions(), [name]: version }))
  }
}
