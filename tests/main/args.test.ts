import {
  TEMPLATES,
  buildAnalyzeArgs,
  buildDownloadArgs,
  literalTemplate,
  pickFreeName,
  resolveTemplate
} from '../../src/main/ytdlp/args'
import type { DownloadRequest, Settings } from '../../src/shared/types'

const ctx = { ffmpegDir: 'B', denoPath: 'B\\deno.exe', archivePath: 'A.txt' }
const base: DownloadRequest = {
  source: { kind: 'url', url: 'https://x/v' },
  title: 't',
  mode: 'av',
  videoFormatId: '137',
  audioFormatId: '140',
  maxHeight: null,
  container: 'mkv',
  audioFormat: 'mp3',
  subtitleLangs: [],
  autoSubs: false,
  outputDir: 'D',
  template: TEMPLATES.default
}
const after = (a: string[], f: string): string => a[a.indexOf(f) + 1]

test('url is last and after --', () => {
  const a = buildDownloadArgs({ ...base, source: { kind: 'url', url: '-x' } }, ctx)
  expect(a.slice(-2)).toEqual(['--', '-x'])
  expect(buildAnalyzeArgs('https://x', { denoPath: 'd' }).slice(-2)).toEqual(['--', 'https://x'])
})

test('video+audio merge without re-encode', () => {
  const a = buildDownloadArgs(base, ctx)
  expect(after(a, '-f')).toBe('137+140')
  expect(after(a, '--merge-output-format')).toBe('mkv')
  expect(a).not.toContain('--recode-video')
})

test('single-stream downloads are still remuxed (stream copy) into the chosen container', () => {
  // --merge-output-format yalnız birleştirme olunca etkili; tek akışlı indirme .mp4 olarak kalırdı.
  expect(after(buildDownloadArgs({ ...base, audioFormatId: null }, ctx), '--remux-video')).toBe(
    'mkv'
  )
  expect(after(buildDownloadArgs({ ...base, container: 'mp4' }, ctx), '--remux-video')).toBe('mp4')
  expect(buildDownloadArgs({ ...base, mode: 'audio' }, ctx)).not.toContain('--remux-video')
})

test('video-only selection', () => {
  expect(after(buildDownloadArgs({ ...base, audioFormatId: null }, ctx), '-f')).toBe('137')
})

test('quality rule for playlists', () => {
  const a = buildDownloadArgs(
    {
      ...base,
      videoFormatId: null,
      audioFormatId: null,
      maxHeight: 1080,
      source: { kind: 'url', url: 'https://x/pl', playlistIndex: 4 }
    },
    ctx
  )
  expect(after(a, '-f')).toBe('bv*+ba/b')
  expect(after(a, '-S')).toBe('res:1080')
  expect(after(a, '--playlist-items')).toBe('4')
})

test('subtitles embedded only when selected', () => {
  expect(buildDownloadArgs(base, ctx)).not.toContain('--embed-subs')
  const a = buildDownloadArgs({ ...base, subtitleLangs: ['tr', 'en'], autoSubs: true }, ctx)
  expect(a).toEqual(expect.arrayContaining(['--write-auto-subs', '--embed-subs']))
  expect(after(a, '--sub-langs')).toBe('tr,en')
})

test('subtitles are embedded without leaving a sidecar file', () => {
  // --embed-subs tek başına: --write-auto-subs verilince manuel altyazılar düşer (ölçüldü: yalnız "eng"
  // gömüldü). --write-subs + --compat-options no-keep-subs: ikisi de gömülür, yan dosya silinir.
  const manual = buildDownloadArgs({ ...base, subtitleLangs: ['tr'], autoSubs: false }, ctx)
  expect(manual).toEqual(expect.arrayContaining(['--write-subs', '--embed-subs']))
  expect(after(manual, '--compat-options')).toBe('no-keep-subs')
  expect(manual).not.toContain('--write-auto-subs')
  const auto = buildDownloadArgs({ ...base, subtitleLangs: ['tr'], autoSubs: true }, ctx)
  expect(auto).toEqual(expect.arrayContaining(['--write-subs', '--write-auto-subs']))
  expect(buildDownloadArgs(base, ctx)).not.toContain('--compat-options')
})

test('ignores the user yt-dlp config files', () => {
  expect(buildDownloadArgs(base, ctx)[0]).toBe('--ignore-config')
  expect(buildAnalyzeArgs('https://x', { denoPath: 'd' })[0]).toBe('--ignore-config')
})

test('live streams and unexpected playlist entries are rejected with --break-match-filters (exit 101)', () => {
  expect(after(buildDownloadArgs(base, ctx), '--break-match-filters')).toBe('!is_live')
  const a = buildDownloadArgs(
    {
      ...base,
      source: { kind: 'url', url: 'https://x/pl', playlistIndex: 4, expectId: 'abc_1' }
    },
    ctx
  )
  expect(after(a, '--break-match-filters')).toBe('!is_live & id = "abc_1"')
})

