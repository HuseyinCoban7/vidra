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
  formatDuration,
  groupByHeight,
  siteName
} from '../format'
import { tr } from '../i18n/tr'
import { AUDIO_FORMATS, CONTAINERS } from '../choices'
import { Segmented } from './Controls'
import { IconChevron, IconDownload, IconMusic } from './Icons'
import { Thumb } from './Thumb'

type Props = {
  info: MediaInfo
  source: Source
  settings: Settings
  onQueue: (req: DownloadRequest) => Promise<void>
}

const subKey = (s: SubtitleTrack): string => `${s.lang}|${s.auto ? 1 : 0}`

/** Kapalı listede el ile eklenmiş altyazıların en çok bu kadarı görünür (YouTube 150+ dil sunabiliyor). */
const SUBS_SHOWN = 12

/** Açılan bölüm alttaki sabit çubuğun arkasında kalmasın. */
const reveal = (el: HTMLElement | null): void => el?.scrollIntoView({ block: 'nearest' })

const resLabel = (f: VideoFormat): string => (f.height ? `${f.height}p` : f.ext.toUpperCase())
const sizeLabel = (f: VideoFormat): string =>
  f.sizeBytes !== null ? `~${formatBytes(f.sizeBytes)}` : tr.options.unknownSize

/** `markAudio`: listede hem sesli hem sessiz biçim varsa sesli olanlar ayırt edilsin. */
function variantLabel(f: VideoFormat, markAudio: boolean): string {
  const parts: string[] = []
  parts.push(f.vcodec ? codecLabel(f.vcodec) : f.ext.toUpperCase())
  if (f.fps && f.fps > 30) parts.push(`${Math.round(f.fps)} fps`)
  if (markAudio && f.hasAudio) parts.push(tr.options.withAudio)
  parts.push(sizeLabel(f))
  return parts.join(' · ')
}

export function MediaOptions({ info, source, settings, onQueue }: Props): React.JSX.Element {
  // Aynı görünen tekrarlar elenir (ör. YouTube aynı 240p H264 için birçok akış listeler).
  const videoFormats = useMemo(() => dedupeVideo(info.videoFormats), [info])
  const groups = useMemo(() => groupByHeight(videoFormats), [videoFormats])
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
  const [initialSubs] = useState(subs)
  const [allSubs, setAllSubs] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const [container, setContainer] = useState(settings.container)
  const [audioOnly, setAudioOnly] = useState(noVideo)
  const [audioFormat, setAudioFormat] = useState(settings.audioFormat)
  const [title, setTitle] = useState(info.title)
  const [busy, setBusy] = useState(false)

  const selectedVideo = videoFormats.find((f) => f.id === videoId)
  const variants = groups.find((g) => g.some((f) => f.id === videoId)) ?? []
  const manualSubs = info.subtitles.filter((s) => !s.auto).slice(0, SUBS_SHOWN)
  // Tercih edilen dillerin otomatik altyazısı da kapalı listede durur.
  const shownSubs = allSubs
    ? info.subtitles
    : info.subtitles.filter(
        (s) =>
          manualSubs.includes(s) ||
          settings.subtitleLangs.includes(s.lang) ||
          subs.has(subKey(s)) ||
          initialSubs.has(subKey(s))
      )
  const hiddenSubs = info.subtitles.length - shownSubs.length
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
      template: '',
      ...(info.thumbnail ? { thumbnail: info.thumbnail } : {})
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
        <Thumb src={info.thumbnail}>
          <IconDownload size={28} />
        </Thumb>
        <div>
          <h2>{info.title}</h2>
          <div className="meta">
            {[formatDuration(info.durationSec), siteName(info.extractor)]
              .filter(Boolean)
              .join('  ·  ')}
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
            {groups.map((group) => {
              // Seçili kutu seçilen codec'in, diğerleri varsayılan biçimin boyutunu gösterir.
              const picked = group.find((f) => f.id === videoId)
              const f = picked ?? group[0]
              return (
                <button
                  key={group[0].id}
                  type="button"
                  className="frame"
                  aria-pressed={picked !== undefined}
                  onClick={() => !picked && pickVideo(group[0].id)}
                >
                  <span className="res">{resLabel(f)}</span>
                  <span className="sub">
                    {f.fps && f.fps > 30 ? `${Math.round(f.fps)} fps · ` : ''}
                    {sizeLabel(f)}
                  </span>
                </button>
              )
            })}
          </div>
          {groups.some((g) => g.length > 1) && (
            <div className="advanced">
              <button
                type="button"
                className="disclosure"
                aria-expanded={advanced}
                onClick={() => setAdvanced((v) => !v)}
              >
                <IconChevron size={16} />
                {tr.options.advanced}
              </button>
              {advanced && (
                <div className="advanced-body" ref={reveal}>
                  <div className="chips">
                    {variants.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="chip"
                        aria-pressed={videoId === f.id}
                        onClick={() => pickVideo(f.id)}
                      >
                        {variantLabel(f, markAudio)}
                      </button>
                    ))}
                  </div>
                  <p className="qmeta">{tr.options.codecHint}</p>
                </div>
              )}
            </div>
          )}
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
              {shownSubs.map((s) => (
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
              {(hiddenSubs > 0 || allSubs) && (
                <button type="button" className="chip more" onClick={() => setAllSubs((v) => !v)}>
                  {allSubs ? tr.options.lessSubs : tr.options.moreSubs(hiddenSubs)}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      <div className="actionbar">
        {!audioOnly && (
          <Segmented
            label={tr.options.container}
            value={container}
            options={CONTAINERS}
            onChange={setContainer}
          />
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
          <Segmented
            label={tr.settings.audioFormat}
            value={audioFormat}
            options={AUDIO_FORMATS}
            onChange={setAudioFormat}
          />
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
