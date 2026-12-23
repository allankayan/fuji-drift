import { showMap, type MapChoice } from './mapMenu.ts'
import { buildWorld, worldRenderer } from './world.ts'
import { installTerrainOcclusion } from './visibility.ts'
import { renderScale } from './resolution.ts'
import { glassSpray } from './spray.ts'
import { filmFormat, lens } from './lens.ts'
import { valley } from './light.ts'
import * as T from 'three'
import { bed, carShadow } from './materials.ts'
import { V, windTime } from './geometry.ts'
import { ground, length, lookout, lookoutDistance, meters, nearby, surface, views, villagePiers, wrap } from './map.ts'
import { roadStones } from './roadStones.ts'
import {
  chaseCamera,
  chasePose,
  chaseViews,
  downhillStart,
  drivingPose,
  linkStart,
  practiceStart,
  renderCar
} from './chase.ts'
import { readout, updateInstruments } from './instruments.ts'
import { drive, spawn, step } from './driving.ts'
import { circuit, driftAngle, Lap, maxTicks } from './competition.ts'
import { lapTime, reportLap, resetLaps } from './leaderboard.ts'
import { driveKeys, drivingInput } from './input.ts'
import { forestDust, gravelDust } from './dust.ts'
import { recordLap, replays } from './replay.ts'
import type { sound } from './sound.ts'
import { harbourMirror } from './lake.ts'
import { daylight, sunDirection, villageLight } from './daylight.ts'

const canvas = document.querySelector('canvas')!
const loading = document.querySelector<HTMLElement>('#loading')!
const renderer = worldRenderer(canvas)
const { scene, sun, skyLight, sky, probe, props, time, roadMesh, flutter, showMeadow,
  vehicle, floatBoats, reflectMountains } = await buildWorld(renderer, fraction => {
  loading.style.setProperty('--ready', String(.07 + .77 * fraction))
}).catch(error => {
  loading.textContent = 'Could not load the scene. Reload to try again.'
  throw error
})
const warmSun = sun.color.clone()
const clearSun = new T.Color(1, .801, .568)
const reflectBoats = harbourMirror(renderer, scene)
const spray = glassSpray(bed)
const photograph = lens(renderer, sun, spray)
let audio: ReturnType<typeof sound>
const drawShadow = carShadow(vehicle.car, sunDirection)
const motes = forestDust(scene, sun.shadow)

const camera = new T.PerspectiveCamera(28, 1, 0.24, 11000)
roadStones(scene, roadMesh.geometry, camera)
const dust = gravelDust(renderer, scene, roadMesh.geometry, sun.shadow, spray, camera)
installTerrainOcclusion(scene, camera, props.cover.terrain)
const fog = new T.FogExp2(0xbde2fa, 0.00091)
const title = document.querySelector('h1')!,
  subtitle = document.querySelector('#subtitle')!
const north = document.querySelector('#north svg') as SVGElement
let replay: ReturnType<typeof recordLap> | undefined
let replayTime = 0
const status = document.querySelector('#status')!
const points = document.querySelector('#points')!
const combo = document.querySelector('#combo')!
const timer = document.querySelector('#lap-clock')!
const distance = document.querySelector('#lap-distance')!
const progress = document.querySelector<HTMLProgressElement>('#lap-progress')!
const lapNumber = document.querySelector('#lap-number')!
let lap: Lap
let round = 1
const keys = new Set<string>()
let car = spawn(0)
let input = drivingInput(keys)
const previous = { ...car }
let elapsed = 0
let startStation = 0
let mode: 'map' | 'route' | 'view' | 'drive' | 'replay' = 'map',
  s = 0,
  playing = false,
  heading = 0,
  pitch = 0
