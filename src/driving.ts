import { bridges, clamp, frame, lerp, meters, nearby, rails, smooth, surface, wrap } from './map.ts'

export const step = 1 / 120
export const wheelbase = 2.665
const half = wheelbase / 2
const radius = 0.3266
const gravity = 9.81
const friction = { Asphalt: 1.87, Concrete: 1.73, Gravel: 1.55 }

export type Input = {
  steer: number // -1 left, +1 right
  throttle: number | boolean // pedal travel from 0 to 1, or a digital key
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
    cameraSpeed: 0,
    cameraYawRate: 0,
    cameraGrade: dir.y,
    cameraSurge: 0,
    cameraLean: 0,
    grade: dir.y,
    heave: 0,
    heaveRate: 0,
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
    lock: 0,
    skid: 0,
    targetSlip: 0,
    handbrakeSlide: false,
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
  if (road.d < 3) return false
  const { p, right } = frame(car.s)
  const side = Math.sign((car.x - p.x) * right.x + (car.z - p.z) * right.z)
  const nx = side * right.x,
    nz = side * right.z
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const along = nx * sin - nz * cos,
    across = nx * cos + nz * sin
  const bridge = bridges.some((b) => Math.abs(car.s - b.s) < b.half + 2.5)
  const rail = rails.find((r) => r.side === side && car.s >= r.start - 2 && car.s <= r.start + r.run + 2)
  const edge = bridge ? 5.85 : rail ? rail.offset - 0.2 : 8
  const extent = (0.9 * Math.abs(across) + 2.3 * Math.abs(along)) / meters
  const penetration = (car.x - p.x) * nx + (car.z - p.z) * nz + extent - edge
  if (penetration <= 0) return false
  car.x -= penetration * nx
  car.z -= penetration * nz
  const impact = along * car.forward + across * car.sideways
  if (impact <= 0) return true
  car.forward -= 1.12 * impact * along
  car.sideways -= 1.12 * impact * across
  // A glancing scrape stays recoverable. Riding a barrier into a corner
  // should cost more momentum than braking for it.
  const scrub = Math.max(0.48, 1 - impact * 0.085)
  car.forward *= scrub
  car.sideways *= scrub
  car.yawRate -= clamp(impact * across * Math.sign(car.forward) * 0.14, -1.6, 1.6)
  return true
}

// Each axle shares a traction budget between driving and cornering.
// Beyond peak slip a sliding tire sheds lateral force progressively.
function tire(slipAngle: number, load: number, driveForce: number, falloff: number) {
  const capacity = Math.sqrt(Math.max(0, load * load - driveForce * driveForce))
  const sliding = smooth(Math.abs(slipAngle), 0.12, 0.55)
  return capacity * Math.tanh(12 * slipAngle) * (1 - falloff * sliding)
}

