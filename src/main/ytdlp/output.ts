import type { ErrorCode, Progress } from '../../shared/types'
import { FILE_PREFIX, PROGRESS_PREFIX } from './args'

export type OutputEvent = { type: 'progress'; progress: Progress } | { type: 'file'; path: string }

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function parseOutputLine(line: string): OutputEvent | null {
  if (line.startsWith(FILE_PREFIX)) {
    try {
      const path: unknown = JSON.parse(line.slice(FILE_PREFIX.length))
      return typeof path === 'string' && path !== '' ? { type: 'file', path } : null
    } catch {
      return null
    }
  }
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