test('noArchive drops the download archive so a skipped item can be fetched again', () => {
  expect(buildDownloadArgs(base, { ...ctx, noArchive: true })).not.toContain('--download-archive')
  expect(buildDownloadArgs(base, ctx)).toContain('--download-archive')
})

test('pickFreeName avoids existing files, partial files and pending names', () => {
  expect(pickFreeName('Film', [])).toBe('Film')
  expect(pickFreeName('Film', ['film.mkv'])).toBe('Film (2)')
  expect(pickFreeName('Film', ['Film.mkv', 'Film (2).mkv.part'])).toBe('Film (3)')
  expect(pickFreeName('Film', ['Film (2).f137.mp4.part', 'Film.mkv'])).toBe('Film (3)')
  expect(pickFreeName('Film', ['Filmler.mkv'])).toBe('Film')
})

test('audio-only mode', () => {
  const a = buildDownloadArgs({ ...base, mode: 'audio', audioFormat: 'm4a' }, ctx)
  expect(after(a, '-f')).toBe('ba/b')
  expect(after(a, '--audio-format')).toBe('m4a')
  expect(a).not.toContain('--merge-output-format')
})

test('literalTemplate turns a user title into a safe yt-dlp output template', () => {
  expect(literalTemplate('A: B/C %d')).toBe('A_ B_C %%d.%(ext)s')
  expect(literalTemplate('  Dizi  S01E01 ... ')).toBe('Dizi S01E01.%(ext)s')
  expect(literalTemplate('   ')).toBe('video.%(ext)s')
  expect(literalTemplate('x'.repeat(400))).toBe('x'.repeat(150) + '.%(ext)s')
})

test('final path is printed JSON-escaped because yt-dlp.exe ignores PYTHONUTF8', () => {
  const a = buildDownloadArgs(base, ctx)
  expect(after(a, '--print')).toBe('after_move:VIDRA_FILE %(filepath)j')
})

test('always passes windows-safe filename flags', () => {
  const a = buildDownloadArgs(base, ctx)
  expect(a).toContain('--windows-filenames')
  expect(after(a, '--trim-filenames')).toBe('180')
})

test('sniffed source: headers, no archive', () => {
  const a = buildDownloadArgs(
    {
      ...base,
      source: { kind: 'sniffed', streamId: 's', url: 'https://cdn/m.m3u8', pageUrl: 'https://p' }
    },
    { ...ctx, headers: { Referer: 'https://p', Cookie: 'a=1' } }
  )
  expect(after(a, '--referer')).toBe('https://p')
  expect(after(a, '--add-header')).toBe('Cookie:a=1')
  expect(a).not.toContain('--download-archive')
})

test('playlist downloads get playlist subfolder', () => {
  const s = { templatePreset: 'default', customTemplate: '' } as Settings
  expect(resolveTemplate(s, true)).toBe('%(playlist_title)s/' + TEMPLATES.default)
  expect(resolveTemplate({ ...s, templatePreset: 'series' } as Settings, true)).toBe(
    TEMPLATES.series
  )
})

test('parallel fragments always use the configured connection count', () => {
  expect(after(buildDownloadArgs(base, { ...ctx, connections: 6 }), '-N')).toBe('6')
  expect(after(buildDownloadArgs(base, ctx), '-N')).toBe('8')
})

test('aria2c accelerator opens several connections per file when its path is given', () => {
  const a = buildDownloadArgs(base, { ...ctx, connections: 8, aria2c: 'B\\aria2c.exe' })
  expect(after(a, '--downloader')).toBe('B\\aria2c.exe')
  // --disable-ipv6: aria2c, IPv6 yolu olmayan ağlarda IPv4'e düşmüyor ("unreachable network", çıkış kodu 1).
  expect(after(a, '--downloader-args')).toBe(
    'aria2c:-x 8 -s 8 -k 1M --disable-ipv6=true --file-allocation=none --summary-interval=0 --console-log-level=warn'
  )
  expect(buildDownloadArgs(base, ctx)).not.toContain('--downloader')
})

test('a playlist video fetched by its own address keeps the list name and number for the file name', () => {
  const a = buildDownloadArgs(
    {
      ...base,
      source: {
        kind: 'url',
        url: 'https://x/v?list=1',
        playlist: { title: 'Dizi: %50\\', index: 7 }
      }
    },
    ctx
  )
  expect(a).toContain('--no-playlist')
  expect(a).not.toContain('--playlist-items')
  expect(a.filter((_, i) => a[i - 1] === '--parse-metadata')).toEqual([
    'vidra Dizi\\: %%50:vidra (?P<playlist_title>.+)',
    'vidra 7:vidra (?P<playlist_index>.+)'
  ])
})
