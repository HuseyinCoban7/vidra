import { useEffect, useRef, useState } from 'react'
import type { SnifferNav } from '../../../shared/ipc'
import type { SniffedStream } from '../../../shared/types'
import { formatBytes } from '../format'
import { tr } from '../i18n/tr'
import {
  IconBack,
  IconClose,
  IconCollapse,
  IconExpand,
  IconForward,
  IconLock,
  IconRadar,
  IconRetry
} from './Icons'

type Props = {
  pageUrl: string
  streams: SniffedStream[]
  recapture: boolean
  busyId: string | null
  onUse: (stream: SniffedStream) => void
  onClose: () => void
}

function splitUrl(url: string): { secure: boolean; host: string; rest: string } {
  try {
    const u = new URL(url)
    return {
      secure: u.protocol === 'https:',
      host: u.host,
      rest: `${u.pathname === '/' ? '' : u.pathname}${u.search}`
    }
  } catch {
    return { secure: false, host: url, rest: '' }
  }
}

/**
 * Sayfa ayrı pencerede değil, bu paneldeki "görüntü alanında" gösterilir. Alanın ekrandaki yeri ana sürece
 * bildirilir; ana süreç izole sayfa görünümünü (WebContentsView) tam oraya yerleştirir. Alan kaydırılıp
 * görünmez olursa ya da sekme değişirse görünüm gizlenir.
 */
function useEmbeddedViewBounds(ref: React.RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const scroller = el.closest('.scroll') as HTMLElement | null
    let frame = 0
    const report = (): void => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect()
        const clip = scroller?.getBoundingClientRect() ?? {
          top: 0,
          left: 0,
          bottom: window.innerHeight,
          right: window.innerWidth
        }
        const top = Math.max(r.top, clip.top)
        const bottom = Math.min(r.bottom, clip.bottom)
        const left = Math.max(r.left, clip.left)
        const right = Math.min(r.right, clip.right)
        const visible = el.offsetParent !== null && bottom - top > 40 && right - left > 40
        void window.vidra.sniffer.setBounds(
          { x: left, y: top, width: right - left, height: bottom - top },
          visible
        )
      })
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    if (scroller) ro.observe(scroller)
    scroller?.addEventListener('scroll', report, { passive: true })
    window.addEventListener('resize', report)
    // Sekme değişimi (hidden) ResizeObserver'ı her zaman tetiklemez; kısa aralıkla yeniden ölç.
    const timer = setInterval(report, 400)
    return () => {
      cancelAnimationFrame(frame)
      clearInterval(timer)
      ro.disconnect()
      scroller?.removeEventListener('scroll', report)
      window.removeEventListener('resize', report)
      void window.vidra.sniffer.setBounds({ x: 0, y: 0, width: 0, height: 0 }, false)
    }
  }, [ref])
}

export function SnifferPanel({
  pageUrl,
  streams,
  recapture,
  busyId,
  onUse,
  onClose
}: Props): React.JSX.Element {
  const viewRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [nav, setNav] = useState<SnifferNav>({
    url: pageUrl,
    title: '',
    loading: true,
    canGoBack: false,
    canGoForward: false
  })
  useEmbeddedViewBounds(viewRef)
  useEffect(() => window.vidra.sniffer.onNav(setNav), [])

  const address = splitUrl(nav.url || pageUrl)
  const s = window.vidra.sniffer

  return (
    <section className={`browser${expanded ? ' expanded' : ''}`} aria-label={tr.sniffer.title}>
      {recapture && <div className="browser-note">{tr.sniffer.recaptureHint}</div>}
      <div className="browser-bar">
        <div className="browser-nav">
          <button
            className="icon-btn"
            title={tr.sniffer.back}
            disabled={!nav.canGoBack}
            onClick={() => void s.back()}
          >
            <IconBack size={17} />
          </button>
          <button
            className="icon-btn"
            title={tr.sniffer.forward}
            disabled={!nav.canGoForward}
            onClick={() => void s.forward()}
          >
            <IconForward size={17} />
          </button>
          <button className="icon-btn" title={tr.sniffer.reload} onClick={() => void s.reload()}>
            <IconRetry size={16} />
          </button>
        </div>
        <div className="address" title={nav.url}>
          <span className={`lock${address.secure ? ' secure' : ''}`}>
            <IconLock size={14} />
          </span>
          <span className="host">{address.host}</span>
          <span className="rest">{address.rest}</span>
        </div>
        <span className={`scan${streams.length > 0 ? ' found' : ''}`} role="status">
          <span className="pulse" />
          {streams.length > 0 ? tr.sniffer.foundCount(streams.length) : tr.sniffer.scanning}
        </span>
        <button
          className="icon-btn"
          title={expanded ? tr.sniffer.shrink : tr.sniffer.expand}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? <IconCollapse size={17} /> : <IconExpand size={17} />}
        </button>
        <button className="icon-btn" title={tr.sniffer.close} onClick={onClose}>
          <IconClose size={17} />
        </button>
      </div>
      <div className={`loadline${nav.loading ? ' on' : ''}`} />
      <div ref={viewRef} className="viewport" aria-label={tr.sniffer.viewLabel}>
        <div className="viewport-empty">
          <IconRadar size={28} />
          {tr.sniffer.loading}
        </div>
      </div>

      <div className="captures">
        <div className="captures-head">
          <span>{tr.sniffer.found}</span>
          <span className="muted">
            {streams.length > 0 ? tr.sniffer.pickHint : tr.sniffer.hint}
          </span>
        </div>
        {streams.length === 0 ? (
          <div className="captures-empty">{tr.sniffer.empty}</div>
        ) : (
          <div className="capture-grid">
            {streams.map((st) => {
              const u = splitUrl(st.url)
              return (
                <div key={st.id} className={`capture ${st.kind}`}>
                  <div className="capture-top">
                    <span className="capture-kind">{tr.sniffer.kinds[st.kind]}</span>
                    <span className="muted">
                      {st.sizeBytes !== null ? formatBytes(st.sizeBytes) : tr.sniffer.stream}
                    </span>
                  </div>
                  <div className="capture-host" title={st.url}>
                    {u.host}
                    <span>{u.rest.split('/').pop()?.split('?')[0]}</span>
                  </div>
                  <button
                    className="btn btn-primary"
                    disabled={busyId !== null}
                    onClick={() => onUse(st)}
                  >
                    {busyId === st.id
                      ? tr.sniffer.checking
                      : recapture
                        ? tr.sniffer.attach
                        : tr.sniffer.use}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
