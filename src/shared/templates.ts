/** yt-dlp çıktı şablonu hazır ayarları (ana süreç indirmede, renderer önizlemede kullanır). */
export const TEMPLATES = {
  default: '%(title)s [%(id)s].%(ext)s',
  series:
    '%(series,playlist_title)s/%(series,playlist_title)s - S%(season_number|1)02dE%(episode_number,playlist_index)02d - %(episode,title)s.%(ext)s',
  plain: '%(title)s.%(ext)s'
} as const
