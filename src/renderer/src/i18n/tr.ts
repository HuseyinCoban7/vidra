import type { ErrorCode } from '../../../shared/types'

export const tr = {
  loading: 'Yükleniyor…',
  tabs: { download: 'İndir', queue: 'Kuyruk', history: 'Geçmiş', settings: 'Ayarlar' },
  setup: {
    title: 'İlk kurulum',
    intro:
      'Vidra üç yardımcı programa ihtiyaç duyar. Resmi GitHub sürümlerinden indirilir ve SHA-256 hash doğrulamasından geçmeden çalıştırılmaz.',
    items: {
      'yt-dlp': 'yt-dlp — siteleri çözer ve videoyu indirir',
      ffmpeg: 'ffmpeg — görüntü, ses ve altyazıyı birleştirir',
      deno: 'deno — YouTube için gereken JavaScript motoru'
    },
    install: 'Kur',
    installAll: 'Hepsini kur',
    installed: 'Kurulu',
    retry: 'Tekrar dene',
    checksumFailed: 'Dosya doğrulanamadı, kurulmadı.',
    failed: 'Kurulum başarısız oldu.'
  },
  link: {
    placeholder: 'Video bağlantısını buraya yapıştırın',
    analyze: 'Analiz et',
    analyzing: 'Analiz ediliyor…',
    sniff: 'Sayfada video ara'
  },
  errors: {
    unsupported: 'Bu site doğrudan desteklenmiyor.',
    'login-required': 'Bu video giriş gerektiriyor, desteklenmiyor.',
    drm: 'DRM korumalı içerik desteklenmiyor.',
    live: 'Canlı yayınlar desteklenmiyor.',
    network: 'Bağlantı hatası.',
    unknown: 'Bir hata oluştu.'
  } satisfies Record<ErrorCode, string>,
  sniffer: {
    title: 'Sayfada video ara',
    hint: 'Açılan pencerede videoyu oynatın; yakalanan akışlar burada listelenir.',
    recaptureHint:
      'Bu indirme için akış yeniden yakalanmalı. Açılan pencerede videoyu oynatın, sonra akışı seçin.',
    empty: 'Henüz akış yakalanmadı.',
    use: 'Bu akışı kullan',
    attach: 'Bu indirmeye bağla',
    close: 'Pencereyi kapat',
    kinds: { hls: 'HLS', dash: 'DASH', file: 'Dosya' }
  },
  options: {
    video: 'Görüntü',
    audio: 'Ses',
    ownAudio: 'Videonun kendi sesi',
    subtitles: 'Altyazı (videoya gömülür)',
    auto: 'otomatik',
    container: 'Kap',
    audioOnly: 'Sadece ses',
    titleLabel: 'Dosya adı',
    download: 'İndir',
    adding: 'Ekleniyor…',
    noSubtitles: 'Bu videoda altyazı yok.'
  },
  playlist: {
    entries: 'bölüm',
    selectAll: 'Tümünü seç',
    selectNone: 'Hiçbiri',
    quality: 'Kalite',
    best: 'En iyi',
    langs: 'Altyazı dilleri (virgülle)',
    autoSubs: 'Otomatik altyazıları da al',
    downloadSelected: 'Seçilenleri indir'
  },
  queue: {
    empty: 'Kuyruk boş.',
    status: {
      queued: 'Bekliyor',
      running: 'İndiriliyor',
      paused: 'Duraklatıldı',
      done: 'Tamamlandı',
      skipped: 'Zaten indirilmiş',
      failed: 'Hata',
      'needs-recapture': 'Yeniden yakalama gerekli'
    },
    pause: 'Duraklat',
    resume: 'Devam',
    retry: 'Yeniden dene',
    remove: 'Kaldır',
    recapture: 'Yeniden yakala',
    showInFolder: 'Klasörde göster'
  },
  history: { empty: 'Henüz indirme yok.', showInFolder: 'Klasörde göster' },
  settings: {
    outputDir: 'İndirme klasörü',
    change: 'Değiştir',
    container: 'Varsayılan kap',
    audioFormat: 'Sadece ses biçimi',
    concurrency: 'Aynı anda indirme',
    template: 'Dosya adı şablonu',
    presets: { default: 'Varsayılan', series: 'Dizi', plain: 'Sade', custom: 'Özel' },
    preview: 'Önizleme',
    langs: 'Varsayılan altyazı dilleri (virgülle)',
    autoSubs: 'Otomatik altyazıları da al',
    binaries: 'Yardımcı programlar',
    installedVersion: 'Kurulu',
    latestVersion: 'Son sürüm',
    checkUpdates: 'Güncellemeleri denetle',
    update: 'Güncelle',
    upToDate: 'Güncel'
  },
  update: { available: 'Yeni sürüm var', update: 'Güncelle', dismiss: 'Kapat' }
}
