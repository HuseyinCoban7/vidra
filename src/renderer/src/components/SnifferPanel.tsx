import type { SniffedStream } from '../../../shared/types'
import { formatBytes } from '../format'
import { tr } from '../i18n/tr'
import { IconClose, IconRadar } from './Icons'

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
    <section className="panel">
      <div className="panel-title">
        <IconRadar size={18} />
        {tr.sniffer.title}
        <button
          className="icon-btn"
          style={{ marginLeft: 'auto' }}
          title={tr.sniffer.close}
          onClick={onClose}
        >
          <IconClose size={17} />
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {recapture ? tr.sniffer.recaptureHint : tr.sniffer.hint}
      </p>
      {streams.length === 0 ? (
        <p className="muted">{tr.sniffer.empty}</p>
      ) : (
        <div className="rows">
          {streams.map((s) => (
            <div key={s.id} className="rowitem">
              <span className="kind">{tr.sniffer.kinds[s.kind]}</span>
              <span className="grow mono" title={s.url}>
                {hostOf(s.url)}
              </span>
              <span className="muted">{s.sizeBytes !== null ? formatBytes(s.sizeBytes) : ''}</span>
              <button className="btn" disabled={busyId !== null} onClick={() => onUse(s)}>
                {recapture ? tr.sniffer.attach : tr.sniffer.use}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
