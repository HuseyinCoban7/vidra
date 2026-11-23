import type {
  AnalyzeResult,
  BinaryName,
  BinaryStatus,
  DownloadRequest,
  HistoryEntry,
  QueueItem,
  Settings,
  SniffedStream
} from './types'

export type Unsubscribe = () => void

/** Gömülü tarayıcı çubuğunun durumu. */
export type SnifferNav = {
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

/** Renderer'ın `window.vidra` üzerinden gördüğü tek yüzey. */
export interface VidraApi {
  binaries: {
    status(): Promise<BinaryStatus[]>
    install(name: BinaryName): Promise<void>
    checkUpdates(): Promise<BinaryStatus[]>
    onInstallProgress(
      cb: (p: { name: BinaryName; received: number; total: number | null }) => void
    ): Unsubscribe
    onUpdatesAvailable(cb: (s: BinaryStatus[]) => void): Unsubscribe
  }
  analyze(url: string): Promise<AnalyzeResult>
  sniffer: {
    open(pageUrl: string): Promise<void>
    close(): Promise<void>
    onStreams(cb: (s: SniffedStream[]) => void): Unsubscribe
    analyzeStream(streamId: string): Promise<AnalyzeResult>
    useForItem(itemId: string, streamId: string): Promise<void>
    /** Gömülü sayfa görünümünün ana penceredeki yeri (CSS px); görünmüyorsa visible=false. */
    setBounds(
      rect: { x: number; y: number; width: number; height: number },
      visible: boolean
    ): Promise<void>
    onNav(cb: (s: SnifferNav) => void): Unsubscribe
    back(): Promise<void>
    forward(): Promise<void>
    reload(): Promise<void>
  }
  app: {
    /** Bildirime tıklanınca ana süreç hangi sekmenin açılacağını söyler. */
    onNavigate(cb: (tab: 'queue') => void): Unsubscribe
    /** Pencere odaklanınca panoda bir video bağlantısı varsa önerilir. */
    onClipboardUrl(cb: (url: string) => void): Unsubscribe
    /** Gizli mod: açıkken kuyruk/geçmiş/arşiv/önbelleğe kayıt yazılmaz. */
    getPrivate(): Promise<boolean>
    setPrivate(on: boolean): Promise<void>
    /** Gizli öğeleri durdurur ve siler, normal moda döner. */
    endPrivate(): Promise<void>
  }
  queue: {
    list(): Promise<QueueItem[]>
    add(reqs: DownloadRequest[]): Promise<void>
    pause(id: string): Promise<void>
    resume(id: string): Promise<void>
    retry(id: string): Promise<void>
    remove(id: string): Promise<void>
    recapture(id: string): Promise<void>
    onChanged(cb: (items: QueueItem[]) => void): Unsubscribe
  }
  history: {
    list(): Promise<HistoryEntry[]>
    showInFolder(filePath: string): Promise<void>
    /** alsoArchive: yt-dlp indirme kaydını da sıfırla (aynı videolar yeniden indirilebilsin). */
    clear(alsoArchive: boolean): Promise<void>
  }
  settings: {
    get(): Promise<Settings>
    set(patch: Partial<Settings>): Promise<Settings>
    chooseDir(): Promise<string | null>
    previewTemplate(template: string): Promise<string>
  }
}

export const CH = {
  binariesStatus: 'binaries:status',
  binariesInstall: 'binaries:install',
  binariesCheckUpdates: 'binaries:checkUpdates',
  binariesInstallProgress: 'binaries:installProgress',
  binariesUpdatesAvailable: 'binaries:updatesAvailable',
  analyze: 'analyze',
  snifferOpen: 'sniffer:open',
  snifferClose: 'sniffer:close',
  snifferStreams: 'sniffer:streams',
  snifferAnalyzeStream: 'sniffer:analyzeStream',
  snifferUseForItem: 'sniffer:useForItem',
  snifferSetBounds: 'sniffer:setBounds',
  snifferNav: 'sniffer:nav',
  snifferBack: 'sniffer:back',
  snifferForward: 'sniffer:forward',
  snifferReload: 'sniffer:reload',
  appGetPrivate: 'app:getPrivate',
  appSetPrivate: 'app:setPrivate',
  appEndPrivate: 'app:endPrivate',
  appNavigate: 'app:navigate',
  appClipboardUrl: 'app:clipboardUrl',
  queueList: 'queue:list',
  queueAdd: 'queue:add',
  queuePause: 'queue:pause',
  queueResume: 'queue:resume',
  queueRetry: 'queue:retry',
  queueRemove: 'queue:remove',
  queueRecapture: 'queue:recapture',
  queueChanged: 'queue:changed',
  historyList: 'history:list',
  historyShowInFolder: 'history:showInFolder',
  historyClear: 'history:clear',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  settingsChooseDir: 'settings:chooseDir',
  settingsPreviewTemplate: 'settings:previewTemplate'
} as const
