# Vidra

Windows için kişisel video indirici. Bir bağlantı yapıştırırsınız, sitenin sunduğu görüntü/ses kalitelerini ve altyazıları görürsünüz, seçip indirirsiniz. Tek video ve oynatma listesi desteklenir.

**İndir:** [Releases](../../releases/latest) sayfasındaki `Vidra-Setup-<sürüm>.exe` dosyasını indirip çalıştırın.

## Ne yapar

- `yt-dlp`'nin desteklediği yüzlerce siteyle çalışır (YouTube, Instagram, X, Vimeo, Twitch, Dailymotion ve diğerleri).
- `yt-dlp` tanımayan sitelerde **Sayfada ara** ile sayfa uygulamanın içinde, izole bir görünümde açılır; sayfanın yüklediği `.m3u8` / `.mpd` / video akışını yakalar. Hiçbir siteye özel kural içermez.
- Altyazıyı videoya **gömülü iz** olarak ekler (MKV/MP4). Görüntü/ses yeniden kodlanmaz (`-c copy`), senkron kaymaz.
- Kuyruk: eşzamanlı indirme sayısı, duraklat/devam, yarıda kalanı sürdürme, aynı videoyu tekrar indirmeme.
- Sadece ses (MP3/M4A), dosya adı şablonu (ör. `Dizi - S01E03 - Bölüm Adı`).
- **Hızlı indirme:** isteğe bağlı `aria2c` ile dosya birden çok bağlantıyla iner (IDM gibi); HLS/DASH parçaları paralel iner. Bağlantı sayısı Ayarlar → Hız'dan (1–16, varsayılan 8). Sunucu bağlantı başına hız sınırlıyorsa ölçülen fark ~4 kat (12,6 MB: 62 sn → 14 sn). Hız sınırı konmaz.
- Geçmişi temizleme; istenirse indirme kaydı da sıfırlanır (aynı videolar yeniden indirilebilir).

## Ne yapmaz

- **DRM'li platformlar** (Netflix, Disney+, Prime Video, HBO Max/BluTV, Exxen, Gain, TOD…): DRM aşmak yasa dışıdır, desteklenmez.
- **Giriş gerektiren içerik**: hesap girişi, çerez içe aktarma yok. Yalnızca herkese açık videolar. Giriş isteyen videoda arayüz bunu açıkça söyler.
- Canlı yayın kaydı, video düzenleme, altyazıyı görüntüye yakma.

Hangi siteden ne indirdiğiniz ve içeriğin telif durumu sizin sorumluluğunuzdadır.

## Kurulum

1. [Releases](../../releases/latest) sayfasından `Vidra-Setup-<sürüm>.exe` dosyasını indirip çalıştırın (yönetici izni gerekmez). Başlat menüsünde **Vidra** görünür; görev çubuğuna sabitleyebilirsiniz.
2. Kod imzası yoktur; ilk kurulumda Windows SmartScreen uyarı verebilir (**Ek bilgi → Yine de çalıştır**). İndirdiğiniz dosyanın değiştirilmediğini, sürüm notlarındaki SHA-256 değeriyle karşılaştırarak doğrulayabilirsiniz: `Get-FileHash .\Vidra-Setup-1.0.0.exe`
3. İlk açılışta yardımcı programlar indirilir (aşağıda; aria2c isteğe bağlı).

## Yardımcı programlar ve güvenlik

Vidra kurulum paketine hiçbir ikili dosya gömmez. İlk açılışta şunları resmi GitHub sürümlerinden indirir, **SHA-256 doğrulaması başarılı olmadan çalıştırmaz** (doğrulanamayan dosya silinir):

