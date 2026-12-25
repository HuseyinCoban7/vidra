import { useState } from 'react'

/** Küçük resim; adres yoksa ya da resim yüklenmezse (süresi dolmuş, çevrimdışı) yerine simge görünür. */
export function Thumb({
  src,
  children
}: {
  src: string | null | undefined
  children: React.ReactNode
}): React.JSX.Element {
  const [failed, setFailed] = useState<string | null>(null)
  return (
    <div className="thumb">
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
        />
      ) : (
        children
      )}
    </div>
  )
}
