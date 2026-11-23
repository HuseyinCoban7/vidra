import type { QueueItem, QueueStatus } from '../../../shared/types'
import { formatBytes, formatEta } from '../format'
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

type Props = { items: QueueItem[]; onRecapture: (id: string) => void }

const call = (p: Promise<unknown>): void => {
  p.catch((err) => console.warn('[queue] işlem başarısız:', err))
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
  if (items.length === 0) {
    return (
      <div className="empty">
        <IconQueue size={32} />
        {tr.queue.empty}
      </div>
    )
  }
  const q = window.vidra.queue

  return (
    <div className="stack" style={{ gap: 12 }}>
      {items.map((item) => {
        const p = item.progress
        const percent = item.status === 'done' ? 100 : Math.round(p?.percent ?? 0)
        const showTape =
          item.status === 'running' || item.status === 'paused' || item.status === 'done'
        const Icon = STATUS_ICON[item.status]
        const meta: string[] = []
        if (item.status === 'running' && p) {
          meta.push(`%${percent}`)
          if (p.speed) meta.push(`${formatBytes(p.speed)}/s`)
          if (p.eta) meta.push(formatEta(p.eta))
        }
        return (
          <div key={item.id} className={`qitem ${item.status}`}>
            <div className="qicon">
              <Icon size={20} />
            </div>
            <div className="row" style={{ minWidth: 0 }}>
              <span className="qtitle grow">{item.request.title}</span>
              {item.request.private && <span className="pill private">{tr.privacy.badge}</span>}
              <span className={`pill ${item.status}`}>{tr.queue.status[item.status]}</span>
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
                  title={tr.queue.showInFolder}
                  onClick={() => call(window.vidra.history.showInFolder(item.filePath!))}
                >
                  <IconFolder size={18} />
                </button>
              )}
              <button
                className="icon-btn danger"
                title={tr.queue.remove}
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
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div style={{ width: `${percent}%` }} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
