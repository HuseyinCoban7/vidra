import type { QueueItem, QueueStatus } from '../shared/types'

/**
 * Kuyruğun son durumunu öncekiyle karşılaştırır; yeni tamamlanan ve yeni başarısız olan öğeleri döner.
 * İlk kez görülen öğeler (açılışta geri yüklenenler) bildirim üretmez. `prev` yerinde güncellenir.
 */
export function detectFinished(
  prev: Map<string, QueueStatus>,
  items: QueueItem[]
): { done: QueueItem[]; failed: QueueItem[] } {
  const done: QueueItem[] = []
  const failed: QueueItem[] = []
  for (const item of items) {
    const before = prev.get(item.id)
    if (before !== undefined && before !== item.status) {
      if (item.status === 'done') done.push(item)
      else if (item.status === 'failed') failed.push(item)
    }
    prev.set(item.id, item.status)
  }
  return { done, failed }
}
