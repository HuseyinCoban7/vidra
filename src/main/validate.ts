import { win32 } from 'node:path'
import type { DownloadRequest, Settings, Source } from '../shared/types'

type Raw = Record<string, unknown>

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

const ID = /^[\w-]{1,64}$/
const FORMAT_ID = /^[A-Za-z0-9_][\w.=~-]{0,99}$/ // başta '-' yok: yt-dlp seçeneği sanılmasın
const LANG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,19}$/ // başta '-' yok: dil dışlama sözdizimi olmasın
const MAX_URL = 4096
const MAX_TEMPLATE = 500

export function assertHttpUrl(v: unknown): string {
  if (typeof v !== 'string') throw new Error('Geçersiz bağlantı')
  const url = v.trim()
  if (url.length === 0 || url.length > MAX_URL) throw new Error('Geçersiz bağlantı')
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('Geçersiz bağlantı')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new Error('Geçersiz bağlantı')
  return url
}

export function assertId(v: unknown): string {
  if (typeof v !== 'string' || !ID.test(v)) throw new Error('Geçersiz kimlik')
  return v
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], what: string): T {
  if (typeof v === 'string' && (allowed as readonly string[]).includes(v)) return v as T
  throw new Error(`Geçersiz ${what}`)
}

function dirOrEmpty(v: unknown): string {
  if (v === '') return ''
  if (typeof v !== 'string' || v.includes('\0') || !win32.isAbsolute(v)) {
    throw new Error('Geçersiz klasör')
  }
  return v
}

function textOrEmpty(v: unknown, what: string): string {
  if (typeof v !== 'string' || v.length > MAX_TEMPLATE || v.includes('\0')) {
    throw new Error(`Geçersiz ${what}`)
  }
  return v
}

function formatId(v: unknown): string | null {
  if (v === null) return null
  if (typeof v !== 'string' || !FORMAT_ID.test(v)) throw new Error('Geçersiz format')
  return v
}

function langs(v: unknown): string[] {
  if (!Array.isArray(v) || v.length > 20) throw new Error('Geçersiz altyazı dili')
  return v.map((l) => {
    if (typeof l !== 'string' || !LANG.test(l)) throw new Error('Geçersiz altyazı dili')
    return l
  })
}

/** Küçük resim süstür: uygun değilse istek reddedilmez, resim atılır. */
function thumbnail(v: unknown): { thumbnail?: string } {
  if (typeof v !== 'string' || v.length > 2048 || !URL.canParse(v)) return {}
  return new URL(v).protocol === 'https:' ? { thumbnail: v } : {}
}

function bool(v: unknown, what: string): boolean {
  if (typeof v !== 'boolean') throw new Error(`Geçersiz ${what}`)
  return v
}

function source(v: unknown): Source {
  if (!isObj(v)) throw new Error('Geçersiz kaynak')
  if (v.kind === 'url') {
    const out: Source = { kind: 'url', url: assertHttpUrl(v.url) }
    if (v.playlistIndex !== undefined) {
      if (!Number.isInteger(v.playlistIndex) || (v.playlistIndex as number) < 1) {
        throw new Error('Geçersiz liste sırası')
      }
      out.playlistIndex = v.playlistIndex as number
    }
    if (v.expectId !== undefined) {
      // --break-match-filters ifadesine girer: tırnak/boşluk/operatör taşıyamaz.
      if (typeof v.expectId !== 'string' || !/^[\w.-]{1,64}$/.test(v.expectId)) {
        throw new Error('Geçersiz video kimliği')
      }
      out.expectId = v.expectId
    }
    if (v.playlist !== undefined) {
      const p = v.playlist
      if (
        !isObj(p) ||
        typeof p.title !== 'string' ||
        !Number.isInteger(p.index) ||
        (p.index as number) < 1
      ) {
        throw new Error('Geçersiz liste bilgisi')
      }
      out.playlist = { title: p.title.slice(0, 300), index: p.index as number }
    }
    return out
  }
  if (v.kind === 'sniffed') {
    return {
      kind: 'sniffed',
      streamId: assertId(v.streamId),
      url: assertHttpUrl(v.url),
      pageUrl: assertHttpUrl(v.pageUrl)
    }
  }
  throw new Error('Geçersiz kaynak')
}

