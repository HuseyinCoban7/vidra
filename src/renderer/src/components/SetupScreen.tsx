import { useEffect, useState } from 'react'
import type { BinaryName, BinaryStatus } from '../../../shared/types'
import { formatBytes } from '../format'
import { tr } from '../i18n/tr'
import { IconCheck, IconDownload, Logo } from './Icons'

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
      // İsteğe bağlı hızlandırıcının hatası zorunlu kurulumu durdurmaz.
      if (!(await install(b.name)) && b.name !== 'aria2c') break
    }
  }

  return (
    <div className="scroll" style={{ height: '100%' }}>
      <div className="setup">
        <Logo size={64} />
        <div>
          <h1>{tr.setup.title}</h1>
          <p className="muted">{tr.setup.intro}</p>
        </div>
        <section className="panel">
          {binaries.map((b) => {
            const p = progress[b.name]
            const percent = p?.total ? Math.round((p.received / p.total) * 100) : 0
            return (
              <div key={b.name} className="tool">
                <div>
                  <span className="name">{b.name}</span>
                  {b.name === 'aria2c' && <span className="opt">{tr.setup.optional}</span>}
                  <div className="muted">{tr.setup.items[b.name]}</div>
                  {errors[b.name] && <div className="error-text">{errors[b.name]}</div>}
                </div>
                {b.installed ? (
                  <span className="row" style={{ color: 'var(--ok)', fontWeight: 700 }}>
                    <IconCheck size={18} />
                    {tr.setup.installed}
                  </span>
                ) : (
                  <button
                    className="btn"
                    disabled={busy !== null}
                    onClick={() => void install(b.name)}
                  >
                    {errors[b.name] ? tr.setup.retry : tr.setup.install}
                  </button>
                )}
                {busy === b.name && p && (
                  <div className="bar">
                    <div className="tape" style={{ marginTop: 4 }}>
                      <div style={{ width: `${percent}%` }} />
                    </div>
                    <span className="qmeta">
                      {formatBytes(p.received)}
                      {p.total ? ` / ${formatBytes(p.total)}` : ''}
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </section>
        <div>
          <button
            className="btn btn-primary btn-big"
            disabled={busy !== null}
            onClick={() => void installAll()}
          >
            <IconDownload size={18} />
            {tr.setup.installAll}
          </button>
        </div>
      </div>
    </div>
  )
}
