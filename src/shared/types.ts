export type VideoFormat = {
  id: string
  height: number | null
  fps: number | null
  vcodec: string | null
  ext: string
  sizeBytes: number | null
  tbr: number | null
  hasAudio: boolean
}
export type AudioFormat = {
  id: string
  acodec: string | null
  abr: number | null
  language: string | null
  ext: string
  sizeBytes: number | null
}
export type SubtitleTrack = { lang: string; name: string; auto: boolean }
export type MediaInfo = {
  kind: 'video'
  id: string
  url: string
  title: string
  durationSec: number | null
  thumbnail: string | null
  extractor: string
  videoFormats: VideoFormat[]
  audioFormats: AudioFormat[]
  subtitles: SubtitleTrack[]
}
export type PlaylistEntry = {
  index: number
  /** yt-dlp video kimliği: indirirken beklenen video ile gelen aynı mı diye doğrulanır. */
  id: string | null
  /** Videonun kendi adresi; doğrudan indirilemiyorsa null (liste adresi ve sırasıyla indirilir). */
  url: string | null
  title: string
  durationSec: number | null
  thumbnail: string | null
}
export type PlaylistInfo = {
  kind: 'playlist'
  url: string
  title: string
  entries: PlaylistEntry[]
}
export type ErrorCode = 'unsupported' | 'login-required' | 'drm' | 'live' | 'network' | 'unknown'
export type AnalyzeError = { kind: 'error'; code: ErrorCode; message: string }
export type AnalyzeResult = MediaInfo | PlaylistInfo | AnalyzeError

export type Source =
  | {
      kind: 'url'
      url: string
      /** `url` listenin adresi: bu sıradaki video iner, expectId ile doğrulanır. */
      playlistIndex?: number
      expectId?: string
      /** `url` videonun kendi adresi: liste adı ve sırası yalnız dosya adı şablonu içindir. */
      playlist?: { title: string; index: number }
    }
  | { kind: 'sniffed'; streamId: string; url: string; pageUrl: string }
export type DownloadRequest = {
  source: Source
  title: string
  mode: 'av' | 'audio'
  videoFormatId: string | null
  audioFormatId: string | null
  maxHeight: number | null // yalnız format id yoksa kullanılır
  container: 'mkv' | 'mp4'
  audioFormat: 'mp3' | 'm4a'
  subtitleLangs: string[]
  autoSubs: boolean
  outputDir: string
  template: string
  /** Kuyruk ve geçmişte gösterilen küçük resmin adresi (yalnız https). */
  thumbnail?: string
}
export type Progress = {
  percent: number | null
  downloadedBytes: number | null
  totalBytes: number | null
  speed: number | null
  eta: number | null
  status: string
}
export type QueueStatus =
  'queued' | 'running' | 'paused' | 'done' | 'skipped' | 'failed' | 'needs-recapture'
export type QueueItem = {
  id: string
  request: DownloadRequest
  status: QueueStatus
  progress: Progress | null
  error: { code: ErrorCode; message: string } | null
  filePath: string | null
  /** İnecek dosyanın yolu (uzantı değişebilir): kaldırınca yarım dosyaları bulmak için. */
  destPath?: string | null
  createdAt: number
}
/** Kuyruktaki değişiklik: yalnız değişen öğeler gönderilir (uzun listede her seferinde tümü değil). */
export type QueueDelta = { items: QueueItem[]; removed: string[] }
export type HistoryEntry = {
  id: string
  title: string
  site: string
  url: string
  filePath: string
  urlHash: string
  finishedAt: number
  thumbnail?: string
}
/** Arayüze giden kayıt: `missing` dosyanın artık yerinde olmadığını söyler. */
export type HistoryItem = HistoryEntry & { missing: boolean }
export type Theme = 'system' | 'dark' | 'light'
export type Settings = {
  outputDir: string
  container: 'mkv' | 'mp4'
  audioFormat: 'mp3' | 'm4a'
  concurrency: number
  templatePreset: 'default' | 'series' | 'plain' | 'custom'
  customTemplate: string
  subtitleLangs: string[]
  autoSubs: boolean
  /** aria2c kuruluysa dosyaları çok bağlantıyla indir. */
  speedBoost: boolean
  /** Dosya başına bağlantı / paralel parça sayısı (1–16). */
  connections: number
  /** Pencere kapatılınca indirme sürüyorsa uygulama tepside çalışmaya devam eder. */
  backgroundDownloads: boolean
  /** Pencere odaklanınca panodaki video bağlantısını önerir. */
  clipboardSuggest: boolean
  /** 'system': Windows'un açık/koyu ayarını izler. */
  theme: Theme
}
/** aria2c isteğe bağlıdır (hızlandırıcı); diğer üçü uygulamanın çalışması için gerekir. */
export type BinaryName = 'yt-dlp' | 'ffmpeg' | 'deno' | 'aria2c'
export type BinaryStatus = {
  name: BinaryName
  installed: boolean
  version: string | null
  latest: string | null
}
export type SniffedStream = {
  id: string
  url: string
  kind: 'hls' | 'dash' | 'file'
  sizeBytes: number | null
}
