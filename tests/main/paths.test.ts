import { getAppPaths } from '../../src/main/paths'

test('app paths live under LOCALAPPDATA\\Vidra', () => {
  const p = getAppPaths('C:\\Users\\x\\AppData\\Local')
  expect(p.root).toBe('C:\\Users\\x\\AppData\\Local\\Vidra')
  expect(p.bin).toBe('C:\\Users\\x\\AppData\\Local\\Vidra\\bin')
  expect(p.db).toBe('C:\\Users\\x\\AppData\\Local\\Vidra\\vidra.db')
  expect(p.archive).toBe('C:\\Users\\x\\AppData\\Local\\Vidra\\archive.txt')
})
