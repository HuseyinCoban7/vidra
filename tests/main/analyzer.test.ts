import { Analyzer } from '../../src/main/analyzer'
import video from '../fixtures/video.json'

const make = (code: number | null, stdout: string, stderr: string): Analyzer =>
  new Analyzer({
    paths: { ytdlp: 'yt-dlp.exe', deno: 'deno.exe' },
    collect: async () => ({ code, stdout, stderr })
  })

test('analyzer maps unsupported url', async () => {
  const r = await make(1, '', 'ERROR: [generic] Unsupported URL: x').analyze('https://x')
  expect(r).toMatchObject({ kind: 'error', code: 'unsupported' })
})

test('analyzer parses success', async () => {
  const r = await make(0, JSON.stringify(video), '').analyze('https://x')
  expect(r.kind).toBe('video')
})

test('analyzer maps malformed json to unknown error', async () => {
  const r = await make(0, '{not json', '').analyze('https://x')
  expect(r).toMatchObject({ kind: 'error', code: 'unknown' })
})

test('analyzer passes yt-dlp path, url and headers to collect', async () => {
  let seen: { exe: string; args: string[] } | undefined
  const a = new Analyzer({
    paths: { ytdlp: 'Y', deno: 'D' },
    collect: async (exe, args) => {
      seen = { exe, args }
      return { code: 0, stdout: JSON.stringify(video), stderr: '' }
    }
  })
  await a.analyze('https://x/m.m3u8', { Referer: 'https://p' })
  expect(seen?.exe).toBe('Y')
  expect(seen?.args.slice(-2)).toEqual(['--', 'https://x/m.m3u8'])
  expect(seen?.args).toEqual(expect.arrayContaining(['--referer', 'https://p']))
})
