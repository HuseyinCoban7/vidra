import { useEffect, useState } from 'react'
import type { BinaryName, BinaryStatus, Settings } from '../../../shared/types'
import { TEMPLATES } from '../../../shared/templates'
import { tr } from '../i18n/tr'

type Props = {
  settings: Settings
  binaries: BinaryStatus[]
  onSettings: (s: Settings) => void
  onBinaries: () => void
}

const splitLangs = (v: string): string[] =>
  v
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean)

export function SettingsView({
  settings,
  binaries,
  onSettings,
  onBinaries
}: Props): React.JSX.Element {
  const [langs, setLangs] = useState(settings.subtitleLangs.join(','))
  const [custom, setCustom] = useState(settings.customTemplate)
  const [preview, setPreview] = useState('')
  const [latest, setLatest] = useState<Record<string, string | null>>({})
  const [updating, setUpdating] = useState<BinaryName | null>(null)
  const [message, setMessage] = useState('')

  const template =
    settings.templatePreset === 'custom' ? custom : TEMPLATES[settings.templatePreset]

  useEffect(() => {
    const timer = setTimeout(() => {
      void window.vidra.settings
        .previewTemplate(template)
        .then(setPreview)
        .catch(() => setPreview(''))
    }, 300)
    return () => clearTimeout(timer)
  }, [template])

  async function save(patch: Partial<Settings>): Promise<void> {
    setMessage('')
    try {
      onSettings(await window.vidra.settings.set(patch))
    } catch (err) {
      setMessage(String(err).replace(/^Error: (Error invoking remote method '[^']+': )?/, ''))
    }
  }

  async function chooseDir(): Promise<void> {
    const dir = await window.vidra.settings.chooseDir()
    if (dir) await save({ outputDir: dir })
  }

  async function checkUpdates(): Promise<void> {
    const statuses = await window.vidra.binaries.checkUpdates()
    setLatest(Object.fromEntries(statuses.map((s) => [s.name, s.latest])))
  }

  async function update(name: BinaryName): Promise<void> {
    setUpdating(name)
    setMessage('')
    try {
      await window.vidra.binaries.install(name)
      onBinaries()
      await checkUpdates()
    } catch (err) {
      setMessage(String(err).includes('checksum') ? tr.setup.checksumFailed : tr.setup.failed)
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="field">
          <span>{tr.settings.outputDir}</span>
          <div className="row">
            <span className="grow mono">{settings.outputDir}</span>
            <button onClick={() => void chooseDir()}>{tr.settings.change}</button>
          </div>
        </div>
        <div className="field">
          <span>{tr.settings.container}</span>
          <select
            value={settings.container}
            onChange={(e) => void save({ container: e.target.value as 'mkv' | 'mp4' })}
          >
            <option value="mkv">MKV</option>
            <option value="mp4">MP4</option>
          </select>
        </div>
        <div className="field">
          <span>{tr.settings.audioFormat}</span>
          <select
            value={settings.audioFormat}
            onChange={(e) => void save({ audioFormat: e.target.value as 'mp3' | 'm4a' })}
          >
            <option value="mp3">MP3</option>
            <option value="m4a">M4A</option>
          </select>
        </div>
        <div className="field">
          <span>{tr.settings.concurrency}</span>
          <input
            type="number"
            min={1}
            max={5}
            value={settings.concurrency}
            onChange={(e) => void save({ concurrency: Number(e.target.value) || 1 })}
          />
        </div>
        <div className="field">
          <span>{tr.settings.langs}</span>
          <input
            type="text"
            value={langs}
            onChange={(e) => setLangs(e.target.value)}
            onBlur={() => void save({ subtitleLangs: splitLangs(langs) })}
          />
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.autoSubs}
            onChange={(e) => void save({ autoSubs: e.target.checked })}
          />
          {tr.settings.autoSubs}
        </label>
        {message && <div className="error">{message}</div>}
      </div>

      <div className="card">
        <h3>{tr.settings.template}</h3>
        <div className="field">
          <select
            value={settings.templatePreset}
            onChange={(e) =>
              void save({ templatePreset: e.target.value as Settings['templatePreset'] })
            }
          >
            {(Object.keys(tr.settings.presets) as Array<keyof typeof tr.settings.presets>).map(
              (k) => (
                <option key={k} value={k}>
                  {tr.settings.presets[k]}
                </option>
              )
            )}
          </select>
          {settings.templatePreset === 'custom' && (
            <input
              type="text"
              className="mono"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onBlur={() => void save({ customTemplate: custom })}
            />
          )}
        </div>
        <div className="muted">
          {tr.settings.preview}: <span className="mono">{preview}</span>
        </div>
      </div>

      <div className="card">
        <h3>{tr.settings.binaries}</h3>
        {binaries.map((b) => {
          const newer = latest[b.name]
          const outdated = newer != null && newer !== b.version
          return (
            <div key={b.name} className="row" style={{ padding: '4px 0' }}>
              <strong style={{ width: 90 }}>{b.name}</strong>
              <span className="muted grow mono">
                {tr.settings.installedVersion}: {b.version ?? '?'}
                {newer ? ` · ${tr.settings.latestVersion}: ${newer}` : ''}
              </span>
              {outdated ? (
                <button disabled={updating !== null} onClick={() => void update(b.name)}>
                  {tr.settings.update}
                </button>
              ) : newer ? (
                <span className="status-done">{tr.settings.upToDate}</span>
              ) : null}
            </div>
          )
        })}
        <div style={{ marginTop: 8 }}>
          <button onClick={() => void checkUpdates()}>{tr.settings.checkUpdates}</button>
        </div>
      </div>
    </div>
  )
}
