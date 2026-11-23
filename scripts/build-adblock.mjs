// Yalnız geliştirme anında çalışır: Ghostery'nin hazır reklam+izleyici filtre listelerini indirir,
// motoru serileştirip resources/adblock.bin'e yazar. Çıktı commit edilir; uygulama çalışırken ağdan
// liste indirmez (tasarım §9). Yenilemek için: npm run build:adblock
import { mkdirSync, writeFileSync } from 'node:fs'
import { ElectronBlocker } from '@ghostery/adblocker-electron'

const engine = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch)
const bytes = engine.serialize()
mkdirSync('resources', { recursive: true })
writeFileSync('resources/adblock.bin', bytes)
console.log(`resources/adblock.bin yazıldı (${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB)`)
