import { contextBridge, ipcRenderer } from 'electron'
import { CH, type Unsubscribe, type VidraApi } from '../shared/ipc'

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>

function on<T>(channel: string, cb: (payload: T) => void): Unsubscribe {
  const handler = (_event: unknown, payload: T): void => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

const api: VidraApi = {
  binaries: {
    status: () => invoke(CH.binariesStatus),
    install: (name) => invoke(CH.binariesInstall, name),
    checkUpdates: () => invoke(CH.binariesCheckUpdates),
    onInstallProgress: (cb) => on(CH.binariesInstallProgress, cb),
    onUpdatesAvailable: (cb) => on(CH.binariesUpdatesAvailable, cb)
  },
  analyze: (url) => invoke(CH.analyze, url),
  sniffer: {
    open: (pageUrl) => invoke(CH.snifferOpen, pageUrl),
    close: () => invoke(CH.snifferClose),
    onStreams: (cb) => on(CH.snifferStreams, cb),
    analyzeStream: (streamId) => invoke(CH.snifferAnalyzeStream, streamId),
    useForItem: (itemId, streamId) => invoke(CH.snifferUseForItem, itemId, streamId),
    setBounds: (rect, visible) => invoke(CH.snifferSetBounds, rect, visible),
    onNav: (cb) => on(CH.snifferNav, cb),
    back: () => invoke(CH.snifferBack),
    forward: () => invoke(CH.snifferForward),
    reload: () => invoke(CH.snifferReload)
  },
  app: {
    onNavigate: (cb) => on(CH.appNavigate, cb),
    onClipboardUrl: (cb) => on(CH.appClipboardUrl, cb),
    getPrivate: () => invoke(CH.appGetPrivate),
    setPrivate: (on) => invoke(CH.appSetPrivate, on),
    endPrivate: () => invoke(CH.appEndPrivate)
  },
  queue: {
    list: () => invoke(CH.queueList),
    add: (reqs) => invoke(CH.queueAdd, reqs),
    pause: (id) => invoke(CH.queuePause, id),
    resume: (id) => invoke(CH.queueResume, id),
    retry: (id) => invoke(CH.queueRetry, id),
    remove: (id) => invoke(CH.queueRemove, id),
    recapture: (id) => invoke(CH.queueRecapture, id),
    onChanged: (cb) => on(CH.queueChanged, cb)
  },
  history: {
    list: () => invoke(CH.historyList),
    showInFolder: (filePath) => invoke(CH.historyShowInFolder, filePath),
    clear: (alsoArchive) => invoke(CH.historyClear, alsoArchive)
  },
  settings: {
    get: () => invoke(CH.settingsGet),
    set: (patch) => invoke(CH.settingsSet, patch),
    chooseDir: () => invoke(CH.settingsChooseDir),
    previewTemplate: (template) => invoke(CH.settingsPreviewTemplate, template)
  }
}

contextBridge.exposeInMainWorld('vidra', api)
