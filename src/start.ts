import { showMap, type MapChoice } from './mapMenu.ts'
import { sound } from './sound.ts'

// The main menu only needs the photograph and the course. Defer the
// artwork, WebGL context and light bakes until the first trip into the world.
const audio = sound()
let first: MapChoice | undefined
if (!location.hash || location.hash === '#map') {
  const loading = document.querySelector('#loading')!
  loading.remove()
  first = await showMap(0, audio)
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
