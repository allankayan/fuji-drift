import { renderCar } from './chase.ts'
import { type Car, type Input, step } from './driving.ts'
import { drivers, simulateLap } from './laps.ts'
import { clamp } from './map.ts'

export const replays = [
  { id: 'experienced', name: 'Experienced', driver: drivers.experienced },
  { id: 'regular', name: 'Regular', driver: drivers.regular },
  { id: 'beginner', name: 'Beginner', driver: drivers.beginner },
  { id: 'lift-only', name: 'Lift only', driver: drivers.beginner }
]

// Keep the selected lap's physics snapshots, including the damped camera.
// Seeking is independent of playback speed and never reruns the driver.
export function recordLap(profile: typeof replays[number]) {
  const frames: { car: Car; input: Input }[] = []
  const result = simulateLap(profile.driver, 1, profile.id === 'lift-only', (car, input) => {
    frames.push({ car: { ...car }, input })
  })
  function sample(seconds: number) {
    const tick = clamp(seconds / step, 0, frames.length - 1)
    // The input on a tick produced the motion ending at that tick.
    // Multiplying a tick by step and dividing back can round just past it.
    const nearest = Math.round(tick)
    if (Math.abs(tick - nearest) < 1e-8) return frames[nearest]
    const end = Math.ceil(tick)
    const start = end - 1
    const car = renderCar(frames[start].car, frames[end].car, tick - start)
    return { car, input: frames[end].input }
  }
  return { ...result, sample }
}
