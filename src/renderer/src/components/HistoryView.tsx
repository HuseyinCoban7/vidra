import { useEffect, useState } from 'react'
import type { HistoryItem } from '../../../shared/types'
import { tr } from '../i18n/tr'
import { IconFolder, IconHistory, IconPlay, IconTrash } from './Icons'

/** `refreshKey` değişince (ör. tamamlanan indirme sayısı) liste yeniden okunur. */
export function HistoryView({ refreshKey }: { refreshKey: number }): React.JSX.Element {
  const [entries, setEntries] = useState<HistoryItem[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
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

  async function remove(id: string): Promise<void> {
    await window.vidra.history.remove(id)
    load()
  }

  async function open(filePath: string): Promise<void> {
    setError((await window.vidra.history.openFile(filePath)) ? null : tr.queue.openFailed)
  }

  const words = query.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean)
  const shown = entries.filter((e) => {
    const text = `${e.title} ${e.site}`.toLocaleLowerCase('tr')
    return words.every((w) => text.includes(w))
  })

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
        <input
          type="search"
          className="input grow"
          value={query}
          placeholder={tr.history.search}
          aria-label={tr.history.search}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="muted">{tr.history.count(shown.length)}</span>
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

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}

      <section className="panel" style={{ padding: '10px 14px' }}>
        {shown.length === 0 && <p className="muted">{tr.history.noMatch}</p>}
        <div className="rows" style={{ maxHeight: 'none', margin: 0 }}>
          {shown.map((e) => (
            <div key={e.id} className="rowitem">
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="qtitle">{e.title}</div>
                <div className="qmeta">
                  {e.site} · {new Date(e.finishedAt).toLocaleString('tr-TR')}
                  {e.missing && <span className="bad"> · {tr.history.missing}</span>}
                </div>
              </div>
              <button
                className="icon-btn"
                title={tr.queue.open}
                disabled={e.missing}
                onClick={() => void open(e.filePath)}
              >
                <IconPlay size={18} />
              </button>
              <button
                className="icon-btn"
                disabled={e.missing}
                title={tr.history.showInFolder}
                onClick={() => void window.vidra.history.showInFolder(e.filePath)}
              >
                <IconFolder size={18} />
              </button>
              <button
                className="icon-btn danger"
                title={tr.history.remove}
                onClick={() => void remove(e.id)}
              >
                <IconTrash size={18} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
