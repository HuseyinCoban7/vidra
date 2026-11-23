import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'

export class ChecksumError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ChecksumError'
  }
}

/** `<sha256>  <ad>` veya `<sha256> *<ad>` satırlarını ad → küçük harfli hash haritasına çevirir. */
export function parseSumsFile(text: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const line of text.split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line)
    if (m) map.set(m[2], m[1].toLowerCase())
  }
  return map
}

/** Metindeki ilk 64 haneli hex değeri döner (`.sha256sum` ve PowerShell `Hash : …` biçimleri). */
export function extractSha256(text: string): string | null {
  const m = /\b([0-9a-fA-F]{64})\b/.exec(text)
  return m ? m[1].toLowerCase() : null
}

export function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(path)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      // 'end' değil 'close': dosya tanıtıcısı kapanmadan çözülürse Windows'ta hemen ardından
      // gelen silme/taşıma (kurulumda rename) aralıklı olarak EBUSY/ENOTEMPTY verir.
      .on('close', () => resolve(hash.digest('hex')))
  })
}
