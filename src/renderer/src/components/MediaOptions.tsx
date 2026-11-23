import { useMemo, useState } from 'react'
import type {
  DownloadRequest,
  MediaInfo,
  Settings,
  Source,
  SubtitleTrack
} from '../../../shared/types'
import { audioLabel, dedupeAudio, dedupeVideo, formatDuration, videoLabel } from '../format'
import { tr } from '../i18n/tr'

type Props = {
  info: MediaInfo
  source: Source
  settings: Settings
  onQueue: (req: DownloadRequest) => Promise<void>
}

const subKey = (s: SubtitleTrack): string => `${s.lang}|${s.auto ? 1 : 0}`

export function MediaOptions({ info, source, settings, onQueue }: Props): React.JSX.Element {
  // Aynı görünen tekrarlar elenir (ör. YouTube aynı 240p H264 için birçok akış listeler).
  const videoFormats = useMemo(() => dedupeVideo(info.videoFormats), [info])
  const audioFormats = useMemo(() => dedupeAudio(info.audioFormats), [info])
  const noVideo = videoFormats.length === 0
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
      <div className="card media-head">
        {info.thumbnail && <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" />}
        <div className="grow">
          <div className="row">
            <strong className="grow">{info.title}</strong>
          </div>
          <div className="muted">
            {formatDuration(info.durationSec)} {info.extractor}
          </div>
          <label className="row" style={{ marginTop: 8 }}>
            <span className="muted">{tr.options.titleLabel}</span>
            <input
              type="text"
              className="grow"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </div>
      </div>

      {!audioOnly && !noVideo && (
        <div className="card">
          <h3>{tr.options.video}</h3>
          <div className="choices">
            {videoFormats.map((f) => (
              <label key={f.id}>
                <input
                  type="radio"
                  name="video"
                  checked={videoId === f.id}
                  onChange={() => pickVideo(f.id)}
                />
                {videoLabel(f)}
              </label>
            ))}
          </div>
        </div>
      )}

      {!audioOnly && (ownAudioAllowed || audioFormats.length > 0) && (
        <div className="card">
          <h3>{tr.options.audio}</h3>
          <div className="choices">
            {ownAudioAllowed && (
              <label>
                <input
                  type="radio"
                  name="audio"
                  checked={audioId === ''}
                  onChange={() => setAudioId('')}
                />
                {tr.options.ownAudio}
              </label>
            )}
            {audioFormats.map((f) => (
              <label key={f.id}>
                <input
                  type="radio"
                  name="audio"
                  checked={audioId === f.id}
                  onChange={() => setAudioId(f.id)}
                />
                {audioLabel(f)}
              </label>
            ))}
          </div>
        </div>
      )}

      {!audioOnly && (
        <div className="card">
          <h3>{tr.options.subtitles}</h3>
          {info.subtitles.length === 0 ? (
            <span className="muted">{tr.options.noSubtitles}</span>
          ) : (
            <div className="choices">
              {info.subtitles.map((s) => (
                <label key={subKey(s)}>
                  <input
                    type="checkbox"
                    checked={subs.has(subKey(s))}
                    onChange={() => toggleSub(s)}
                  />
                  {s.name}
                  {s.auto ? ` (${tr.options.auto})` : ''}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card row wrap">
        {!audioOnly && (
          <label className="row">
            <span className="muted">{tr.options.container}</span>
            <select
              value={container}
              onChange={(e) => setContainer(e.target.value as 'mkv' | 'mp4')}
            >
              <option value="mkv">MKV</option>
              <option value="mp4">MP4</option>
            </select>
          </label>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={audioOnly}
            disabled={noVideo}
            onChange={(e) => setAudioOnly(e.target.checked)}
          />
          {tr.options.audioOnly}
        </label>
        {audioOnly && (
          <select
            value={audioFormat}
            onChange={(e) => setAudioFormat(e.target.value as 'mp3' | 'm4a')}
          >
            <option value="mp3">MP3</option>
            <option value="m4a">M4A</option>
          </select>
        )}
        <span className="grow" />
        <button className="primary" disabled={busy} onClick={() => void submit()}>
          {busy ? tr.options.adding : tr.options.download}
        </button>
      </div>
    </div>
  )
}
