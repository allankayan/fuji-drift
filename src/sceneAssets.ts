/// <reference types="vite/client" />

// Keep compressed blobs only until Play takes them. Cache Storage survives a
// reload even when the scene is larger than the browser's regular HTTP cache.
const downloads = new Map<string, Promise<Blob>>()
async function openCache() {
  try {
    return await caches.open('fuji-drift-scene-v1')
  } catch {
    // Private browsing and some embedded contexts can disable storage.
    return undefined
  }
}
const storage = openCache()

async function download(url: URL, priority: RequestPriority) {
  const cache = await storage
  const saved = await cache?.match(url).catch(() => undefined)
  // Vite fingerprints production URLs. Development paths stay constant, so
  // validate those against the local server without transferring the body.
  if (saved && import.meta.env?.PROD) return saved.blob()
  const etag = saved?.headers.get('ETag')
  const response = await fetch(url, {
    priority,
    headers: etag ? { 'If-None-Match': etag } : undefined,
    cache: cache ? 'no-store' : 'default'
  })
  if (saved && response.status === 304) return saved.blob()
  if (!response.ok || response.headers.get('Content-Type')?.startsWith('text/html'))
    throw Error(`Could not load ${url.pathname} (${response.status})`)
  // A full disk must never block playing with the bytes we just fetched.
  void cache?.put(url, response.clone()).catch(() => {})
  return response.blob()
}

export const models = {
  car: new URL('../assets/r34/r34.glb', import.meta.url),
  driver: new URL('../assets/r34/driver.glb', import.meta.url),
  boats: new URL('../assets/boats/skiffs.glb', import.meta.url),
  mountains: new URL('../assets/world/massif.bin', import.meta.url)
}
export const finishes = {
  spray: new URL('../assets/r34/spray.webp', import.meta.url),
  lacquer: new URL('../assets/r34/lacquer.webp', import.meta.url),
  metallic: new URL('../assets/r34/metallic.webp', import.meta.url),
  prisms: new URL('../assets/r34/prisms.webp', import.meta.url),
  twill: new URL('../assets/r34/twill.webp', import.meta.url),
  tread: new URL('../assets/r34/tread.webp', import.meta.url)
}

export async function preloadAssets(urls: URL[], signal: AbortSignal) {
  const current = new Set(urls.map(url => url.href))
  const cache = await storage
  if (cache) {
    const keys = await cache.keys().catch(() => [])
    for (const key of keys) {
      if (!current.has(key.url)) void cache.delete(key).catch(() => {})
    }
  }
  const queue = urls.values()
  async function next() {
    while (!signal.aborted) {
      const item = queue.next()
      if (item.done) return
      const url = item.value
      if (downloads.has(url.href)) continue
      const pending = download(url, 'low')
      downloads.set(url.href, pending)
      try {
        await pending
      } catch {
        downloads.delete(url.href)
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, next))
}

export async function assetBlob(url: URL) {
  const pending = downloads.get(url.href)
  if (pending) {
    downloads.delete(url.href)
    // A speculative request may have failed just as Play was pressed.
    return pending.catch(() => download(url, 'auto'))
  }
  return download(url, 'auto')
}

export async function loadAsset<T>(url: URL, loader: { loadAsync(url: string): Promise<T> }) {
  const source = URL.createObjectURL(await assetBlob(url))
  try {
    return await loader.loadAsync(source)
  } finally {
    URL.revokeObjectURL(source)
  }
}