| Program | Kaynak | Görev |
|---|---|---|
| `yt-dlp` | github.com/yt-dlp/yt-dlp | siteleri çözer, indirir |
| `ffmpeg` / `ffprobe` | github.com/yt-dlp/FFmpeg-Builds | birleştirme, altyazı gömme |
| `deno` | github.com/denoland/deno | YouTube için JavaScript motoru |
| `aria2c` (isteğe bağlı) | github.com/aria2/aria2 (1.37.0) | çok bağlantılı indirme |

`aria2c` yayımcısı hash dosyası sunmadığı için sürüm ve SHA-256 kodda sabittir (`67d01530…28d9b288`); bu değer Chocolatey ve Scoop paket manifestleriyle birebir doğrulandı.

Güncellemeler yalnızca siz onaylarsanız indirilir (sessiz güncelleme yok). Ayarlar → Yardımcı programlar bölümünden denetlenebilir.

**Uygulamanın ağ bağlantıları:** yapıştırdığınız site (yt-dlp üzerinden) ve GitHub (sürüm denetimi/indirme). Telemetri, analitik, çökme raporu yoktur. "Sayfada video ara" penceresindeki sayfa kendi içeriğini (reklam ağları dahil) normal bir tarayıcı gibi yükler; bu pencere izole, kalıcı olmayan bir oturumda çalışır: çerez/önbellek diske yazılmaz, açılır pencere, dosya indirme ve tüm izinler (kamera, konum…) engellenir, Ghostery filtre listesiyle reklam/izleyici istekleri kesilir. Yakalanan istek başlıkları (`Cookie`, `Referer`) yalnızca bellekte tutulur.

## Veri konumları

- `%LOCALAPPDATA%\Vidra\bin\` yardımcı programlar · `vidra.db` ayarlar/kuyruk/geçmiş · `archive.txt` indirilenlerin kaydı
- Varsayılan indirme klasörü: `%USERPROFILE%\Videos\Vidra`

## Geliştirme

```powershell
npm install          # postinstall better-sqlite3'ü Electron için derler
npm run dev          # geliştirme modunda çalıştır
npm test             # Vitest (Electron'un Node'unda koşar)
npm run typecheck
npm run build:adblock  # Ghostery filtre listelerini yenile (resources/adblock.bin)
npm run build:win    # dist\ altında NSIS kurulum paketi üretir
```

Mimari: Electron ana süreci (`src/main`) alt süreç olarak `yt-dlp`/`ffmpeg` çalıştırır; React arayüzü (`src/renderer`) yalnızca `src/preload` üzerinden açılan dar, tipli `window.vidra` API'sini görür (`contextIsolation`, `sandbox`, sıkı CSP).

## Arka planda indirme

İndirme sürerken pencere kapatılırsa Vidra görev çubuğu tepsisinde çalışmaya devam eder; biten ya da başarısız olan indirmeler Windows bildirimiyle haber verilir. Tepsi simgesinden pencere açılır ya da "Çık" ile kapatılır (çıkarken indirmeler duraklatılır, yeniden açınca kaldığı yerden sürer). Ayarlar → İndirme'den kapatılabilir. Ağ koparsa indirme 5, 15 ve 45 sn sonra kendiliğinden yeniden denenir.

## Gizli mod

Kenar çubuğundaki **Gizli mod** anahtarı açıkken Vidra kendi kaydını tutmaz: indirmeler geçmişe, kuyruk veritabanına ve `archive.txt`'ye yazılmaz, yt-dlp önbelleği kullanılmaz (`--no-cache-dir`), küçük resimler yüklenmez, bildirimler başlıksız gelir, pano önerisi kapanır. Dosyalar ayrı bir klasöre iner (Ayarlar → İndirme → Gizli indirme klasörü). **Gizli oturumu bitir** süren gizli indirmeleri durdurup bellekten siler ve normal moda döner. Uygulama her açılışta normal modda başlar.

Sınır: indirilen dosyanın kendisi diskte durur; Windows'un kendi izleri (Gezgin küçük resim önbelleği, oynatıcı geçmişi) uygulamanın kontrolünde değildir.
