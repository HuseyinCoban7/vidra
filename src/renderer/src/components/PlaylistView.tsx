import { useState } from 'react'
import type { DownloadRequest, PlaylistInfo, Settings } from '../../../shared/types'
import { formatDuration } from '../format'
import { tr } from '../i18n/tr'
import { IconDownload, IconMusic } from './Icons'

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
  const [langs, setLangs] = useState(settings.subtitleLangs.join(', '))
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
        // Videonun kendi adresi varsa o iner: her bölümde liste yeniden çekilmez, sıra kayması etkilemez.
        // Yoksa liste adresi + sıra; expectId sıra kaydıysa yanlış bölümün inmesini önler.
        source: e.url
          ? { kind: 'url', url: e.url, playlist: { title: info.title, index: e.index } }
          : {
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
        template: '',
        ...(e.thumbnail ? { thumbnail: e.thumbnail } : {})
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
      <section className="panel">
        <div className="row" style={{ marginBottom: 12 }}>
          <div className="grow">
            <h2>{info.title}</h2>
            <div className="muted">{tr.playlist.entries(info.entries.length)}</div>
          </div>
          <button
            className="btn btn-ghost"
            onClick={() => setSelected(new Set(info.entries.map((e) => e.index)))}
          >
            {tr.playlist.selectAll}
          </button>
          <button className="btn btn-ghost" onClick={() => setSelected(new Set())}>
            {tr.playlist.selectNone}
          </button>
        </div>
        <div className="rows">
          {info.entries.map((e) => (
            <label key={e.index} className="rowitem check">
              <input
                type="checkbox"
                checked={selected.has(e.index)}
                onChange={() => toggle(e.index)}
              />
              <span className="idx">{e.index}</span>
              <span className="grow">{e.title}</span>
              <span className="muted">{formatDuration(e.durationSec)}</span>
            </label>
          ))}
        </div>
      </section>

      {!audioOnly && (
        <section className="panel">
          <div className="panel-title">{tr.playlist.quality}</div>
          <div className="chips" style={{ marginBottom: 16 }}>
            {QUALITIES.map((q) => (
              <button
                key={q ?? 'best'}
                type="button"
                className="chip"
                aria-pressed={maxHeight === q}
                onClick={() => setMaxHeight(q)}
              >
                {q === null ? tr.playlist.best : `${q}p`}
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 18 }}>
            <label className="field grow">
              <span>{tr.playlist.langs}</span>
              <input
                className="input"
                value={langs}
                placeholder={tr.playlist.langsHint}
                onChange={(e) => setLangs(e.target.value)}
              />
            </label>
            <label className="switch" style={{ alignSelf: 'end', height: 38 }}>
              <input
                type="checkbox"
                checked={autoSubs}
                onChange={(e) => setAutoSubs(e.target.checked)}
              />
              {tr.playlist.autoSubs}
            </label>
          </div>
        </section>
      )}

      <div className="actionbar">
        <label className="switch">
          <input
            type="checkbox"
            checked={audioOnly}
            onChange={(e) => setAudioOnly(e.target.checked)}
          />
          <IconMusic size={16} />
          {tr.options.audioOnly}
        </label>
        <span className="grow" />
        <button
          className="btn btn-primary btn-big"
          disabled={busy || selected.size === 0}
          onClick={() => void submit()}
        >
          <IconDownload size={18} />
          {tr.playlist.downloadSelected(selected.size)}
        </button>
      </div>
    </div>
  )
}
