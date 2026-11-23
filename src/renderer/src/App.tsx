import { useCallback, useEffect, useState } from 'react'
import type { BinaryStatus, QueueItem, Settings } from '../../shared/types'
import { DownloadTab } from './components/DownloadTab'
import { SetupScreen } from './components/SetupScreen'
import { tr } from './i18n/tr'

type Tab = 'download' | 'queue' | 'history' | 'settings'
const TABS: Tab[] = ['download', 'queue', 'history', 'settings']

function App(): React.JSX.Element {
  const [binaries, setBinaries] = useState<BinaryStatus[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [tab, setTab] = useState<Tab>('download')
  const [recaptureId, setRecaptureId] = useState<string | null>(null)

  const refreshBinaries = useCallback(() => {
    void window.vidra.binaries.status().then(setBinaries)
  }, [])

  useEffect(() => {
    refreshBinaries()
    void window.vidra.settings.get().then(setSettings)
    void window.vidra.queue.list().then(setQueue)
    return window.vidra.queue.onChanged(setQueue)
  }, [refreshBinaries])

  if (!binaries || !settings) return <p className="muted">{tr.loading}</p>
  if (!binaries.every((b) => b.installed)) {
    return <SetupScreen binaries={binaries} onChanged={refreshBinaries} />
  }

  const active = queue.filter((i) => i.status === 'running' || i.status === 'queued').length

  return (
    <div className="app">
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t} className={`tab${tab === t ? ' active' : ''}`} onClick={() => setTab(t)}>
            {tr.tabs[t]}
            {t === 'queue' && active > 0 && <span className="badge">{active}</span>}
          </button>
        ))}
      </nav>
      <main className="content">
        {/* İndir sekmesi hep bağlı kalır: analiz sonucu ve sniffer listesi sekme değişince kaybolmasın. */}
        <div hidden={tab !== 'download'}>
          <DownloadTab
            settings={settings}
            recaptureId={recaptureId}
            onQueued={() => setTab('queue')}
            onRecaptureDone={() => {
              setRecaptureId(null)
              setTab('queue')
            }}
          />
        </div>
        {tab === 'queue' && <p className="muted">{tr.queue.empty}</p>}
        {tab === 'history' && <p className="muted">{tr.history.empty}</p>}
        {tab === 'settings' && <p className="muted">{tr.settings.outputDir}</p>}
      </main>
    </div>
  )
}

export default App
