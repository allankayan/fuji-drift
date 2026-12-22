import { Vector2 } from 'three'
import { clamp, length, meters } from './map.ts'
import { course, mapWidth, mapHeight, mapPoint, pickRoad } from './mapProjection.ts'
import type { sound } from './sound.ts'

export type MapChoice = { station: number, touch: boolean } | { key: KeyboardEvent, held: boolean } | HashChangeEvent

const map = document.querySelector<HTMLElement>('#map')!
const aerial = document.querySelector<HTMLElement>('#aerial')!
const photo = aerial.querySelector('img')!
const trace = aerial.querySelector('svg')!
const marker = document.querySelector<HTMLElement>('#marker')!
const north = document.querySelector<HTMLElement>('#north')!
const overview = new URL('../assets/north-shore.webp', import.meta.url).href
const detail = new URL('../assets/north-shore-detail.webp', import.meta.url).href

export function showMap(station: number, audio: ReturnType<typeof sound>) {
  if (!trace.hasAttribute('viewBox')) {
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

  const centre = new Vector2(), size = new Vector2(), pan = new Vector2()
  let portrait = false, zoom = 1
  function layout() {
    const w = size.x * zoom, h = size.y * zoom
    const limitX = Math.max(0, (w - map.clientWidth) / 2)
    const limitY = Math.max(0, (h - map.clientHeight) / 2)
    pan.set(clamp(pan.x, -limitX, limitX), clamp(pan.y, -limitY, limitY))
    const width = portrait ? h : w
    // Upgrade once per visit. Keep the current image visible during download.
    if (width * devicePixelRatio > 3200 && photo.src !== detail) photo.src = detail
    else if (!photo.src) photo.src = overview
    aerial.style.width = width + 'px'
    aerial.style.height = (portrait ? w : h) + 'px'
    aerial.style.transform = `translate(${pan.x}px, ${pan.y}px) translate(-50%, -50%) rotate(${portrait ? -90 : 0}deg)`
  }
  function reset() {
    const w = map.clientWidth, h = map.clientHeight
    portrait = w / h < .82
    const aspect = portrait ? mapHeight / mapWidth : mapWidth / mapHeight
    size.set(Math.min(w, h * aspect), Math.min(h, w / aspect))
    centre.set(w / 2, h / 2)
    pan.set(0, 0)
    zoom = 1
    north.querySelector('svg')!.style.transform = portrait ? 'rotate(-90deg)' : ''
    layout()
  }
  reset()

  function zoomAt(from: Vector2, to: Vector2, factor: number) {
    const next = clamp(zoom * factor, 1, 6)
    pan.add(centre).sub(from).multiplyScalar(next / zoom).add(to).sub(centre)
    zoom = next
    layout()
  }

  return new Promise<MapChoice>(resolve => {
    const events = new AbortController()
    const options = { signal: events.signal }
    function close(choice: MapChoice) {
      events.abort()
      map.hidden = true
      if (photo.src === detail) photo.removeAttribute('src')
      document.body.classList.remove('mapping')
      resolve(choice)
    }
    function choose(s: number, pointer: string) {
      close({ station: s, touch: pointer === 'touch' })
    }
    marker.addEventListener('click', e => choose(station, e.pointerType), options)
    north.addEventListener('click', reset, options)
    window.addEventListener('resize', reset, options)
    window.addEventListener('hashchange', close, options)
    window.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.code === 'KeyM' || e.code === 'Escape') return reset()
      if (e.code === 'KeyH') return void document.body.classList.toggle('clean')
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
      if (!['KeyW', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC'].includes(e.code) && !/^[0-9]$/.test(e.key)) return
      if (e.code === 'KeyW' || e.code === 'ArrowUp') audio.unlock()
      e.preventDefault()
      close({ key: e, held: true })
    }, options)

    const pointers = new Map<number, Vector2>()
    const down = new Vector2()
    let dragged = false
    map.addEventListener('wheel', e => {
      e.preventDefault()
      const point = new Vector2(e.clientX, e.clientY)
      zoomAt(point, point, Math.exp(-e.deltaY * (e.deltaMode ? .04 : .002)))
    }, { ...options, passive: false })
    map.addEventListener('pointerdown', e => {
      if (e.target === marker || e.button !== 0) return
      map.setPointerCapture(e.pointerId)
      down.set(e.clientX, e.clientY)
      pointers.set(e.pointerId, down.clone())
      dragged = pointers.size > 1
    }, options)
    map.addEventListener('pointermove', e => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const next = new Vector2(e.clientX, e.clientY)
      if (next.distanceTo(down) > 5) dragged = true
      const other = [...pointers.values()].find(p => p !== prev)
      if (other) {
        const factor = next.distanceTo(other) / Math.max(1, prev.distanceTo(other))
        zoomAt(prev.clone().lerp(other, .5), next.clone().lerp(other, .5), factor)
      } else if (dragged) zoomAt(prev, next, 1)
      prev.copy(next)
    }, options)
    map.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId), options)
    map.addEventListener('pointerup', e => {
      if (!pointers.delete(e.pointerId) || dragged) return
      const point = new Vector2(e.clientX, e.clientY).sub(centre).sub(pan)
      if (portrait) point.set(-point.y, point.x)
      const scale = (portrait ? size.y : size.x) * zoom / mapWidth
      point.divideScalar(scale).add(new Vector2(mapWidth / 2, mapHeight / 2))
      const hit = pickRoad(point, Math.max(22, (e.pointerType === 'touch' ? 18 : 8) / scale))
      if (hit !== undefined) choose(hit, e.pointerType)
    }, options)
  })
}
