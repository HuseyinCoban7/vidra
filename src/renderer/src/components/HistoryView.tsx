import { useEffect, useRef, useState } from 'react'
import type { HistoryItem } from '../../../shared/types'
import { siteName } from '../format'
import { tr } from '../i18n/tr'
import { IconFolder, IconHistory, IconPlay, IconTrash } from './Icons'
import { Thumb } from './Thumb'

const when = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })

/** `refreshKey` değişince (ör. tamamlanan indirme sayısı) liste yeniden okunur. */
export function HistoryView({ refreshKey }: { refreshKey: number }): React.JSX.Element {
  const [entries, setEntries] = useState<HistoryItem[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [alsoArchive, setAlsoArchive] = useState(false)

  const load = (): void => {
    void window.vidra.history.list().then(setEntries)
  }
  useEffect(load, [refreshKey])

  async function clear(): Promise<void> {
    await window.vidra.history.clear(alsoArchive)
    dialog.current?.close()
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
        <button className="btn btn-ghost btn-danger" onClick={() => dialog.current?.showModal()}>
          <IconTrash size={17} />
          {tr.history.clear}
        </button>
      </div>

      {/* Yerel <dialog>: Esc kapatır, odak içeride kalır ve kapanınca düğmeye döner. */}
      <dialog
        ref={dialog}
        className="dialog"
        aria-labelledby="clear-title"
        onClose={() => setAlsoArchive(false)}
      >
        <h2 id="clear-title">{tr.history.confirmTitle}</h2>
        <p className="muted">{tr.history.confirmText}</p>
        <label className="check">
          <input
            type="checkbox"
            checked={alsoArchive}
            onChange={(e) => setAlsoArchive(e.target.checked)}
          />
          {tr.history.alsoArchive}
        </label>
        <div className="row dialog-actions">
          <button className="btn btn-ghost" onClick={() => dialog.current?.close()}>
            {tr.history.cancel}
          </button>
          <button className="btn btn-destructive" onClick={() => void clear()}>
            <IconTrash size={17} />
            {tr.history.confirm}
          </button>
        </div>
      </dialog>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}

      <section className="panel" style={{ padding: '10px 14px' }}>
        {shown.length === 0 && <p className="muted">{tr.history.noMatch}</p>}
        <div className="rows" style={{ maxHeight: 'none', margin: 0 }}>
          {shown.map((e) => (
            <div key={e.id} className="rowitem hitem">
              <Thumb src={e.thumbnail}>
                <IconPlay size={16} />
              </Thumb>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="qtitle">{e.title}</div>
                <div className="qmeta">
                  {siteName(e.site)} · {when.format(e.finishedAt)}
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
