import { TEMPLATES } from '../../shared/templates'
import type { DownloadRequest, Settings } from '../../shared/types'

export const PROGRESS_PREFIX = 'VIDRA_PROGRESS '
export const FILE_PREFIX = 'VIDRA_FILE '
export const DEST_PREFIX = 'VIDRA_DEST '

export { TEMPLATES }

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

/**
 * `base` adı, klasördeki dosyalarla (kısmi .part/.f137 dosyaları dahil) ve bekleyen adlarla
 * çakışıyorsa "base (2)", "base (3)"… döner. Aynı adlı yeni indirme eskisinin yolunu "tamamlandı" saymasın.
 */
export function pickFreeName(base: string, existing: string[]): string {
  const names = existing.map((e) => e.toLowerCase())
  const taken = (n: string): boolean => names.some((e) => e === n || e.startsWith(n + '.'))
  let name = base
  for (let i = 2; taken(name.toLowerCase()); i++) name = `${base} (${i})`
  return name
}

/**
 * Sabit bir değeri yt-dlp alanına yazar (--parse-metadata FROM:TO). Baştaki "vidra " sözcüğü, değerin
 * alan adı sanılmasını önler (tek sözcüklük bir liste adı yoksa alan olarak okunurdu).
 */
function metadataArgs(field: string, value: string): string[] {
  const literal = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\\\x00-\x1f]+/g, ' ')
    .trim()
    .replace(/%/g, '%%')
    .replace(/:/g, '\\:')
  return literal ? ['--parse-metadata', `vidra ${literal}:vidra (?P<${field}>.+)`] : []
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
    // Kullanıcının kendi yt-dlp yapılandırması (-o, -f, --exec, --cookies-from-browser…) karışmasın.
    '--ignore-config',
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
  ctx: {
    ffmpegDir: string
    denoPath: string
    archivePath: string
    headers?: Headers
    /** true: arşiv kullanılmaz (atlanmış bir öğeyi bilerek yeniden indirmek için). */
    noArchive?: boolean
    /** Dosya başına bağlantı / paralel parça sayısı (1–16). Varsayılan 8. */
    connections?: number
    /** aria2c.exe yolu: verilirse dosya çok bağlantıyla (IDM gibi) indirilir. */
    aria2c?: string
  }
): string[] {
  const connections = ctx.connections ?? 8
  const a: string[] = [
    '--ignore-config',
    '--newline',
    '--progress',
    '--progress-template',
    `download:${PROGRESS_PREFIX}%(progress)j`,
    '--print',
    // %(…)j: JSON (ASCII-kaçışlı). yt-dlp.exe PYTHONUTF8'i yok sayıp stdout'a cp1254 yazar;
    // ham yol Türkçe karakterlerde bozulur.
    `after_move:${FILE_PREFIX}%(filepath)j`,
    '--print',
    `before_dl:${DEST_PREFIX}%(filename)j`,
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

  // Canlı yayın sonsuza kadar kaydedilirdi; liste sırasıyla indirirken beklenen video değilse de dur.
  // Reddedilirse yt-dlp 101 koduyla çıkar (--match-filters sessizce 0 verirdi).
  const filter =
    req.source.kind === 'url' && req.source.expectId
      ? `!is_live & id = "${req.source.expectId}"`
      : '!is_live'
  a.push('--break-match-filters', filter)

  // Hız: HLS/DASH parçaları paralel iner; aria2c varsa tek dosya da birden çok bağlantıyla iner
  // (sunucu bağlantı başına hız sınırlıyorsa ölçülen fark ~4 kat: 62 sn → 14 sn).
  a.push('-N', String(connections))
  if (ctx.aria2c) {
    a.push(
      '--downloader',
      ctx.aria2c,
      '--downloader-args',
      // --disable-ipv6: aria2c IPv6 yolu olmayan ağlarda (çoğu ev ağı) IPv4'e düşmüyor ve
      // "unreachable network" ile 1 koduyla çıkıyordu (download.blender.org üzerinde ölçüldü).
      `aria2c:-x ${connections} -s ${connections} -k 1M --disable-ipv6=true --file-allocation=none --summary-interval=0 --console-log-level=warn`
    )
  }

  if (req.source.kind === 'url') {
    if (!ctx.noArchive) a.push('--download-archive', ctx.archivePath)
    if (req.source.playlistIndex !== undefined) {
      a.push('--playlist-items', String(req.source.playlistIndex))
    }
    if (req.source.playlist) {
      // Videonun kendi adresi: liste her bölümde yeniden çekilmez. Adres "&list=" taşısa da tek video iner.
      a.push('--no-playlist')
      a.push(...metadataArgs('playlist_title', req.source.playlist.title))
      a.push(...metadataArgs('playlist_index', String(req.source.playlist.index)))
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
      // --embed-subs tek başına: --write-auto-subs verilince manuel altyazılar düşer (ölçüldü).
      // --write-subs ikisini de getirir; yan dosya --compat-options no-keep-subs ile silinir.
      a.push('--write-subs')
      if (req.autoSubs) a.push('--write-auto-subs')
      a.push(
        '--sub-langs',
        req.subtitleLangs.join(','),
        '--embed-subs',
        '--compat-options',
        'no-keep-subs'
      )
    }
  }

  a.push('--', req.source.url)
  return a
}
