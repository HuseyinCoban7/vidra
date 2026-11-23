import { classifyStream, contentLengthFrom } from '../../src/main/sniffer/classify'

test.each([
  ['https://c/x/master.m3u8?token=1', null, null, 'hls'],
  ['https://c/play', 'application/vnd.apple.mpegurl', null, 'hls'],
  ['https://c/play', 'application/x-mpegURL', null, 'hls'],
  ['https://c/m.mpd', null, null, 'dash'],
  ['https://c/manifest', 'application/dash+xml', null, 'dash'],
  ['https://c/seg-12.ts', 'video/mp2t', 5e5, null],
  ['https://c/chunk.m4s', 'video/iso.segment', 5e5, null],
  ['https://c/v.mp4', 'video/mp4', 80e6, 'file'],
  ['https://c/v.webm?sig=1', null, null, 'file'],
  ['https://c/ad.mp4', 'video/mp4', 300_000, null],
  ['https://c/style.css', 'text/css', 1000, null],
  ['not a url.mp4', null, null, 'file']
])('classifies %s (%s, %s)', (url, contentType, length, kind) => {
  expect(classifyStream(url, contentType, length)).toBe(kind)
})

test('content-range total wins over content-length', () => {
  expect(
    contentLengthFrom({ 'Content-Range': ['bytes 0-1023/90000000'], 'content-length': ['1024'] })
  ).toBe(90000000)
})

test('falls back to content-length, then null', () => {
  expect(contentLengthFrom({ 'Content-Length': ['2048'] })).toBe(2048)
  expect(contentLengthFrom({})).toBeNull()
  expect(contentLengthFrom({ 'content-length': ['abc'] })).toBeNull()
})
