import { useEffect, useRef } from 'react'
import type { SniffedStream } from '../../../shared/types'
import { formatBytes } from '../format'
import { tr } from '../i18n/tr'
import { IconClose, IconRadar } from './Icons'

type Props = {
  pageUrl: string
  streams: SniffedStream[]
  recapture: boolean
  busyId: string | null
  onUse: (stream: SniffedStream) => void
  onClose: () => void
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/**
 * Sayfa ayrı pencerede değil, bu panelin içindeki alanda gösterilir. Alanın ekrandaki yeri ana sürece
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
  useEmbeddedViewBounds(viewRef)

  return (
    <section className="panel sniffer">
      <div className="panel-title">
        <IconRadar size={18} />
        {tr.sniffer.title}
        <span className="hint mono">{pageUrl ? hostOf(pageUrl) : ''}</span>
        <button className="icon-btn" title={tr.sniffer.close} onClick={onClose}>
          <IconClose size={17} />
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {recapture ? tr.sniffer.recaptureHint : tr.sniffer.hint}
      </p>
      <div ref={viewRef} className="sniff-view" aria-label={tr.sniffer.viewLabel} />
      <div className="panel-title" style={{ margin: '16px 0 8px' }}>
        {tr.sniffer.found}
        <span className="hint">{streams.length > 0 ? streams.length : ''}</span>
      </div>
      {streams.length === 0 ? (
        <p className="muted">{tr.sniffer.empty}</p>
      ) : (
        <div className="rows">
          {streams.map((s) => (
            <div key={s.id} className="rowitem">
              <span className="kind">{tr.sniffer.kinds[s.kind]}</span>
              <span className="grow mono" title={s.url}>
                {hostOf(s.url)}
              </span>
              <span className="muted">{s.sizeBytes !== null ? formatBytes(s.sizeBytes) : ''}</span>
              <button className="btn" disabled={busyId !== null} onClick={() => onUse(s)}>
                {recapture ? tr.sniffer.attach : tr.sniffer.use}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