/** Renderer'dan gelen `unknown` isteği doğrular ve tipli bir DownloadRequest olarak yeniden kurar. */
export function sanitizeRequest(v: unknown): DownloadRequest {
  if (!isObj(v)) throw new Error('Geçersiz istek')
  let maxHeight: number | null = null
  if (v.maxHeight !== null) {
    if (
      !Number.isInteger(v.maxHeight) ||
      (v.maxHeight as number) < 1 ||
      (v.maxHeight as number) > 8640
    ) {
      throw new Error('Geçersiz kalite')
    }
    maxHeight = v.maxHeight as number
  }
  if (typeof v.title !== 'string') throw new Error('Geçersiz başlık')
  // Klasörü ve dosya adı şablonunu ana süreç ayarlardan belirler; arayüzden kabul edilmez.
  if (v.outputDir !== '' || v.template !== '') throw new Error('Geçersiz istek')
  return {
    source: source(v.source),
    title: v.title.slice(0, 300),
    mode: oneOf(v.mode, ['av', 'audio'], 'mod'),
    videoFormatId: formatId(v.videoFormatId),
    audioFormatId: formatId(v.audioFormatId),
    maxHeight,
    container: oneOf(v.container, ['mkv', 'mp4'], 'kap'),
    audioFormat: oneOf(v.audioFormat, ['mp3', 'm4a'], 'ses biçimi'),
    subtitleLangs: langs(v.subtitleLangs),
    autoSubs: bool(v.autoSubs, 'otomatik altyazı'),
    outputDir: '',
    template: '',
    ...thumbnail(v.thumbnail)
  }
}

/** Bilinen ve geçerli anahtarları tutar, bilinmeyenleri atar; geçersiz değerde hata verir. */
export function sanitizeSettingsPatch(v: unknown): Partial<Settings> {
  if (!isObj(v)) throw new Error('Geçersiz ayar')
  const out: Partial<Settings> = {}
  if (v.outputDir !== undefined) {
    const dir = dirOrEmpty(v.outputDir)
    if (dir === '') throw new Error('Geçersiz klasör')
    out.outputDir = dir
  }
  if (v.container !== undefined)
    out.container = oneOf<'mkv' | 'mp4'>(v.container, ['mkv', 'mp4'], 'kap')
  if (v.audioFormat !== undefined) {
    out.audioFormat = oneOf<'mp3' | 'm4a'>(v.audioFormat, ['mp3', 'm4a'], 'ses biçimi')
  }
  if (v.concurrency !== undefined) {
    if (typeof v.concurrency !== 'number' || !Number.isFinite(v.concurrency)) {
      throw new Error('Geçersiz eşzamanlı indirme sayısı')
    }
    out.concurrency = v.concurrency
  }
  if (v.templatePreset !== undefined) {
    out.templatePreset = oneOf<Settings['templatePreset']>(
      v.templatePreset,
      ['default', 'series', 'plain', 'custom'],
      'şablon türü'
    )
  }
  if (v.customTemplate !== undefined) out.customTemplate = textOrEmpty(v.customTemplate, 'şablon')
  if (v.subtitleLangs !== undefined) out.subtitleLangs = langs(v.subtitleLangs)
  if (v.autoSubs !== undefined) out.autoSubs = bool(v.autoSubs, 'otomatik altyazı')
  if (v.speedBoost !== undefined) out.speedBoost = bool(v.speedBoost, 'hızlandırma')
  if (v.backgroundDownloads !== undefined) {
    out.backgroundDownloads = bool(v.backgroundDownloads, 'arka planda indirme')
  }
  if (v.clipboardSuggest !== undefined) {
    out.clipboardSuggest = bool(v.clipboardSuggest, 'pano önerisi')
  }
  if (v.theme !== undefined) {
    out.theme = oneOf<Settings['theme']>(v.theme, ['system', 'dark', 'light'], 'tema')
  }
  if (v.connections !== undefined) {
    if (typeof v.connections !== 'number' || !Number.isFinite(v.connections)) {
      throw new Error('Geçersiz bağlantı sayısı')
    }
    out.connections = v.connections
  }
  return out
}
