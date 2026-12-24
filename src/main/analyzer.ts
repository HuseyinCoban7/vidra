import type { AnalyzeResult } from '../shared/types'
import { runCollect } from './process'
import { buildAnalyzeArgs } from './ytdlp/args'
import { classifyError } from './ytdlp/output'
import { parseInfoJson } from './ytdlp/parseInfo'

export class Analyzer {
  constructor(
    private readonly deps: {
      /** Her analizde okunur: güncellemeden sonra ytdlp yolu değişir. */
      paths: { ytdlp: string; deno: string }
      collect?: typeof runCollect
    }
  ) {}

  async analyze(
    url: string,
    headers?: Record<string, string>,
    signal?: AbortSignal
  ): Promise<AnalyzeResult> {
    const args = buildAnalyzeArgs(url, { headers, denoPath: this.deps.paths.deno })
    // Büyük kanal listeleri birkaç dakika sürebilir; 3 dakikadan uzunsa takılmış sayılır.
    const r = await (this.deps.collect ?? runCollect)(this.deps.paths.ytdlp, args, {
      timeoutMs: 180_000,
      signal
    })
    if (r.code !== 0) return { kind: 'error', ...classifyError(r.stderr) }
    try {
      return parseInfoJson(JSON.parse(r.stdout), url)
    } catch {
      return { kind: 'error', code: 'unknown', message: 'Yanıt çözümlenemedi' }
    }
  }
}
