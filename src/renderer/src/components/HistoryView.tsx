import { useEffect, useState } from 'react'
import type { HistoryEntry } from '../../../shared/types'
import { tr } from '../i18n/tr'
import { IconFolder, IconHistory, IconTrash } from './Icons'

/** `refreshKey` değişince (ör. tamamlanan indirme sayısı) liste yeniden okunur. */
export function HistoryView({ refreshKey }: { refreshKey: number }): React.JSX.Element {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [confirming, setConfirming] = useState(false)
  const [alsoArchive, setAlsoArchive] = useState(false)

  const load = (): void => {
    void window.vidra.history.list().then(setEntries)
  }
  useEffect(load, [refreshKey])

  async function clear(): Promise<void> {
    await window.vidra.history.clear(alsoArchive)
    setConfirming(false)
    setAlsoArchive(false)
    load()
  }

  if (entries.length === 0) {
    return (
      <div className="empty">
        <IconHistory size={32} />
        {tr.history.empty}
      </div>
    )
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row">
        <span className="muted grow">{entries.length} kayıt</span>
        {!confirming && (
          <button className="btn btn-ghost btn-danger" onClick={() => setConfirming(true)}>
            <IconTrash size={17} />
            {tr.history.clear}
          </button>
        )}
      </div>

      {confirming && (
        <section className="panel" role="alertdialog" aria-label={tr.history.confirmTitle}>
          <div className="panel-title">{tr.history.confirmTitle}</div>
          <p className="muted" style={{ marginTop: -6 }}>
            {tr.history.confirmText}
          </p>
          <label className="check" style={{ marginBottom: 14 }}>
            <input
              type="checkbox"
              checked={alsoArchive}
              onChange={(e) => setAlsoArchive(e.target.checked)}
            />
            {tr.history.alsoArchive}
          </label>
          <div className="row">
            <button className="btn btn-primary" onClick={() => void clear()}>
              {tr.history.confirm}
            </button>
            <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
              {tr.history.cancel}
            </button>
          </div>
        </section>
      )}

      <section className="panel" style={{ padding: '10px 14px' }}>
        <div className="rows" style={{ maxHeight: 'none', margin: 0 }}>
          {entries.map((e) => (
            <div key={e.id} className="rowitem">
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="qtitle">{e.title}</div>
                <div className="qmeta">
                  {e.site} · {new Date(e.finishedAt).toLocaleString('tr-TR')}
                </div>
              </div>
              <button
                className="icon-btn"
                title={tr.history.showInFolder}
                onClick={() => void window.vidra.history.showInFolder(e.filePath)}
              >
                <IconFolder size={18} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
