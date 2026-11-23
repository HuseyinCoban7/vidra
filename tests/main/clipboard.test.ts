import { pickClipboardUrl } from '../../src/main/clipboard'

test('suggests a copied link once, only when the whole clipboard is an http(s) URL', () => {
  expect(pickClipboardUrl('  https://x.com/v ', null)).toBe('https://x.com/v')
  expect(pickClipboardUrl('https://x.com/v', 'https://x.com/v')).toBeNull()
  expect(pickClipboardUrl('gizli-sifre-123', null)).toBeNull()
  expect(pickClipboardUrl('bak: https://x.com', null)).toBeNull()
  expect(pickClipboardUrl('file:///C:/x', null)).toBeNull()
  expect(pickClipboardUrl('https://' + 'a'.repeat(5000), null)).toBeNull()
  expect(pickClipboardUrl('', null)).toBeNull()
})
