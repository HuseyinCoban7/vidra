import { useEffect, useState } from 'react'
import type { HistoryItem } from '../../../shared/types'
import { siteName } from '../format'
import { tr } from '../i18n/tr'
import { IconPlay } from './Icons'
import { Thumb } from './Thumb'

const RECENT = 4

/** Bağlantı girilmeden önceki İndir sayfası: son indirilenler, hiç yoksa kısa kullanım adımları. */
export function StartPanel({
  refreshKey,
  onSeeAll
}: {
  refreshKey: number
  onSeeAll: () => void
}): React.JSX.Element | null {
  const [recent, setRecent] = useState<HistoryItem[] | null>(null)
  useEffect(() => {
    void window.vidra.history
      .list()
      .then((all) => setRecent(all.filter((h) => !h.missing).slice(0, RECENT)))
  }, [refreshKey])

  if (!recent) return null
  if (recent.length === 0) {
    return (
      <section className="start">
        <h2 className="section-title">{tr.start.how}</h2>
        <ol className="steps">
          {tr.start.steps.map(([title, text]) => (
            <li key={title}>
              <strong>{title}</strong>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    )
  }
  return (
    <section className="start">
      <div className="row">
        <h2 className="section-title grow">{tr.start.recent}</h2>
        <button className="btn btn-ghost" onClick={onSeeAll}>
          {tr.start.seeAll}
        </button>
      </div>
      <div className="recent">
        {recent.map((h) => (
          <button
            key={h.id}
            className="recent-card"
            title={`${tr.queue.open}: ${h.title}`}
            onClick={() => void window.vidra.history.openFile(h.filePath)}
          >
            <Thumb src={h.thumbnail}>
              <IconPlay size={24} />
            </Thumb>
            <span className="recent-title">{h.title}</span>
            <span className="qmeta">{siteName(h.site)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
