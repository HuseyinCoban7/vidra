import {
  audioLabel,
  formatBytes,
  formatDuration,
  formatEta,
  videoLabel
} from '../../src/renderer/src/format'

test('bytes', () => {
  expect(formatBytes(3.1e9)).toBe('2.9 GB')
  expect(formatBytes(512)).toBe('512 B')
  expect(formatBytes(1536)).toBe('1.5 KB')
  expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  expect(formatBytes(null)).toBe('?')
})

test('duration', () => {
  expect(formatDuration(2530)).toBe('42:10')
  expect(formatDuration(3725)).toBe('1:02:05')
  expect(formatDuration(59)).toBe('0:59')
  expect(formatDuration(null)).toBe('')
})

test('eta', () => {
  expect(formatEta(65)).toBe('1 dk 5 sn')
  expect(formatEta(45)).toBe('45 sn')
  expect(formatEta(3700)).toBe('1 sa 1 dk')
  expect(formatEta(null)).toBe('')
})

test('video label', () => {
  expect(
    videoLabel({
      id: '1',
      height: 2160,
      fps: 60,
      vcodec: 'vp09.00',
      ext: 'webm',
      sizeBytes: 3.1e9,
      tbr: null,
      hasAudio: false
    })
  ).toBe('2160p60 · VP9 · ~2.9 GB')
  expect(
    videoLabel({
      id: '0',
      height: null,
      fps: null,
      vcodec: null,
      ext: 'mp4',
      sizeBytes: null,
      tbr: null,
      hasAudio: true
    })
  ).toBe('MP4 · boyut bilinmiyor')
  expect(
    videoLabel({
      id: '2',
      height: 1080,
      fps: 30,
      vcodec: 'avc1.640028',
      ext: 'mp4',
      sizeBytes: 9e8,
      tbr: null,
      hasAudio: false
    })
  ).toBe('1080p · H264 · ~858.3 MB')
})

test('audio label', () => {
  expect(
    audioLabel({ id: 'a', acodec: 'opus', abr: 160, language: 'tr', ext: 'webm', sizeBytes: null })
  ).toBe('Opus · 160k · tr')
  expect(
    audioLabel({
      id: 'b',
      acodec: 'mp4a.40.2',
      abr: null,
      language: null,
      ext: 'm4a',
      sizeBytes: null
    })
  ).toBe('AAC')
  expect(
    audioLabel({ id: 'c', acodec: null, abr: null, language: null, ext: 'mp3', sizeBytes: null })
  ).toBe('MP3')
})
