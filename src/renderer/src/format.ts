import type { AudioFormat, VideoFormat } from '../../shared/types'

export function formatBytes(n: number | null): string {
  if (n === null) return '?'
  if (n < 1024) return `${Math.round(n)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = n / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  // Türkçe yazım: ondalık virgül, gereksiz ,0 yok; üç haneli sayıda ondalık anlamsız.
  const digits = value >= 100 ? 0 : 1
  return `${value.toLocaleString('tr-TR', { maximumFractionDigits: digits })} ${units[i]}`
}

const SITES: Record<string, string> = {
  youtube: 'YouTube',
  youtu: 'YouTube',
  instagram: 'Instagram',
  twitter: 'X',
  x: 'X',
  vimeo: 'Vimeo',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  twitch: 'Twitch',
  dailymotion: 'Dailymotion',
  soundcloud: 'SoundCloud',
  reddit: 'Reddit'
}

/** yt-dlp'nin site adını ("youtube") ya da adresi ("www.youtube.com") okunur ada çevirir. */
export function siteName(site: string): string {
  const host = site.replace(/^(www|m)\./i, '')
  const parts = host.toLowerCase().split('.')
  const key = parts.length > 1 ? parts[parts.length - 2] : parts[0]
  return SITES[key] ?? host
}

export function formatDuration(sec: number | null): string {
  if (sec === null) return ''
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export function formatEta(sec: number | null): string {
  if (sec === null) return ''
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h} sa ${m} dk`
  if (m > 0) return `${m} dk ${s} sn`
  return `${s} sn`
}

export function codecLabel(codec: string): string {
  const c = codec.toLowerCase()
  if (c.startsWith('avc1')) return 'H264'
  if (/^vp0?9/.test(c)) return 'VP9'
  if (c.startsWith('av01')) return 'AV1'
  if (c.startsWith('hev1') || c.startsWith('hvc1')) return 'H265'
  if (c === 'opus') return 'Opus'
  if (c.startsWith('mp4a')) return 'AAC'
  return codec.split('.')[0].toUpperCase()
}

/** Aynı etiketi taşıyan biçimlerden en bilgilisini (önce boyutu bilinen, sonra yüksek bit hızlı) tutar; sıra korunur. */
function dedupe<T extends { sizeBytes: number | null }>(
  items: T[],
  key: (f: T) => string,
  bitrate: (f: T) => number
): T[] {
  const score = (f: T): number => (f.sizeBytes !== null ? 1e15 : 0) + bitrate(f)
  const best = new Map<string, T>()
  for (const f of items) {
    const k = key(f)
    const current = best.get(k)
    if (!current || score(f) > score(current)) best.set(k, f)
  }
  return items.filter((f) => best.get(key(f)) === f)
}

/** Aynı çözünürlüğün biçimleri tek kutuda toplanır; ilk biçim o çözünürlüğün varsayılanıdır. */
export function groupByHeight(formats: VideoFormat[]): VideoFormat[][] {
  const groups = new Map<string, VideoFormat[]>()
  for (const f of formats) {
    const key = f.height === null ? `id:${f.id}` : String(f.height)
    const group = groups.get(key)
    if (group) group.push(f)
    else groups.set(key, [f])
  }
  return [...groups.values()]
}

/** Yalnız etiketi aynı olan (çözünürlük, fps, codec, sesli/sessiz) tekrarları eler. */
export function dedupeVideo(formats: VideoFormat[]): VideoFormat[] {
  return dedupe(
    formats,
    (f) =>
      [
        f.height,
        f.fps && f.fps > 30 ? f.fps : 30,
        f.vcodec ? codecLabel(f.vcodec) : f.ext,
        f.hasAudio
      ].join('|'),
    (f) => f.tbr ?? 0
  )
}

export function dedupeAudio(formats: AudioFormat[]): AudioFormat[] {
  return dedupe(
    formats,
    (f) =>
      [f.acodec ? codecLabel(f.acodec) : f.ext, f.abr ? Math.round(f.abr) : 0, f.language].join(
        '|'
      ),
    (f) => f.abr ?? 0
  )
}

export function videoLabel(f: VideoFormat): string {
  const parts: string[] = []
  parts.push(f.height ? `${f.height}p${f.fps && f.fps > 30 ? f.fps : ''}` : f.ext.toUpperCase())
  if (f.vcodec) parts.push(codecLabel(f.vcodec))
  parts.push(f.sizeBytes !== null ? `~${formatBytes(f.sizeBytes)}` : 'boyut bilinmiyor')
  return parts.join(' · ')
}

export function audioLabel(f: AudioFormat): string {
  const parts: string[] = []
  if (f.acodec) parts.push(codecLabel(f.acodec))
  if (f.abr) parts.push(`${Math.round(f.abr)}k`)
  if (f.language) parts.push(f.language)
  return parts.length > 0 ? parts.join(' · ') : f.ext.toUpperCase()
}
