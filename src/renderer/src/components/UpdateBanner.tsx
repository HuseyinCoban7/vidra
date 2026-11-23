import { useState } from 'react'
import type { BinaryName, BinaryStatus } from '../../../shared/types'
import { tr } from '../i18n/tr'
import { IconClose } from './Icons'

type Props = {
  updates: BinaryStatus[]
  onInstalled: () => void
  onDismiss: () => void
}

/** Sessiz güncelleme yok: yalnız kullanıcı "Güncelle"ye basarsa indirilir ve hash doğrulanır. */
export function UpdateBanner({ updates, onInstalled, onDismiss }: Props): React.JSX.Element | null {
  const [busy, setBusy] = useState<BinaryName | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (updates.length === 0) return null

  async function update(name: BinaryName): Promise<void> {
    setBusy(name)
    setError(null)
    try {
      await window.vidra.binaries.install(name)
      onInstalled()
    } catch (err) {
      setError(String(err).includes('checksum') ? tr.setup.checksumFailed : tr.setup.failed)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="banner" role="status">
      <span className="grow">
        {tr.update.available}: {updates.map((u) => `${u.name} ${u.latest ?? ''}`.trim()).join(', ')}
        {error && ` — ${error}`}
      </span>
      {updates.map((u) => (
        <button
          key={u.name}
          className="btn"
          disabled={busy !== null}
          onClick={() => void update(u.name)}
        >
          {tr.update.update} {u.name}
        </button>
      ))}
      <button
        className="icon-btn"
        style={{ color: 'inherit' }}
        title={tr.update.dismiss}
        onClick={onDismiss}
      >
        <IconClose size={17} />
      </button>
    </div>
  )
}
