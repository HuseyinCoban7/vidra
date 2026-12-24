import { execFile, spawn } from 'node:child_process'

export type RunHandle = {
  pid: number | undefined
  onLine(cb: (line: string, stream: 'stdout' | 'stderr') => void): void
  done: Promise<{ code: number | null; stderr: string }>
  kill(): Promise<void>
}

const STDERR_LIMIT = 64 * 1024

function spawnQuiet(exe: string, args: string[]): ReturnType<typeof spawn> {
  return spawn(exe, args, {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }
  })
}

/** Süreci ve altındaki tüm alt süreçleri (yt-dlp → ffmpeg) öldürür. */
export function killTree(pid: number): Promise<void> {
  return new Promise((resolve) => {
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve())
  })
}

export function runProcess(exe: string, args: string[]): RunHandle {
  const child = spawnQuiet(exe, args)
  const listeners: Array<(line: string, stream: 'stdout' | 'stderr') => void> = []
  const partial = { stdout: '', stderr: '' }
  let stderr = ''

  const feed = (stream: 'stdout' | 'stderr', chunk: string): void => {
    if (stream === 'stderr') stderr = (stderr + chunk).slice(-STDERR_LIMIT)
    // Tek başına \r de satır sonu sayılır: aria2c ilerlemesini aynı satırı \r ile yeniden çizerek yazar.
    const parts = (partial[stream] + chunk).split(/\r\n|\r|\n/)
    partial[stream] = parts.pop() ?? ''
    for (const line of parts) for (const cb of listeners) cb(line, stream)
  }
  const flush = (): void => {
    for (const stream of ['stdout', 'stderr'] as const) {
      if (partial[stream]) for (const cb of listeners) cb(partial[stream], stream)
      partial[stream] = ''
    }
  }

  child.stdout?.setEncoding('utf8').on('data', (c: string) => feed('stdout', c))
  child.stderr?.setEncoding('utf8').on('data', (c: string) => feed('stderr', c))

  const done = new Promise<{ code: number | null; stderr: string }>((resolve) => {
    child.on('error', (err) => resolve({ code: null, stderr: `${stderr}${String(err)}` }))
    child.on('close', (code) => {
      flush()
      resolve({ code, stderr })
    })
  })

  return {
    pid: child.pid,
    onLine: (cb) => {
      listeners.push(cb)
    },
    done,
    kill: async () => {
      if (child.pid !== undefined) await killTree(child.pid)
    }
  }
}

/** Tüm çıktıyı toplar (yt-dlp -J gibi tek JSON döndüren çağrılar için). */
export function runCollect(
  exe: string,
  args: string[],
  opts: { timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawnQuiet(exe, args)
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (r: { code: number | null; stdout: string; stderr: string }): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onAbort)
      resolve(r)
    }
    const stop = (reason: string): void => {
      child.kill()
      if (child.pid !== undefined) void killTree(child.pid)
      finish({ code: null, stdout, stderr: `${stderr}ERROR: ${reason}` })
    }
    const onAbort = (): void => stop('Analysis cancelled')
    opts.signal?.addEventListener('abort', onAbort, { once: true })
    // Takılan bir analiz arayüzü sonsuza kadar "Analiz ediliyor…"da bırakmasın.
    const timer = opts.timeoutMs
      ? setTimeout(
          () => stop(`Analysis timed out after ${Math.round(opts.timeoutMs! / 1000)}s`),
          opts.timeoutMs
        )
      : undefined
    child.stdout?.setEncoding('utf8').on('data', (c: string) => (stdout += c))
    child.stderr?.setEncoding('utf8').on('data', (c: string) => (stderr += c))
    child.on('error', (err) => finish({ code: null, stdout, stderr: `${stderr}${String(err)}` }))
    child.on('close', (code) => finish({ code, stdout, stderr }))
  })
}
