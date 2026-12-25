import { useEffect, useState } from 'react'
import { tr } from '../i18n/tr'

const SLOW_MS = 8000

/** Analiz sürerken gelecek ekranın iskeleti: sonuç geldiğinde sayfa zıplamaz. */
export function AnalyzingPanel(): React.JSX.Element {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="stack">
      <section className="panel media">
        <div className="bone bone-thumb" />
        <div>
          <p className="analyzing" role="status">
            <span className="spinner" />
            {slow ? tr.analyzing.slow : tr.analyzing.title}
          </p>
          <div className="bone" style={{ width: '80%' }} />
          <div className="bone" style={{ width: '45%' }} />
        </div>
      </section>
      <section className="panel" aria-hidden="true">
        <div className="bone" style={{ width: 160 }} />
        <div className="frames">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="bone bone-frame" />
          ))}
        </div>
      </section>
    </div>
  )
}
