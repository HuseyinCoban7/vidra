import type { AnalyzeError } from '../../../shared/types'
import { tr } from '../i18n/tr'

type Props = { error: AnalyzeError; onSniff: () => void; onRetry: () => void }

export function ErrorNotice({ error, onSniff, onRetry }: Props): React.JSX.Element {
  const retryable = error.code === 'network' || error.code === 'unknown'
  return (
    <div className="notice">
      <div>{tr.errors[error.code]}</div>
      {retryable && error.message && <div className="muted mono">{error.message}</div>}
      <div className="row" style={{ marginTop: 8 }}>
        {error.code === 'unsupported' && (
          <button className="primary" onClick={onSniff}>
            {tr.link.sniff}
          </button>
        )}
        {retryable && <button onClick={onRetry}>{tr.setup.retry}</button>}
      </div>
    </div>
  )
}
