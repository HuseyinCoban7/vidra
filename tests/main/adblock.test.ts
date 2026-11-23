import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ElectronBlocker } from '@ghostery/adblocker-electron'
import { Request } from '@ghostery/adblocker'
import { loadBlocker } from '../../src/main/sniffer/adblock'

test('bundled resources/adblock.bin loads and blocks a well-known ad host', async () => {
  const blocker = await loadBlocker(join(__dirname, '..', '..', 'resources', 'adblock.bin'))
  expect(blocker).not.toBeNull()
  const ad = Request.fromRawDetails({
    url: 'https://securepubads.g.doubleclick.net/tag/js/gpt.js',
    sourceUrl: 'https://site.com/',
    type: 'script'
  })
  expect(blocker!.match(ad).match).toBe(true)
})

test('missing filter file yields no blocker instead of throwing', async () => {
  expect(await loadBlocker('C:\\no\\such\\adblock.bin')).toBeNull()
})

test('serialized engine loads and blocks matching requests', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vidra-ab-'))
  try {
    const file = join(dir, 'adblock.bin')
    writeFileSync(file, ElectronBlocker.parse('||ads.example.com^').serialize())
    const blocker = await loadBlocker(file)
    expect(blocker).not.toBeNull()
    const blocked = Request.fromRawDetails({
      url: 'https://ads.example.com/x.js',
      sourceUrl: 'https://site.com/',
      type: 'script'
    })
    const allowed = Request.fromRawDetails({
      url: 'https://site.com/player.js',
      sourceUrl: 'https://site.com/',
      type: 'script'
    })
    expect(blocker!.match(blocked).match).toBe(true)
    expect(blocker!.match(allowed).match).toBe(false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