let baseFov = camera.fov
function fit() {
  camera.aspect = innerWidth / innerHeight
  camera.fov = Math.min(88, (2 * Math.atan(Math.tan((38 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI)
  // A short landscape viewport needs extra headroom above the controls for Fuji.
  if (vehicle.car.visible) camera.fov = T.MathUtils.clamp(camera.fov, innerHeight <= 540 ? 52 : 47.5, 75)
  baseFov = camera.fov
  camera.updateProjectionMatrix()
}
const quality = renderScale()
let scale = 1
function pixelRatio() {
  const pixels = innerWidth * innerHeight
  const full = Math.min(devicePixelRatio, 1.65, Math.sqrt(2304000 / pixels))
  const floor = scale < 0.7 ? 640000 : 900000
  return Math.min(full, Math.max(Math.sqrt(floor / pixels), full * scale))
}
function resize() {
  renderer.setPixelRatio(pixelRatio())
  renderer.setSize(innerWidth, innerHeight, false)
  fit()
}
function change(next: typeof mode) {
  if (mode === 'drive' || next === 'drive') resetLaps()
  if (next !== mode) dust.clear()
  if (next !== 'replay') replay = undefined
  if (next !== mode && (mode === 'drive' || next === 'drive' || mode === 'replay' || next === 'replay')) {
    document.body.classList.remove('clean')
  }
  mode = next
  keys.clear()
  vehicle.car.visible = mode === 'route' || mode === 'drive' || mode === 'replay'
  document.body.classList.toggle('driving', mode === 'drive')
  document.body.classList.toggle('replay', mode === 'replay')
  document.body.classList.toggle('chase', vehicle.car.visible)
  pitch = 0
  heading = 0
  playing = false
  fit()
}
async function overview() {
  change('map')
  renderer.setAnimationLoop(null)
  loading.remove()
  audio.update(undefined, 0, 1, dust.patches)
  const choice = await showMap(s, audio)
  resume(choice)
  restartFrames()
}
function restartFrames() {
  if (mode === 'map') return
  last = performance.now()
  renderer.setAnimationLoop(renderFrame)
}
function preview(position: number, animate = false) {
  if (mode !== 'route') {
    change('route')
    title.textContent = 'North Shore'
    subtitle.textContent = 'Skyline GT-R  ·  Chase camera'
  }
  if (s !== position) dust.clear()
  s = position === length ? length : wrap(position)
  playing = animate
}
function clock(seconds: number) {
  const tenths = Math.floor(seconds * 10)
  const whole = String(Math.floor(tenths / 10) % 60).padStart(2, '0')
  return Math.floor(tenths / 600) + ':' + whole + '.' + tenths % 10
}
function driftLabel() {
  const angle = driftAngle(car)
  if (!angle) return ''
  return (angle > 0 ? 'Right' : 'Left') + ' drift · ' + Math.abs(angle) + '°'
}
function showReplay(seconds: number) {
  if (!replay) return
  replayTime = T.MathUtils.clamp(seconds, 0, replay.seconds)
  const finished = replayTime === replay.seconds
  if (finished) playing = false
  const sample = replay.sample(replayTime)
  car = sample.car
  input = sample.input
  s = finished ? length : car.s
  readout(subtitle, finished
    ? 'Lap complete  ·  ' + clock(replay.seconds) + '  ·  ' + replay.average.toFixed(1) + ' km/h average'
    : 'Lap replay  ·  ' + (driftLabel() || surface(s)))
}
function seekReplay(seconds: number) {
  dust.clear()
  playing = false
  showReplay(seconds)
}
// Keep each driver's recording so returning to a lap never reruns the driver.
const recordings = new Map<typeof replays[number], ReturnType<typeof recordLap>>()
function watchLap(profile: typeof replays[number], start = 0) {
  replay = recordings.get(profile)
  if (!replay) {
    replay = recordLap(profile)
    recordings.set(profile, replay)
  }
  change('replay')
  title.textContent = profile.name
  seekReplay(start)
  playing = replayTime < replay.seconds
}
function togglePlayback() {
  if (!replay) return preview(s, !playing)
  if (replayTime === replay.seconds) seekReplay(0)
  playing = !playing
}
function startDriving(recover = false) {
  if (mode !== 'drive') startStation = s
  change('drive')
  const fresh = spawn(s)
  if (recover) {
    fresh.mudLeft = car.mudLeft
    fresh.mudRight = car.mudRight
  }
  car = fresh
  lap = new Lap(car.s)
  round = 1
  Object.assign(previous, car)
  dust.clear()
  elapsed = 0
  canvas.focus({ preventScroll: true })
  simulate(0)
}
let padIndex: number | undefined
window.addEventListener('gamepadconnected', ({ gamepad }) => {
  if (gamepad.mapping === 'standard') padIndex = gamepad.index
})
window.addEventListener('gamepaddisconnected', ({ gamepad }) => {
  if (gamepad.index === padIndex) padIndex = undefined
})
function simulate(dt: number) {
  const pad =
    padIndex !== undefined && document.hasFocus()
      ? (navigator.getGamepads()[padIndex] ?? undefined)
      : undefined
  input = drivingInput(keys, pad)
  elapsed += dt
  while (elapsed >= step) {
    elapsed -= step
    if (round === 1 && !lap.ticks && !input.throttle && !input.brake && !input.nitro) continue
    Object.assign(previous, car)
    const hit = drive(car, input)
    if (lap.ticks < maxTicks) {
      lap.record(input)
      lap.advance(car, hit)
      if (lap.finished) {
        reportLap(lap, round++)
        lap = lap.next(car)
      }
    }
    if (car.recovered) {
      Object.assign(previous, car)
      dust.clear()
    }
  }
  s = car.s
  if (document.body.classList.contains('clean')) return
  const result = lap.result
  readout(lapNumber, String(round))
  readout(points, result.points.toLocaleString('en-US'))
  readout(combo, lap.combo > 1 ? lap.combo + '×' : '')
  readout(timer, lap.ticks >= maxTicks && !lap.finished ? 'Time limit · R to reset' : lapTime(result.ms))
  readout(distance, result.distance + ' m drift')
  progress.value = Math.max(0, lap.progress / circuit)
  const drift = driftLabel()
  if (drift) readout(status, drift)
  else if (car.forward < -0.1) readout(status, 'Reverse')
  else if (input.handbrake) readout(status, 'Handbrake')
  else readout(status, car.braking ? 'Braking' : 'Skyline GT-R')
}
function viewpoint(index: number) {
  const [name, x, z, azimuth, village] = views[index]
  change('view')
  title.textContent = name
  subtitle.textContent = 'North Shore  /  ' + String(index + 1).padStart(2, '0')
  const road = nearby(x, z)
  // Beyond the spatial index, Drive starts at the corresponding turnoff.
  const turnoff = index === 9 ? villagePiers[0].path[0] : village?.turnoff
  s = turnoff ? nearby(...turnoff).s : Number.isFinite(road.d) ? road.s : nearby(x, 755).s
  const y = road.d < 6 ? road.y : ground(x, z)
  const eye = village?.eye ?? (index === 1 ? 3.48 : index === 5 ? 3.14 : 2.3)
  camera.position.set(x, y + eye / meters, z)
  heading = (azimuth * Math.PI) / 180
  pitch = village?.pitch ?? (index === 3 ? lookout.pitch : index === 1 ? 0.084 : -0.035)
}
function practice(linked = false) {
  s = linked ? linkStart : practiceStart
  startStation = s
  startDriving()
}
function showChase(station: number) {
  preview(station)
  heading = pitch = 0
}
function resume(choice: MapChoice) {
  if (choice instanceof HashChangeEvent) launch()
  else if ('key' in choice) {
    handleKey(choice.key)
    if (!choice.held) keys.delete(choice.key.code)
  } else if (choice.action === 'preview') preview(choice.station)
  else {
    s = choice.station
    startDriving()
  }
}
document.querySelector('#north')!.addEventListener('click', () => {
  if (mode !== 'map') overview()
})
for (const button of document.querySelectorAll<HTMLButtonElement>('#pedals button')) {
  const key = button.dataset.key!
  button.onpointerdown = (e) => {
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    audio.unlock()
    keys.add(key)
  }
  button.onlostpointercapture = () => keys.delete(key)
}
window.onblur = () => keys.clear()
window.onkeyup = (e) => keys.delete(e.code)
window.onkeydown = e => {
  if (mode !== 'map') handleKey(e)
}
function handleKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code === 'KeyN' && !e.repeat && (mode === 'drive' || replay)) audio.toggle()
  if (!e.repeat && ((replay && e.code === 'Space') ||
    (mode === 'drive' && driveKeys.has(e.code)) || e.code === 'KeyW' || e.code === 'ArrowUp')) audio.unlock()
  if (replay && e.code === 'KeyR' && !e.repeat) {
    seekReplay(0)
    playing = true
  }
  if (mode !== 'drive' && !e.repeat && (e.code === 'KeyW' || e.code === 'ArrowUp')) startDriving()
  if (mode === 'drive') {
    if (e.code === 'KeyR' && !e.repeat) {
      if (e.shiftKey) s = startStation
      startDriving(!e.shiftKey)
    }
    if (driveKeys.has(e.code)) {
      e.preventDefault()
      keys.add(e.code)
      return
    }
    if (e.code === 'KeyC') return
  }
  if (
    e.code === 'Space' &&
    e.target instanceof HTMLButtonElement &&
    e.target.matches(':focus-visible') &&
    mode !== 'route' && !replay
  )
    return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) togglePlayback()
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    const direction = e.key === 'ArrowRight' ? 1 : -1
    if (replay) seekReplay(replayTime + direction * (e.shiftKey ? 0.1 : 5))
    else preview(s + direction * (e.shiftKey ? 50 : 5))
  }
  if (e.code === 'KeyM' || e.key === 'Escape') overview()
  if (e.code === 'KeyC') {
    if (mode === 'route' || replay) heading = pitch = 0
    else showChase(downhillStart)
  }
  if (e.code === 'KeyH' && !e.repeat) document.body.classList.toggle('clean')
  if (/^[0-9]$/.test(e.key)) viewpoint((Number(e.key) + 9) % 10)
}
const touch = matchMedia('(any-pointer: coarse)')
const pointer = new T.Vector2()
canvas.addEventListener('pointerdown', (e) => {
  pointer.set(e.clientX, e.clientY)
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', (e) => {
  if (mode === 'map' || mode === 'drive' || !e.buttons) return
  heading += e.movementX * 0.004
  const dy = e.movementY * 0.004
  pitch =
    mode === 'route' || replay ? T.MathUtils.clamp(pitch - dy, -0.1, 1.1) : T.MathUtils.clamp(pitch - dy, -1.35, 1.35)
})
canvas.addEventListener('dblclick', () => {
  if (mode === 'route' || replay) heading = pitch = 0
})
canvas.addEventListener('pointerup', (e) => {
  if (pointer.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 5) return
  if ((mode === 'drive' || replay) && e.pointerType === 'touch') document.body.classList.toggle('clean')
})

