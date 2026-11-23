import type { QueueItem } from '../../../shared/types'
import { formatBytes, formatEta } from '../format'
import { tr } from '../i18n/tr'

type Props = { items: QueueItem[]; onRecapture: (id: string) => void }

const call = (p: Promise<unknown>): void => {
  p.catch((err) => console.warn('[queue] işlem başarısız:', err))
}

export function QueueView({ items, onRecapture }: Props): React.JSX.Element {
  if (items.length === 0) return <p className="muted">{tr.queue.empty}</p>
  const q = window.vidra.queue

  return (
    <div className="stack">
      {items.map((item) => {
        const p = item.progress
        const percent = item.status === 'done' ? 100 : Math.round(p?.percent ?? 0)
        const showBar =
          item.status === 'running' || item.status === 'paused' || item.status === 'done'
        return (
          <div key={item.id} className="card queue-item">
            <div className="row">
              <strong className="grow">{item.request.title}</strong>
              <span className={`status-${item.status}`}>{tr.queue.status[item.status]}</span>
            </div>
            {showBar && (
              <div className="progress">
                <div style={{ width: `${percent}%` }} />
              </div>
            )}
            <div className="row wrap">
              {item.status === 'running' && p && (
                <span className="muted grow">
                  %{percent}
                  {p.speed ? ` · ${formatBytes(p.speed)}/s` : ''}
                  {p.eta ? ` · ${formatEta(p.eta)}` : ''}
                </span>
              )}
              {item.status === 'failed' && item.error && (
                <span className="error grow">{item.error.message}</span>
              )}
              {item.status !== 'running' && item.status !== 'failed' && <span className="grow" />}
              {(item.status === 'running' || item.status === 'queued') && (
                <button onClick={() => call(q.pause(item.id))}>{tr.queue.pause}</button>
              )}
              {item.status === 'paused' && (
                <button onClick={() => call(q.resume(item.id))}>{tr.queue.resume}</button>
              )}
              {(item.status === 'failed' || item.status === 'skipped') && (
                <button onClick={() => call(q.retry(item.id))}>{tr.queue.retry}</button>
              )}
              {item.status === 'needs-recapture' && (
                <button className="primary" onClick={() => onRecapture(item.id)}>
                  {tr.queue.recapture}
                </button>
              )}
              {item.status === 'done' && item.filePath && (
                <button onClick={() => call(window.vidra.history.showInFolder(item.filePath!))}>
                  {tr.queue.showInFolder}
                </button>
              )}
              <button className="danger" onClick={() => call(q.remove(item.id))}>
                {tr.queue.remove}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
