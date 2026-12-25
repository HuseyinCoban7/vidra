import type { AudioFormat, VideoFormat } from '../../src/shared/types'
import {
  audioLabel,
  dedupeAudio,
  dedupeVideo,
  formatBytes,
  formatDuration,
  formatEta,
  groupByHeight,
  siteName,
  videoLabel
} from '../../src/renderer/src/format'

test('bytes', () => {
  expect(formatBytes(3.1e9)).toBe('2,9 GB')
  expect(formatBytes(512)).toBe('512 B')
  expect(formatBytes(1536)).toBe('1,5 KB')
  expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB')
  expect(formatBytes(690.4 * 1024 * 1024)).toBe('690 MB')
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
  ).toBe('2160p60 · VP9 · ~2,9 GB')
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
  ).toBe('1080p · H264 · ~858 MB')
})

const vf = (id: string, over: Partial<VideoFormat> = {}): VideoFormat => ({
  id,
  height: 240,
  fps: 30,
  vcodec: 'avc1.4d400d',
  ext: 'mp4',
  sizeBytes: null,
  tbr: null,
  hasAudio: false,
  ...over
})

test('dedupes identical-looking video formats, keeping the most informative, order preserved', () => {
  const list = [
    vf('a'), // boyutsuz
    vf('b', { sizeBytes: 600_000 }), // aynısı ama boyutu biliniyor → bu kalır
    vf('c', { vcodec: 'vp09.00' }),
    vf('d', { height: 144 }),
    vf('e', { height: 144, tbr: 90 }), // 144p H264: tbr'si yüksek olan kalır
    vf('f', { hasAudio: true }) // sesli olan ayrı bir seçenek
  ]
  expect(dedupeVideo(list).map((f) => f.id)).toEqual(['b', 'c', 'e', 'f'])
})

test('groups formats of one resolution, first one leads; unknown heights stay separate', () => {
  const list = [
    vf('a', { height: 1080 }),
    vf('b', { height: 1080, vcodec: 'vp9' }),
    vf('c', { height: 720 }),
    vf('d', { height: null }),
    vf('e', { height: null })
  ]
  expect(groupByHeight(list).map((g) => g.map((f) => f.id))).toEqual([
    ['a', 'b'],
    ['c'],
    ['d'],
    ['e']
  ])
})

test('site names are readable', () => {
  expect(siteName('youtube')).toBe('YouTube')
  expect(siteName('www.youtube.com')).toBe('YouTube')
  expect(siteName('youtu.be')).toBe('YouTube')
  expect(siteName('Twitter')).toBe('X')
  expect(siteName('www.ornek.com')).toBe('ornek.com')
})

test('dedupes identical-looking audio formats', () => {
  const af = (id: string, over: Partial<AudioFormat> = {}): AudioFormat => ({
    id,
    acodec: 'mp4a.40.2',
    abr: 130,
    language: null,
    ext: 'm4a',
    sizeBytes: null,
    ...over
  })
  const list = [
    af('a'),
    af('b', { sizeBytes: 5 }),
    af('c', { abr: 48 }),
    af('d', { language: 'tr' })
  ]
  expect(dedupeAudio(list).map((f) => f.id)).toEqual(['b', 'c', 'd'])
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
