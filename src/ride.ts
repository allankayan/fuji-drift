import { bridges, clamp, frame, gravelFade, meters, smooth, vergeFade, wrap } from './map.ts'
import { rutHeight } from './ruts.ts'
import type { Car } from './driving.ts'

export const wheelbase = 2.665
export const radius = 0.3266
export const frontTrack = 1.48
export const rearTrack = 1.49

// Residual height around the surveyed grade, in metres. Broad washboard
// ridges run across the wheel paths, broken up by diagonal drainage grooves.
// Fade both sides of the lap seam and keep the concrete decks level.
export function relief(s: number, x: number) {
  const grit = gravelFade(s)
  const envelope = vergeFade(s) * (1 - smooth(Math.abs(x), 5, 6.8))
  if (!envelope) return 0
  const scale = 0.12 * smooth(Math.min(s, wrap(-s)), 0, 9) + 0.88 * grit
  const shoulder = smooth(Math.abs(x), 2.1, 5.4)
  const ridge = Math.sin(1.13 * s + 0.29 * x + 1.6 * Math.sin(0.28 * s))
  const drainage = Math.cos(1.97 * s + 0.93 * x + 0.86 * Math.sin(0.72 * x))
  const hollow = Math.sin(0.64 * s - 0.81 * x) * Math.sin(0.19 * s + 1.13 * x)
  const bed = (1 + .55 * shoulder) * (.009 * ridge + .007 * drainage + .022 * hollow)
  return envelope * (scale * bed + (grit ? rutHeight(s, x) : 0))
}

// The steel strips on the two bridges are narrower than the road grid.
export function tireHeight(s: number, x: number) {
  s = wrap(s)
  for (const bridge of bridges) {
    const d = Math.abs(Math.abs(s - bridge.s) - bridge.half)
    if (d < 0.21) return 0.014 * (1 - smooth(d, 0.075, 0.21))
  }
  return relief(s, x)
}

// A wheel's offset in road space depends on the angle between the body and
// the track. During a powerslide both axles can cross the same groove at once.
export function contacts(s: number, x: number, z: number, yaw: number) {
  const { p, right } = frame(s)
  const lateral = (x - p.x) * right.x + (z - p.z) * right.z
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const forward = cos * right.x + sin * right.z
  const across = sin * right.x - cos * right.z
  function patch(along: number, out: number) {
    return tireHeight(
      s + (along * forward - out * across) / meters,
      lateral + (across * along + out * forward) / meters
    )
  }
  return {
    fl: patch(0.5 * wheelbase, -0.5 * frontTrack),
    fr: patch(0.5 * wheelbase, 0.5 * frontTrack),
    rl: patch(-0.5 * wheelbase, -0.5 * rearTrack),
    rr: patch(-0.5 * wheelbase, 0.5 * rearTrack)
  }
}

// Resolve the four contact heights into bounce, pitch and roll. The warp
// mode stays in the unsprung corners. Angles are in chassis coordinates.
function rest({ fl, fr, rl, rr }: ReturnType<typeof contacts>) {
  return {
    heave: (fl + fr + rl + rr) * 0.25,
    rake: (fl + fr - rl - rr) / (2 * wheelbase),
    camber: 0.5 * ((fr - fl) / frontTrack + (rr - rl) / rearTrack)
  }
}

export function runningGear(s: number, x: number, z: number, yaw: number) {
  const wheels = contacts(s, x, z, yaw)
  return {
    ...wheels,
    ...rest(wheels),
    heaveRate: 0,
    rollRate: 0,
    surgePitch: 0,
    surgePitchRate: 0,
    camberRate: 0,
    rakeRate: 0,
    roll: 0,
    pitch: 0,
    verticalLoad: 1,
    articulation: 0,
    frontSpin: 0,
    rearSpin: 0,
    frontDiff: 0,
    rearDiff: 0
  }
}

// Semi-implicit integration at the same fixed tick as the tires. Stiffer
// anti-roll bars than vertical springs, with a little rebound on release.
export function suspend(car: Car, dt: number, bump: number, surge: number, lateral: number) {
  const wheels = contacts(car.s, car.x, car.z, car.yaw)
  const delta =
    Math.abs(wheels.fl - car.fl) +
    Math.abs(wheels.fr - car.fr) +
    Math.abs(wheels.rl - car.rl) +
    Math.abs(wheels.rr - car.rr)
  car.articulation += (clamp(delta / (4 * dt), 0, 1.3) - car.articulation) * dt * 18
  Object.assign(car, wheels)
  const target = rest(wheels)
  const roll = clamp(lateral * 0.0036, -0.062, 0.062)
  const pitch = clamp(surge, -12, 10) * 0.0042
  car.rollRate += (242 * (roll - car.roll) - 21 * car.rollRate) * dt
  car.surgePitchRate += (216 * (pitch - car.surgePitch) - 20 * car.surgePitchRate) * dt
  car.roll += car.rollRate * dt
  car.surgePitch += car.surgePitchRate * dt
  // Halve nose lift while retaining the full brake dive and chase camera response.
  car.pitch = car.surgePitch > 0 ? 0.5 * car.surgePitch : car.surgePitch
  car.rakeRate += (216 * (target.rake - car.rake) - 20 * car.rakeRate) * dt
  car.camberRate += (242 * (target.camber - car.camber) - 21 * car.camberRate) * dt
  car.rake += car.rakeRate * dt
  car.camber += car.camberRate * dt
  const compression = target.heave - car.heave
  const restoring = 184 * compression - 18 * car.heaveRate
  car.heaveRate += (restoring - bump) * dt
  car.heave += car.heaveRate * dt
  // Smooth the tire loads over a chassis response time. Keep the influence
  // of individual pebbles out of the steering rack and bound crest unload.
  car.verticalLoad += (clamp(1 + restoring / 9.81, 0.68, 1.24) - car.verticalLoad) * dt * 9
}

// Ackermann geometry for a steering angle measured at the axle centre.
export function wheelSteer(angle: number, side: number) {
  const slope = Math.tan(angle)
  return Math.atan(slope / (1 + (0.5 * side * frontTrack * slope) / wheelbase))
}

// Relative pressure for the imprint. Use the axle split from driving,
// then shift part of that load onto the outside tire as the body rolls.
export function wheelLoad(car: Car, front: boolean, side: number) {
  const axle = front ? .98 - 2 * car.transfer : 1.02 + 2 * car.transfer
  return car.verticalLoad * axle * (1 - side * clamp(5 * car.roll, -.35, .35))
}
