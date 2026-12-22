import { renderCar } from './chase.ts'
import { type Car, type Input, drive, step } from './driving.ts'
import { drivers, simulateLap } from './laps.ts'
import { clamp } from './map.ts'

export const replays = [
  { id: 'experienced', name: 'Experienced', driver: drivers.experienced },
  { id: 'regular', name: 'Regular', driver: drivers.regular },
  { id: 'beginner', name: 'Beginner', driver: drivers.beginner },
  { id: 'lift-only', name: 'Lift only', driver: drivers.beginner }
]

// The driver's choices are final. Keep every input, but only one full
// physics and camera state per eight ticks. A seek costs at most seven
// deterministic physics steps, even at the end of a lap.
export function recordLap(profile: typeof replays[number]) {
  const interval = 8
  const inputs: Input[] = []
  const checkpoints: Car[] = []
  const result = simulateLap(profile.driver, 1, profile.id === 'lift-only', (car, input) => {
    if (inputs.length % interval === 0) checkpoints.push({ ...car })
    inputs.push(input)
  })
  // Keep the current interval so successive samples only advance once
  // through its ticks. Never advance a stored checkpoint in place.
  const states: Car[] = []
  let first = -1
  function snapshot(tick: number) {
    const offset = tick % interval
    if (tick - offset !== first) {
      first = tick - offset
      states.length = 1
      states[0] = checkpoints[first / interval]
    }
    for (let i = states.length; i <= offset; i++) {
      const car = { ...states[i - 1] }
      drive(car, inputs[first + i])
      states.push(car)
    }
    return states[offset]
  }
  function sample(seconds: number) {
    const tick = clamp(seconds / step, 0, inputs.length - 1)
    // The input on a tick produced the motion ending at that tick.
    // Multiplying a tick by step and dividing back can round just past it.
    const nearest = Math.round(tick)
    if (Math.abs(tick - nearest) < 1e-8) return { car: snapshot(nearest), input: inputs[nearest] }
    const end = Math.ceil(tick)
    const start = end - 1
    const car = renderCar(snapshot(start), snapshot(end), tick - start)
    return { car, input: inputs[end] }
  }
  return { ...result, sample }
}
