import { readdir, rm } from 'node:fs/promises'
import { win32 } from 'node:path'

/**
 * yt-dlp/aria2c'nin yarım bıraktığı adlar: "Ad.mp4.part", "Ad.f137.mp4.part-Frag3", "Ad.mp4.part.aria2",
 * "Ad.mp4.ytdl", "Ad.temp.mkv". Bitmiş dosya ve altyazılar eşleşmez.
 */
const PARTIAL =
  /^(\.f[\w.=~-]+)?\.\w+\.(part(-Frag\d+)?(\.part)?(\.aria2)?|ytdl|aria2)$|^\.temp\.\w+$/
/** Birleştirilmeyi bekleyen tek akış: "Ad.f137.mp4". Kimlik bilinmiyorsa yalnız sayıyla başlayan (YouTube). */
const STREAM = /^\.f([\w.=~-]+)\.(mp4|webm|m4a|mkv|mp3|mov|flv|ogg|opus|ts)$/

export const stemOf = (path: string): string => {
  const { dir, name } = win32.parse(path)
  return win32.join(dir, name)
}

export function isPartialOf(stem: string, fileName: string, formatIds: string[]): boolean {
  const base = win32.basename(stem)
  if (!fileName.startsWith(base)) return false
  const rest = fileName.slice(base.length)
  if (PARTIAL.test(rest)) return true
  const id = STREAM.exec(rest)?.[1]
  // "Ad.final.mp4" ya da "Ad.fr.srt" kullanıcının kendi dosyası olabilir: silinmez.
  return id !== undefined && (formatIds.includes(id) || /^\d{2,4}(-\w+)?$/.test(id))
}

/** Yarım kalan indirmenin dosyalarını siler. Bitmiş dosyaya dokunmaz; silinemeyen dosya atlanır. */
export async function removePartials(destPath: string, formatIds: string[]): Promise<void> {
  const stem = stemOf(destPath)
  const dir = win32.dirname(stem)
  const names = await readdir(dir).catch(() => [])
  for (const name of names) {
    if (!isPartialOf(stem, name, formatIds)) continue
    // Yeni kapatılan süreç dosyayı bir an daha tutabilir: birkaç kez denenir.
    await rm(win32.join(dir, name), { force: true, maxRetries: 5, retryDelay: 200 }).catch((err) =>
      console.warn('[partials] yarım dosya silinemedi:', err)
    )
  }
}
