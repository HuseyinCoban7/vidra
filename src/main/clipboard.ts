/**
 * Pano önerisi: pencere odaklandığında panodaki metin tek başına bir http(s) bağlantısıysa ve daha önce
 * önerilmediyse onu döner. Pano içeriği saklanmaz ve yalnızca bağlantı biçimindeyse kullanılır
 * (parola vb. düz metin hiçbir zaman arayüze gitmez).
 */
export function pickClipboardUrl(text: string, lastSuggested: string | null): string | null {
  const t = text.trim()
  if (t.length === 0 || t.length > 2048) return null
  if (!/^https?:\/\/\S+$/i.test(t)) return null
  try {
    new URL(t)
  } catch {
    return null
  }
  return t === lastSuggested ? null : t
}
