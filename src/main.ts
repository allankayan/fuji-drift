import { bakeAmbient } from './ambientOcclusion.ts'
import { installTerrainOcclusion } from './visibility.ts'
import { renderScale } from './resolution.ts'
import { glassSpray } from './spray.ts'
import { filmFormat, lens } from './lens.ts'
import { reflections } from './reflections.ts'
import { valley } from './light.ts'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { bed, uploadArtwork, carShadow, roadReflection } from './materials.ts'
import { Props, V, windTime } from './geometry.ts'
import { landscape } from './land.ts'
import { horizon } from './horizon.ts'
import { mountains } from './mountains.ts'
import { at, ground, length, lookout, lookoutDistance, meters, nearby, surface, views, villagePiers, wrap } from './map.ts'
import { roads } from './road.ts'
import { roadStones } from './roadStones.ts'
import { places } from './places.ts'
import { petals, plant } from './trees.ts'
import {
  chaseCamera,
  chasePose,
  chaseViews,
  downhillStart,
  drivingPose,
  linkStart,
  loadCar,
  practiceStart,
  renderCar
} from './chase.ts'
import { drive, nitroCooldown, nitroDuration, slip, spawn, step } from './driving.ts'
import { driveKeys, drivingInput } from './input.ts'
import { forestDust, gravelDust } from './dust.ts'
import { recordLap, replays } from './replay.ts'
import { sound } from './sound.ts'
import { moorings } from './boats.ts'
import { harbourMirror } from './lake.ts'
import { reflectionLayer } from './jetty.ts'
import { bakeSunlight } from './landscapeShadow.ts'
import { daylight, sunDirection, villageLight } from './daylight.ts'

const canvas = document.querySelector('canvas')!
const loading = document.querySelector<HTMLElement>('#loading')!
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.shadowMap.autoUpdate = false
const scene = new T.Scene()
const sun = new T.DirectionalLight(0xffdeae, 3.55)
const warmSun = sun.color.clone()
const clearSun = new T.Color(1, .801, .568)
sun.castShadow = true
sun.shadow.radius = .94
sun.shadow.bias = -0.00015
sun.shadow.normalBias = 0.065
const skyLight = new T.HemisphereLight(0xd0e0ff, 0xbaa794, 1.42)
scene.add(sun, sun.target, skyLight)
for(const light of [sun,skyLight])light.layers.enable(reflectionLayer)
const reflectBoats=harbourMirror(renderer,scene)
const spray = glassSpray(bed)
const photograph = lens(renderer, sun, spray)
const sky = horizon(scene)
for (const object of [sky, sun, skyLight]) object.layers.enable(1)
const probe = reflections(renderer, scene, sky)
roadReflection.value = probe.texture
T.MathUtils.seededRandom(34)
const props = new Props()
const time = landscape(scene, props)
const roadMesh = roads(scene, props)
places(scene, props)
plant(props)
const flutter = petals(scene,roadMesh.geometry)
props.flush(scene)
const showMeadow = props.cover.build(scene, windTime)
// Bake the roadside transforms once. Wind, grass and falling petals are
// animated in shaders or instance buffers, independent of world matrices.
scene.updateMatrixWorld()
scene.traverse(node => {
  if (node !== sun && node !== sun.target && node !== sky) node.matrixAutoUpdate = false
})
const [vehicle, floatBoats, reflectMountains] = await Promise.all([
  loadCar(probe.texture), moorings(scene,probe.texture), mountains(scene),
  uploadArtwork(renderer, fraction => loading.style.setProperty('--ready', String(.07+.77*fraction)))
]).catch(error => {
  loading.textContent = 'Could not load the scene. Reload to try again.'
  throw error
})
scene.add(vehicle.car)
const audio = sound()
const gear = document.querySelector('#gear')!
const drawShadow = carShadow(vehicle.car, sunDirection)
floatBoats(0, new V())
bakeSunlight(renderer, scene, sun, roadMesh.geometry)
bakeAmbient(renderer, scene, roadMesh)
const motes = forestDust(scene, sun.shadow)

const camera = new T.PerspectiveCamera(28, 1, 0.25, 11000)
roadStones(scene, roadMesh.geometry, camera)
const dust = gravelDust(renderer, scene, roadMesh.geometry, sun.shadow, spray, camera)
installTerrainOcclusion(scene, camera, props.cover.terrain)
const controls = new OrbitControls(camera, canvas)
controls.maxPolarAngle = Math.PI * 0.48
controls.minDistance = 16
controls.maxDistance = 3900
controls.zoomToCursor = true
const fog = new T.FogExp2(0xbde2fa, 0.00091)
const title = document.querySelector('h1')!,
  subtitle = document.querySelector('#subtitle')!
