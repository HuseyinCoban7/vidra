import type { SniffedStream } from '../../../shared/types'
import { formatBytes } from '../format'
import { tr } from '../i18n/tr'

type Props = {
  streams: SniffedStream[]
  recapture: boolean
  busyId: string | null
  onUse: (stream: SniffedStream) => void
  onClose: () => void
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

export function SnifferPanel({
  streams,
  recapture,
  busyId,
  onUse,
  onClose
}: Props): React.JSX.Element {
  return (
    <div className="card">
      <h3>{tr.sniffer.title}</h3>
      <p className="muted">{recapture ? tr.sniffer.recaptureHint : tr.sniffer.hint}</p>
      {streams.length === 0 ? (
        <p className="muted">{tr.sniffer.empty}</p>
      ) : (
        <div className="list">
          {streams.map((s) => (
            <div key={s.id} className="list-item">
              <span className="badge-kind">{tr.sniffer.kinds[s.kind]}</span>
              <span className="grow mono" title={s.url}>
                {hostOf(s.url)}
              </span>
              <span className="muted">{s.sizeBytes !== null ? formatBytes(s.sizeBytes) : ''}</span>
              <button disabled={busyId !== null} onClick={() => onUse(s)}>
                {recapture ? tr.sniffer.attach : tr.sniffer.use}
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={onClose}>{tr.sniffer.close}</button>
      </div>
    </div>
  )
}
