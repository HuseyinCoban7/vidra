import { useCallback, useEffect, useState } from 'react'
import type { BinaryStatus, QueueItem, Settings } from '../../shared/types'
import { DownloadTab } from './components/DownloadTab'
import { HistoryView } from './components/HistoryView'
import {
  IconDownload,
  IconHistory,
  IconIncognito,
  IconQueue,
  IconSettings,
  Logo
} from './components/Icons'
import { QueueView } from './components/QueueView'
import { SettingsView } from './components/SettingsView'
import { SetupScreen } from './components/SetupScreen'
import { UpdateBanner } from './components/UpdateBanner'
import { tr } from './i18n/tr'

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
  const [privateMode, setPrivateMode] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [downloadKey, setDownloadKey] = useState(0)

  const refreshBinaries = useCallback(() => {
    void window.vidra.binaries.status().then(setBinaries)
  }, [])

  // Gizli modda tüm arayüzün vurgu rengi değişir: hangi modda olduğun hep belli.
  useEffect(() => {
    document.documentElement.dataset.private = String(privateMode)
    if (privateMode) setSuggestedUrl(null)
  }, [privateMode])

  // Gizli moddan çıkınca İndir sekmesi sıfırdan kurulur: gizlide yapıştırılan bağlantı,
  // analiz sonucu ve yakalanan akışlar normal modda görünmez.
  function leavePrivate(): void {
    setPrivateMode(false)
    setRecaptureId(null)
    setDownloadKey((k) => k + 1)
  }

  async function togglePrivate(on: boolean): Promise<void> {
    await window.vidra.app.setPrivate(on)
    if (on) {
      setPrivateMode(true)
      return
    }
    await window.vidra.sniffer.close()
    leavePrivate()
  }

  const privateActive = queue.some(
    (i) => i.request.private && (i.status === 'running' || i.status === 'queued')
  )

  async function endPrivate(confirmed = false): Promise<void> {
    // Süren gizli indirme varsa önce şeridin içinde onay istenir.
    if (privateActive && !confirmed) {
      setConfirmEnd(true)
      return
    }
    setConfirmEnd(false)
    await window.vidra.app.endPrivate()
    leavePrivate()
  }

  useEffect(() => {
    refreshBinaries()
    void window.vidra.settings.get().then(setSettings)
    void window.vidra.queue.list().then(setQueue)
    void window.vidra.app.getPrivate().then(setPrivateMode)
    const offQueue = window.vidra.queue.onChanged(setQueue)
    const offUpdates = window.vidra.binaries.onUpdatesAvailable(setUpdates)
    const offNavigate = window.vidra.app.onNavigate((t) => setTab(t))
    const offClipboard = window.vidra.app.onClipboardUrl(setSuggestedUrl)
    return () => {
      offQueue()
      offUpdates()
      offNavigate()
      offClipboard()
    }
  }, [refreshBinaries])

  if (!binaries || !settings) return <p className="muted">{tr.loading}</p>
  // aria2c isteğe bağlı (hızlandırıcı); diğer üçü olmadan uygulama çalışmaz.
  const required = binaries.filter((b) => b.name !== 'aria2c')
  if (!required.every((b) => b.installed)) {
    return <SetupScreen binaries={binaries} onChanged={refreshBinaries} />
  }

  const active = queue.filter((i) => i.status === 'running' || i.status === 'queued').length
  const doneCount = queue.filter((i) => i.status === 'done').length
  const aria2 = binaries.find((b) => b.name === 'aria2c')
  const boost = !aria2?.installed
    ? tr.rail.boostMissing
    : settings.speedBoost
      ? tr.rail.boostOn
      : tr.rail.boostOff

  function recapture(id: string): void {
    void window.vidra.queue.recapture(id)
    setRecaptureId(id)
    setTab('download')
  }

  const subtitle: Record<Tab, string> = {
    download: tr.pages.download,
    queue: active > 0 ? tr.pages.queueActive(active) : tr.pages.queueIdle,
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
        <label className="privacy-toggle" style={{ marginTop: 'auto' }}>
          <IconIncognito size={19} />
          {tr.privacy.label}
          <span className="switch">
            <input
              type="checkbox"
              checked={privateMode}
              onChange={(e) => void togglePrivate(e.target.checked)}
            />
          </span>
        </label>
        <div className="rail-foot" style={{ marginTop: 0 }} title={tr.settings.speedBoostHint}>
          <span className={`dot${aria2?.installed && settings.speedBoost ? ' on' : ''}`} />
          {boost}
        </div>
      </aside>

      <main className="main">
        {privateMode && (
          <div className="privacy-bar" role="status">
            <IconIncognito size={18} />
            {confirmEnd ? (
              <>
                <span className="grow">{tr.privacy.endConfirm}</span>
                <button className="btn" onClick={() => void endPrivate(true)}>
                  {tr.privacy.end}
                </button>
                <button className="btn" onClick={() => setConfirmEnd(false)}>
                  {tr.history.cancel}
                </button>
              </>
            ) : (
              <>
                <span className="grow">
                  {tr.privacy.banner} {tr.privacy.folder}:{' '}
                  <span className="mono">{settings.privateOutputDir}</span>
                </span>
                <button className="btn" onClick={() => void endPrivate()}>
                  {tr.privacy.end}
                </button>
              </>
            )}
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
                key={downloadKey}
                settings={settings}
                privateMode={privateMode}
                recaptureId={recaptureId}
                suggestedUrl={suggestedUrl}
                onDismissSuggestion={() => setSuggestedUrl(null)}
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