const north = document.querySelector('#north svg') as SVGElement
const marker = document.createElement('button')
marker.id = 'marker'
marker.title = 'Choose this start'
marker.setAttribute('aria-label', marker.title)
document.body.append(marker)
const speed = document.querySelector('#speed strong')!
let replay: ReturnType<typeof recordLap> | undefined
let replayTime = 0
const status = document.querySelector('#status')!
const nitroLabel = document.querySelector('#nitro span')!
const nitroMeter = document.querySelector('meter')!
const keys = new Set<string>()
let car = spawn(0)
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
  camera.fov =
    mode === 'map'
      ? 28
      : Math.min(88, (2 * Math.atan(Math.tan((38 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI)
  // A short landscape viewport needs extra headroom above the controls for Fuji.
  if (vehicle.car.visible) camera.fov = T.MathUtils.clamp(camera.fov, innerHeight <= 540 ? 52 : 47.5, 75)
  baseFov = camera.fov
  camera.near = mode === 'map' ? Math.max(0.5, controls.getDistance() * 0.015) : 0.24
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
  if (next !== mode) dust.clear()
  if (next !== 'replay') replay = undefined
  if (next === 'replay' || mode === 'replay') document.body.classList.remove('clean')
  if (next !== mode && (mode === 'drive' || next === 'drive')) {
    document.body.classList.toggle('clean', next === 'drive')
  }
  mode = next
  keys.clear()
  vehicle.car.visible = mode === 'route' || mode === 'drive' || mode === 'replay'
  document.body.classList.toggle('driving', mode === 'drive')
  document.body.classList.toggle('replay', mode === 'replay')
  document.body.classList.toggle('chase', vehicle.car.visible)
  controls.enabled = mode === 'map'
  marker.hidden = !controls.enabled
  pitch = 0
  heading = 0
  playing = false
  fit()
}
function overview() {
  change('map')
  // Align the long side of the loop with the screen in portrait.
  const portrait = camera.aspect < 0.82
  const zoom = portrait ? Math.max(3070, 1900 / camera.aspect) : Math.max(1880, 2890 / camera.aspect)
  controls.maxDistance = Math.max(3900, zoom)
  controls.target.set(709, 52, 551)
  const direction = portrait ? new V(-0.38, 0.925, 0) : new V(0, 0.89, 0.456)
  camera.position.copy(controls.target).addScaledVector(direction, zoom)
  controls.update()
  fit()
  title.textContent = 'North Shore'
  subtitle.textContent = 'Mount Fuji  ·  ' + ((length * meters) / 1000).toFixed(2) + ' km loop'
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
  const angle = Math.round((slip(car) * 180) / Math.PI)
  if (Math.abs(angle) < 9 || Math.hypot(car.forward, car.sideways) <= 6) return ''
  if (car.forward < 0 && Math.abs(car.sideways) < 3) return ''
  return (angle > 0 ? 'Right' : 'Left') + ' drift · ' + Math.abs(angle) + '°'
}
function showReplay(seconds: number) {
  if (!replay) return
  replayTime = T.MathUtils.clamp(seconds, 0, replay.seconds)
  const finished = replayTime === replay.seconds
  if (finished) playing = false
  car = replay.sample(replayTime).car
  s = finished ? length : car.s
  subtitle.textContent = finished
    ? 'Lap complete  ·  ' + clock(replay.seconds) + '  ·  ' + replay.average.toFixed(1) + ' km/h average'
    : 'Lap replay  ·  ' + (driftLabel() || surface(s))
}
function seekReplay(seconds: number) {
  dust.clear()
  playing = false
  showReplay(seconds)
}
// One recording per built-in driver profile. Keep the 120 Hz snapshots
// on first use so switching back to a lap never reruns its simulation.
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
  const input = drivingInput(keys, pad)
  elapsed += dt
  while (elapsed >= step) {
    Object.assign(previous, car)
    drive(car, input)
    if (car.recovered) {
      Object.assign(previous, car)
      dust.clear()
    }
    elapsed -= step
  }
  s = car.s
  if (document.body.classList.contains('clean')) return
  speed.textContent = String(Math.round(Math.hypot(car.forward, car.sideways) * 3.6))
  const drift = driftLabel()
  const cooldown = car.cooldownTicks * step
  const remaining = nitroDuration - car.nitroTicks * step
  nitroMeter.value = cooldown ? 1 - cooldown / nitroCooldown : remaining / nitroDuration
  const label = cooldown ? 'Refill ' + cooldown.toFixed(1) + 's'
    : car.nitroTicks ? 'Nitro ' + remaining.toFixed(1) + 's' : 'Nitro ready'
  if (nitroLabel.textContent !== label) nitroLabel.textContent = label
  if (drift) status.textContent = drift
  else if (car.forward < -0.1) status.textContent = 'Reverse'
  else if (input.handbrake) status.textContent = 'Handbrake'
  else status.textContent = car.braking ? 'Braking' : 'Skyline GT-R'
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
function chooseStart(position: number, pointerType: string) {
  if (pointerType === 'touch') {
    s = position
    startDriving()
    document.body.classList.remove('clean')
  } else preview(position)
}
document.querySelector('#north')!.addEventListener('click', overview)
marker.onclick = e => chooseStart(s, e.pointerType)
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
window.onkeydown = (e) => {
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
  if (mode !== 'map') return
  const raycaster = new T.Raycaster()
  raycaster.setFromCamera(
    new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
    camera
  )
  const hit = raycaster.intersectObject(roadMesh)[0]
  if (hit) chooseStart(nearby(hit.point.x, hit.point.z).s, e.pointerType)
})

function positionCamera() {
  if (mode === 'map') {
    controls.update()
    // Close zooms must stay above the hillside, even on the uphill side of a bend.
    const target = controls.target,
      eye = camera.position
    const follow = 1 - T.MathUtils.smoothstep(controls.getDistance(), 80, 590)
    const road = nearby(target.x, target.z)
    const surfaceY = road.d < 6 ? road.y : Math.max(0, ground(target.x, target.z, road))
    const dy = T.MathUtils.lerp(52, surfaceY, follow) - target.y
    target.y += dy
    eye.y = Math.max(eye.y + dy, ground(eye.x, eye.z) + 4, 4)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const pos = at(s).project(camera)
    marker.style.left = ((pos.x + 1) * innerWidth) / 2 + 'px'
    marker.style.top = ((1 - pos.y) * innerHeight) / 2 + 'px'
    marker.hidden = pos.z > 1 || pos.z < 0
    north.style.transform = 'rotate(' + controls.getAzimuthalAngle() + 'rad)'
    fit()
  } else {
    if (vehicle.car.visible) {
      const driving = replay ? car : mode === 'drive' ? renderCar(previous, car, elapsed / step) : undefined
      const pose = driving ? drivingPose(driving) : chasePose(s)
      vehicle.update(s, pose, driving)
      const pedalsVisible = mode === 'drive' && !document.body.classList.contains('clean') && touch.matches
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
  }
  const shade = mode === 'map' ? 0 : valley(camera.position)
  const ridge = 1 - T.MathUtils.smoothstep(lookoutDistance(camera.position), 12, 72)
  fog.density = 0.00123 + 0.0039 * shade - 0.00057 * ridge
  fog.color.setRGB(.18-.125*shade,.26-.186*shade,.38-.292*shade)
  daylight(camera.position,mode!=='map')
  sun.color.copy(warmSun).lerp(clearSun, villageLight.value)
  sun.intensity = 5.65 + 0.83 * shade + .41 * villageLight.value
  skyLight.intensity = 1.64 - 0.38 * shade + 0.24 * ridge - .13 * villageLight.value
  scene.fog = mode === 'map' ? null : fog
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
  else if (location.hash === '#map') overview()
  else if (location.hash === '#drift') practice()
  else if (location.hash === '#link') practice(true)
  else if (shot) showChase(shot.s)
  else {
    s = startStation = 0
    startDriving()
  }
}
resize()
launch()
window.onhashchange = launch
window.onresize = () => {
  resize()
  if (mode === 'map') overview()
}
const lastEye = new V()
let resting = 0
// Warm up the same fog and linear output variants used by the driving
// camera, including materials first seen around a bend.
async function prepareDrive() {
  positionCamera()
  props.cull(camera, scene.fog ? fog.density : 0)
  showMeadow(camera)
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
if (location.hash !== '#map') await prepareDrive()
loading.style.setProperty('--ready', '1')
let last = performance.now()
renderer.setAnimationLoop((now) => {
  const interval = (now - last) / 1000
  const dt = T.MathUtils.clamp(interval, 0, 0.1)
  last = now
  if (mode === 'drive') simulate(dt)
  else if (replay && playing) showReplay(replayTime + dt)
  else if (playing) s = wrap(s + (dt * 22) / meters)
  positionCamera()
  const active = mode === 'drive' || (replay && playing)
  const forest = valley(camera.position)
  if (mode === 'drive' && !document.body.classList.contains('clean')) {
    const label = (car.gear ? 'G' + car.gear : 'R') + '  ·  ' + 50*Math.round(car.rpm/50) + ' RPM'
    if (gear.textContent !== label) gear.textContent = label
  }
  resting = lastEye.distanceToSquared(camera.position) < 0.00001 ? resting + dt : 0
  lastEye.copy(camera.position)
  const next = quality(interval, mode !== 'map' && resting < 0.6)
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
  motes(time.value, mode === 'map' ? 0 : forest, canvas.height)
  floatBoats(time.value,camera.position)
  flutter(time.value,camera.position,mode==='drive'||replay ? car.forward : mode==='route'&&playing?22:0)
  showMeadow(camera)
  props.cull(camera, scene.fog ? fog.density : 0)
  reflectMountains(renderer,camera.position)
  if (mode !== 'map') probe.update(vehicle.car.visible ? vehicle.car : camera)
  sky.position.copy(camera.position)
  if(mode!=='map') reflectBoats(camera)
  if (mode === 'map') renderer.render(scene, camera)
  else photograph(scene, camera, vehicle.car, dt, scale)
  if (loading.isConnected) loading.remove()
})