function positionCamera() {
  if (vehicle.car.visible) {
    const driving = replay ? car : mode === 'drive' ? renderCar(previous, car, elapsed / step) : undefined
    const pose = driving ? drivingPose(driving) : chasePose(s)
    vehicle.update(s, pose, driving)
    const hud = !document.body.classList.contains('clean')
    if (driving && hud) updateInstruments(driving, input.brake)
    const pedalsVisible = mode === 'drive' && hud && touch.matches
    const inset = pedalsVisible ? (innerHeight <= 540 ? 80 : 112) : 0
    const bottom = Math.min(0.84, 1 - inset / innerHeight, 0.52 + camera.aspect * 0.22)
    chaseCamera(camera, pose, heading, pitch, bottom, baseFov)
  } else {
    // The portrait field of view crops the summit off the right edge.
    // Keep the framing offset separate from the player's drag angle.
    const narrow = lookoutDistance(camera.position) < 1 ? Math.max(0, .74 - camera.aspect) : 0
    camera.rotation.set(pitch, -heading - narrow * .71, 0, 'YXZ')
  }
  const forward = camera.getWorldDirection(new V())
  north.style.transform = 'rotate(' + Math.atan2(-forward.x, -forward.z) + 'rad)'
  const shade = valley(camera.position)
  const ridge = 1 - T.MathUtils.smoothstep(lookoutDistance(camera.position), 12, 72)
  fog.density = 0.00123 + 0.0039 * shade - 0.00057 * ridge
  fog.color.setRGB(.18-.125*shade,.26-.186*shade,.38-.292*shade)
  daylight(camera.position, true)
  sun.color.copy(warmSun).lerp(clearSun, villageLight.value)
  sun.intensity = 5.65 + 0.83 * shade + .41 * villageLight.value
  skyLight.intensity = 1.64 - 0.38 * shade + 0.24 * ridge - .13 * villageLight.value
  scene.fog = fog
}

