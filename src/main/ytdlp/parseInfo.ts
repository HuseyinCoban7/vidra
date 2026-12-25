import type {
  AnalyzeResult,
  AudioFormat,
  PlaylistEntry,
  SubtitleTrack,
  VideoFormat
} from '../../shared/types'

type Raw = Record<string, unknown>

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const desc = (a: number | null, b: number | null): number => (b ?? -1) - (a ?? -1)

function parseSubtitles(info: Raw): SubtitleTrack[] {
  const out: SubtitleTrack[] = []
  const collect = (src: unknown, auto: boolean): void => {
    if (!isObj(src)) return
    for (const [lang, tracks] of Object.entries(src)) {
      if (lang === 'live_chat') continue
      const first = Array.isArray(tracks) && isObj(tracks[0]) ? tracks[0] : null
      out.push({ lang, name: str(first?.name) ?? lang, auto })
    }
  }
  collect(info.subtitles, false)
  collect(info.automatic_captions, true)
  return out
}

/**
 * Girdinin kendi video adresi. Yalnız düz video bağlantıları: `url_transparent` girdiler bilgisini listeden
 * alır, iç içe listeler (Tab/Playlist) tek video değildir; onlar liste adresi ve sırasıyla indirilir.
 */
function directUrl(e: Raw): string | null {
  const url = str(e.url)
  if (e._type !== 'url' || !url || !/^https?:\/\//i.test(url)) return null
  return /(Tab|Playlist)$/i.test(str(e.ie_key) ?? '') ? null : url
}

/** Listedeki satır için küçük bir resim yeter: 480 pikseli aşmayan en büyüğü, yoksa ilki. */
function smallThumbnail(e: Raw): string | null {
  const list = (Array.isArray(e.thumbnails) ? e.thumbnails : []).filter(isObj)
  const small = list
    .filter((t) => (num(t.width) ?? 0) <= 480 && str(t.url))
    .sort((a, b) => desc(num(a.width), num(b.width)))
  return str(small[0]?.url) ?? str(list[0]?.url) ?? str(e.thumbnail)
}

function parsePlaylist(info: Raw, url: string): AnalyzeResult {
  const entries: PlaylistEntry[] = []
  const raw = Array.isArray(info.entries) ? info.entries : []

  // Kanal kökü (ör. youtube.com/@kanal): girdiler video değil, sekme listeleridir (Videos/Live/Shorts).
  // "Videos" sekmesini (yoksa ilkini) seçip onun videolarıyla ve adresiyle devam ederiz.
  const objects = raw.filter(isObj)
  if (objects.length > 0 && objects.every((e) => e._type === 'playlist')) {
    const tab =
      objects.find((e) => str(e.webpage_url)?.replace(/\/$/, '').endsWith('/videos')) ?? objects[0]
    return parsePlaylist(tab, str(tab.webpage_url) ?? url)
  }

  raw.forEach((e, i) => {
    if (!isObj(e)) return // yt-dlp bazen erişilemeyen girdiyi null bırakır; sıra korunur
    // Canlı/yaklaşan yayınlar desteklenmiyor (sonsuz kayıt olurdu); sıra numarası korunur.
    if (e.live_status === 'is_live' || e.live_status === 'is_upcoming') return
    const index = i + 1
    entries.push({
      index,
      id: str(e.id),
      url: directUrl(e),
      title: str(e.title) ?? `#${index}`,
      durationSec: num(e.duration),
      thumbnail: smallThumbnail(e)
    })
  })
  return { kind: 'playlist', url, title: str(info.title) ?? url, entries }
}

export function parseInfoJson(json: unknown, url: string): AnalyzeResult {
  if (!isObj(json)) return { kind: 'error', code: 'unknown', message: 'Geçersiz yanıt' }
  if (json._type === 'playlist') return parsePlaylist(json, url)
  if (json.is_live === true || json.live_status === 'is_live') {
    return { kind: 'error', code: 'live', message: 'Canlı yayınlar desteklenmiyor' }
  }

  const videoFormats: VideoFormat[] = []
  const audioFormats: AudioFormat[] = []
  const formats = Array.isArray(json.formats) ? json.formats : []
  for (const f of formats) {
    if (!isObj(f) || f.ext === 'mhtml') continue // mhtml = storyboard
    const id = str(f.format_id)
    if (!id) continue
    const ext = str(f.ext) ?? ''
    const vcodec = str(f.vcodec)
    const acodec = str(f.acodec)
    const sizeBytes = num(f.filesize) ?? num(f.filesize_approx)
    if (vcodec !== 'none') {
      videoFormats.push({
        id,
        height: num(f.height),
        fps: num(f.fps),
        vcodec,
        ext,
        sizeBytes,
        tbr: num(f.tbr),
        hasAudio: acodec !== 'none'
      })
    } else if (acodec !== 'none') {
      audioFormats.push({ id, acodec, abr: num(f.abr), language: str(f.language), ext, sizeBytes })
    }
  }
  videoFormats.sort((a, b) => desc(a.height, b.height) || desc(a.fps, b.fps) || desc(a.tbr, b.tbr))
  audioFormats.sort((a, b) => desc(a.abr, b.abr))

  if (videoFormats.length === 0 && audioFormats.length === 0) {
    return { kind: 'error', code: 'unsupported', message: 'İndirilebilir format bulunamadı' }
  }
  return {
    kind: 'video',
    id: str(json.id) ?? '',
    url,
    title: str(json.title) ?? url,
    durationSec: num(json.duration),
    thumbnail: str(json.thumbnail),
    extractor: str(json.extractor_key) ?? str(json.extractor) ?? 'generic',
    videoFormats,
    audioFormats,
    subtitles: parseSubtitles(json)
  }
}
