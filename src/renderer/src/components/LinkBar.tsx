import { tr } from '../i18n/tr'
import { IconLink, IconRadar } from './Icons'

type Props = {
  url: string
  onUrl: (v: string) => void
  busy: boolean
  /** Açıklama yalnız başlangıçta durur; sonuç ekranında yer kaplamaz. */
  hint: boolean
  onAnalyze: () => void
  onSniff: () => void
  onCancel: () => void
}

const isHttpUrl = (v: string): boolean => /^https?:\/\/\S+$/i.test(v.trim())

export function LinkBar({
  url,
  onUrl,
  busy,
  hint,
  onAnalyze,
  onSniff,
  onCancel
}: Props): React.JSX.Element {
  const valid = isHttpUrl(url)
  return (
    <>
      <form
        className="linkfield"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && !busy) onAnalyze()
        }}
      >
        <IconLink size={20} />
        <input
          type="text"
          value={url}
          placeholder={tr.link.placeholder}
          aria-label={tr.link.placeholder}
          onChange={(e) => onUrl(e.target.value)}
          spellCheck={false}
          autoFocus
        />
        <button type="button" className="btn btn-ghost" disabled={!valid || busy} onClick={onSniff}>
          <IconRadar size={17} />
          {tr.link.sniff}
        </button>
        {busy && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {tr.link.cancel}
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={!valid || busy}>
          {busy ? tr.link.analyzing : tr.link.analyze}
        </button>
      </form>
      {hint && <p className="linkhint">{tr.link.hint}</p>}
    </>
  )
}