function launch() {
  const [id, value] = location.hash.slice(1).split('/')
  const profile = replays.find(p => p.id === id)
  const shot = chaseViews.find(v => v.id === id)
  const view = id === 'view' ? Number(value) - 1 : views.findIndex(v => v[4]?.id === id)
  if (profile) watchLap(profile, Number(value) || 0)
  else if (views[view]) viewpoint(view)
  else if (id === 'shrine-approach') viewpoint(1)
  else if (id === 'fuji-lookout') viewpoint(3)
  else if (id === 'timber-yard') viewpoint(5)
  else if (!location.hash || location.hash === '#map') overview()
  else if (location.hash === '#drift') practice()
  else if (location.hash === '#link') practice(true)
  else if (shot) showChase(shot.s)
  else {
    s = startStation = 0
    startDriving()
  }
}
window.onhashchange = () => {
  if (mode !== 'map') launch()
}
window.onresize = resize
const lastEye = new V()
let resting = 0

// positionCamera updates the world matrix before this test. Paused laps
// and scenic views can reuse the same instance lists while the shaders
// continue to animate. Check the unjittered projection for orbit and resize.
const lastView = new T.Matrix4(), lastProjection = new T.Matrix4()
let lastDensity = -1
function selectScenery() {
  const density = scene.fog ? fog.density : 0
  if (density === lastDensity && lastView.equals(camera.matrixWorld) &&
      lastProjection.equals(camera.projectionMatrix)) return
  lastDensity = density
  lastView.copy(camera.matrixWorld)
  lastProjection.copy(camera.projectionMatrix)
  showMeadow(camera)
  props.cull(camera, density)
}

