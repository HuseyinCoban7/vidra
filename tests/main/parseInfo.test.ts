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

test('playlist entries carry their video id; live and upcoming ones are dropped but numbering is kept', () => {
  const r = parseInfoJson(
    {
      _type: 'playlist',
      title: 'P',
      entries: [
        { id: 'a', url: 'https://x/a', title: 'A' },
        { id: 'b', url: 'https://x/b', title: 'B', live_status: 'is_live' },
        null,
        { id: 'd', url: 'https://x/d', title: 'D', live_status: 'is_upcoming' },
        { id: 'e', url: 'https://x/e', title: 'E', live_status: 'not_live' }
      ]
    },
    'u'
  ) as PlaylistInfo
  expect(r.entries.map((e) => [e.index, e.id])).toEqual([
    [1, 'a'],
    [5, 'e']
  ])
})

test('a channel root (a list of tab playlists) resolves to its Videos tab', () => {
  const r = parseInfoJson(
    {
      _type: 'playlist',
      title: 'C',
      webpage_url: 'https://x.com/@c',
      entries: [
        {
          _type: 'playlist',
          title: 'C - Live',
          webpage_url: 'https://x.com/@c/streams',
          entries: [{ id: 'l1', url: 'https://x.com/l1', title: 'Live', live_status: 'is_live' }]
        },
        {
          _type: 'playlist',
          title: 'C - Videos',
          webpage_url: 'https://x.com/@c/videos',
          entries: [
            { id: 'v1', url: 'https://x.com/v1', title: 'V1' },
            { id: 'v2', url: 'https://x.com/v2', title: 'V2' }
          ]
        }
      ]
    },
    'https://x.com/@c'
  ) as PlaylistInfo
  expect(r.kind).toBe('playlist')
  expect(r.url).toBe('https://x.com/@c/videos')
  expect(r.title).toBe('C - Videos')
  expect(r.entries.map((e) => [e.index, e.id])).toEqual([
    [1, 'v1'],
    [2, 'v2']
  ])
})

test('only plain video links are downloaded by their own address', () => {
  const r = parseInfoJson(
    {
      _type: 'playlist',
      title: 'P',
      entries: [
        { _type: 'url', ie_key: 'Youtube', id: 'a', url: 'https://x/a' },
        { _type: 'url', ie_key: 'YoutubeTab', id: 'b', url: 'https://x/list' },
        { _type: 'url_transparent', id: 'c', url: 'https://x/c' },
        { _type: 'url', ie_key: 'Some', id: 'd', url: 'some:123' },
        { id: 'e', url: 'https://cdn/e.mp4' }
      ]
    },
    'u'
  ) as PlaylistInfo
  expect(r.entries.map((e) => e.url)).toEqual(['https://x/a', null, null, null, null])
})

test('playlist entries pick a small thumbnail', () => {
  const thumbs = [
    { url: 'https://i/168.jpg', width: 168 },
    { url: 'https://i/336.jpg', width: 336 },
    { url: 'https://i/1280.jpg', width: 1280 }
  ]
  const r = parseInfoJson(
    {
      _type: 'playlist',
      title: 'P',
      entries: [{ id: 'a', thumbnails: thumbs }, { id: 'b', thumbnails: [thumbs[2]] }, { id: 'c' }]
    },
    'u'
  ) as PlaylistInfo
  expect(r.entries.map((e) => e.thumbnail)).toEqual([
    'https://i/336.jpg',
    'https://i/1280.jpg',
    null
  ])
})
