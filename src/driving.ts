import { bridges, clamp, frame, lerp, meters, nearby, rails, smooth, surface, wrap } from './map.ts'

export const step = 1 / 120
export const wheelbase = 2.665
const half = wheelbase / 2
const radius = 0.3266
const gravity = 9.81
const friction = { Asphalt: 1.28, Concrete: 1.17, Gravel: 1.02 }

export type Input = {
  steer: number // -1 left, +1 right
  throttle: boolean
  brake: boolean
  handbrake: boolean
}

// World position and station use map units. Angles turn clockwise from north.
// Forward and sideways velocities are in m/s in the rotating chassis frame.
export function spawn(s: number) {
  const { p, dir } = frame(s)
  const yaw = Math.atan2(dir.x, -dir.z)
  return {
    x: p.x,
    z: p.z,
    s: wrap(s),
    yaw,
    cameraYaw: yaw,
    forward: 0,
    sideways: 0,
    yawRate: 0,
    steering: 0,
    wheelAngle: 0,
    frontSpin: 0,
    rearSpin: 0,
    roll: 0,
    pitch: 0,
    gas: 0,
    lift: 0,
    slide: 0,
    lock: 0,
    brakeTime: 0,
    braking: false
  }
}
export type Car = ReturnType<typeof spawn>

export function slip(car: Car) {
  return Math.atan2(-car.sideways, Math.max(3, car.forward))
}

function approach(value: number, target: number, rate: number) {
  return value + clamp(target - value, -rate * step, rate * step)
}

// Keep the car on the graded strip. Resolve the component into the rail,
// retaining tangential speed on glancing hits. Open verges have more runoff.
function contact(car: Car) {
  const road = nearby(car.x, car.z)
  car.s = wrap(road.s)
  if (road.d < 3) return
  const { p, right } = frame(car.s)
  const side = Math.sign((car.x - p.x) * right.x + (car.z - p.z) * right.z)
  const nx = side * right.x,
    nz = side * right.z
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const along = nx * sin - nz * cos,
    across = nx * cos + nz * sin
  const bridge = bridges.some((b) => Math.abs(car.s - b.s) < b.half + 2.5)
  const rail = rails.some((r) => r.side === side && car.s >= r.start - 2 && car.s <= r.start + r.run + 2)
  const edge = bridge ? 5.85 : rail ? 6.8 : 8
  const extent = (0.9 * Math.abs(across) + 2.3 * Math.abs(along)) / meters
  const penetration = (car.x - p.x) * nx + (car.z - p.z) * nz + extent - edge
  if (penetration <= 0) return
  car.x -= penetration * nx
  car.z -= penetration * nz
  const impact = along * car.forward + across * car.sideways
  if (impact <= 0) return
  car.forward -= 1.12 * impact * along
  car.sideways -= 1.12 * impact * across
  const scrub = Math.max(0.55, 1 - impact * 0.045)
  car.forward *= scrub
  car.sideways *= scrub
  car.yawRate -= clamp(impact * across * Math.sign(car.forward) * 0.14, -1.6, 1.6)
}

