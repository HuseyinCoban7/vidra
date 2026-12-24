import { execFile } from 'node:child_process'
import { vi } from 'vitest'
import { killTree, runCollect, runProcess } from '../../src/main/process'

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>()
  return {
    ...actual,
    execFile: vi.fn((_cmd: string, _args: string[], _opts: unknown, cb: (e: null) => void) =>
      cb(null)
    )
  }
})

// ELECTRON_RUN_AS_NODE=1 altında process.execPath Node gibi davranır ve alt sürece miras kalır.
const node = process.execPath

test('streams lines and exit code', async () => {
  const h = runProcess(node, ['-e', 'console.log("a");console.error("b");process.exit(3)'])
  const lines: string[] = []
  h.onLine((l) => lines.push(l))
  const r = await h.done
  expect(r.code).toBe(3)
  expect(lines).toEqual(expect.arrayContaining(['a', 'b']))
  expect(r.stderr).toContain('b')
})

test('handles CRLF and flushes a trailing line without newline', async () => {
  const h = runProcess(node, ['-e', 'process.stdout.write("one\\r\\ntwo\\r\\nthree")'])
  const lines: string[] = []
  h.onLine((l) => lines.push(l))
  await h.done
  expect(lines).toEqual(['one', 'two', 'three'])
})

test('missing executable resolves with null code instead of throwing', async () => {
  const r = await runProcess('C:\\no\\such\\file.exe', []).done
  expect(r.code).toBeNull()
  expect(r.stderr).not.toBe('')
})

test('runCollect returns full stdout and stderr', async () => {
  const r = await runCollect(node, ['-e', 'console.log("{\\"a\\":1}");console.error("warn")'])
  expect(r.code).toBe(0)
  expect(JSON.parse(r.stdout)).toEqual({ a: 1 })
  expect(r.stderr).toContain('warn')
})

test('kill uses taskkill tree', async () => {
  await killTree(1234)
  expect(execFile).toHaveBeenCalledWith(
    'taskkill',
    ['/pid', '1234', '/T', '/F'],
    expect.anything(),
    expect.any(Function)
  )
})

test('splits lines on a lone carriage return (aria2c redraws its progress with CR)', async () => {
  const h = runProcess(node, ['-e', 'process.stdout.write("[#a 1MiB]\\r[#a 2MiB]\\rdone\\n")'])
  const lines: string[] = []
  h.onLine((l) => lines.push(l))
  await h.done
  expect(lines).toEqual(['[#a 1MiB]', '[#a 2MiB]', 'done'])
})

test('runCollect gives up after the timeout instead of hanging', async () => {
  const t0 = Date.now()
  const r = await runCollect(node, ['-e', 'setTimeout(() => {}, 8000)'], { timeoutMs: 300 })
  expect(r.code).toBeNull()
  expect(r.stderr).toMatch(/timed out/)
  expect(Date.now() - t0).toBeLessThan(4000)
})

test('runCollect stops at once when cancelled', async () => {
  const stop = new AbortController()
  const t0 = Date.now()
  const run = runCollect(node, ['-e', 'setTimeout(() => {}, 8000)'], { signal: stop.signal })
  stop.abort()
  expect((await run).stderr).toMatch(/cancelled/)
  expect(Date.now() - t0).toBeLessThan(4000)
})
