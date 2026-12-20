import { frame, length, nearby, smooth } from './map.ts'
import { footways } from './gardens.ts'
import { lanes } from './lots.ts'

// Stations straddle the lap line. Only the paved street has open gutters.
// The second run stops at the turnout for the bus shelter.
export const channels = [
  { side: 1, start: -137, end: 229 },
  { side: -1, start: -103, end: 209 }
]
export const channelEdge = 5.85
export const channelWidth = 0.94

// Narrow the ragged outer lip of asphalt under the kerbstone, leaving the
// surveyed road profile, white line, car contacts and bridge spans intact.
export function channelInset(s: number, side: number) {
  const d = s > length / 2 ? s - length : s
  const run = channels[side === 1 ? 0 : 1]
  return smooth(Math.min(d - run.start, run.end - d), -1.5, 0)
}

// Place grates at the *actual* access points. A skew junction needs a
// longer culvert than a perpendicular one. Project out to the waterline.
export const crossings: { station: number; side: number; half: number; lane: boolean }[] = []
for (const [points, width] of [...lanes, ...footways.map(p => [p, 2.2] as const)]) {
  const [[x, z], [a, b]] =
    nearby(...points[0]).d <= nearby(...points.at(-1)!).d ? points : points.slice().reverse()
  const { s, d } = nearby(x, z)
  if (d > 8) continue
  const { p, right, dir } = frame(s)
  const lateral = (x - p.x) * right.x + (z - p.z) * right.z
  const dx = a - x,
    dz = b - z
  const across = dx * right.x + dz * right.z
  const side = Math.sign(across)
  const run = channels[side === 1 ? 0 : 1]
  const slope = (dx * dir.x + dz * dir.z) / across
  const station =
    (s > length / 2 ? s - length : s) + slope * (side * (channelEdge + channelWidth / 2) - lateral)
  if (station < run.start || station > run.end) continue
  const half = (width * Math.hypot(slope, 1)) / 2 + (Math.abs(slope) * channelWidth) / 2 + 0.35
  crossings.push({ station, side, half, lane: width > 3 })
}
