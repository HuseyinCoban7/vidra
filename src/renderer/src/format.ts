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
  return `${value.toFixed(1)} ${units[i]}`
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

function codecLabel(codec: string): string {
  const c = codec.toLowerCase()
  if (c.startsWith('avc1')) return 'H264'
  if (/^vp0?9/.test(c)) return 'VP9'
  if (c.startsWith('av01')) return 'AV1'
  if (c.startsWith('hev1') || c.startsWith('hvc1')) return 'H265'
  if (c === 'opus') return 'Opus'
  if (c.startsWith('mp4a')) return 'AAC'
  return codec.split('.')[0].toUpperCase()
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
