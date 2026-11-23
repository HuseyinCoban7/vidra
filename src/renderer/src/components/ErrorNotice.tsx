import type { AnalyzeError } from '../../../shared/types'
import { tr } from '../i18n/tr'
import { IconAlert, IconRadar, IconRetry } from './Icons'

type Props = { error: AnalyzeError; onSniff: () => void; onRetry: () => void }

export function ErrorNotice({ error, onSniff, onRetry }: Props): React.JSX.Element {
  const retryable = error.code === 'network' || error.code === 'unknown'
  return (
    <div className="notice" role="alert">
      <IconAlert size={22} />
      <div className="grow stack" style={{ gap: 10 }}>
        <div>
          <strong>{tr.errors[error.code]}</strong>
          {retryable && error.message && <div className="muted mono">{error.message}</div>}
        </div>
        {(error.code === 'unsupported' || retryable) && (
          <div className="row">
            {error.code === 'unsupported' && (
              <button className="btn btn-primary" onClick={onSniff}>
                <IconRadar size={17} />
                {tr.link.sniff}
              </button>
            )}
            {retryable && (
              <button className="btn" onClick={onRetry}>
                <IconRetry size={17} />
                {tr.setup.retry}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