// Warm up the same fog and linear output variants used by the driving
// camera, including materials first seen around a bend.
async function prepareDrive() {
  positionCamera()
  selectScenery()
  drawShadow(renderer)
  reflectMountains(renderer,camera.position)
  probe.update(vehicle.car.visible ? vehicle.car : camera)
  sky.position.copy(camera.position)
  // Metal also specializes pipelines by sample count on first draw.
  // Exercise the single-sample path before switching quality in motion.
  const warmup = new T.WebGLRenderTarget(16, 16, filmFormat(renderer))
  renderer.setRenderTarget(warmup)
  await renderer.compileAsync(scene, camera)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  warmup.dispose()
}
let last = 0
export async function startGame(soundEngine: ReturnType<typeof sound>, first?: MapChoice) {
  audio = soundEngine
  resize()
  if (first) resume(first)
  else launch()
  if (mode === 'map') return
  await prepareDrive()
  loading.style.setProperty('--ready', '1')
  restartFrames()
}

function renderFrame(now: number) {
  // The first animation timestamp can predate restartFrames by the time
  // spent loading shaders. Don't count that time as motion on frame two.
  now = Math.max(last, now)
  const interval = (now - last) / 1000
  const dt = T.MathUtils.clamp(interval, 0, 0.1)
  last = now
  if (mode === 'drive') simulate(dt)
  else if (replay && playing) showReplay(replayTime + dt)
  else if (playing) s = wrap(s + (dt * 22) / meters)
  positionCamera()
  const active = mode === 'drive' || (replay && playing)
  const forest = valley(camera.position)
  resting = lastEye.distanceToSquared(camera.position) < 0.00001 ? resting + dt : 0
  lastEye.copy(camera.position)
  const next = quality(interval, resting < 0.6)
  if (next !== scale) {
    scale = next
    if (pixelRatio() !== renderer.getPixelRatio()) renderer.setPixelRatio(pixelRatio())
  }
  drawShadow(renderer)
  if (replay) dust.update(playing ? dt : 0, vehicle.car, car)
  else if (mode === 'drive') dust.update(dt, vehicle.car, car)
  else if (mode === 'route') dust.update(playing ? dt : 0, vehicle.car)
  audio.update(active ? car : undefined, forest, 1, dust.patches)
  windTime.value = time.value = now / 1000
  motes(time.value, forest, canvas.height)
  floatBoats(time.value,camera.position)
  flutter(time.value,camera.position,mode==='drive'||replay ? car.forward : mode==='route'&&playing?22:0)
  selectScenery()
  reflectMountains(renderer,camera.position)
  probe.update(vehicle.car.visible ? vehicle.car : camera)
  sky.position.copy(camera.position)
  reflectBoats(camera)
  photograph(scene, camera, vehicle.car, dt, scale)
  if (loading.isConnected) loading.remove()
}
