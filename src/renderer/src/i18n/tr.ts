import type { ErrorCode } from '../../../shared/types'

export const tr = {
  loading: 'Yükleniyor…',
  tabs: { download: 'İndir', queue: 'Kuyruk', history: 'Geçmiş', settings: 'Ayarlar' },
  pages: {
    download: 'Bağlantıyı yapıştır; sitenin sunduğu bütün kaliteleri gör.',
    queueIdle: 'Bekleyen indirme yok.',
    queueActive: (running: number, queued: number) =>
      [running > 0 && `${running} indirme sürüyor`, queued > 0 && `${queued} indirme bekliyor`]
        .filter(Boolean)
        .join(', '),
    history: 'Tamamlanan indirmeler, en yenisi üstte.',
    settings: 'Değişiklikler hemen kaydedilir.'
  },
  rail: {
    boostOn: 'Hızlandırıcı açık',
    boostOff: 'Hızlandırıcı kapalı',
    boostMissing: 'Hızlandırıcı kurulu değil'
  },
  setup: {
    title: 'Vidra’yı hazırlayalım',
    intro:
      'Vidra indirme için açık kaynaklı yardımcı programlar kullanır. Hepsi resmî GitHub sürümlerinden iner ve SHA-256 doğrulamasından geçmeden çalıştırılmaz.',
    items: {
      'yt-dlp': 'Siteleri çözer ve videoyu indirir',
      ffmpeg: 'Görüntü, ses ve altyazıyı tek dosyada birleştirir',
      deno: 'YouTube’un istediği JavaScript motoru',
      aria2c: 'İsteğe bağlı hızlandırıcı: dosyayı birden çok bağlantıyla indirir'
    },
    optional: 'İsteğe bağlı',
    install: 'Kur',
    installAll: 'Hepsini kur',
    installed: 'Kurulu',
    retry: 'Tekrar dene',
    checksumFailed: 'Dosya doğrulanamadı, kurulmadı.',
    failed: 'Kurulum başarısız oldu.'
  },
  link: {
    placeholder: 'https://… video bağlantısını buraya yapıştır',
    analyze: 'Analiz et',
    analyzing: 'Analiz ediliyor…',
    cancel: 'İptal',
    sniff: 'Sayfada ara',
    hint: 'YouTube, Instagram, X, Vimeo ve yt-dlp’nin tanıdığı yüzlerce site. Tanınmayan bir sayfada “Sayfada ara” videonun akışını yakalar.'
  },
  start: {
    recent: 'Son indirilenler',
    seeAll: 'Tümünü gör',
    how: 'Nasıl çalışır?',
    steps: [
      ['Bağlantıyı yapıştır', 'Videonun ya da oynatma listesinin adresini yukarıdaki kutuya koy.'],
      [
        'Kaliteyi seç',
        'Vidra sitenin sunduğu bütün çözünürlükleri, sesleri ve altyazıları listeler.'
      ],
      ['İndir', 'Dosya tek parça olarak indirme klasörüne kaydedilir.']
    ]
  },
  analyzing: {
    title: 'Bağlantı inceleniyor…',
    slow: 'Bu site biraz yavaş yanıt veriyor, bekleniyor…'
  },
  errors: {
    unsupported: 'Bu site doğrudan desteklenmiyor. Sayfayı açıp videonun akışını yakalamayı dene.',
    'login-required': 'Bu video giriş gerektiriyor; Vidra yalnızca herkese açık videoları indirir.',
    drm: 'Bu içerik DRM ile korunuyor; indirilemez.',
    live: 'Canlı yayınlar indirilmiyor.',
    network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    unknown: 'Analiz tamamlanamadı.'
  } satisfies Record<ErrorCode, string>,
  sniffer: {
    title: 'Sayfada ara',
    hint: 'Aşağıdaki sayfada videoyu oynat; yakalanan akışlar altında belirir.',
    recaptureHint:
      'Bu indirmenin akışı yeniden yakalanmalı. Aşağıdaki sayfada videoyu oynat, sonra akışı seç.',
    empty: 'Henüz akış yakalanmadı…',
    viewLabel: 'Sayfa',
    back: 'Geri',
    forward: 'İleri',
    reload: 'Yenile',
    expand: 'Büyüt',
    shrink: 'Küçült',
    scanning: 'Taranıyor',
    foundCount: (n: number) => `${n} akış bulundu`,
    loading: 'Sayfa yükleniyor…',
    pickHint: 'Videonun akışını seç; kaliteler bir sonraki adımda listelenir.',
    stream: 'akış',
    checking: 'İnceleniyor…',
    found: 'Yakalanan akışlar',
    use: 'Bu akışı kullan',
    attach: 'Bu indirmeye bağla',
    close: 'Pencereyi kapat',
    kinds: { hls: 'HLS', dash: 'DASH', file: 'Dosya' }
  },
  options: {
    video: 'Görüntü kalitesi',
    advanced: 'Gelişmiş: codec seçimi',
    codecHint:
      'Emin değilsen değiştirme. H264 en çok cihazda oynar; AV1 ve VP9 daha az yer kaplar.',
    moreSubs: (n: number) => `${n} dil daha göster`,
    lessSubs: 'Daha az göster',
    audio: 'Ses',
    ownAudio: 'Videonun kendi sesi',
    subtitles: 'Altyazılar',
    subtitlesHint: 'Seçilenler dosyanın içine gömülür; oynatıcıdan açılıp kapatılır.',
    auto: 'otomatik',
    container: 'Dosya türü',
    audioOnly: 'Sadece ses',
    titleLabel: 'Dosya adı',
    download: 'İndir',
    adding: 'Ekleniyor…',
    noSubtitles: 'Bu videoda altyazı yok.',
    unknownSize: 'boyut bilinmiyor',
    withAudio: 'sesli'
  },
  playlist: {
    entries: (n: number) => `${n} video`,
    selectAll: 'Tümünü seç',
    selectNone: 'Seçimi kaldır',
    quality: 'En yüksek kalite',
    best: 'En iyi',
    langs: 'Altyazı dilleri',
    langsHint: 'Virgülle ayır: tr, en',
    autoSubs: 'Otomatik altyazıları da al',
    downloadSelected: (n: number) => `${n} videoyu indir`
  },
  queue: {
    empty: 'Kuyruk boş. İndir sayfasından bir video ekle.',
    status: {
      queued: 'Bekliyor',
      running: 'İndiriliyor',
      paused: 'Duraklatıldı',
      done: 'Tamamlandı',
      skipped: 'Zaten indirilmiş',
      failed: 'Hata',
      'needs-recapture': 'Yeniden yakalanmalı'
    },
    pause: 'Duraklat',
    resume: 'Devam et',
    retry: 'Yeniden dene',
    redownload: 'Yine de indir',
    remove: 'Kuyruktan kaldır',
    removeUnfinished: 'Kuyruktan kaldır (yarım dosyası silinir)',
    pauseAll: 'Tümünü duraklat',
    resumeAll: 'Tümünü sürdür',
    clearFinished: 'Tamamlananları temizle',
    open: 'Aç',
    openFailed: 'Dosya açılamadı. Taşınmış ya da silinmiş olabilir.',
    recapture: 'Yeniden yakala',
    showInFolder: 'Klasörde göster'
  },
  history: {
    empty: 'Henüz tamamlanan indirme yok.',
    count: (n: number) => `${n} kayıt`,
    search: 'Geçmişte ara',
    noMatch: 'Aramana uyan kayıt yok.',
    missing: 'Dosya yerinde değil',
    remove: 'Geçmişten sil (dosya kalır)',
    showInFolder: 'Klasörde göster',
    clear: 'Geçmişi temizle',
    confirmTitle: 'Geçmiş silinsin mi?',
    confirmText: 'Liste temizlenir; indirilen dosyalara dokunulmaz.',
    alsoArchive: 'İndirme kaydını da sıfırla (aynı videolar yeniden indirilebilir)',
    confirm: 'Temizle',
    cancel: 'Vazgeç'
  },
  settings: {
    sections: {
      download: 'İndirme',
      general: 'Genel',
      speed: 'Hız',
      subtitles: 'Altyazı',
      naming: 'Dosya adı',
      tools: 'Yardımcı programlar'
    },
    sectionNav: 'Ayar bölümleri',
    theme: 'Tema',
    themeHint: '“Windows” seçiliyken sistemin açık ya da koyu ayarını izler.',
    themes: { system: 'Windows', dark: 'Koyu', light: 'Açık' },
    outputDir: 'İndirme klasörü',
    change: 'Değiştir',
    container: 'Varsayılan dosya türü',
    audioFormat: 'Sadece ses biçimi',
    concurrency: 'Aynı anda indirme',
    background: 'Kapatınca arka planda indirmeye devam et',
    backgroundHint:
      'İndirme sürerken çarpıya basılırsa Vidra tepside çalışır; bitince bildirim gelir ve kendiliğinden kapanır.',
    clipboardSuggest: 'Panodaki bağlantıyı öner',
    clipboardHint: 'Vidra’ya geçtiğinde panoda bir video bağlantısı varsa analiz etmeyi önerir.',
    speedBoost: 'Çok bağlantılı indirme (aria2c)',
    speedBoostHint:
      'Dosyayı birden çok bağlantıyla indirir; sunucu bağlantı başına hız sınırlıyorsa belirgin hızlanır.',
    connections: 'Dosya başına bağlantı',
    connectionsHint: 'Bazı siteler çok bağlantıyı reddeder; indirme hata verirse azalt.',
    installAria2: 'aria2c’yi kur',
    template: 'Adlandırma',
    presets: { default: 'Varsayılan', series: 'Dizi', plain: 'Sade', custom: 'Özel' },
    preview: 'Örnek',
    langs: 'Varsayılan altyazı dilleri',
    autoSubs: 'Otomatik altyazıları da al',
    installedVersion: 'Kurulu',
    latestVersion: 'Son sürüm',
    notInstalled: 'Kurulu değil',
    checkUpdates: 'Güncellemeleri denetle',
    install: 'Kur',
    installing: 'Kuruluyor…',
    update: 'Güncelle',
    upToDate: 'Güncel'
  },
  update: {
    available: 'Yeni sürüm hazır',
    update: 'Güncelle',
    dismiss: 'Kapat',
    app: (v: string) => `Vidra ${v} yayımlandı.`,
    openPage: 'Sürüm sayfasını aç'
  },
  clipboard: { title: 'Panoda bir video bağlantısı var', dismiss: 'Yoksay' }
}
