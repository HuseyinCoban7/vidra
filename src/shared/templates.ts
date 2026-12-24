/** yt-dlp çıktı şablonu hazır ayarları (ana süreç indirmede, renderer önizlemede kullanır). */
export const TEMPLATES = {
  default: '%(title)s [%(id)s].%(ext)s',
  // Bilgi yoksa yt-dlp "NA" yazar: dizi adı yerine başlık, sezon/bölüm yerine 01 kullanılır.
  series:
    '%(series,playlist_title,title)s/%(series,playlist_title,title)s - S%(season_number|01)02dE%(episode_number,playlist_index|01)02d - %(episode,title)s.%(ext)s',
  plain: '%(title)s.%(ext)s'
} as const
