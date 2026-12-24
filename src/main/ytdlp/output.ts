import type { ErrorCode, Progress } from '../../shared/types'
import { DEST_PREFIX, FILE_PREFIX, PROGRESS_PREFIX } from './args'

export type OutputEvent =
  | { type: 'progress'; progress: Progress }
  /** file: biten dosya; dest: indirme başlarken belirlenen yol. */
  | { type: 'file' | 'dest'; path: string }

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

const UNITS: Record<string, number> = {
  B: 1,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
  TiB: 1024 ** 4
}
const bytes = (value: string, unit: string): number => Number(value) * (UNITS[unit] ?? 1)

/** "1h2m3s" / "1m6s" / "9s" → saniye */
function etaSeconds(text: string | undefined): number | null {
  if (!text) return null
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text)
  if (!m || text === '') return null
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
}

// aria2c hızlandırıcı açıkken yt-dlp ilerleme şablonunu basmaz; ilerleme aria2c'nin kendi satırından okunur:
// [#74bcc1 3.0MiB/12MiB(25%) CN:8 DL:1.5MiB ETA:1m6s]
const ARIA2_READOUT =
  /\[#\w+ ([\d.]+)(B|KiB|MiB|GiB|TiB)\/([\d.]+)(B|KiB|MiB|GiB|TiB)\((\d+)%\)(?: CN:\d+)? DL:([\d.]+)(B|KiB|MiB|GiB|TiB)(?: ETA:(\w+))?\]/

function pathEvent(type: 'file' | 'dest', json: string): OutputEvent | null {
  try {
    const path: unknown = JSON.parse(json)
    return typeof path === 'string' && path !== '' ? { type, path } : null
  } catch {
    return null
  }
}

export function parseOutputLine(line: string): OutputEvent | null {
  const aria = ARIA2_READOUT.exec(line)
  if (aria) {
    return {
      type: 'progress',
      progress: {
        percent: Number(aria[5]),
        downloadedBytes: bytes(aria[1], aria[2]),
        totalBytes: bytes(aria[3], aria[4]),
        speed: bytes(aria[6], aria[7]),
        eta: etaSeconds(aria[8]),
        status: 'downloading'
      }
    }
  }
  if (line.startsWith(FILE_PREFIX)) return pathEvent('file', line.slice(FILE_PREFIX.length))
  if (line.startsWith(DEST_PREFIX)) return pathEvent('dest', line.slice(DEST_PREFIX.length))
  if (!line.startsWith(PROGRESS_PREFIX)) return null

  let p: Record<string, unknown>
  try {
    p = JSON.parse(line.slice(PROGRESS_PREFIX.length))
  } catch {
    return null
  }
  const downloaded = num(p.downloaded_bytes)
  const total = num(p.total_bytes) ?? num(p.total_bytes_estimate)
  const fragIndex = num(p.fragment_index)
  const fragCount = num(p.fragment_count)

  let percent: number | null = null
  if (downloaded !== null && total) percent = (downloaded / total) * 100
  else if (fragIndex !== null && fragCount) percent = (fragIndex / fragCount) * 100

  return {
    type: 'progress',
    progress: {
      percent,
      downloadedBytes: downloaded,
      totalBytes: total,
      speed: num(p.speed),
      eta: num(p.eta),
      status: typeof p.status === 'string' ? p.status : 'downloading'
    }
  }
}

export function classifyError(stderr: string): { code: ErrorCode; message: string } {
  const lines = stderr.split(/\r?\n/).filter((l) => l.trim() !== '')
  const errorLine = [...lines].reverse().find((l) => l.startsWith('ERROR:'))
  const message = errorLine
    ? errorLine.replace(/^ERROR:\s*/, '')
    : (lines[lines.length - 1] ?? 'Bilinmeyen hata')

  let code: ErrorCode = 'unknown'
  if (/\bDRM\b/i.test(stderr)) code = 'drm'
  else if (/Unsupported URL/i.test(stderr)) code = 'unsupported'
  else if (
    /--cookies|sign in|log ?in|registered users|confirm your age|age.restricted|private video/i.test(
      stderr
    )
  )
    code = 'login-required'
  else if (
    /Unable to download webpage|getaddrinfo|timed out|HTTP Error 5\d\d|ConnectionError/i.test(
      stderr
    )
  )
    code = 'network'
  return { code, message }
}
