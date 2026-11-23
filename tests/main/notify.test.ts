import { detectFinished } from '../../src/main/notify'
import type { QueueItem, QueueStatus } from '../../src/shared/types'

const item = (id: string, status: QueueStatus): QueueItem =>
  ({ id, status, request: { title: id } }) as unknown as QueueItem

test('reports only items that just became done or failed', () => {
  const prev = new Map<string, QueueStatus>()
  // ilk görülen durumlar (ör. açılışta geri yüklenenler) bildirim üretmez
  expect(detectFinished(prev, [item('a', 'done'), item('b', 'running')])).toEqual({
    done: [],
    failed: []
  })
  const r = detectFinished(prev, [item('a', 'done'), item('b', 'done'), item('c', 'queued')])
  expect(r.done.map((i) => i.id)).toEqual(['b'])
  expect(detectFinished(prev, [item('c', 'failed')]).failed.map((i) => i.id)).toEqual(['c'])
  // aynı durum tekrar gelirse yeniden bildirilmez
  expect(detectFinished(prev, [item('c', 'failed')]).failed).toEqual([])
})
