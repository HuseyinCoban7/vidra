import { useEffect, useState } from 'react'
import type { HistoryEntry } from '../../../shared/types'
import { tr } from '../i18n/tr'

/** `refreshKey` değişince (ör. tamamlanan indirme sayısı) liste yeniden okunur. */
export function HistoryView({ refreshKey }: { refreshKey: number }): React.JSX.Element {
  const [entries, setEntries] = useState<HistoryEntry[]>([])

  useEffect(() => {
    void window.vidra.history.list().then(setEntries)
  }, [refreshKey])

  if (entries.length === 0) return <p className="muted">{tr.history.empty}</p>
  return (
    <div className="stack">
      {entries.map((e) => (
        <div key={e.id} className="card row">
          <div className="grow">
            <strong>{e.title}</strong>
            <div className="muted">
              {e.site} · {new Date(e.finishedAt).toLocaleString('tr-TR')}
            </div>
          </div>
          <button onClick={() => void window.vidra.history.showInFolder(e.filePath)}>
            {tr.history.showInFolder}
          </button>
        </div>
      ))}
    </div>
  )
}
