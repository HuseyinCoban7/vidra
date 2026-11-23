import { classifyError, parseOutputLine } from '../../src/main/ytdlp/output'

test('progress from bytes', () => {
  const r = parseOutputLine(
    'VIDRA_PROGRESS {"status":"downloading","downloaded_bytes":50,"total_bytes":200,"speed":10,"eta":15}'
  )
  expect(r).toEqual({
    type: 'progress',
    progress: {
      percent: 25,
      downloadedBytes: 50,
      totalBytes: 200,
      speed: 10,
      eta: 15,
      status: 'downloading'
    }
  })
})

test('progress from fragments when size unknown', () => {
  const r = parseOutputLine(
    'VIDRA_PROGRESS {"status":"downloading","downloaded_bytes":5,"fragment_index":3,"fragment_count":12}'
  )
  expect(r).toMatchObject({ progress: { percent: 25 } })
})

test('final file path is a JSON string (yt-dlp stdout is not UTF-8 on Windows)', () => {
  expect(parseOutputLine('VIDRA_FILE "D:\\\\V\\\\a b.mkv"')).toEqual({
    type: 'file',
    path: 'D:\\V\\a b.mkv'
  })
  expect(parseOutputLine('VIDRA_FILE "D:\\\\V\\\\B\\u00f6l\\u00fcm \\u015eeker.mkv"')).toEqual({
    type: 'file',
    path: 'D:\\V\\Bölüm Şeker.mkv'
  })
  expect(parseOutputLine('[youtube] abc: Downloading webpage')).toBeNull()
})

test('malformed or non-string file path is ignored', () => {
  expect(parseOutputLine('VIDRA_FILE D:\\V\\raw.mkv')).toBeNull()
  expect(parseOutputLine('VIDRA_FILE 42')).toBeNull()
})

test('malformed progress json is ignored', () => {
  expect(parseOutputLine('VIDRA_PROGRESS {oops')).toBeNull()
})

test.each([
  ['ERROR: [generic] Unsupported URL: https://x', 'unsupported'],
  ['ERROR: [youtube] x: Sign in to confirm your age. Use --cookies-from-browser', 'login-required'],
  ['ERROR: [x] This video is DRM protected', 'drm'],
  [
    'ERROR: Unable to download webpage: <urlopen error [Errno 11001] getaddrinfo failed>',
    'network'
  ],
  ['ERROR: something odd', 'unknown']
])('classifies %s', (stderr, code) => {
  expect(classifyError(stderr).code).toBe(code)
})

test('message is last ERROR line without prefix', () => {
  expect(classifyError('WARNING: a\nERROR: first\nERROR: second\n').message).toBe('second')
})

test('parses the aria2c console readout into progress', () => {
  const r = parseOutputLine('[#74bcc1 3.0MiB/12MiB(25%) CN:8 DL:1.5MiB ETA:1m6s]')
  expect(r).toEqual({
    type: 'progress',
    progress: {
      percent: 25,
      downloadedBytes: 3 * 1024 * 1024,
      totalBytes: 12 * 1024 * 1024,
      speed: 1.5 * 1024 * 1024,
      eta: 66,
      status: 'downloading'
    }
  })
  expect(parseOutputLine('   [#a1 512KiB/2.0GiB(0%) CN:1 DL:0B]')).toMatchObject({
    progress: { downloadedBytes: 512 * 1024, eta: null, speed: 0 }
  })
})
