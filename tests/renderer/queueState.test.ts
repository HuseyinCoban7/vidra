import { applyDelta } from '../../src/renderer/src/queueState'
import type { QueueItem } from '../../src/shared/types'

const item = (id: string, status = 'queued'): QueueItem => ({ id, status }) as unknown as QueueItem

test('replaces changed items in place, drops removed ones and appends new ones', () => {
  const [a, b, c] = [item('a'), item('b'), item('c')]
  const b2 = item('b', 'running')
  const next = applyDelta([a, b, c], { items: [b2, item('d')], removed: ['c', 'x'] })
  expect(next.map((i) => i.id)).toEqual(['a', 'b', 'd'])
  expect(next[0]).toBe(a) // değişmeyen satır yeniden çizilmez
  expect(next[1]).toBe(b2)
})
