import type { MapChoice } from './mapMenu.ts'

// iPadOS can request desktop sites and identify itself as a Mac.
const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
if (mobile) {
  const notice = document.querySelector<HTMLDialogElement>('#mobile-notice')!
  const copy = document.querySelector<HTMLButtonElement>('#copy-link')!
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      copy.querySelector('span')!.textContent = 'Link copied'
    } catch {
      // Clipboard access may be unavailable on a local network or in an embedded browser.
      const link = document.createElement('input')
      link.readOnly = true
      link.setAttribute('aria-label', 'Game link')
      link.value = location.href
      copy.replaceWith(link)
      link.select()
    }
  }
  notice.showModal()
  await new Promise<void>(resolve => { notice.onclose = () => resolve() })
  notice.remove()
}

// Give the aerial photograph priority over the much larger driving assets.
async function warmScene(signal: AbortSignal) {
  const connection = (navigator as Navigator & { connection?: { saveData: boolean } }).connection
  if (connection?.saveData) return
  await document.querySelector<HTMLImageElement>('#aerial img')!.decode()
  if (signal.aborted) return
  const { preloadScene } = await import('./materials.ts')
  await preloadScene(signal)
}

const [{ showMap }, { sound }] = await Promise.all([import('./mapMenu.ts'), import('./sound.ts')])
const audio = sound()
let first: MapChoice | undefined
if (!location.hash || location.hash === '#map') {
  const loading = document.querySelector('#loading')!
  loading.remove()
  const menu = showMap(0, audio)
  const preload = new AbortController()
  void warmScene(preload.signal).catch(() => { /* Play can load on demand. */ })
  first = await menu
  preload.abort()
  document.body.append(loading)
}

// A tap on W can end while the world is loading. Keep a held accelerator
// through the handoff, but never start a drive with a stuck key.
const events = new AbortController()
if (first && 'key' in first) {
  const press = first
  window.addEventListener('keyup', e => {
    if (e.code === press.key.code) press.held = false
  }, { signal: events.signal })
  window.addEventListener('blur', () => { press.held = false }, { signal: events.signal })
}
const { startGame } = await import('./main.ts')
events.abort()
await startGame(audio, first)
