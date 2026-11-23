import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extractSha256, parseSumsFile, sha256File } from '../../src/main/binaries/checksums'

test('parses sums file both styles', () => {
  const m = parseSumsFile('AB'.repeat(32) + '  yt-dlp.exe\n' + 'cd'.repeat(32) + ' *x.zip\n')
  expect(m.get('yt-dlp.exe')).toBe('ab'.repeat(32))
  expect(m.get('x.zip')).toBe('cd'.repeat(32))
})

test('extracts hash from powershell output', () => {
  expect(extractSha256('Algorithm : SHA256\nHash      : ' + 'EF'.repeat(32) + '\nPath : x')).toBe(
    'ef'.repeat(32)
  )
  expect(extractSha256('no hash here')).toBeNull()
})

test('sha256 of file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vidra-'))
  try {
    const f = join(dir, 'a.bin')
    writeFileSync(f, 'abc')
    expect(await sha256File(f)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
