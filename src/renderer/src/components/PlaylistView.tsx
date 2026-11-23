import { useState } from 'react'
import type { DownloadRequest, PlaylistInfo, Settings } from '../../../shared/types'
import { formatDuration } from '../format'
import { tr } from '../i18n/tr'

type Props = {
  info: PlaylistInfo
  settings: Settings
  onQueue: (reqs: DownloadRequest[]) => Promise<void>
}

const QUALITIES = [null, 2160, 1440, 1080, 720, 480] as const

export function PlaylistView({ info, settings, onQueue }: Props): React.JSX.Element {
  const [selected, setSelected] = useState<Set<number>>(
    () => new Set(info.entries.map((e) => e.index))
  )
  const [maxHeight, setMaxHeight] = useState<number | null>(null)
  const [audioOnly, setAudioOnly] = useState(false)
  const [langs, setLangs] = useState(settings.subtitleLangs.join(','))
  const [autoSubs, setAutoSubs] = useState(settings.autoSubs)
  const [busy, setBusy] = useState(false)

  function toggle(index: number): void {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  async function submit(): Promise<void> {
    const subtitleLangs = audioOnly
      ? []
      : langs
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean)
    const reqs: DownloadRequest[] = info.entries
      .filter((e) => selected.has(e.index))
      .map((e) => ({
        // expectId: sıra numarası kayarsa (listeye yeni video eklendi) yanlış bölüm inmesin, yt-dlp dursun.
        source: {
          kind: 'url',
          url: info.url,
          playlistIndex: e.index,
          ...(e.id && /^[\w.-]{1,64}$/.test(e.id) ? { expectId: e.id } : {})
        },
        title: e.title,
        mode: audioOnly ? 'audio' : 'av',
        videoFormatId: null,
        audioFormatId: null,
        maxHeight,
        container: settings.container,
        audioFormat: settings.audioFormat,
        subtitleLangs,
        autoSubs: autoSubs && subtitleLangs.length > 0,
        outputDir: '',
        template: ''
      }))
    setBusy(true)
    try {
      await onQueue(reqs)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="row">
          <strong className="grow">{info.title}</strong>
          <span className="muted">
            {info.entries.length} {tr.playlist.entries}
          </span>
        </div>
        <div className="row" style={{ margin: '8px 0' }}>
          <button onClick={() => setSelected(new Set(info.entries.map((e) => e.index)))}>
            {tr.playlist.selectAll}
          </button>
          <button onClick={() => setSelected(new Set())}>{tr.playlist.selectNone}</button>
        </div>
        <div className="list">
          {info.entries.map((e) => (
            <label key={e.index} className="list-item">
              <input
                type="checkbox"
                checked={selected.has(e.index)}
                onChange={() => toggle(e.index)}
              />
              <span className="muted">#{e.index}</span>
              <span className="grow">{e.title}</span>
              <span className="muted">{formatDuration(e.durationSec)}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="field">
          <span>{tr.playlist.quality}</span>
          <select
            value={maxHeight ?? ''}
            disabled={audioOnly}
            onChange={(e) => setMaxHeight(e.target.value === '' ? null : Number(e.target.value))}
          >
            {QUALITIES.map((q) => (
              <option key={q ?? 'best'} value={q ?? ''}>
                {q === null ? tr.playlist.best : `${q}p`}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span>{tr.playlist.langs}</span>
          <input
            type="text"
            value={langs}
            disabled={audioOnly}
            onChange={(e) => setLangs(e.target.value)}
          />
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={autoSubs}
            disabled={audioOnly}
            onChange={(e) => setAutoSubs(e.target.checked)}
          />
          {tr.playlist.autoSubs}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={audioOnly}
            onChange={(e) => setAudioOnly(e.target.checked)}
          />
          {tr.options.audioOnly}
        </label>
      </div>

      <div className="row">
        <span className="grow" />
        <button
          className="primary"
          disabled={busy || selected.size === 0}
          onClick={() => void submit()}
        >
          {tr.playlist.downloadSelected} ({selected.size})
        </button>
      </div>
    </div>
  )
}
