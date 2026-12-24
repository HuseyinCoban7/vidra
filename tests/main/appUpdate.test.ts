import { findNewVersion, isNewer } from '../../src/main/appUpdate'

test('compares version numbers, not text', () => {
  expect(isNewer('v1.0.10', '1.0.9')).toBe(true)
  expect(isNewer('2.0.0', '1.9.9')).toBe(true)
  expect(isNewer('v1.0.3', '1.0.3')).toBe(false)
  expect(isNewer('1.0.9', '1.1.0')).toBe(false)
  expect(isNewer('beta', '1.0.0')).toBe(false)
})

test('returns the new version number or null', async () => {
  const f = (async () => Response.json({ tag_name: 'v1.2.0' })) as unknown as typeof fetch
  expect(await findNewVersion('1.1.0', f)).toBe('1.2.0')
  expect(await findNewVersion('1.2.0', f)).toBeNull()
})
