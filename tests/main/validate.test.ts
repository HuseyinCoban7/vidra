import {
  assertHttpUrl,
  assertId,
  sanitizeRequest,
  sanitizeSettingsPatch
} from '../../src/main/validate'

const valid = {
  source: { kind: 'url', url: 'https://x.com/v' },
  title: 'Başlık',
  mode: 'av',
  videoFormatId: '137',
  audioFormatId: '140',
  maxHeight: null,
  container: 'mkv',
  audioFormat: 'mp3',
  subtitleLangs: ['tr', 'en'],
  autoSubs: false,
  outputDir: '',
  template: ''
}

test('rejects non-http urls', () => {
  for (const v of ['file:///C:/x', 'javascript:alert(1)', '--exec calc', 'x.com', 42, null]) {
    expect(() => assertHttpUrl(v)).toThrow()
  }
  expect(assertHttpUrl(' https://x.com/v ')).toBe('https://x.com/v')
})

test('rejects bad ids', () => {
  expect(() => assertId('../x')).toThrow()
  expect(() => assertId('')).toThrow()
  expect(assertId('a_1-B')).toBe('a_1-B')
})

test('accepts a valid request unchanged', () => {
  expect(sanitizeRequest(valid)).toEqual(valid)
})

test('accepts a sniffed source and a playlist index', () => {
  const sniffed = {
    ...valid,
    source: { kind: 'sniffed', streamId: 'abc-123', url: 'https://c/m.m3u8', pageUrl: 'https://p' }
  }
  expect(sanitizeRequest(sniffed).source).toEqual(sniffed.source)
  const pl = { ...valid, source: { kind: 'url', url: 'https://x/pl', playlistIndex: 3 } }
  expect(sanitizeRequest(pl).source).toEqual(pl.source)
})

test('rejects relative output dir but allows absolute and empty', () => {
  expect(() => sanitizeRequest({ ...valid, outputDir: 'rel' })).toThrow()
  expect(sanitizeRequest({ ...valid, outputDir: 'D:\\Videos' }).outputDir).toBe('D:\\Videos')
})

test.each([
  ['mode', { mode: 'x' }],
  ['container', { container: 'avi' }],
  ['audioFormat', { audioFormat: 'flac' }],
  ['option-like format id', { videoFormatId: '--exec' }],
  ['format id with space', { audioFormatId: '1 2' }],
  ['maxHeight', { maxHeight: -5 }],
  ['subtitle lang', { subtitleLangs: ['tr;rm'] }],
  ['subtitle exclusion', { subtitleLangs: ['-en'] }],
  ['autoSubs type', { autoSubs: 'yes' }],
  ['source scheme', { source: { kind: 'url', url: 'ftp://x/v' } }],
  ['source kind', { source: { kind: 'x', url: 'https://x' } }],
  ['playlist index', { source: { kind: 'url', url: 'https://x', playlistIndex: 0 } }],
  [
    'sniffed stream id',
    { source: { kind: 'sniffed', streamId: '../x', url: 'https://a', pageUrl: 'https://b' } }
  ]
])('rejects invalid %s', (_name, patch) => {
  expect(() => sanitizeRequest({ ...valid, ...patch })).toThrow()
})

test('rejects non-object requests', () => {
  expect(() => sanitizeRequest(null)).toThrow()
  expect(() => sanitizeRequest('x')).toThrow()
})

test('settings patch keeps known valid keys and drops the rest', () => {
  const p = sanitizeSettingsPatch({
    container: 'mp4',
    concurrency: 3,
    subtitleLangs: ['tr'],
    evil: 'x',
    outputDir: 'D:\\V'
  })
  expect(p).toEqual({ container: 'mp4', concurrency: 3, subtitleLangs: ['tr'], outputDir: 'D:\\V' })
})

test('settings patch rejects invalid values', () => {
  expect(() => sanitizeSettingsPatch({ container: 'avi' })).toThrow()
  expect(() => sanitizeSettingsPatch({ outputDir: 'relative' })).toThrow()
  expect(() => sanitizeSettingsPatch({ concurrency: 'many' })).toThrow()
  expect(() => sanitizeSettingsPatch(null)).toThrow()
})

test('accepts a playlist expectId and rejects ones that could break the match filter', () => {
  const ok = {
    ...valid,
    source: { kind: 'url', url: 'https://x/pl', playlistIndex: 2, expectId: 'abc_1-x.Z' }
  }
  expect(sanitizeRequest(ok).source).toEqual(ok.source)
  for (const bad of ['a" | x', '', 'x'.repeat(65), 'a b']) {
    expect(() =>
      sanitizeRequest({ ...valid, source: { kind: 'url', url: 'https://x', expectId: bad } })
    ).toThrow()
  }
})

test('settings patch accepts speed options', () => {
  expect(sanitizeSettingsPatch({ speedBoost: false, connections: 4 })).toEqual({
    speedBoost: false,
    connections: 4
  })
  expect(() => sanitizeSettingsPatch({ speedBoost: 'yes' })).toThrow()
  expect(() => sanitizeSettingsPatch({ connections: 'many' })).toThrow()
})

test('settings patch accepts background and clipboard switches', () => {
  expect(sanitizeSettingsPatch({ backgroundDownloads: false, clipboardSuggest: true })).toEqual({
    backgroundDownloads: false,
    clipboardSuggest: true
  })
  expect(() => sanitizeSettingsPatch({ clipboardSuggest: 1 })).toThrow()
})

test('private flag on requests and the private folder setting are validated', () => {
  expect(sanitizeRequest({ ...valid, private: true }).private).toBe(true)
  expect(sanitizeRequest(valid).private).toBeUndefined()
  expect(() => sanitizeRequest({ ...valid, private: 'yes' })).toThrow()
  expect(sanitizeSettingsPatch({ privateOutputDir: 'D:\\Gizli' })).toEqual({
    privateOutputDir: 'D:\\Gizli'
  })
  expect(() => sanitizeSettingsPatch({ privateOutputDir: 'rel' })).toThrow()
})
