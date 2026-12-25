import { useId } from 'react'

/** Ayar satırı: solda ad ve açıklama, sağda denetim. Denetim adını `id` üzerinden satırdan alır. */
export function Setting({
  label,
  hint,
  wide,
  children
}: {
  label: string
  hint?: string
  /** Metin kutusu, kaydırıcı ve klasör yolu gibi geniş denetimler. */
  wide?: boolean
  children: (labelId: string) => React.ReactNode
}): React.JSX.Element {
  const id = useId()
  return (
    <div className={`setting${wide ? ' wide' : ''}`}>
      <div className="label">
        <span id={id}>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="control">{children(id)}</div>
    </div>
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  labelledBy
}: {
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (v: T) => void
  label?: string
  labelledBy?: string
}): React.JSX.Element {
  return (
    <div className="segmented" role="group" aria-label={label} aria-labelledby={labelledBy}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  labelledBy
}: {
  checked: boolean
  onChange: (v: boolean) => void
  labelledBy: string
}): React.JSX.Element {
  return (
    <label className="switch">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-labelledby={labelledBy}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}
