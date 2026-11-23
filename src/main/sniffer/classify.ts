export type StreamKind = 'hls' | 'dash' | 'file'

const MIN_FILE_BYTES = 1_048_576 // 1 MB altı mp4/webm genelde reklam veya küçük önizleme

function pathOf(url: string): string {
  try {
    return new URL(url).pathname.toLowerCase()
  } catch {
    return url.toLowerCase().split('?')[0]
  }
}

/** Siteden bağımsız: yalnız URL uzantısı ve Content-Type'a bakar. */
export function classifyStream(
  url: string,
  contentType: string | null,
  contentLength: number | null
): StreamKind | null {
  const path = pathOf(url)
  const type = (contentType ?? '').toLowerCase()

  if (path.endsWith('.m3u8') || type.includes('mpegurl')) return 'hls'
  if (path.endsWith('.mpd') || type.includes('dash+xml')) return 'dash'
  // Parçalar tek başına indirilemez; manifest yeterli.
  if (/\.(ts|m4s)$/.test(path) || type.includes('video/mp2t') || type.includes('iso.segment')) {
    return null
  }
  if (/\.(mp4|webm|mkv|mov)$/.test(path) || type.startsWith('video/')) {
    if (contentLength !== null && contentLength < MIN_FILE_BYTES) return null
    return 'file'
  }
  return null
}

/** `Content-Range: bytes a-b/TOTAL` varsa TOTAL, yoksa `Content-Length`. Başlık adları büyük/küçük harf duyarsız. */
export function contentLengthFrom(headers: Record<string, string[]>): number | null {
  const get = (name: string): string | undefined => {
    for (const [key, values] of Object.entries(headers)) {
      if (key.toLowerCase() === name) return values[0]
    }
    return undefined
  }
  const total = /\/(\d+)\s*$/.exec(get('content-range') ?? '')
  if (total) return Number(total[1])
  const length = get('content-length')
  if (length === undefined) return null
  const n = Number(length)
  return length.trim() !== '' && Number.isFinite(n) ? n : null
}
