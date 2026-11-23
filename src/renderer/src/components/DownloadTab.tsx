import { useEffect, useState } from 'react'
import type {
  AnalyzeResult,
  DownloadRequest,
  Settings,
  SniffedStream,
  Source
} from '../../../shared/types'
import { ErrorNotice } from './ErrorNotice'
import { LinkBar } from './LinkBar'
import { MediaOptions } from './MediaOptions'
import { PlaylistView } from './PlaylistView'
import { SnifferPanel } from './SnifferPanel'

type Props = {
  settings: Settings
  /** Doluysa: kuyruktaki bir indirme için akış yeniden yakalanıyor. */
  recaptureId: string | null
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
  onQueued,
  onRecaptureDone
}: Props): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [snifferOpen, setSnifferOpen] = useState(false)
  const [streams, setStreams] = useState<SniffedStream[]>([])
  const [busyStream, setBusyStream] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)

  useEffect(() => window.vidra.sniffer.onStreams(setStreams), [])

  async function analyze(): Promise<void> {
    const target = url.trim()
    setBusy(true)
    setAnalysis(null)
    setAddError(null)
    try {
      const result = await window.vidra.analyze(target)
      setAnalysis({ result, source: { kind: 'url', url: target } })
    } catch (err) {
      setAnalysis({ result: failure(err), source: null })
    } finally {
      setBusy(false)
    }
  }

  async function openSniffer(): Promise<void> {
    setStreams([])
    await window.vidra.sniffer.open(url.trim())
    setSnifferOpen(true)
  }

  async function closeSniffer(): Promise<void> {
    await window.vidra.sniffer.close()
    setSnifferOpen(false)
    if (recaptureId) onRecaptureDone()
  }

  async function useStream(stream: SniffedStream): Promise<void> {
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
          ? { kind: 'sniffed', streamId: stream.id, url: result.url, pageUrl: url.trim() }
          : null
      setAnalysis({ result, source })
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
      onQueued()
    } catch (err) {
      setAddError(String(err).replace(/^Error: (Error invoking remote method '[^']+': )?/, ''))
    }
  }

  if (recaptureId) {
    return (
      <div className="stack">
        <SnifferPanel
          streams={streams}
          recapture
          busyId={busyStream}
          onUse={(s) => void useStream(s)}
          onClose={() => void closeSniffer()}
        />
      </div>
    )
  }

  const result = analysis?.result
  return (
    <div className="stack">
      <LinkBar
        url={url}
        onUrl={setUrl}
        busy={busy}
        onAnalyze={() => void analyze()}
        onSniff={() => void openSniffer()}
      />
      {snifferOpen && (
        <SnifferPanel
          streams={streams}
          recapture={false}
          busyId={busyStream}
          onUse={(s) => void useStream(s)}
          onClose={() => void closeSniffer()}
        />
      )}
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
    </div>
  )
}
