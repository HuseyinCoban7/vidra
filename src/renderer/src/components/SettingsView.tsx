import { useEffect, useState } from 'react'
import type { BinaryName, BinaryStatus, Settings } from '../../../shared/types'
import { TEMPLATES } from '../../../shared/templates'
import { tr } from '../i18n/tr'
import { AUDIO_FORMATS, CONTAINERS } from '../choices'
import { Segmented, Setting, Switch } from './Controls'
import { IconFolder, IconRetry } from './Icons'

type Section = keyof typeof tr.settings.sections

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
  const [section, setSection] = useState<Section>('download')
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

  async function chooseDir(): Promise<void> {
    const dir = await window.vidra.settings.chooseDir()
    if (dir) await save({ outputDir: dir })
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

  const sections: Record<Section, () => React.ReactNode> = {
    download: () => (
      <>
        <Setting label={tr.settings.outputDir} wide>
          {() => (
            <>
              <span className="grow mono">{settings.outputDir}</span>
              <button className="btn" onClick={() => void chooseDir()}>
                <IconFolder size={17} />
                {tr.settings.change}
              </button>
            </>
          )}
        </Setting>
        <Setting label={tr.settings.container}>
          {(id) => (
            <Segmented
              labelledBy={id}
              value={settings.container}
              options={CONTAINERS}
              onChange={(container) => void save({ container })}
            />
          )}
        </Setting>
        <Setting label={tr.settings.audioFormat}>
          {(id) => (
            <Segmented
              labelledBy={id}
              value={settings.audioFormat}
              options={AUDIO_FORMATS}
              onChange={(audioFormat) => void save({ audioFormat })}
            />
          )}
        </Setting>
        <Setting label={tr.settings.concurrency}>
          {(id) => (
            <Segmented
              labelledBy={id}
              value={settings.concurrency}
              options={[1, 2, 3, 4, 5].map((n) => [n, String(n)] as const)}
              onChange={(concurrency) => void save({ concurrency })}
            />
          )}
        </Setting>
      </>
    ),
    general: () => (
      <>
        <Setting label={tr.settings.theme} hint={tr.settings.themeHint}>
          {(id) => (
            <Segmented
              labelledBy={id}
              value={settings.theme}
              options={(['system', 'dark', 'light'] as const).map(
                (t) => [t, tr.settings.themes[t]] as const
              )}
              onChange={(theme) => void save({ theme })}
            />
          )}
        </Setting>
        <Setting label={tr.settings.background} hint={tr.settings.backgroundHint}>
          {(id) => (
            <Switch
              labelledBy={id}
              checked={settings.backgroundDownloads}
              onChange={(backgroundDownloads) => void save({ backgroundDownloads })}
            />
          )}
        </Setting>
        <Setting label={tr.settings.clipboardSuggest} hint={tr.settings.clipboardHint}>
          {(id) => (
            <Switch
              labelledBy={id}
              checked={settings.clipboardSuggest}
              onChange={(clipboardSuggest) => void save({ clipboardSuggest })}
            />
          )}
        </Setting>
      </>
    ),
    speed: () => (
      <>
        <Setting label={tr.settings.speedBoost} hint={tr.settings.speedBoostHint}>
          {(id) =>
            aria2?.installed ? (
              <Switch
                labelledBy={id}
                checked={settings.speedBoost}
                onChange={(speedBoost) => void save({ speedBoost })}
              />
            ) : (
              <button
                className="btn btn-primary"
                disabled={updating !== null}
                onClick={() => void install('aria2c')}
              >
                {updating === 'aria2c' ? tr.settings.installing : tr.settings.installAria2}
              </button>
            )
          }
        </Setting>
        <Setting label={tr.settings.connections} hint={tr.settings.connectionsHint} wide>
          {(id) => (
            <>
              <input
                type="range"
                min={1}
                max={16}
                value={settings.connections}
                aria-labelledby={id}
                onChange={(e) => void save({ connections: Number(e.target.value) })}
              />
              <strong className="range-value">{settings.connections}</strong>
            </>
          )}
        </Setting>
      </>
    ),
    subtitles: () => (
      <>
        <Setting label={tr.settings.langs} hint={tr.playlist.langsHint} wide>
          {(id) => (
            <input
              className="input grow"
              value={langs}
              aria-labelledby={id}
              onChange={(e) => setLangs(e.target.value)}
              onBlur={() => void save({ subtitleLangs: splitLangs(langs) })}
            />
          )}
        </Setting>
        <Setting label={tr.settings.autoSubs}>
          {(id) => (
            <Switch
              labelledBy={id}
              checked={settings.autoSubs}
              onChange={(autoSubs) => void save({ autoSubs })}
            />
          )}
        </Setting>
      </>
    ),
    naming: () => (
      <>
        <Setting label={tr.settings.template}>
          {(id) => (
            <Segmented
              labelledBy={id}
              value={settings.templatePreset}
              options={(
                Object.keys(tr.settings.presets) as Array<keyof typeof tr.settings.presets>
              ).map((k) => [k, tr.settings.presets[k]] as const)}
              onChange={(templatePreset) => void save({ templatePreset })}
            />
          )}
        </Setting>
        {settings.templatePreset === 'custom' && (
          <input
            className="input mono template"
            value={custom}
            aria-label={tr.settings.presets.custom}
            onChange={(e) => setCustom(e.target.value)}
            onBlur={() => void save({ customTemplate: custom })}
          />
        )}
        <div className="preview">
          {tr.settings.preview}: <span className="mono">{preview}</span>
        </div>
      </>
    ),
    tools: () => (
      <>
        {binaries.map((b) => {
          const newer = latest[b.name]
          const outdated = b.installed && newer != null && newer !== b.version
          return (
            <Setting key={b.name} label={b.name} hint={tr.setup.items[b.name]}>
              {() => (
                <>
                  <span className="muted mono">
                    {b.installed
                      ? `${tr.settings.installedVersion}: ${b.version ?? '?'}`
                      : tr.settings.notInstalled}
                    {outdated ? ` · ${tr.settings.latestVersion}: ${newer}` : ''}
                  </span>
                  {!b.installed || outdated ? (
                    <button
                      className="btn"
                      disabled={updating !== null}
                      onClick={() => void install(b.name)}
                    >
                      {updating === b.name
                        ? tr.settings.installing
                        : b.installed
                          ? tr.settings.update
                          : tr.settings.install}
                    </button>
                  ) : newer ? (
                    <strong className="ok-text">{tr.settings.upToDate}</strong>
                  ) : null}
                </>
              )}
            </Setting>
          )
        })}
        <div className="panel-foot">
          <button className="btn btn-ghost" onClick={() => void checkUpdates()}>
            <IconRetry size={16} />
            {tr.settings.checkUpdates}
          </button>
        </div>
      </>
    )
  }

  return (
    <div className="stack">
      <nav className="subnav" aria-label={tr.settings.sectionNav}>
        {(Object.keys(sections) as Section[]).map((k) => (
          <button
            key={k}
            aria-current={section === k ? 'true' : undefined}
            onClick={() => setSection(k)}
          >
            {tr.settings.sections[k]}
          </button>
        ))}
      </nav>
      {message && (
        <div className="notice" role="alert">
          {message}
        </div>
      )}
      <section className="panel settings" aria-label={tr.settings.sections[section]}>
        {sections[section]()}
      </section>
    </div>
  )
}
