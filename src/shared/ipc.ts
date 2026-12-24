import type {
  AnalyzeResult,
  BinaryName,
  BinaryStatus,
  DownloadRequest,
  HistoryItem,
  QueueDelta,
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
  /** Süren analizi durdurur (yt-dlp süreci kapatılır). */
  cancelAnalyze(): Promise<void>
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
    /** Vidra'nın daha yeni bir sürümü yayımlandıysa haber verir. */
    onNewVersion(cb: (version: string) => void): Unsubscribe
    /** GitHub'daki son sürüm sayfasını tarayıcıda açar. */
    openReleasePage(): Promise<void>
  }
  queue: {
    list(): Promise<QueueItem[]>
    add(reqs: DownloadRequest[]): Promise<void>
    pause(id: string): Promise<void>
    resume(id: string): Promise<void>
    retry(id: string): Promise<void>
    remove(id: string): Promise<void>
    recapture(id: string): Promise<void>
    pauseAll(): Promise<void>
    resumeAll(): Promise<void>
    /** Tamamlanan ve zaten indirilmiş öğeleri listeden kaldırır; dosyalara dokunmaz. */
    clearFinished(): Promise<void>
    onChanged(cb: (delta: QueueDelta) => void): Unsubscribe
  }
  history: {
    list(): Promise<HistoryItem[]>
    remove(id: string): Promise<void>
    /** Dosyayı varsayılan oynatıcıda açar; açılamazsa false. */
    openFile(filePath: string): Promise<boolean>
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
  analyzeCancel: 'analyze:cancel',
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
  appNewVersion: 'app:newVersion',
  appOpenReleasePage: 'app:openReleasePage',
  appNavigate: 'app:navigate',
  appClipboardUrl: 'app:clipboardUrl',
  queueList: 'queue:list',
  queueAdd: 'queue:add',
  queuePause: 'queue:pause',
  queueResume: 'queue:resume',
  queueRetry: 'queue:retry',
  queueRemove: 'queue:remove',
  queueRecapture: 'queue:recapture',
  queuePauseAll: 'queue:pauseAll',
  queueResumeAll: 'queue:resumeAll',
  queueClearFinished: 'queue:clearFinished',
  queueChanged: 'queue:changed',
  historyList: 'history:list',
  historyRemove: 'history:remove',
  historyOpenFile: 'history:openFile',
  historyShowInFolder: 'history:showInFolder',
  historyClear: 'history:clear',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  settingsChooseDir: 'settings:chooseDir',
  settingsPreviewTemplate: 'settings:previewTemplate'
} as const
