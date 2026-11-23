import { readFile } from 'node:fs/promises'
import { ElectronBlocker } from '@ghostery/adblocker-electron'

/**
 * Derleme anında üretilen (scripts/build-adblock.mjs) serileştirilmiş filtre motorunu yükler.
 * Çalışma anında ağdan liste indirilmez. Dosya yoksa/bozuksa engelleyici kapalı çalışılır.
 */
export async function loadBlocker(binPath: string): Promise<ElectronBlocker | null> {
  try {
    return ElectronBlocker.deserialize(new Uint8Array(await readFile(binPath)))
  } catch (err) {
    console.warn('[adblock] filtre motoru yüklenemedi, reklam engelleyici kapalı:', err)
    return null
  }
}
