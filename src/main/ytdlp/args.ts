import type { DownloadRequest, Settings } from '../../shared/types'

export const PROGRESS_PREFIX = 'VIDRA_PROGRESS '
export const FILE_PREFIX = 'VIDRA_FILE '

export const TEMPLATES = {
  default: '%(title)s [%(id)s].%(ext)s',
  series:
    '%(series,playlist_title)s/%(series,playlist_title)s - S%(season_number|1)02dE%(episode_number,playlist_index)02d - %(episode,title)s.%(ext)s',
  plain: '%(title)s.%(ext)s'
} as const

type Headers = Record<string, string>

export function resolveTemplate(
  s: Pick<Settings, 'templatePreset' | 'customTemplate'>,
  fromPlaylist: boolean
): string {
  const base =
    s.templatePreset === 'custom'
      ? s.customTemplate.trim() || TEMPLATES.default
      : TEMPLATES[s.templatePreset]
  return fromPlaylist && !base.includes('/') ? `%(playlist_title)s/${base}` : base
}

/**
 * Kullanıcının yazdığı başlıktan, yt-dlp çıktı şablonu üretir. Sniffer'dan gelen akışların
 * kendi adı anlamsızdır (ör. "master"), bu yüzden dosya adı kullanıcının başlığından kurulur.
 */
export function literalTemplate(title: string): string {
  const safe = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150)
    .replace(/[. ]+$/, '')
    .replace(/%/g, '%%')
  return `${safe || 'video'}.%(ext)s`
}

function headerArgs(headers?: Headers): string[] {
  const out: string[] = []
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (name.toLowerCase() === 'referer') out.push('--referer', value)
    else out.push('--add-header', `${name}:${value}`)
  }
  return out
}

export function buildAnalyzeArgs(
  url: string,
  o: { headers?: Headers; denoPath: string }
): string[] {
  return [
    '-J',
    '--flat-playlist',
    '--js-runtimes',
    `deno:${o.denoPath}`,
    ...headerArgs(o.headers),
    '--',
    url
  ]
}

export function buildDownloadArgs(
  req: DownloadRequest,
  ctx: { ffmpegDir: string; denoPath: string; archivePath: string; headers?: Headers }
): string[] {
  const a: string[] = [
    '--newline',
    '--progress',
    '--progress-template',
    `download:${PROGRESS_PREFIX}%(progress)j`,
    '--print',
    // %(…)j: JSON (ASCII-kaçışlı). yt-dlp.exe PYTHONUTF8'i yok sayıp stdout'a cp1254 yazar;
    // ham yol Türkçe karakterlerde bozulur.
    `after_move:${FILE_PREFIX}%(filepath)j`,
    '--ffmpeg-location',
    ctx.ffmpegDir,
    '--js-runtimes',
    `deno:${ctx.denoPath}`,
    '--windows-filenames',
    '--trim-filenames',
    '180',
    '--continue',
    '-P',
    req.outputDir,
    '-o',
    req.template
  ]

  if (req.source.kind === 'url') {
    a.push('--download-archive', ctx.archivePath)
    if (req.source.playlistIndex !== undefined) {
      a.push('--playlist-items', String(req.source.playlistIndex))
    }
  }
  a.push(...headerArgs(ctx.headers))

  if (req.mode === 'audio') {
    a.push('-f', 'ba/b', '-x', '--audio-format', req.audioFormat, '--audio-quality', '0')
  } else {
    if (req.videoFormatId) {
      a.push(
        '-f',
        req.audioFormatId ? `${req.videoFormatId}+${req.audioFormatId}` : req.videoFormatId
      )
    } else {
      a.push('-f', 'bv*+ba/b')
      if (req.maxHeight) a.push('-S', `res:${req.maxHeight}`)
    }
    a.push('--merge-output-format', req.container)
    // --merge-output-format yalnız ayrı video+ses birleştirilirken etkilidir; tek akışlı indirme
    // kendi kabında (.mp4) kalırdı. --remux-video kayıpsız (-c copy) olarak seçilen kaba çevirir.
    a.push('--remux-video', req.container)
    if (req.subtitleLangs.length > 0) {
      // Bilerek --write-subs yok: açıkça verilirse yt-dlp gömdükten sonra yan dosyayı (.vtt) silmez.
      // --embed-subs tek başına altyazıyı indirir, gömer ve geçici dosyayı temizler.
      if (req.autoSubs) a.push('--write-auto-subs')
      a.push('--sub-langs', req.subtitleLangs.join(','), '--embed-subs')
    }
  }

  a.push('--', req.source.url)
  return a
}