// One fixed step on a uniform patch. No path, station or corner geometry
// enters the steering, torque split or tire model. Forces are in m/s².
function integrate(car: Car, input: Input, grip: number, slope: number, drag: number, gravel: boolean) {
  const u = car.forward,
    v = car.sideways
  const speed = Math.abs(u)
  const fast = smooth(u, 3, 8)
  const lock = input.handbrake
  const pedal = clamp(Number(input.throttle), 0, 1)
  const reverse = input.brake && !pedal && !lock
  car.brakeTime = reverse && u <= 0.1 ? car.brakeTime + step : 0
  const backing = car.brakeTime > 0.32 || (reverse && u < -0.1)
  car.braking = lock || (input.brake && !backing) || (pedal > 0 && u < -0.1)
  const gas = input.brake || lock || u < -0.1 ? 0 : pedal
  car.lift = Math.max(0, car.lift - step * 2.8, car.gas - gas)
  car.gas = approach(car.gas, gas, gas > car.gas ? 7 : 6)
  car.lock = approach(car.lock, Number(lock), lock ? 14 : 6)

  // Give short taps a smaller steering angle at speed on dirt. Keep the
  // quick return through center and the full response for handbrake flicks.
  car.handbrakeSlide = lock || (car.handbrakeSlide && car.skid > 0.15)
  const turnIn = gravel && !car.handbrakeSlide ? lerp(6.2, 2.3, smooth(u, 6, 14)) : 6.2
  const rate = input.steer === 0 ? 15 : input.steer * car.steering < 0 ? 10 : turnIn
  car.steering = approach(car.steering, input.steer, rate)

  // On gravel let both axles slide together while retaining some lateral
  // bite into the turn. A handbrake slide uses the full tire slip model
  // until the rear hooks up again, including during a linked transition.
  const recovery = car.handbrakeSlide ? 1 - smooth(car.skid, 0.15, 0.55) : 1
  const drift = gravel && !lock ? recovery * smooth(u, 11, 17) : 0
  const beta = slip(car)
  const limit = 0.095 + 0.44 / (1 + (speed / 9) ** 2)
  const slipOffset = (beta - 0.05 * car.steering) * drift
  const opposite = Math.max(0, -Math.sign(car.steering) * beta * (1 - drift))
  car.wheelAngle = car.steering * Math.min(0.68, limit + 0.88 * opposite)

  const frontSlip = car.wheelAngle - Math.atan2(v + half * car.yawRate, Math.max(3, u)) - slipOffset
  const rearSlip = -Math.atan2(v - half * car.yawRate, Math.max(3, u)) - slipOffset
  const slide = fast * smooth(Math.abs(rearSlip), 0.08, 0.28)
  // Peak grip returns gradually after a slide. A quick reversal passes
  // through zero slip before the tires have settled into rolling again.
  car.skid = Math.max(slide, car.lock, car.skid - step * 1.4)
  const bite = 1 - smooth(car.skid, 0, 0.6)
  const traction = grip * (1 + 0.28 * bite)

  // Keep the rear planted under ordinary braking and throttle corrections.
  // Pulling the handbrake still unloads the axle for deliberate rotation.
  const liftTransfer = car.lift * (lock ? 0.16 : 0.065) * (1 - 0.94 * slide)
  const brakeTransfer = lock ? 0.09 : car.braking ? 0.02 : 0
  const transfer = 0.05 * car.gas - fast * Math.max(liftTransfer, brakeTransfer)
  const frontLoad = traction * (0.515 - transfer)
  const rearLoad = traction * (0.54 + transfer) * (1 - 0.85 * car.lock)

  // Share more torque with the front while gripping. Rear bias builds
  // from 62% to 72% as the car slides, so throttle can sustain a drift.
  const power = car.gas * Math.min(10.3, (216 + 42 * smooth(speed, 26, 40)) / Math.max(1, speed))
  const rearDrive = Math.min(power * (0.72 - 0.1 * bite), rearLoad)
  const frontDrive = Math.min(power - rearDrive, frontLoad)
  const front = tire(frontSlip, frontLoad, frontDrive, 0.24)
  const rear = tire(rearSlip, rearLoad, rearDrive, 0.12)
  const sin = Math.sin(car.wheelAngle),
    cos = Math.cos(car.wheelAngle)
  const frontSide = front * cos + frontDrive * sin
  const lateral = frontSide + rear
  const engine = rearDrive + frontDrive * cos - (backing ? 4 : 0)
  const brake = lock ? 5 : car.braking ? grip * 0.87 : 0
  let forward = u + (engine + slope - fast * front * sin) * step
  // Loaded tires scrub speed in a hard turn. Easing off also gives
  // the driver a middle ground between acceleration and the foot brake.
  const scrub = bite * smooth(speed, 11, 28) * 7 * smooth(Math.abs(lateral) / grip, 0.6, 1.1)
  const engineBrake = backing ? 0 : (1 - smooth(gas, 0, 0.3)) * (1.25 + 2 * bite * fast)
  const resistance = drag + brake + scrub + engineBrake
  forward -= clamp(forward, -resistance * step, resistance * step)
  forward = Math.max(-8, forward)

  // Use rolling geometry at parking speeds. At speed the difference
  // between the axle forces rotates the car around its center of mass.
  const rolling = clamp((forward * Math.tan(car.wheelAngle)) / wheelbase, -1.05, 1.05)
  const yawAccel = 0.93 * (frontSide - rear) - 1.65 * car.yawRate
  // A damped yaw torque lets a sustained steering input initiate a power
  // slide. Throttle opens it up to about 22 degrees. Ease off or unwind
  // to settle the rear. Only the player's inputs set the desired angle.
  const turnInLoad = Math.sign(car.steering) * smooth(Math.abs(car.steering), 0.08, 0.4)
  const angle = input.brake ? 0 : turnInLoad * (0.18 + 0.2 * car.gas)
  car.targetSlip += (angle * drift - car.targetSlip) * step * 7
  const slipRate = car.yawRate - lateral / Math.max(5, u)
  const rotation = 44 * (car.targetSlip - beta) - 8 * slipRate
  car.yawRate = lerp(rolling, car.yawRate + (yawAccel + drift * rotation) * step, fast)
  const turn = step * car.yawRate
  const sideways = v + lateral * step
  car.forward = lerp(forward, forward * Math.cos(turn) + sideways * Math.sin(turn), fast)
  car.sideways = lerp(rolling * half, sideways * Math.cos(turn) - forward * Math.sin(turn), fast)
  car.yaw += turn
  car.x += ((Math.sin(car.yaw) * car.forward + Math.cos(car.yaw) * car.sideways) * step) / meters
  car.z += ((Math.sin(car.yaw) * car.sideways - Math.cos(car.yaw) * car.forward) * step) / meters

  car.frontSpin -= (car.forward * step) / radius
  if (!lock) car.rearSpin -= (car.forward * (1 + 0.3 * slide * car.gas) * step) / radius
  const cornering = lerp(rolling * forward, lateral, fast)
  car.roll += (clamp(cornering * 0.0035, -0.06, 0.06) - car.roll) * step * 9
}

