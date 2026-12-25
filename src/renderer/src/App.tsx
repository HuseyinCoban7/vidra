import { useCallback, useEffect, useState } from 'react'
import type { BinaryStatus, QueueItem, Settings } from '../../shared/types'
import { DownloadTab } from './components/DownloadTab'
import { HistoryView } from './components/HistoryView'
import {
  IconClose,
  IconDownload,
  IconHistory,
  IconQueue,
  IconSettings,
  Logo
} from './components/Icons'
import { QueueView } from './components/QueueView'
import { SettingsView } from './components/SettingsView'
import { SetupScreen } from './components/SetupScreen'
import { UpdateBanner } from './components/UpdateBanner'
import { tr } from './i18n/tr'
import { applyDelta } from './queueState'

type Tab = 'download' | 'queue' | 'history' | 'settings'
const NAV: { id: Tab; icon: (p: { size?: number }) => React.JSX.Element }[] = [
  { id: 'download', icon: IconDownload },
  { id: 'queue', icon: IconQueue },
  { id: 'history', icon: IconHistory },
  { id: 'settings', icon: IconSettings }
]

function App(): React.JSX.Element {
  const [binaries, setBinaries] = useState<BinaryStatus[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [updates, setUpdates] = useState<BinaryStatus[]>([])
  const [tab, setTab] = useState<Tab>('download')
  const [recaptureId, setRecaptureId] = useState<string | null>(null)
  const [suggestedUrl, setSuggestedUrl] = useState<string | null>(null)
  const [newVersion, setNewVersion] = useState<string | null>(null)

  const refreshBinaries = useCallback(() => {
    void window.vidra.binaries.status().then(setBinaries)
  }, [])

  const recapture = useCallback((id: string) => {
    void window.vidra.queue.recapture(id)
    setRecaptureId(id)
    setTab('download')
  }, [])

  useEffect(() => {
    refreshBinaries()
    void window.vidra.settings.get().then(setSettings)
    void window.vidra.queue.list().then(setQueue)
    const offQueue = window.vidra.queue.onChanged((delta) =>
      setQueue((prev) => applyDelta(prev, delta))
    )
    const offUpdates = window.vidra.binaries.onUpdatesAvailable(setUpdates)
    const offVersion = window.vidra.app.onNewVersion(setNewVersion)
    const offNavigate = window.vidra.app.onNavigate((t) => setTab(t))
    const offClipboard = window.vidra.app.onClipboardUrl(setSuggestedUrl)
    return () => {
      offQueue()
      offUpdates()
      offVersion()
      offNavigate()
      offClipboard()
    }
  }, [refreshBinaries])

  if (!binaries || !settings) return <p className="muted loading">{tr.loading}</p>
  // aria2c isteğe bağlı (hızlandırıcı); diğer üçü olmadan uygulama çalışmaz.
  const required = binaries.filter((b) => b.name !== 'aria2c')
  if (!required.every((b) => b.installed)) {
    return <SetupScreen binaries={binaries} onChanged={refreshBinaries} />
  }

  const running = queue.filter((i) => i.status === 'running').length
  const queued = queue.filter((i) => i.status === 'queued').length
  const active = running + queued
  const doneCount = queue.filter((i) => i.status === 'done').length
  const aria2 = binaries.find((b) => b.name === 'aria2c')
  const boost = !aria2?.installed
    ? tr.rail.boostMissing
    : settings.speedBoost
      ? tr.rail.boostOn
      : tr.rail.boostOff

  const subtitle: Record<Tab, string> = {
    download: tr.pages.download,
    queue: active > 0 ? tr.pages.queueActive(running, queued) : tr.pages.queueIdle,
    history: tr.pages.history,
    settings: tr.pages.settings
  }

  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <Logo size={36} />
          <span className="brand-name">Vidra</span>
        </div>
        <nav className="nav">
          {NAV.map(({ id, icon: Icon }) => (
            <button
              key={id}
              className="nav-item"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
            >
              <Icon size={19} />
              {tr.tabs[id]}
              {id === 'queue' && active > 0 && <span className="count">{active}</span>}
            </button>
          ))}
        </nav>
        <div className="rail-foot" title={tr.settings.speedBoostHint}>
          <span className={`dot${aria2?.installed && settings.speedBoost ? ' on' : ''}`} />
          {boost}
        </div>
      </aside>

      <main className="main">
        {newVersion && (
          <div className="banner" role="status">
            <span className="grow">{tr.update.app(newVersion)}</span>
            <button className="btn" onClick={() => void window.vidra.app.openReleasePage()}>
              {tr.update.openPage}
            </button>
            <button
              className="icon-btn"
              title={tr.update.dismiss}
              onClick={() => setNewVersion(null)}
            >
              <IconClose size={17} />
            </button>
          </div>
        )}
        <UpdateBanner
          updates={updates}
          onInstalled={() => {
            setUpdates([])
            refreshBinaries()
          }}
          onDismiss={() => setUpdates([])}
        />
        <div className="scroll">
          <div className="page">
            <header className="page-head">
              <h1>{tr.tabs[tab]}</h1>
              <p>{subtitle[tab]}</p>
            </header>
            {/* İndir sekmesi hep bağlı kalır: analiz sonucu ve sniffer listesi sekme değişince kaybolmasın. */}
            <div hidden={tab !== 'download'}>
              <DownloadTab
                settings={settings}
                recaptureId={recaptureId}
                suggestedUrl={suggestedUrl}
                onDismissSuggestion={() => setSuggestedUrl(null)}
                historyKey={tab === 'download' ? doneCount : -1}
                onSeeHistory={() => setTab('history')}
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
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
