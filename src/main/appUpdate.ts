const LATEST_API = 'https://api.github.com/repos/HuseyinCoban7/vidra/releases/latest'
export const RELEASE_PAGE = 'https://github.com/HuseyinCoban7/vidra/releases/latest'

/** "v1.2.10" > "1.2.9". Sürüm biçiminde olmayan etiket yeni sayılmaz. */
export function isNewer(latest: string, current: string): boolean {
  const parse = (v: string): number[] | null => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim())
    return m && m.slice(1).map(Number)
  }
  const [a, b] = [parse(latest), parse(current)]
  if (!a || !b) return false
  const i = a.findIndex((n, k) => n !== b[k])
  return i !== -1 && a[i] > b[i]
}

/** Yayımlanmış daha yeni sürüm varsa numarasını döner. Yalnız sorar; hiçbir şey indirmez. */
export async function findNewVersion(
  current: string,
  fetchImpl: typeof fetch = fetch
): Promise<string | null> {
  const res = await fetchImpl(LATEST_API, {
    headers: { 'User-Agent': 'Vidra', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(30_000)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const tag = String(((await res.json()) as { tag_name?: unknown }).tag_name)
  return isNewer(tag, current) ? tag.replace(/^v/, '') : null
}
