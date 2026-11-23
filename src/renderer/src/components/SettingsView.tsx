import { useEffect, useState } from 'react'
import type { BinaryName, BinaryStatus, Settings } from '../../../shared/types'
import { TEMPLATES } from '../../../shared/templates'
import { tr } from '../i18n/tr'
import { IconBolt, IconFolder, IconRetry } from './Icons'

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
  const [langs, setLangs] = useState(settings.subtitleLangs.join(', '))
  const [custom, setCustom] = useState(settings.customTemplate)
  const [preview, setPreview] = useState('')
  const [latest, setLatest] = useState<Record<string, string | null>>({})
  const [updating, setUpdating] = useState<BinaryName | null>(null)
  const [message, setMessage] = useState('')

  const template =
    settings.templatePreset === 'custom' ? custom : TEMPLATES[settings.templatePreset]
  const aria2 = binaries.find((b) => b.name === 'aria2c')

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

  async function chooseDir(key: 'outputDir' | 'privateOutputDir' = 'outputDir'): Promise<void> {
    const dir = await window.vidra.settings.chooseDir()
    if (dir) await save({ [key]: dir })
  }

  async function checkUpdates(): Promise<void> {
    const statuses = await window.vidra.binaries.checkUpdates()
    setLatest(Object.fromEntries(statuses.map((s) => [s.name, s.latest])))
  }

  async function install(name: BinaryName): Promise<void> {
    setUpdating(name)
    setMessage('')
    try {
      await window.vidra.binaries.install(name)
      onBinaries()
    } catch (err) {
      setMessage(String(err).includes('checksum') ? tr.setup.checksumFailed : tr.setup.failed)
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="stack">
      {message && (
        <div className="notice" role="alert">
          {message}
        </div>
      )}

      <section className="panel">
        <div className="panel-title">{tr.settings.sections.download}</div>
        <div className="setting">
          <div className="label">{tr.settings.outputDir}</div>
          <div className="row">
            <span className="grow mono">{settings.outputDir}</span>
            <button className="btn" onClick={() => void chooseDir()}>
              <IconFolder size={17} />
              {tr.settings.change}
            </button>
          </div>
        </div>
        <div className="setting">
          <div className="label">
            {tr.settings.privateOutputDir}
            <small>{tr.settings.privateOutputDirHint}</small>
          </div>
          <div className="row">
            <span className="grow mono">{settings.privateOutputDir}</span>
            <button className="btn" onClick={() => void chooseDir('privateOutputDir')}>
              <IconFolder size={17} />
              {tr.settings.change}
            </button>
          </div>
        </div>
        <div className="setting">
          <div className="label">{tr.settings.container}</div>
          <div>
            <div className="segmented">
              {(['mkv', 'mp4'] as const).map((c) => (
                <button
                  key={c}
                  aria-pressed={settings.container === c}
                  onClick={() => void save({ container: c })}
                >
                  {c.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="setting">
          <div className="label">{tr.settings.audioFormat}</div>
          <div>
            <div className="segmented">
              {(['mp3', 'm4a'] as const).map((c) => (
                <button
                  key={c}
                  aria-pressed={settings.audioFormat === c}
                  onClick={() => void save({ audioFormat: c })}
                >
                  {c.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="setting">
          <div className="label">{tr.settings.concurrency}</div>
          <div>
            <div className="segmented">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-pressed={settings.concurrency === n}
                  onClick={() => void save({ concurrency: n })}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="setting">
          <div className="label">
            {tr.settings.background}
            <small>{tr.settings.backgroundHint}</small>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.backgroundDownloads}
              onChange={(e) => void save({ backgroundDownloads: e.target.checked })}
            />
          </label>
        </div>
        <div className="setting">
          <div className="label">
            {tr.settings.clipboardSuggest}
            <small>{tr.settings.clipboardHint}</small>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.clipboardSuggest}
              onChange={(e) => void save({ clipboardSuggest: e.target.checked })}
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <IconBolt size={17} />
          {tr.settings.sections.speed}
        </div>
        <div className="setting">
          <div className="label">
            {tr.settings.speedBoost}
            <small>{tr.settings.speedBoostHint}</small>
          </div>
          <div className="row">
            {aria2?.installed ? (
              <label className="switch">
                <input
                  type="checkbox"
                  checked={settings.speedBoost}
                  onChange={(e) => void save({ speedBoost: e.target.checked })}
                />
                {settings.speedBoost ? tr.rail.boostOn : tr.rail.boostOff}
              </label>
            ) : (
              <button
                className="btn btn-primary"
                disabled={updating !== null}
                onClick={() => void install('aria2c')}
              >
                {updating === 'aria2c' ? tr.options.adding : tr.settings.installAria2}
              </button>
            )}
          </div>
        </div>
        <div className="setting">
          <div className="label">
            {tr.settings.connections}
            <small>{tr.settings.connectionsHint}</small>
          </div>
          <div className="row">
            <input
              type="range"
              min={1}
              max={16}
              value={settings.connections}
              aria-label={tr.settings.connections}
              onChange={(e) => void save({ connections: Number(e.target.value) })}
            />
            <strong style={{ width: 28, textAlign: 'right' }}>{settings.connections}</strong>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">{tr.settings.sections.subtitles}</div>
        <div className="setting">
          <div className="label">{tr.settings.langs}</div>
          <input
            className="input"
            value={langs}
            placeholder={tr.playlist.langsHint}
            onChange={(e) => setLangs(e.target.value)}
            onBlur={() => void save({ subtitleLangs: splitLangs(langs) })}
          />
        </div>
        <div className="setting">
          <div className="label">{tr.settings.autoSubs}</div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.autoSubs}
              onChange={(e) => void save({ autoSubs: e.target.checked })}
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">{tr.settings.sections.naming}</div>
        <div className="row wrap">
          <div className="segmented">
            {(Object.keys(tr.settings.presets) as Array<keyof typeof tr.settings.presets>).map(
              (k) => (
                <button
                  key={k}
                  aria-pressed={settings.templatePreset === k}
                  onClick={() => void save({ templatePreset: k })}
                >
                  {tr.settings.presets[k]}
                </button>
              )
            )}
          </div>
          {settings.templatePreset === 'custom' && (
            <input
              className="input grow mono"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onBlur={() => void save({ customTemplate: custom })}
            />
          )}
        </div>
        <div className="preview">
          {tr.settings.preview}: <span className="mono">{preview}</span>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          {tr.settings.sections.tools}
          <button
            className="btn btn-ghost"
            style={{ marginLeft: 'auto' }}
            onClick={() => void checkUpdates()}
          >
            <IconRetry size={16} />
            {tr.settings.checkUpdates}
          </button>
        </div>
        {binaries.map((b) => {
          const newer = latest[b.name]
          const outdated = b.installed && newer != null && newer !== b.version
          return (
            <div key={b.name} className="setting">
              <div className="label">
                {b.name}
                <small>{tr.setup.items[b.name]}</small>
              </div>
              <div className="row">
                <span className="grow muted mono">
                  {b.installed
                    ? `${tr.settings.installedVersion}: ${b.version ?? '?'}`
                    : tr.settings.notInstalled}
                  {newer ? `  ·  ${tr.settings.latestVersion}: ${newer}` : ''}
                </span>
                {!b.installed || outdated ? (
                  <button
                    className="btn"
                    disabled={updating !== null}
                    onClick={() => void install(b.name)}
                  >
                    {b.installed ? tr.settings.update : tr.settings.install}
                  </button>
                ) : newer ? (
                  <span style={{ color: 'var(--ok)', fontWeight: 700 }}>
                    {tr.settings.upToDate}
                  </span>
                ) : null}
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
