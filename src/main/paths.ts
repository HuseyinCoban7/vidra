import { win32 } from 'node:path'

export type AppPaths = { root: string; bin: string; db: string; archive: string }

export function getAppPaths(localAppData: string): AppPaths {
  const root = win32.join(localAppData, 'Vidra')
  return {
    root,
    bin: win32.join(root, 'bin'),
    db: win32.join(root, 'vidra.db'),
    archive: win32.join(root, 'archive.txt')
  }
}
