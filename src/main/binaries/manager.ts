import { execFile } from 'node:child_process'
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'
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
  /** Paket bir klasördür: sürüme özel klasöre açılır, çalışan eski sürümün dosyalarına dokunulmaz. */
  folder?: boolean
  /** Sabit sürüm + hash: yayımcı hash dosyası sunmuyorsa (aria2). API çağrısı yapılmaz. */
  pinned?: { version: string; sha256: string }
}

const FFMPEG_ZIP = 'ffmpeg-master-latest-win64-gpl.zip'
const YTDLP_ZIP = 'yt-dlp_win.zip'
const DENO_ZIP = 'deno-x86_64-pc-windows-msvc.zip'
const ARIA2_DIR = 'aria2-1.37.0-win-64bit-build1'

const SOURCES: Record<BinaryName, Source> = {
  // Klasör sürümü (zip): tek dosyalık yt-dlp.exe her çalıştırmada kendini %TEMP%'e açar
  // (ölçülen başlangıç: 5–17 sn; klasör sürümü ~2 sn).
  'yt-dlp': {
    apiUrl: 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest',
    version: (j) => String(j.tag_name),
    asset: (v) => ({
      url: `https://github.com/yt-dlp/yt-dlp/releases/download/${v}/${YTDLP_ZIP}`,
      file: YTDLP_ZIP
    }),
    sums: (v, file) => ({
      url: `https://github.com/yt-dlp/yt-dlp/releases/download/${v}/SHA2-256SUMS`,
      pick: (t) => parseSumsFile(t).get(file)
    }),
    targets: () => [],
    zip: true,
    folder: true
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

const SAFE_VERSION = /^[\w][\w.:+-]{0,63}$/
const API_TIMEOUT_MS = 30_000
/** İndirme bu süre boyunca hiç veri almazsa takılmış sayılır (toplam süre sınırı değildir). */
const STALL_TIMEOUT_MS = 60_000
const YTDLP_DIR = 'yt-dlp-'

export class BinaryManager {
  readonly paths: { ytdlp: string; ffmpegDir: string; deno: string; aria2c: string }
  private readonly staging: string
  private readonly backup: string
  private readonly versionsFile: string
  /** Kurulumlar ortak .staging klasörünü kullanır: sırayla çalışır, birbirinin dosyasını silmez. */
  private installing: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly binDir: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly stallTimeoutMs = STALL_TIMEOUT_MS
  ) {
    const ytdlp = (): string => this.ytdlpPath()
    this.paths = {
      // Güncellemeden sonra yeni sürümün klasörünü göstersin diye her okumada hesaplanır.
      get ytdlp() {
        return ytdlp()
      },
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
    return NAMES.map((name) => {
      if (name === 'yt-dlp') {
        const path = this.ytdlpPath()
        const version = versions[name] ?? null
        // Eski tek dosyalık kurulum çalışır, ama sürümü aynı olsa da güncelleme önerilsin (hızlı paket).
        const legacy = path === this.legacyYtdlp()
        return {
          name,
          installed: existsSync(path),
          version: legacy && version ? `${version} (eski paket)` : version,
          latest: null
        }
      }
      return {
        name,
        installed: SOURCES[name].targets('').every((t) => existsSync(join(this.binDir, t.to))),
        version: versions[name] ?? null,
        latest: null
      }
    })
  }

  /** Açılışta (hiçbir indirme çalışmazken): eski yt-dlp sürümlerini ve yedekleri siler. */
  async removeStale(): Promise<void> {
    const current = this.ytdlpPath()
    const legacy = this.legacyYtdlp()
    const stale = [this.backup]
    if (current !== legacy) {
      stale.push(legacy)
      for (const name of readdirSync(this.binDir)) {
        const dir = join(this.binDir, name)
        if (name.startsWith(YTDLP_DIR) && join(dir, 'yt-dlp.exe') !== current) stale.push(dir)
      }
    }
    for (const path of stale) {
      await rm(path, { recursive: true, force: true }).catch((err) =>
        console.warn('[binaries] eski dosya silinemedi:', err)
      )
    }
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

  install(
    name: BinaryName,
    onProgress?: (received: number, total: number | null) => void
  ): Promise<void> {
    const run = this.installing.then(() => this.installNow(name, onProgress))
    this.installing = run.catch(() => {}) // birinin hatası sıradakini durdurmasın
    return run
  }

  private async installNow(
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

      if (src.folder) {
        await this.installFolder(file, version)
      } else {
        if (src.zip) await this.extract(file, this.staging)
        this.moveIntoPlace(src.targets(asset.file))
      }
      this.writeVersion(name, version)
    } finally {
      this.cleanStaging()
    }
  }

  private legacyYtdlp(): string {
    return join(this.binDir, 'yt-dlp.exe')
  }

  private ytdlpPath(): string {
    const version = this.readVersions()['yt-dlp']
    if (typeof version === 'string' && SAFE_VERSION.test(version)) {
      const path = join(this.binDir, YTDLP_DIR + version, 'yt-dlp.exe')
      if (existsSync(path)) return path
    }
    return this.legacyYtdlp()
  }

  /** Sürüm klasörü hazır olunca versions.json ona geçer; çalışan indirmeler eski klasörle sürer. */
  private async installFolder(zip: string, version: string): Promise<void> {
    const unpacked = join(this.staging, 'unpacked')
    mkdirSync(unpacked)
    await this.extract(zip, unpacked)
    if (!existsSync(join(unpacked, 'yt-dlp.exe'))) throw new Error('Pakette yt-dlp.exe yok')
    const dest = join(this.binDir, YTDLP_DIR + version)
    rmSync(dest, { recursive: true, force: true })
    renameSync(unpacked, dest)
  }

  private async latestVersion(name: BinaryName): Promise<string> {
    const pinned = SOURCES[name].pinned
    if (pinned) return pinned.version
    const res = await this.get(SOURCES[name].apiUrl, GITHUB_HEADERS)
    const version = SOURCES[name].version((await res.json()) as Record<string, unknown>)
    // Adres ve klasör adına girer: yalnız sürüm karakterleri kabul edilir.
    if (!SAFE_VERSION.test(version)) throw new Error(`Beklenmeyen sürüm: ${name}`)
    return version
  }

  private async get(
    url: string,
    headers: Record<string, string> = {},
    signal: AbortSignal = AbortSignal.timeout(API_TIMEOUT_MS)
  ): Promise<Response> {
    const res = await this.fetchImpl(url, {
      headers: { 'User-Agent': 'Vidra', ...headers },
      signal
    })
    if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
    return res
  }

  private async download(
    url: string,
    dest: string,
    onProgress?: (received: number, total: number | null) => void
  ): Promise<void> {
    const stall = new AbortController()
    const timer = setTimeout(
      () => stall.abort(new Error('İndirme takıldı: sunucu veri göndermiyor')),
      this.stallTimeoutMs
    )
    try {
      const res = await this.get(url, {}, stall.signal)
      if (!res.body) throw new Error(`${url} → boş yanıt`)
      const length = Number(res.headers.get('content-length'))
      const total = Number.isFinite(length) && length > 0 ? length : null
      let received = 0
      const count = new Transform({
        transform: (chunk: Buffer, _enc, done) => {
          timer.refresh()
          received += chunk.byteLength
          onProgress?.(received, total)
          done(null, chunk)
        }
      })
      // pipeline: disk dolu gibi yazma hataları da buraya düşer (yakalanmazsa uygulama çökerdi).
      await pipeline(
        Readable.fromWeb(res.body as ReadableStream<Uint8Array>),
        count,
        createWriteStream(dest),
        { signal: stall.signal }
      )
    } finally {
      clearTimeout(timer)
    }
  }

  private extract(zip: string, dest: string): Promise<void> {
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    return new Promise((resolve, reject) => {
      execFile(tar, ['-xf', zip, '-C', dest], { windowsHide: true }, (err) =>
        err ? reject(err) : resolve()
      )
    })
  }

  /** Hepsi ya da hiçbiri: bir dosya taşınamazsa o ana kadar değişenler eski hâline döner. */
  private moveIntoPlace(targets: { from: string; to: string }[]): void {
    mkdirSync(this.backup, { recursive: true })
    const undo: (() => void)[] = []
    try {
      for (const t of targets) {
        const dest = join(this.binDir, t.to)
        const saved = join(this.backup, t.to)
        if (existsSync(dest)) {
          renameSync(dest, saved)
          undo.push(() => renameSync(saved, dest))
        }
        renameSync(join(this.staging, t.from), dest)
        undo.push(() => rmSync(dest, { force: true }))
      }
    } catch (err) {
      for (const step of undo.reverse()) {
        try {
          step()
        } catch (undoErr) {
          console.warn('[binaries] geri alma adımı başarısız:', undoErr)
        }
      }
      throw err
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
