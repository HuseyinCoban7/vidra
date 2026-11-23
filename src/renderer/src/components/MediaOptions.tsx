import { useMemo, useState } from 'react'
import type {
  DownloadRequest,
  MediaInfo,
  Settings,
  Source,
  SubtitleTrack,
  VideoFormat
} from '../../../shared/types'
import {
  audioLabel,
  codecLabel,
  dedupeAudio,
  dedupeVideo,
  formatBytes,
  formatDuration
} from '../format'
import { tr } from '../i18n/tr'
import { IconDownload, IconMusic } from './Icons'

type Props = {
  info: MediaInfo
  source: Source
  settings: Settings
  privateMode: boolean
  onQueue: (req: DownloadRequest) => Promise<void>
}

const subKey = (s: SubtitleTrack): string => `${s.lang}|${s.auto ? 1 : 0}`

/** `markAudio`: listede hem sesli hem sessiz biçim varsa sesli olanlar ayırt edilsin. */
function frameText(f: VideoFormat, markAudio: boolean): { res: string; sub: string } {
  const res = f.height ? `${f.height}p` : f.ext.toUpperCase()
  const parts: string[] = []
  if (f.fps && f.fps > 30) parts.push(`${Math.round(f.fps)} fps`)
  if (f.vcodec) parts.push(codecLabel(f.vcodec))
  if (markAudio && f.hasAudio) parts.push(tr.options.withAudio)
  parts.push(f.sizeBytes !== null ? `~${formatBytes(f.sizeBytes)}` : tr.options.unknownSize)
  return { res, sub: parts.join(' · ') }
}

export function MediaOptions({
  info,
  source,
  settings,
  privateMode,
  onQueue
}: Props): React.JSX.Element {
  // Aynı görünen tekrarlar elenir (ör. YouTube aynı 240p H264 için birçok akış listeler).
  const videoFormats = useMemo(() => dedupeVideo(info.videoFormats), [info])
  const audioFormats = useMemo(() => dedupeAudio(info.audioFormats), [info])
  const noVideo = videoFormats.length === 0
  const markAudio = videoFormats.some((f) => f.hasAudio) && videoFormats.some((f) => !f.hasAudio)
  const defaultAudio = (hasAudio: boolean | undefined): string =>
    hasAudio ? '' : (audioFormats[0]?.id ?? '')

  const [videoId, setVideoId] = useState<string>(videoFormats[0]?.id ?? '')
  // '' = videonun kendi sesi (ya da ses akışı yok)
  const [audioId, setAudioId] = useState<string>(defaultAudio(videoFormats[0]?.hasAudio))
  const [subs, setSubs] = useState<Set<string>>(
    () =>
      new Set(
        info.subtitles
          .filter((s) => settings.subtitleLangs.includes(s.lang) && (!s.auto || settings.autoSubs))
          .map(subKey)
      )
  )
  const [container, setContainer] = useState(settings.container)
  const [audioOnly, setAudioOnly] = useState(noVideo)
  const [audioFormat, setAudioFormat] = useState(settings.audioFormat)
  const [title, setTitle] = useState(info.title)
  const [busy, setBusy] = useState(false)

  const selectedVideo = videoFormats.find((f) => f.id === videoId)
  const ownAudioAllowed = selectedVideo?.hasAudio === true

  function pickVideo(id: string): void {
    setVideoId(id)
    setAudioId(defaultAudio(videoFormats.find((f) => f.id === id)?.hasAudio))
  }

  function toggleSub(s: SubtitleTrack): void {
    setSubs((prev) => {
      const next = new Set(prev)
      const key = subKey(s)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function submit(): Promise<void> {
    const chosen = info.subtitles.filter((s) => subs.has(subKey(s)))
    const req: DownloadRequest = {
      source,
      title: title.trim() || info.title,
      mode: audioOnly ? 'audio' : 'av',
      videoFormatId: audioOnly ? null : videoId || null,
      audioFormatId: audioOnly ? null : audioId || null,
      maxHeight: null,
      container,
      audioFormat,
      subtitleLangs: audioOnly ? [] : [...new Set(chosen.map((s) => s.lang))],
      autoSubs: !audioOnly && chosen.some((s) => s.auto),
      outputDir: '',
      template: ''
    }
    setBusy(true)
    try {
      await onQueue(req)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <section className="panel media">
        {info.thumbnail && !privateMode ? (
          <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="noimg" />
        )}
        <div>
          <h2>{info.title}</h2>
          <div className="meta">
            {[formatDuration(info.durationSec), info.extractor].filter(Boolean).join('  ·  ')}
          </div>
          <label className="field">
            <span>{tr.options.titleLabel}</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </div>
      </section>

      {!audioOnly && !noVideo && (
        <section className="panel">
          <div className="panel-title">{tr.options.video}</div>
          <div className="frames">
            {videoFormats.map((f) => {
              const t = frameText(f, markAudio)
              return (
                <button
                  key={f.id}
                  type="button"
                  className="frame"
                  aria-pressed={videoId === f.id}
                  onClick={() => pickVideo(f.id)}
                >
                  <span className="res">{t.res}</span>
                  <span className="sub">{t.sub}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {!audioOnly && (ownAudioAllowed || audioFormats.length > 0) && (
        <section className="panel">
          <div className="panel-title">{tr.options.audio}</div>
          <div className="chips">
            {ownAudioAllowed && (
              <button
                type="button"
                className="chip"
                aria-pressed={audioId === ''}
                onClick={() => setAudioId('')}
              >
                {tr.options.ownAudio}
              </button>
            )}
            {audioFormats.map((f) => (
              <button
                key={f.id}
                type="button"
                className="chip"
                aria-pressed={audioId === f.id}
                onClick={() => setAudioId(f.id)}
              >
                {audioLabel(f)}
              </button>
            ))}
          </div>
        </section>
      )}

      {!audioOnly && (
        <section className="panel">
          <div className="panel-title">
            {tr.options.subtitles}
            <span className="hint">{tr.options.subtitlesHint}</span>
          </div>
          {info.subtitles.length === 0 ? (
            <span className="muted">{tr.options.noSubtitles}</span>
          ) : (
            <div className="chips">
              {info.subtitles.map((s) => (
                <button
                  key={subKey(s)}
                  type="button"
                  className="chip"
                  aria-pressed={subs.has(subKey(s))}
                  onClick={() => toggleSub(s)}
                >
                  {s.name}
                  {s.auto && <span className="tag">{tr.options.auto}</span>}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="actionbar">
        {!audioOnly && (
          <div className="segmented" role="group" aria-label={tr.options.container}>
            {(['mkv', 'mp4'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={container === c}
                onClick={() => setContainer(c)}
              >
                {c.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <label className="switch">
          <input
            type="checkbox"
            checked={audioOnly}
            disabled={noVideo}
            onChange={(e) => setAudioOnly(e.target.checked)}
          />
          <IconMusic size={16} />
          {tr.options.audioOnly}
        </label>
        {audioOnly && (
          <div className="segmented" role="group" aria-label={tr.settings.audioFormat}>
            {(['mp3', 'm4a'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={audioFormat === c}
                onClick={() => setAudioFormat(c)}
              >
                {c.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <span className="grow" />
        <button className="btn btn-primary btn-big" disabled={busy} onClick={() => void submit()}>
          <IconDownload size={18} />
          {busy ? tr.options.adding : tr.options.download}
        </button>
      </div>
    </div>
  )
}
