import type { Car } from './driving.ts'
import { clamp, lerp, smooth } from './map.ts'
import { radius } from './ride.ts'

// Six-speed close-ratio box and final drive. Ratios and shift points are
// tuned for this stage. Engine speed is derived from the driven wheel speeds.
const gears = [3.28, 3.83, 2.36, 1.685, 1.31, 1, 0.793]
const toRPM = (3.545 * 30) / (Math.PI * radius)
export const idle = 935

export function powertrain(car: Car, dt: number, backing: boolean, slide: number) {
  const speed = Math.abs(car.forward)
  const turning = speed * toRPM
  const gas = backing ? 0.43 : car.gas
  const gear = car.gear
  let next = gear
  if (backing || car.forward < -0.1) next = 0
  else if (!gear || speed < 1) next = 1
  else if (car.shiftTime <= 0 && car.lock < 0.12) {
    const rpm = turning * gears[gear]
    const up = lerp(5450, 7840, gas)
    if (rpm > up && gear < 6 && gas > 0.21 && slide < 0.35) next++
    else if (rpm < 3340 + 760 * gas && gear > 1 && turning * gears[gear - 1] < 7020) next--
  }
  if (next !== gear) {
    car.gear = next
    car.shiftTime = next && gear ? (next > gear ? 0.146 : 0.187) : 0
  }
  car.shiftTime = Math.max(0, car.shiftTime - dt)
  const coupling = 1 - smooth(car.shiftTime, 0, 0.115)
  const spool = smooth(car.rpm, 2100, 4970) * gas * lerp(0.54, 1, coupling)
  car.boost += (spool - car.boost) * dt * (spool > car.boost ? 6.1 : 9.5)
  const idleSpeed = idle + (backing ? 1200 : 2420) * gas
  const engaged = turning * gears[next] * (1 + 0.21 * slide * gas)
  // Slip the clutch while pulling away. A fixed launch RPM gives a long
  // flat note even as the driveline starts taking up torque.
  const launch = idle + (idleSpeed - idle) * (0.66 + 0.34 * clamp(engaged / idleSpeed, 0, 1))
  const target = lerp(Math.max(launch, engaged), idleSpeed, car.lock)
  car.rpm += (clamp(target, idle, 8440) - car.rpm) * dt * (15 - 6 * (1 - coupling))
  const torque = 0.974 + 0.029 * car.boost - 0.01 * smooth(car.rpm, 7600, 8450)
  return torque * (1 - 0.27 * (1 - coupling))
}
