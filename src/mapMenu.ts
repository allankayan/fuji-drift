import { Vector2 } from 'three'
import './leaderboard.ts'
import { length, meters } from './map.ts'
import { course, mapWidth, mapHeight, mapPoint, pickRoad } from './mapProjection.ts'
import type { sound } from './sound.ts'

export type MapChoice =
  | { station: number, action: 'preview' | 'drive' }
  | { key: KeyboardEvent, held: boolean }
  | HashChangeEvent

const map = document.querySelector<HTMLElement>('#map')!
const aerial = document.querySelector<HTMLElement>('#aerial')!
const photo = aerial.querySelector('img')!
const trace = aerial.querySelector('svg')!
const marker = document.querySelector<HTMLElement>('#marker')!
const north = document.querySelector<HTMLButtonElement>('#north')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const shortcuts = document.querySelector<HTMLDetailsElement>('#shortcuts')!
const compact = matchMedia('(max-width: 900px), (max-height: 580px)')
shortcuts.open = !compact.matches
compact.addEventListener('change', () => { shortcuts.open = !compact.matches })

export function showMap(station: number, audio: ReturnType<typeof sound>) {
  if (!photo.src) {
    photo.src = new URL('../assets/north-shore.webp', import.meta.url).href
    trace.setAttribute('viewBox', `0 0 ${mapWidth} ${mapHeight}`)
    trace.querySelector('polyline')!.setAttribute('points', course.map(p => p.x + ',' + p.y).join(' '))
  }
  document.querySelector('h1')!.textContent = 'North Shore'
  document.querySelector('#subtitle')!.textContent = 'Mount Fuji  ·  ' + ((length * meters) / 1000).toFixed(2) + ' km loop'
  document.body.classList.add('mapping')
  map.hidden = false
  const pin = mapPoint(station)
  marker.style.left = pin.x / mapWidth * 100 + '%'
  marker.style.top = pin.y / mapHeight * 100 + '%'

  north.disabled = true
  const centre = new Vector2()
  let portrait = false, scale = 1
  function fit() {
    const w = map.clientWidth, h = map.clientHeight
    portrait = w / h < .82
    scale = Math.min((portrait ? h : w) / mapWidth, (portrait ? w : h) / mapHeight)
    centre.set(w / 2, h / 2)
    aerial.style.width = mapWidth * scale + 'px'
    aerial.style.height = mapHeight * scale + 'px'
    const rotation = portrait ? 'rotate(-90deg)' : ''
    aerial.style.transform = 'translate(-50%, -50%) ' + rotation
    north.querySelector('svg')!.style.transform = rotation
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(map)

  return new Promise<MapChoice>(resolve => {
    const events = new AbortController()
    const options = { signal: events.signal }
    function close(choice: MapChoice) {
      document.querySelector<HTMLDialogElement>('#rankings[open]')?.close()
      events.abort()
      observer.disconnect()
      map.hidden = true
      north.disabled = false
      document.body.classList.remove('mapping')
      resolve(choice)
    }
    function choose(s: number, pointer: string) {
      close({ station: s, action: pointer === 'touch' ? 'drive' : 'preview' })
    }
    play.addEventListener('click', () => {
      audio.unlock()
      close({ station, action: 'drive' })
    }, options)
    marker.addEventListener('click', e => choose(station, e.pointerType), options)
    window.addEventListener('hashchange', close, options)
    window.addEventListener('keydown', e => {
      if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.code === 'KeyH') return void document.body.classList.toggle('clean')
      if (e.target instanceof Element && e.target.closest('button, summary, a[href]') &&
          (e.key === 'Enter' || e.code === 'Space')) return
      if (e.key === 'Enter') return play.click()
      if (!['KeyW', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC'].includes(e.code) && !/^[0-9]$/.test(e.key)) return
      if (e.code === 'KeyW' || e.code === 'ArrowUp') audio.unlock()
      e.preventDefault()
      close({ key: e, held: true })
    }, options)

    // Only a single tap or click should select a start.
    const down = new Vector2()
    let pointer: number | undefined
    map.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || e.target === marker) {
        pointer = undefined
        return
      }
      pointer = e.pointerId
      map.setPointerCapture(pointer)
      down.set(e.clientX, e.clientY)
    }, options)
    map.addEventListener('pointermove', e => {
      if (pointer === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5)
        pointer = undefined
    }, options)
    map.addEventListener('pointerup', e => {
      if (pointer !== e.pointerId) return
      pointer = undefined
      const point = new Vector2(e.clientX, e.clientY).sub(centre)
      if (portrait) point.set(-point.y, point.x)
      point.divideScalar(scale).add(new Vector2(mapWidth / 2, mapHeight / 2))
      const hit = pickRoad(point, Math.max(22, (e.pointerType === 'touch' ? 18 : 8) / scale))
      if (hit !== undefined) choose(hit, e.pointerType)
    }, options)
  })
}
