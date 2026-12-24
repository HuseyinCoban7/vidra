import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { removePartials } from '../../src/main/partials'

test('removes only the leftovers of this download, never finished or user files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vidra-part-'))
  const leftovers = [
    'Ad v1.2.mp4.part',
    'Ad v1.2.f137.mp4.part-Frag12',
    'Ad v1.2.f137.mp4.part-Frag12.part',
    'Ad v1.2.f137.mp4.part.aria2',
    'Ad v1.2.f137.mp4.ytdl',
    'Ad v1.2.f251.webm',
    'Ad v1.2.fhls-720.mp4',
    'Ad v1.2.temp.mkv'
  ]
  const keep = [
    'Ad v1.2.mkv',
    'Ad v1.2.fr.srt',
    'Ad v1.2.final.mp4',
    'Ad v1.2.f1.txt',
    'Ad v1.2 (2).mp4.part',
    'Ad.mp4.part',
    'Baska.mp4.part'
  ]
  for (const n of [...leftovers, ...keep]) writeFileSync(join(dir, n), 'x')
  await removePartials(join(dir, 'Ad v1.2.mp4'), ['hls-720'])
  expect(readdirSync(dir).sort()).toEqual([...keep].sort())
  rmSync(dir, { recursive: true, force: true })
  await removePartials(join(dir, 'yok.mp4'), []) // klasör yoksa hata vermez
})
