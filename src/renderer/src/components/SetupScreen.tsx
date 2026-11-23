import { useEffect, useState } from 'react'
import type { BinaryName, BinaryStatus } from '../../../shared/types'
import { formatBytes } from '../format'
import { tr } from '../i18n/tr'

type Props = { binaries: BinaryStatus[]; onChanged: () => void }
type Progress = { received: number; total: number | null }

export function SetupScreen({ binaries, onChanged }: Props): React.JSX.Element {
  const [progress, setProgress] = useState<Partial<Record<BinaryName, Progress>>>({})
  const [busy, setBusy] = useState<BinaryName | null>(null)
  const [errors, setErrors] = useState<Partial<Record<BinaryName, string>>>({})

  useEffect(
    () =>
      window.vidra.binaries.onInstallProgress((p) =>
        setProgress((prev) => ({ ...prev, [p.name]: { received: p.received, total: p.total } }))
      ),
    []
  )

  async function install(name: BinaryName): Promise<boolean> {
    setBusy(name)
    setErrors((e) => ({ ...e, [name]: undefined }))
    try {
      await window.vidra.binaries.install(name)
      return true
    } catch (err) {
      const message = String(err).includes('checksum') ? tr.setup.checksumFailed : tr.setup.failed
      setErrors((e) => ({ ...e, [name]: message }))
      return false
    } finally {
      setBusy(null)
      onChanged()
    }
  }

  async function installAll(): Promise<void> {
    for (const b of binaries.filter((x) => !x.installed)) {
      if (!(await install(b.name))) break
    }
  }

  return (
    <div className="content">
      <div className="stack">
        <h1>{tr.setup.title}</h1>
        <p className="muted">{tr.setup.intro}</p>
        <div className="card">
          {binaries.map((b) => {
            const p = progress[b.name]
            const percent = p?.total ? Math.round((p.received / p.total) * 100) : null
            return (
              <div key={b.name} className="field">
                <div>
                  <strong>{b.name}</strong>
                  <div className="muted">{tr.setup.items[b.name]}</div>
                </div>
                <div className="row">
                  {b.installed ? (
                    <span className="status-done">{tr.setup.installed}</span>
                  ) : (
                    <>
                      <button disabled={busy !== null} onClick={() => void install(b.name)}>
                        {errors[b.name] ? tr.setup.retry : tr.setup.install}
                      </button>
                      {busy === b.name && p && (
                        <div className="grow">
                          <div className="progress">
                            <div style={{ width: `${percent ?? 0}%` }} />
                          </div>
                          <span className="muted">
                            {formatBytes(p.received)}
                            {p.total ? ` / ${formatBytes(p.total)}` : ''}
                          </span>
                        </div>
                      )}
                      {errors[b.name] && <span className="error">{errors[b.name]}</span>}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <div>
          <button className="primary" disabled={busy !== null} onClick={() => void installAll()}>
            {tr.setup.installAll}
          </button>
        </div>
      </div>
    </div>
  )
}