// Single-track model. Forces are divided by mass (m/s²). The front and rear
// axle see different slip angles because yaw moves them in opposite directions.
export function drive(car: Car, input: Input) {
  const { dir } = frame(car.s)
  const distance = nearby(car.x, car.z).d
  const loose = smooth(distance, 4.3, 6.8)
  const grip = gravity * lerp(friction[surface(car.s)], 0.64, loose)
  const u = car.forward,
    v = car.sideways
  const speed = Math.abs(u)
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const slope = -gravity * dir.y * (dir.x * sin - dir.z * cos)
  const fast = smooth(u, 4, 10)
  const lock = input.handbrake
  // Hold the foot brake at rest briefly before engaging reverse.
  const reverse = input.brake && !input.throttle && !lock
  car.brakeTime = reverse && u <= 0.1 ? car.brakeTime + step : 0
  const backing = car.brakeTime > 0.32 || (reverse && u < -0.1)
  car.braking = lock || (input.brake && !backing) || (input.throttle && u < -0.1)
  const gas = input.throttle && !input.brake && !lock && u >= -0.1
  car.lift = Math.max(car.lift - step * 1.8, !gas ? car.gas : 0)
  car.gas = approach(car.gas, Number(gas), gas ? 5 : 14)
  car.steering = approach(car.steering, input.steer, input.steer * car.steering > 0 ? 3.6 : 6)

  const beta = slip(car)
  const limit = 0.055 + 0.49 / (1 + (speed / 9) ** 2)
  // Feed in opposite lock as the tail steps out. The driver can still
  // tighten the arc with steering or countersteer to catch the slide early.
  car.lock = lock ? fast : Math.max(0, car.lock - step * 1.65)
  const deadband = 0.045 + 0.094 * car.slide * Math.max(0, Math.sign(beta) * car.steering)
  const assist = fast * (beta - clamp(beta, -deadband, deadband))
  car.wheelAngle = clamp(car.steering * limit - assist, -0.61, 0.61)
  const slide = fast * Math.max(car.lock, smooth(Math.abs(beta), 0.095, 0.22))
  car.slide = approach(car.slide, slide, slide > car.slide ? 6 : 1.8)
  const unload = fast * Math.max(car.lift * 0.85, car.braking ? 0.22 : 0)
  const frontGrip = grip * (0.5 + 0.08 * unload)
  // Weight transfer on lift and wheelspin under power both reduce rear bite.
  const rearLoad = 0.54 - unload * 0.46 - car.slide * (0.04 + 0.105 * car.gas)
  const rearGrip = grip * lerp(Math.max(0.07, rearLoad), 0.07, car.lock)
  const frontSlip = car.wheelAngle - Math.atan2(v + half * car.yawRate, Math.max(3, u))
  const rearSlip = -Math.atan2(v - half * car.yawRate, Math.max(3, u))
  const front = frontGrip * Math.tanh(10 * frontSlip)
  const rear = rearGrip * Math.tanh(11 * rearSlip)
  const lateral = front * Math.cos(car.wheelAngle) + rear
  const engine = car.gas * Math.min(7.6, 148 / Math.max(1, speed)) - (backing ? 4 : 0)
  const drag = 0.34 + 0.0026 * speed ** 2 + loose * (1 + speed * 0.22)
  const brake = lock ? 5.8 : car.braking ? grip * 0.92 : 0
  const acceleration = engine + slope - fast * front * Math.sin(car.wheelAngle)
  let forward = u + acceleration * step
  const resistance = drag + brake + (!gas && !backing ? 1.25 : 0)
  forward -= clamp(forward, -resistance * step, resistance * step)
  forward = Math.max(-8, forward)

  // Blend into rolling geometry at parking speeds, where slip angles are
  // ill-conditioned. Damping keeps saturated tires controllable on a keyboard.
  const rolling = clamp((forward * Math.tan(car.wheelAngle)) / wheelbase, -1.05, 1.05)
  const axleTorque = 1.02 * (front * Math.cos(car.wheelAngle) - rear)
  const spin = car.yawRate - lateral / Math.max(5, u)
  const recovery = 16 * (beta - clamp(beta, -0.42, 0.42)) + car.slide * (3.7 * spin + 1.15 * beta)
  const yawAccel = axleTorque - 0.85 * car.yawRate - recovery
  car.yawRate = lerp(rolling, car.yawRate + yawAccel * step, fast)
  const turn = step * car.yawRate
  const sideways = v + lateral * step
  car.forward = lerp(forward, forward * Math.cos(turn) + sideways * Math.sin(turn), fast)
  car.sideways = lerp(rolling * half, sideways * Math.cos(turn) - forward * Math.sin(turn), fast)
  car.yaw += turn
  car.x += ((sin * car.forward + cos * car.sideways) * step) / meters
  car.z += ((sin * car.sideways - cos * car.forward) * step) / meters
  contact(car)

  car.cameraYaw += (car.yaw - 0.9 * slip(car) * fast - car.cameraYaw) * step * 9
  car.roll += (lerp(rolling * forward, lateral, fast) * 0.005 - car.roll) * step * 8
  car.pitch += (clamp((car.forward - u) / step, -10, 7) * 0.004 - car.pitch) * step * 9
  car.frontSpin -= (car.forward * step) / radius
  if (!lock) car.rearSpin -= (car.forward * (1 + 0.18 * car.slide * car.gas) * step) / radius
}
