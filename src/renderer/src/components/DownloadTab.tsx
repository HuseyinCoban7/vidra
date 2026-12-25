import { useEffect, useRef, useState } from 'react'
import type {
  AnalyzeResult,
  DownloadRequest,
  Settings,
  SniffedStream,
  Source
} from '../../../shared/types'
import { tr } from '../i18n/tr'
import { AnalyzingPanel } from './AnalyzingPanel'
import { ErrorNotice } from './ErrorNotice'
import { IconLink } from './Icons'
import { LinkBar } from './LinkBar'
import { MediaOptions } from './MediaOptions'
import { PlaylistView } from './PlaylistView'
import { SnifferPanel } from './SnifferPanel'
import { StartPanel } from './StartPanel'

type Props = {
  settings: Settings
  /** Doluysa: kuyruktaki bir indirme için akış yeniden yakalanıyor. */
  recaptureId: string | null
  /** Panodan önerilen bağlantı (pencere odaklanınca). */
  suggestedUrl: string | null
  /** Değişince "Son indirilenler" yeniden okunur. */
  historyKey: number
  onSeeHistory: () => void
  onDismissSuggestion: () => void
  onQueued: () => void
  onRecaptureDone: () => void
}

type Analysis = { result: AnalyzeResult; source: Source | null }

const failure = (err: unknown): AnalyzeResult => ({
  kind: 'error',
  code: 'unknown',
  message: String(err).replace(/^Error: /, '')
})

export function DownloadTab({
  settings,
  recaptureId,
  suggestedUrl,
  historyKey,
  onSeeHistory,
  onDismissSuggestion,
  onQueued,
  onRecaptureDone
}: Props): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [snifferOpen, setSnifferOpen] = useState(false)
  const [snifferPage, setSnifferPage] = useState('')
  const [streams, setStreams] = useState<SniffedStream[]>([])
  const [busyStream, setBusyStream] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)

  useEffect(() => window.vidra.sniffer.onStreams(setStreams), [])

  /** Artan sıra: iptal edilen ya da eskiyen analizin sonucu ekrana yazılmaz. */
  const run = useRef(0)

  async function analyze(target = url.trim()): Promise<void> {
    const id = ++run.current
    setBusy(true)
    setAnalysis(null)
    setAddError(null)
    try {
      const result = await window.vidra.analyze(target)
      if (id === run.current) setAnalysis({ result, source: { kind: 'url', url: target } })
    } catch (err) {
      if (id === run.current) setAnalysis({ result: failure(err), source: null })
    } finally {
      if (id === run.current) setBusy(false)
    }
  }

  function cancelAnalyze(): void {
    run.current++
    setBusy(false)
    void window.vidra.cancelAnalyze()
  }

  function acceptSuggestion(): void {
    if (!suggestedUrl) return
    setUrl(suggestedUrl)
    onDismissSuggestion()
    void analyze(suggestedUrl)
  }

  async function openSniffer(): Promise<void> {
    const page = url.trim()
    setStreams([])
    setSnifferPage(page)
    setSnifferOpen(true) // önce panel: sayfa görünümü onun alanına yerleşir
    await window.vidra.sniffer.open(page)
  }

  async function closeSniffer(): Promise<void> {
    await window.vidra.sniffer.close()
    setSnifferOpen(false)
    if (recaptureId) onRecaptureDone()
  }

  async function pickStream(stream: SniffedStream): Promise<void> {
    setBusyStream(stream.id)
    setAddError(null)
    try {
      if (recaptureId) {
        await window.vidra.sniffer.useForItem(recaptureId, stream.id)
        await window.vidra.sniffer.close()
        onRecaptureDone()
        return
      }
      const result = await window.vidra.sniffer.analyzeStream(stream.id)
      const source: Source | null =
        result.kind === 'video'
          ? { kind: 'sniffed', streamId: stream.id, url: result.url, pageUrl: snifferPage }
          : null
      setAnalysis({ result, source })
      // Akış seçildi: sayfayı kapat (oynayan video sussun). Akışın başlıkları bellekte kalır.
      if (result.kind === 'video') await closeSniffer()
    } catch (err) {
      setAnalysis({ result: failure(err), source: null })
    } finally {
      setBusyStream(null)
    }
  }

  async function queueUp(reqs: DownloadRequest[]): Promise<void> {
    setAddError(null)
    try {
      await window.vidra.queue.add(reqs)
      // Kuyruğa eklendi: bağlantı kutusu ve seçenekler bir sonraki video için boşalır.
      setUrl('')
      setAnalysis(null)
      onQueued()
    } catch (err) {
      setAddError(String(err).replace(/^Error: (Error invoking remote method '[^']+': )?/, ''))
    }
  }

  if (recaptureId) {
    return (
      <div className="stack">
        <SnifferPanel
          pageUrl=""
          streams={streams}
          recapture
          busyId={busyStream}
          onUse={(s) => void pickStream(s)}
          onClose={() => void closeSniffer()}
        />
      </div>
    )
  }

  const result = analysis?.result
  const idle = !busy && !result && !snifferOpen
  return (
    <div className="stack">
      {suggestedUrl && suggestedUrl !== url.trim() && (
        <div className="suggest" role="status">
          <IconLink size={18} />
          <div className="grow" style={{ minWidth: 0 }}>
            <strong>{tr.clipboard.title}</strong>
            <div className="qmeta mono">{suggestedUrl}</div>
          </div>
          <button className="btn btn-primary" onClick={acceptSuggestion}>
            {tr.link.analyze}
          </button>
          <button className="btn btn-ghost" onClick={onDismissSuggestion}>
            {tr.clipboard.dismiss}
          </button>
        </div>
      )}
      <LinkBar
        url={url}
        onUrl={setUrl}
        busy={busy}
        hint={idle}
        onAnalyze={() => void analyze()}
        onSniff={() => void openSniffer()}
        onCancel={cancelAnalyze}
      />
      {snifferOpen && (
        <SnifferPanel
          pageUrl={snifferPage}
          streams={streams}
          recapture={false}
          busyId={busyStream}
          onUse={(s) => void pickStream(s)}
          onClose={() => void closeSniffer()}
        />
      )}
      {busy && <AnalyzingPanel />}
      {addError && (
        <div className="notice" role="alert">
          {addError}
        </div>
      )}
      {result?.kind === 'error' && (
        <ErrorNotice
          error={result}
          onSniff={() => void openSniffer()}
          onRetry={() => void analyze()}
        />
      )}
      {result?.kind === 'video' && analysis?.source && (
        <MediaOptions
          key={analysis.source.kind === 'sniffed' ? analysis.source.streamId : result.url}
          info={result}
          source={analysis.source}
          settings={settings}
          onQueue={(req) => queueUp([req])}
        />
      )}
      {result?.kind === 'playlist' && (
        <PlaylistView key={result.url} info={result} settings={settings} onQueue={queueUp} />
      )}
      {idle && <StartPanel refreshKey={historyKey} onSeeAll={onSeeHistory} />}
    </div>
  )
}
