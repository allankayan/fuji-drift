import { type Car, type Input, drive, slip, spawn, step } from './driving.ts'
import { clamp, length, meters, wrap } from './map.ts'

export const maxTicks = 600 / step
export const circuit = length * meters
export type Run = { points: number, distance: number, ms: number }
export type Board = 'drift' | 'time'
export type Entry = Run & { name: string, mine: number, rank: number }
export type Standings = { top: Entry[], best?: Entry }

export function driftAngle(car: Car) {
  const angle = Math.round(slip(car) * 180 / Math.PI)
  return car.forward > 0 && Math.abs(angle) >= 9 && Math.hypot(car.forward, car.sideways) > 6 ? angle : 0
}

// Only the first lap starts from rest. Later laps resume a server-verified crossing.
type Segment = [ticks: number, steer: number, throttle: number, brake: number, flags: number]
export type Recording = { start: number, controls: Segment[] }
export type Crossing = { car: Car, overshoot: number, start: number }

export class Lap {
  recording: Recording
  ticks = 0
  progress = 0
  distance = 0
  points = 0
  combo = 1
  private station: number
  private furthest = 0
  private lastSlide = -Infinity
  private direction = 0
  private linkedMeters = 0

  constructor(start: number, station = start, overshoot = 0) {
    this.station = station
    this.recording = { start, controls: [] }
    this.progress = this.furthest = overshoot
  }

  next(car: Car) {
    // Keep the finish line fixed even when a physics tick travels past it.
    return new Lap(this.recording.start, car.s, this.progress - circuit)
  }

  get finished() { return this.progress >= circuit }
  get result(): Run {
    return { points: Math.round(this.points), distance: Math.round(this.distance), ms: Math.round(this.ticks * step * 1000) }
  }

  record(input: Input) {
    const { controls } = this.recording
    const prev = controls.at(-1)
    const flags = Number(input.handbrake) + (input.nitro ? 2 : 0)
    if (prev && prev[1] === input.steer && prev[2] === +input.throttle && prev[3] === +input.brake && prev[4] === flags)
      prev[0]++
    else controls.push([1, input.steer, +input.throttle, +input.brake, flags])
  }

  advance(car: Car, hit: boolean) {
    this.ticks++
    // Unwrap the start-line seam in both directions. Only newly covered
    // road scores, even when the player reverses across the same bend.
    this.progress += (wrap(car.s - this.station + length / 2) - length / 2) * meters
    this.station = car.s
    const gained = Math.max(0, Math.min(this.progress, circuit) - this.furthest)
    this.furthest += gained
    if (hit || car.recovered || (this.ticks - this.lastSlide) * step > 2) {
      this.combo = 1
      this.direction = this.linkedMeters = 0
    }
    const angle = driftAngle(car)
    if (!angle || !gained || hit || car.recovered) return
    this.lastSlide = this.ticks
    const side = Math.sign(angle)
    if (this.direction !== side) {
      if (this.linkedMeters >= 8) this.combo = Math.min(3, this.combo + 0.5)
      this.direction = side
      this.linkedMeters = 0
    }
    this.linkedMeters += gained
    const speed = Math.hypot(car.forward, car.sideways)
    this.distance += gained
    this.points += gained * 5 * (1 + clamp((Math.abs(angle) - 9) / 36, 0, 1))
      * (1 + clamp((speed - 6) / 24, 0, 1)) * this.combo
  }
}

export function verifyLap(recording: Recording, crossing?: Crossing) {
  const { start, controls } = recording
  if (!(Number.isFinite(start) && start >= 0 && start < length && Array.isArray(controls))) return
  let ticks = 0
  for (const segment of controls) {
    if (!Array.isArray(segment) || segment.length !== 5 || !segment.every(Number.isFinite)) return
    const [n, steer, gas, brake, flags] = segment
    if (!Number.isInteger(n) || n < 1 || Math.abs(steer) > 1 || gas < 0 || gas > 1 ||
        brake < 0 || brake > 1 || !Number.isInteger(flags) || flags < 0 || flags > 3) return
    ticks += n
    if (ticks > maxTicks) return
  }
  if (ticks * step < circuit / 100) return
  if (crossing && crossing.start !== start) return
  const car = crossing ? { ...crossing.car } : spawn(start)
  const lap = new Lap(start, car.s, crossing?.overshoot)
  for (const [n, steer, throttle, brake, flags] of controls) {
    const input = { steer, throttle, brake, handbrake: !!(flags & 1), nitro: !!(flags & 2) }
    for (let i = 0; i < n; i++) {
      lap.advance(car, drive(car, input))
      if (lap.finished) {
        if (lap.ticks !== ticks) return
        return { run: lap.result, crossing: { car, start, overshoot: lap.progress - circuit } }
      }
    }
  }
}