// Return whether a physical boundary constrained the car this tick.
export function drive(car: Car, input: Input) {
  const { dir } = frame(car.s)
  const u = car.forward,
    v = car.sideways
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const slope = -gravity * dir.y * (dir.x * sin - dir.z * cos)
  // The outside tires reach the verge before the center crosses the edge.
  // Let that pair slow the car while the inside tires can still steer it.
  const distance = nearby(car.x, car.z).d
  const verge = smooth(distance, 6 - 0.75 / meters, 6.5)
  const loose = smooth(distance, 6, 7)
  const material = surface(car.s)
  const grip = gravity * lerp(friction[material], 0.92, loose)
  const drag = 0.34 + 0.0024 * u * u + verge * (1 + Math.abs(u) * 0.5)
  integrate(car, input, grip, slope, drag, material === 'Gravel')
  const hit = contact(car)

  const velocity = Math.hypot(car.forward, car.sideways)
  const surge = (velocity - Math.hypot(u, v)) / step
  car.pitch += (clamp(surge * Math.sign(u), -12, 10) * 0.004 - car.pitch) * step * 8

  // Drive a damped suspension spring with vertical acceleration over
  // crests and dips. Keep the wheels on the deck and move the sprung mass.
  const alongRoad = (dir.x * sin - dir.z * cos) * u + (dir.x * cos + dir.z * sin) * v
  const bump = clamp(((dir.y - car.grade) * alongRoad) / step, -12, 12)
  car.grade = dir.y
  car.heaveRate -= (bump + 170 * car.heave + 17 * car.heaveRate) * step
  car.heave += car.heaveRate * step

  // A damped boom follows travel with a little body yaw. Keep its angular
  // velocity continuous through countersteer and sudden grip changes.
  const targetYaw = car.yaw - 0.96 * slip(car) * smooth(car.forward, 3, 9)
  car.cameraYawRate += (56 * (targetYaw - car.cameraYaw) - 15 * car.cameraYawRate) * step
  car.cameraYaw += car.cameraYawRate * step
  car.cameraSpeed += (velocity - car.cameraSpeed) * step * 4
  car.cameraSurge += (car.pitch * 25 - car.cameraSurge) * step * 4
  car.cameraLean += (clamp(car.cameraYawRate, -1, 1) - car.cameraLean) * step * 5
  const incline = dir.y * (dir.x * Math.sin(car.cameraYaw) - dir.z * Math.cos(car.cameraYaw))
  car.cameraGrade += (incline - car.cameraGrade) * step * 5
  return hit
}
