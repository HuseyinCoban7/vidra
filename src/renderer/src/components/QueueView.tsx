import { memo, useState } from 'react'
import type { QueueItem, QueueStatus } from '../../../shared/types'
import { formatBytes, formatEta, siteName } from '../format'
import { tr } from '../i18n/tr'
import {
  IconAlert,
  IconCheck,
  IconDownload,
  IconFolder,
  IconPause,
  IconPlay,
  IconQueue,
  IconRadar,
  IconRetry,
  IconTrash
} from './Icons'
import { Thumb } from './Thumb'

type Props = { items: QueueItem[]; onRecapture: (id: string) => void }

const call = (p: Promise<unknown>): void => {
  p.catch((err) => console.warn('[queue] işlem başarısız:', err))
}

function sourceSite(item: QueueItem): string {
  const src = item.request.source
  const url = src.kind === 'sniffed' ? src.pageUrl : src.url
  return URL.canParse(url) ? siteName(new URL(url).host) : ''
}

const STATUS_ICON: Record<QueueStatus, (p: { size?: number }) => React.JSX.Element> = {
  queued: IconQueue,
  running: IconDownload,
  paused: IconPause,
  done: IconCheck,
  skipped: IconCheck,
  failed: IconAlert,
  'needs-recapture': IconRadar
}

export function QueueView({ items, onRecapture }: Props): React.JSX.Element {
  const [error, setError] = useState<string | null>(null)
  if (items.length === 0) {
    return (
      <div className="empty">
        <IconQueue size={32} />
        {tr.queue.empty}
      </div>
    )
  }
  const q = window.vidra.queue
  const has = (...s: QueueStatus[]): boolean => items.some((i) => s.includes(i.status))

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row wrap">
        <button
          className="btn"
          disabled={!has('running', 'queued')}
          onClick={() => call(q.pauseAll())}
        >
          <IconPause size={17} />
          {tr.queue.pauseAll}
        </button>
        <button className="btn" disabled={!has('paused')} onClick={() => call(q.resumeAll())}>
          <IconPlay size={17} />
          {tr.queue.resumeAll}
        </button>
        <span className="grow" />
        <button
          className="btn btn-ghost"
          disabled={!has('done', 'skipped')}
          onClick={() => call(q.clearFinished())}
        >
          <IconCheck size={17} />
          {tr.queue.clearFinished}
        </button>
      </div>
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {items.map((item) => (
        <QueueRow key={item.id} item={item} onRecapture={onRecapture} onError={setError} />
      ))}
    </div>
  )
}

/** memo: ilerleme geldiğinde yalnız o indirmenin satırı yeniden çizilir. */
const QueueRow = memo(function QueueRow({
  item,
  onRecapture,
  onError
}: {
  item: QueueItem
  onRecapture: (id: string) => void
  onError: (message: string | null) => void
}): React.JSX.Element {
  const q = window.vidra.queue
  const p = item.progress
  const percent = item.status === 'done' ? 100 : Math.round(p?.percent ?? 0)
  const showTape = item.status === 'running' || item.status === 'paused' || item.status === 'done'
  const Icon = STATUS_ICON[item.status]
  const meta: string[] = []
  if (item.status === 'running' && p) {
    meta.push(`%${percent}`)
    if (p.speed) meta.push(`${formatBytes(p.speed)}/s`)
    if (p.eta) meta.push(formatEta(p.eta))
  }
  if (item.status === 'paused' && p) meta.push(`%${percent}`)
  if (meta.length === 0) meta.push(sourceSite(item))
  return (
    <div className={`qitem ${item.status}`}>
      <Thumb src={item.request.thumbnail}>
        <Icon size={22} />
      </Thumb>
      <div className="row" style={{ minWidth: 0 }}>
        <span className="qtitle grow">{item.request.title}</span>
        <span className={`pill ${item.status}`}>
          <Icon size={13} />
          {tr.queue.status[item.status]}
        </span>
      </div>
      <div className="qactions">
        {(item.status === 'running' || item.status === 'queued') && (
          <button
            className="icon-btn"
            title={tr.queue.pause}
            onClick={() => call(q.pause(item.id))}
          >
            <IconPause size={18} />
          </button>
        )}
        {item.status === 'paused' && (
          <button
            className="icon-btn"
            title={tr.queue.resume}
            onClick={() => call(q.resume(item.id))}
          >
            <IconPlay size={18} />
          </button>
        )}
        {(item.status === 'failed' || item.status === 'skipped') && (
          <button
            className="icon-btn"
            title={item.status === 'skipped' ? tr.queue.redownload : tr.queue.retry}
            onClick={() => call(q.retry(item.id))}
          >
            <IconRetry size={18} />
          </button>
        )}
        {item.status === 'needs-recapture' && (
          <button className="btn btn-primary" onClick={() => onRecapture(item.id)}>
            {tr.queue.recapture}
          </button>
        )}
        {item.status === 'done' && item.filePath && (
          <button
            className="icon-btn"
            title={tr.queue.open}
            onClick={() =>
              call(
                window.vidra.history
                  .openFile(item.filePath!)
                  .then((ok) => onError(ok ? null : tr.queue.openFailed))
              )
            }
          >
            <IconPlay size={18} />
          </button>
        )}
        {item.status === 'done' && item.filePath && (
          <button
            className="icon-btn"
            title={tr.queue.showInFolder}
            onClick={() => call(window.vidra.history.showInFolder(item.filePath!))}
          >
            <IconFolder size={18} />
          </button>
        )}
        <button
          className="icon-btn danger"
          title={
            item.status === 'done' || item.status === 'skipped'
              ? tr.queue.remove
              : tr.queue.removeUnfinished
          }
          onClick={() => call(q.remove(item.id))}
        >
          <IconTrash size={18} />
        </button>
      </div>
      <div className="qmeta">
        {item.status === 'failed' && item.error ? (
          // Bilinen hata türlerinde Türkçe açıklama; yt-dlp'nin ham satırı ipucu olarak durur.
          <span className="bad" title={item.error.message}>
            {item.error.code === 'unknown' || item.error.code === 'live'
              ? item.error.message
              : tr.errors[item.error.code]}
          </span>
        ) : item.status === 'queued' && item.error ? (
          <span>{item.error.message}</span>
        ) : (
          meta.join('  ·  ')
        )}
      </div>
      {showTape && (
        <div
          className="tape"
          role="progressbar"
          aria-label={item.request.title}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  )
})
