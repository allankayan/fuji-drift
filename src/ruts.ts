import type { DataTexture, Vector2, Vector3 } from 'three'
import { erosionAt } from './erosion.ts'
import { at, frame, gravelFade, length, lerp, moisture, smooth, surface, wrap } from './map.ts'

// Survey the line taken by earlier cars once at the road mesh stations.
// Looking across a whole turn-in lets the grooves cut towards the apex.
const rows = Math.ceil(length)
const survey = Array.from({ length: rows + 1 }, (_, i) => {
  const s = i * length / rows
  const { p, right } = frame(s)
  const turn = at(s + 19).add(at(s - 19)).addScaledVector(p, -2)
  const bend = Math.tanh(turn.dot(right) * .13)
  const dust = .5 + .28 * Math.sin(s * .043) + .22 * Math.cos(s * .114)
  const line = 1.65 * bend + .34 * Math.sin(s * .069) + .17 * Math.cos(s * .143)
  const intensity = .22 + .57 * Math.abs(bend) + .21 * (1 - dust)
  const soft = smooth(moisture(p.x, p.z), .26, .86)
  const depth = gravelFade(s) * (.013 + .04 * soft) * (.59 + .54 * intensity)
  return { line, intensity, dust, depth }
})

export function trafficLine(s: number) {
  if (s < 0 || s > length) s = wrap(s)
  return survey[Math.round(s * rows / length)]
}

// Metres above the old bed. A rounded trough between two broken lips.
// The same continuous cross-section moves the unsprung corners at 120 Hz.
export function rutHeight(s: number, x: number) {
  if (s < 0 || s > length) s = wrap(s)
  const row = s * rows / length
  const i = Math.floor(row)
  const a = survey[i], b = survey[i + 1] ?? a
  const depth = lerp(a.depth, b.depth, row - i)
  if (!depth) return 0
  const offset = x - lerp(a.line, b.line, row - i)
  const side = Math.sign(offset)
  const d = Math.abs(Math.abs(offset) - .97 - .045 * Math.sin(.47 * s + side))
  if (d >= .59) return 0
  const rut = 1 - smooth(d, .048, .32)
  const lip = 1 - smooth(Math.abs(d - .32), .012, .27)
  const broken = Math.sin(.67 * s + 3.1 * x) * Math.cos(.27 * s - x)
  return depth * (lip * (.4 + .32 * broken) - rut * (.9 - .34 * broken))
}

export type WetContact = { wet: number; pool: number }

// Sample the same world hollows and longitudinal wear as the road shader.
// Estimate pooling at tire scale, leaving sub-pixel grit and reflections
// to the renderer. The hard surfaces never supply mud, even by the river.
export function sampleSoil(bed: DataTexture, wheel: Vector3, uv: Vector2, patch: WetContact) {
  patch.wet = patch.pool = 0
  const { x, y: s } = uv
  if (surface(s) !== 'Gravel') return false
  const damp = moisture(wheel.x, wheel.z)
  const hollow = erosionAt(bed, wheel.x / 17, wheel.z / 17)
  const scuff = erosionAt(bed, x * .34, s * .087)
  const drift = x - trafficLine(s).line + .17 * (scuff - .5)
  const distance = Math.abs(Math.abs(drift) - .97 - .045 * Math.sin(.47 * s + Math.sign(drift)))
  const channel = 1 - smooth(distance, .065, .52)
  patch.wet = smooth(damp + .34 * (hollow - .5) + .26 * (scuff - .5) + .11 * channel, .31, .82)
  patch.pool = patch.wet * smooth(.99 * hollow + .69 * scuff + .22 * channel + .4 * damp, 1.14, 1.43)
  return true
}
