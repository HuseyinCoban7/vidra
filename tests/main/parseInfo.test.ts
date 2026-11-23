import { parseInfoJson } from '../../src/main/ytdlp/parseInfo'
import type { MediaInfo, PlaylistInfo } from '../../src/shared/types'
import video from '../fixtures/video.json'
import playlist from '../fixtures/playlist.json'
import generic from '../fixtures/generic.json'

test('splits and sorts formats, skips storyboards', () => {
  const r = parseInfoJson(video, 'u') as MediaInfo
  expect(r.kind).toBe('video')
  expect(r.videoFormats.map((f) => f.height)).toEqual([2160, 1080])
  expect(r.videoFormats[0].hasAudio).toBe(false)
  expect(r.videoFormats[0].sizeBytes).toBe(3100000000)
  expect(r.audioFormats.map((f) => f.abr)).toEqual([160, 128])
})

test('collects manual and auto subtitles, drops live_chat', () => {
  const r = parseInfoJson(video, 'u') as MediaInfo
  expect(r.subtitles).toEqual([
    { lang: 'tr', name: 'Türkçe', auto: false },
    { lang: 'en', name: 'English (auto)', auto: true }
  ])
})

test('generic format without codec info', () => {
  const r = parseInfoJson(generic, 'u') as MediaInfo
  expect(r.videoFormats).toHaveLength(1)
  expect(r.videoFormats[0].hasAudio).toBe(true)
  expect(r.audioFormats).toHaveLength(0)
})

test('playlist entries numbered with fallback title', () => {
  const r = parseInfoJson(playlist, 'u') as PlaylistInfo
  expect(r.kind).toBe('playlist')
  expect(r.entries.map((e) => e.index)).toEqual([1, 2, 3])
  expect(r.entries.map((e) => e.url)).toEqual([
    'https://example.com/1',
    'https://example.com/2',
    'https://example.com/3'
  ])
  expect(r.entries[2].title).toBe('#3')
})

test('live stream maps to live error', () => {
  expect(parseInfoJson({ ...video, is_live: true }, 'u')).toMatchObject({
    kind: 'error',
    code: 'live'
  })
})

test('no usable formats maps to unsupported', () => {
  expect(parseInfoJson({ ...video, formats: [] }, 'u')).toMatchObject({
    kind: 'error',
    code: 'unsupported'
  })
})
