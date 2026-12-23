import { type Car, type Input, drive, spawn, slip, step } from './driving.ts'
import { clamp, frame, length, meters, nearby, wrap } from './map.ts'

// Simulated drivers with analog steering. No racing line, corner list, automatic resets
// or changes to the car state. All three use the same physics as the player.
// Timings in seconds, aiming error in metres, steering deadband in radians.
export const drivers = {
  beginner: {
    interval: 0.21, delay: 0.18, aim: 0.9, look: 0.79, deadband: 0.035, gain: 1.65, anticipation: 0.13,
    top: 28, lateral: 8.7, braking: 7
  },
  regular: {
    interval: 0.125, delay: 0.105, aim: 0.35, look: 0.72, deadband: 0.035, gain: 2.8, anticipation: 0.14,
    top: 36, lateral: 11, braking: 9
  },
  experienced: {
    interval: 0.16, delay: 0.12, aim: 0.18, look: 0.65, deadband: 0.025, gain: 3.2, anticipation: 0.13,
    top: 46, lateral: 13, braking: 10
  }
}
type Driver = typeof drivers.beginner

// Estimate the tightest upcoming bend from a short stretch of road.
// Speed is in m/s, lateral and braking acceleration in m/s².
function cornerSpeed(s: number, speed: number, driver: Driver, horizon: number) {
  const reaction = speed * (driver.delay + 0.6 * driver.interval)
  let target = driver.top
  for (let d = 8; d <= horizon; d += 8) {
    const center = s + d / meters
    const a = frame(center - 9 / meters).dir
    const b = frame(center + 9 / meters).dir
    const curvature = Math.abs(a.x * b.z - a.z * b.x) / 18
    const room = Math.max(0, d - reaction - 7)
    target = Math.min(target, Math.sqrt(driver.lateral / curvature + 2 * driver.braking * room))
  }
  return target
}

export function simulateLap(
  driver: Driver,
  seed: number,
  liftOnly = false,
  record?: (car: Car, input: Input) => void,
  circuits = 1
) {
  // Repeatable variation in aim, corner speed, reaction time and input holds.
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const car = spawn(0)
  let input: Input = { steer: 0, brake: false, throttle: false, handbrake: false }
  record?.(car, input)
  let aim = 0, pace = 0
  let previousCourse = car.yaw, previousTick = 0
  let pending = input
  let next = 0, apply = -1
  let distance = 0, peak = 0, wide = 0
  let contacts = 0, lastHit = -Infinity
  for (let tick = 0; tick < circuits * 260 / step; tick++) {
    if (tick === next) {
      const speed = Math.hypot(car.forward, car.sideways)
      const target = cornerSpeed(car.s, speed, driver, liftOnly ? 40 : 80)
      // Errors persist across decisions, so the driver holds an imperfect
      // line instead of picking a new random target every fraction of a second.
      pace += 0.3 * (driver.aim * noise() - pace)
      const goal = liftOnly
        ? Math.round(target / 5) * 5 + pace * 2
        : target * (1 + pace * 0.18)
      const ahead = Math.max(9, speed * driver.look + 4)
      aim += 0.35 * (driver.aim * noise() - aim)
      const p = frame(car.s + ahead / meters).offset(aim / meters)
      const bearing = Math.atan2(p.x - car.x, car.z - p.z)
      // Judge the turn by where the car is travelling. Following the nose
      // would make the driver fight the body rotation on every slide.
      const course = car.yaw - slip(car)
      const rate = (course - previousCourse) / (Math.max(1, tick - previousTick) * step)
      previousCourse = course
      previousTick = tick
      const heading = course + rate * driver.anticipation
      const error = Math.sin(bearing - heading)
      pending = {
        steer: Math.abs(error) < driver.deadband ? 0 : clamp(error * driver.gain, -1, 1),
        throttle: speed < goal + (input.throttle ? 0.3 : -0.7),
        brake: !liftOnly && speed > goal + 1.6,
        handbrake: false
      }
      next = tick + Math.round(driver.interval * (1 + 0.2 * noise()) / step)
      apply = Math.min(next - 1, tick + Math.round(driver.delay * (1 + 0.18 * noise()) / step))
    }
    if (tick === apply) input = pending
    const previous = car.s
    if (drive(car, input)) {
      // A sustained scrape counts as one encounter, not 120 per second.
      if ((tick - lastHit) * step > 0.5) contacts++
      lastHit = tick
    }
    record?.(car, input)
    if (nearby(car.x, car.z).d * meters > 4) wide += step
    peak = Math.max(peak, Math.hypot(car.forward, car.sideways) * 3.6)
    distance += wrap(car.s - previous + length / 2) - length / 2
    if (distance >= circuits * length) {
      const seconds = (tick + 1) * step
      return { seconds, average: circuits * length * meters * 3.6 / seconds, peak, contacts, wide }
    }
  }
  throw new Error('Lap did not finish')
}
