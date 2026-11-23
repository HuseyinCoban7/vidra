import { useCallback, useEffect, useState } from 'react'
import type { BinaryStatus, QueueItem, Settings } from '../../shared/types'
import { DownloadTab } from './components/DownloadTab'
import { HistoryView } from './components/HistoryView'
import { QueueView } from './components/QueueView'
import { SettingsView } from './components/SettingsView'
import { SetupScreen } from './components/SetupScreen'
import { UpdateBanner } from './components/UpdateBanner'
import { tr } from './i18n/tr'

type Tab = 'download' | 'queue' | 'history' | 'settings'
const TABS: Tab[] = ['download', 'queue', 'history', 'settings']

function App(): React.JSX.Element {
  const [binaries, setBinaries] = useState<BinaryStatus[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [updates, setUpdates] = useState<BinaryStatus[]>([])
  const [tab, setTab] = useState<Tab>('download')
  const [recaptureId, setRecaptureId] = useState<string | null>(null)

  const refreshBinaries = useCallback(() => {
    void window.vidra.binaries.status().then(setBinaries)
  }, [])

  useEffect(() => {
    refreshBinaries()
    void window.vidra.settings.get().then(setSettings)
    void window.vidra.queue.list().then(setQueue)
    const offQueue = window.vidra.queue.onChanged(setQueue)
    const offUpdates = window.vidra.binaries.onUpdatesAvailable(setUpdates)
    return () => {
      offQueue()
      offUpdates()
    }
  }, [refreshBinaries])

  if (!binaries || !settings) return <p className="muted">{tr.loading}</p>
  if (!binaries.every((b) => b.installed)) {
    return <SetupScreen binaries={binaries} onChanged={refreshBinaries} />
  }

  const active = queue.filter((i) => i.status === 'running' || i.status === 'queued').length
  const doneCount = queue.filter((i) => i.status === 'done').length

  function recapture(id: string): void {
    void window.vidra.queue.recapture(id)
    setRecaptureId(id)
    setTab('download')
  }

  return (
    <div className="app">
      <UpdateBanner
        updates={updates}
        onInstalled={() => {
          setUpdates([])
          refreshBinaries()
        }}
        onDismiss={() => setUpdates([])}
      />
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
        {tab === 'queue' && <QueueView items={queue} onRecapture={recapture} />}
        {tab === 'history' && <HistoryView refreshKey={doneCount} />}
        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            binaries={binaries}
            onSettings={setSettings}
            onBinaries={refreshBinaries}
          />
        )}
      </main>
    </div>
  )
}

export default App
