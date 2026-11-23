import type { VidraApi } from '../shared/ipc'

declare global {
  interface Window {
    vidra: VidraApi
  }
}
