import type { QueueDelta, QueueItem } from '../../shared/types'

/** Değişmeyen öğeler aynı nesne kalır: uzun kuyrukta yalnız değişen satırlar yeniden çizilir. */
export function applyDelta(items: QueueItem[], delta: QueueDelta): QueueItem[] {
  const changed = new Map(delta.items.map((i) => [i.id, i]))
  const removed = new Set(delta.removed)
  const next: QueueItem[] = []
  for (const item of items) {
    if (removed.has(item.id)) continue
    next.push(changed.get(item.id) ?? item)
    changed.delete(item.id)
  }
  return [...next, ...changed.values()] // kalanlar yeni eklenenler
}
