import { tr } from '../i18n/tr'

type Props = {
  url: string
  onUrl: (v: string) => void
  busy: boolean
  onAnalyze: () => void
  onSniff: () => void
}

export const isHttpUrl = (v: string): boolean => /^https?:\/\/\S+$/i.test(v.trim())

export function LinkBar({ url, onUrl, busy, onAnalyze, onSniff }: Props): React.JSX.Element {
  const valid = isHttpUrl(url)
  return (
    <form
      className="card row link-bar"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && !busy) onAnalyze()
      }}
    >
      <input
        type="text"
        value={url}
        placeholder={tr.link.placeholder}
        onChange={(e) => onUrl(e.target.value)}
        spellCheck={false}
        autoFocus
      />
      <button type="submit" className="primary" disabled={!valid || busy}>
        {busy ? tr.link.analyzing : tr.link.analyze}
      </button>
      <button type="button" disabled={!valid || busy} onClick={onSniff}>
        {tr.link.sniff}
      </button>
    </form>
  )
}
