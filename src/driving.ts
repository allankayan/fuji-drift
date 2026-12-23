import { bridgeClearance, bridges, clamp, frame, lerp, meters, moisture, nearby, rails, retainingWalls, smooth, surface, wrap } from './map.ts'
import { idle, powertrain } from './powertrain.ts'
import { radius, runningGear, suspend, wheelbase } from './ride.ts'

export const step = 1 / 120
export const nitroDuration = 2
export const nitroCooldown = 5
export { wheelbase }
const half = wheelbase / 2
const gravity = 9.81
const friction = { Asphalt: 1.87, Concrete: 1.73, Gravel: 1.55 }

export type Input = {
  steer: number // -1 left, +1 right
  throttle: number | boolean // pedal travel from 0 to 1, or a digital key
  brake: number | boolean
  handbrake: boolean
  nitro?: boolean
}

// World position and station use map units. Angles turn clockwise from north.
// Forward and sideways velocities are in m/s in the rotating chassis frame.
export type Direction = 'clockwise' | 'counterclockwise'
export function spawn(s: number, direction: Direction = 'clockwise', position?: { x: number; z: number }) {
  const { p, dir } = frame(s)
  const { x, z } = position ?? p
  const sign = direction === 'clockwise' ? 1 : -1
  const yaw = Math.atan2(sign * dir.x, -sign * dir.z)
  return {
    direction,
    wrongWayTicks: 0,
    recovered: false,
    x,
    z,
    s: wrap(s),
    yaw,
    cameraYaw: yaw,
    cameraSpeed: 0,
    cameraYawRate: 0,
    cameraGrade: sign * dir.y,
    cameraSurge: 0,
    cameraLean: 0,
    grade: dir.y,
    ...runningGear(s, x, z, yaw),
    forward: 0,
    sideways: 0,
    yawRate: 0,
    steering: 0,
    wheelAngle: 0,
    mudLeft: 0,
    mudRight: 0,
    gear: 1,
    rpm: idle,
    shiftTime: 0,
    boost: 0,
    afterfireAge: 0,
    afterfireStrength: 0,
    nitroTicks: 0,
    cooldownTicks: 0,
    nitroHeld: false,
    impact: 0,
    gas: 0,
    transfer: 0,
    lift: 0,
    lock: 0,
    skid: 0,
    brakeTime: 0,
    braking: false
  }
}
export type Car = ReturnType<typeof spawn>

export function slip(car: Car) {
  return Math.atan2(-car.sideways, car.forward)
}

// Axle velocities differ by the rotation about the centre of mass.
// The front tires also turn with the steering rack.
export function axleSlip(car: Car, front: boolean) {
  const sideways = car.sideways + (front ? half : -half) * car.yawRate
  // Steering reverses its lateral force when rolling backwards. Blend
  // through zero as a spinning car passes broadside.
  const steering = front ? car.wheelAngle * clamp(car.forward / 3, -1, 1) : 0
  return steering - Math.atan2(sideways, Math.max(3, Math.abs(car.forward)))
}

function approach(value: number, target: number, rate: number) {
  return value + clamp(target - value, -rate * step, rate * step)
}

// Distance from the centreline in map units, including room for open-verge slides.
function boundary(s: number, side: number) {
  if (bridges.some(b => Math.abs(s - b.s) < b.half + 2.5)) return bridgeClearance
  const alongside = (r: { side: number; start: number; run: number }) =>
    r.side === side && s >= r.start - 2 && s <= r.start + r.run + 2
  const rail = rails.find(alongside)
  if (rail) return rail.offset - 0.2
  if (retainingWalls.some(alongside)) return 8
  return 9
}

// Resolve the component into the rail, retaining tangential speed on glancing hits.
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
  const edge = boundary(car.s, side)
  const extent = (0.9 * Math.abs(across) + 2.3 * Math.abs(along)) / meters
  const penetration = (car.x - p.x) * nx + (car.z - p.z) * nz + extent - edge
  if (penetration <= 0) return false
  car.x -= penetration * nx
  car.z -= penetration * nz
  const impact = along * car.forward + across * car.sideways
  if (impact <= 0) return true
  car.impact = Math.max(car.impact,impact)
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

// The longitudinal force at each contact patch uses part of its friction
// circle. Lateral force builds with slip, then tails off past the peak.
function tire(angle: number, load: number, longitudinal: number, stiffness: number, falloff: number) {
  const capacity = Math.sqrt(Math.max(0, load * load - longitudinal * longitudinal))
  return capacity * Math.tanh(stiffness * angle) * (1 - falloff * smooth(Math.abs(angle), 0.14, 0.55))
}

// A fresh press starts a burst. Count simulation ticks so a held key
// cannot fire again when the cooldown expires.
function nitro(car: Car, input: Input) {
  const pressed = input.nitro && !car.nitroHeld
  car.nitroHeld = !!input.nitro
  const enabled = input.nitro && !input.brake && car.forward >= 0
  if (car.nitroTicks && (!enabled || car.nitroTicks * step >= nitroDuration)) {
    car.nitroTicks = 0
    car.cooldownTicks = nitroCooldown / step
  }
  if (car.cooldownTicks > 0) {
    car.cooldownTicks--
    return 0
  }
  if (!enabled || (!pressed && !car.nitroTicks)) return 0
  car.nitroTicks++
  return 14 * (1 - smooth(car.forward, 30, 52))
}

// Single-track model. Forces are divided by vehicle mass (m/s²).
function integrate(car: Car, input: Input, grip: number, slope: number, drag: number, gravel: boolean) {
  const u = car.forward,
    v = car.sideways
  const speed = Math.abs(u)
  // Crossing 90 degrees of slip leaves all the momentum in the lateral axis.
  const fast = smooth(Math.hypot(u, v), 3, 8)
  const lock = input.handbrake
  const pedal = clamp(Number(input.throttle), 0, 1)
  const pressure = clamp(Number(input.brake), 0, 1)
  const reverse = pressure > 0 && !pedal && !lock
  car.brakeTime = reverse && u <= 0.1 ? car.brakeTime + step : 0
  const backing = car.brakeTime > 0.32 || (reverse && u < -0.1)
  const stopping = u < -0.1 && pedal > 0
  const footBrake = backing || lock ? 0 : stopping ? pedal : pressure
  car.braking = lock || footBrake > 0
  const gas = car.braking || backing ? 0 : pedal
  car.lift = car.braking ? 0 : Math.max(0, car.lift - step * 2.3, car.gas - gas)
  car.gas = approach(car.gas, gas, gas > car.gas ? 7 : 6)
  car.lock = approach(car.lock, Number(lock), lock ? 14 : 6)

  // Shorter rack travel at speed, with extra range for opposite lock.
  const turnIn = gravel ? lerp(6.2, 4.2, smooth(speed, 6, 16)) : 6.2
  const steerRate = lock ? 6.2 : lerp(turnIn, 6.2, car.skid)
  const rate = input.steer === 0 ? 12 : input.steer * car.steering < 0 ? 10 : steerRate
  car.steering = approach(car.steering, input.steer, rate)
  const limit = 0.095 + 0.44 / (1 + (speed / 9) ** 2)
  const opposite = Math.max(0, -Math.sign(car.steering) * slip(car))
  car.wheelAngle = car.steering * Math.min(0.68, limit + 0.88 * smooth(u, 6, 11) * opposite)

  const frontSlip = axleSlip(car, true)
  const rearSlip = axleSlip(car, false)
  // Keep the tires loose briefly through a reversal, even as slip crosses zero.
  const slide = fast * smooth(Math.abs(rearSlip), 0.115, 0.25)
  car.skid = Math.max(slide, fast * car.lock, car.skid - step * 1.4)

  // Front scrub limits acceleration on turn-in. Once the rear steps
  // out, let the driver meter power through the slide.
  const bite = 1 - car.skid
  const torque = powertrain(car,step,backing,slide)
  // With the wheels spinning, a change in torque mostly changes the
  // speed of the wheels. Only the remaining bite reaches the road.
  const power = lerp(torque,1,.7*car.skid)*Math.min(10.3, (216 + 42 * smooth(speed, 26, 40)) / Math.max(1, speed))
  const scrub = fast * smooth(Math.abs(frontSlip), 0.09, 0.22)
  const thrust = car.braking ? 0 : car.gas * power * (1 - 0.8 * bite * scrub)
  const brake = footBrake * 0.94 * grip
  const coast = backing || lock ? 0 : (1 - footBrake) * (1 - smooth(car.gas, 0, 0.3))
  const engineBrake = coast * (1.25 + 2 * fast * bite)

  // A sudden lift mid-corner briefly unloads the rear. Filter the
  // front/rear load split so the suspension takes time to settle.
  const unload = car.lift * fast * smooth(Math.abs(rearSlip), 0.02, 0.085)
  const demand = thrust - brake - (engineBrake + 18 * unload) * bite - 18 * car.lock
  car.transfer += (clamp(demand * 0.006, -0.08, 0.05) - car.transfer) * step * 18
  const traction = grip * (1.24 - 0.24 * car.skid)
  const frontLoad = traction * (0.49 - car.transfer)
  const rearLoad = traction * (0.51 + car.transfer)

  // Rear-biased AWD with front-biased foot braking. The handbrake
  // locks the rear wheels and removes most of their lateral bite.
  const rearDrive = Math.min(thrust * (0.625 + 0.08 * car.skid), rearLoad)
  const frontDrive = Math.min(thrust - rearDrive, frontLoad)
  const frontBrake = Math.min(brake * 0.62, frontLoad)
  const rearBrake = Math.min(brake * 0.38 + 5 * car.lock, rearLoad)
  const frontX = frontDrive - frontBrake
  const rearX = rearDrive - rearBrake
  const stiffness = gravel ? 14 - 3 * car.skid : 16
  const front = tire(frontSlip, frontLoad, frontX, stiffness, 0.24)
  const rear = tire(rearSlip, rearLoad, rearX, stiffness, 0.12) * (1 - 0.85 * car.lock)
  const sin = Math.sin(car.wheelAngle),
    cos = Math.cos(car.wheelAngle)
  const frontSide = front * cos + frontX * sin
  const lateral = frontSide + rear
  // Limit powered reversing without clipping momentum during a spin.
  const reverseDrive = backing ? 4 * pressure * smooth(u, -8, -7.5) : 0
  const engine = rearDrive + frontDrive * cos - reverseDrive
  // Push along the nose even when the tires are sliding at full load.
  let forward = u + (engine + slope - fast * front * sin + nitro(car, input)) * step
  const resistance = drag + frontBrake * cos + rearBrake + engineBrake
  forward -= clamp(forward, -resistance * step, resistance * step)

  // At speed only the moment of the tire forces and yaw damping turn
  // the body. Blend to rolling geometry near rest.
  const rolling = clamp((forward * Math.tan(car.wheelAngle)) / wheelbase, -1.05, 1.05)
  const yawAccel = 0.93 * (frontSide - rear) - 1.65 * car.yawRate
  car.yawRate = lerp(rolling, car.yawRate + yawAccel * step, fast)
  const turn = step * car.yawRate
  const sideways = v + lateral * step
  car.forward = lerp(forward, forward * Math.cos(turn) + sideways * Math.sin(turn), fast)
  car.sideways = lerp(rolling * half, sideways * Math.cos(turn) - forward * Math.sin(turn), fast)
  car.yaw += turn
  car.x += ((Math.sin(car.yaw) * car.forward + Math.cos(car.yaw) * car.sideways) * step) / meters
  car.z += ((Math.sin(car.yaw) * car.sideways - Math.cos(car.yaw) * car.forward) * step) / meters

  car.frontSpin -= (car.forward * step) / radius
  car.frontDiff += .74*turn/radius
  if (!lock) {
    car.rearSpin -= (car.forward * (1 + 0.3 * slide * car.gas) * step) / radius
    car.rearDiff += .745*turn/radius
  }
  return lerp(rolling * forward, lateral, fast)
}

// Return whether a physical boundary constrained the car this tick.
export function drive(car: Car, input: Input) {
  const { dir, p, right } = frame(car.s)
  const u = car.forward,
    v = car.sideways
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const slope = -gravity * dir.y * (dir.x * sin - dir.z * cos)
  // The car's centre stays within 7 map units even against the widest
  // guardrail or wall. Only open runoff reaches the softer outer strip.
  const distance = Math.abs((car.x - p.x) * right.x + (car.z - p.z) * right.z)
  const verge = smooth(distance, 7, 8)
  const material = surface(car.s)
  const damp = material === 'Gravel' ? smooth(moisture(p.x,p.z),.33,.94) : 0
  // Affect peak tire adhesion most. Once the tires slide through the
  // surface film, shearing loose aggregate accounts for most resistance.
  const adhesion = 1 - .88*Math.max(car.skid,car.lock)
  const load = lerp(1,car.verticalLoad,.17*adhesion)
  const grip = gravity * lerp(friction[material]*(1+(.004-.031*damp)*adhesion), 0.92, verge)*load
  // Work spent pushing soft soil aside, plus the speed-dependent cost
  // of clearing water. Ramp in from rest without changing hill starts.
  const plough = damp * (.07 + damp * .0005 * u * u * smooth(Math.abs(u), 14, 24))
  const drag = 0.34 + 0.0024 * u * u + verge * (1 + Math.abs(u) * 0.5) + plough
  const lateral = integrate(car, input, grip, slope, drag, material === 'Gravel')
  car.impact *= Math.exp(-14*step)
  const hit = contact(car)

  const velocity = Math.hypot(car.forward, car.sideways)
  // Keep the deposits in the fixed-step snapshot so seeking through a
  // replay reproduces the same splatter. Slides throw more to one side.
  if (material === 'Gravel' && velocity > 0.1) {
    const spray = moisture(car.x, car.z) * velocity * step * (0.00095 + 0.00138 * smooth(velocity, 5, 23))
    const drift = clamp(car.sideways * 0.17, -1, 1)
    const throwRate = 1 + 1.65 * Math.abs(drift) + 0.6 * car.skid
    car.mudLeft += (1 - car.mudLeft) * spray * (throwRate + drift)
    car.mudRight += (1 - car.mudRight) * spray * (throwRate - drift)
  }
  const surge = (velocity - Math.hypot(u, v)) / step

  const alongRoad = (dir.x * sin - dir.z * cos) * u + (dir.x * cos + dir.z * sin) * v
  // Count sustained travel against the route, even in a forward gear.
  // A backwards-facing car can still be sliding down the course.
  const progress = car.direction === 'clockwise' ? alongRoad : -alongRoad
  car.wrongWayTicks = progress < -0.5 ? car.wrongWayTicks + 1 : 0
  car.recovered = false
  if (car.wrongWayTicks * step >= 3) {
    const { mudLeft, mudRight } = car
    Object.assign(car, spawn(car.s, car.direction, car), { mudLeft, mudRight, recovered: true })
    return hit
  }

  // Drive a damped suspension spring with vertical acceleration over
  // crests and dips. Keep the wheels on the deck and move the sprung mass.
  const bump = clamp(((dir.y - car.grade) * alongRoad) / step, -12, 12)
  car.grade = dir.y
  suspend(car,step,bump,surge*Math.sign(u),lateral)

  // A damped boom follows travel with a little body yaw. Keep its angular
  // velocity continuous through countersteer and sudden grip changes.
  // Follow travel through broadside, then ease back behind the body
  // before the velocity angle wraps from +180 to -180 degrees.
  const follow = smooth(velocity, 3, 9) * smooth(car.forward / Math.max(velocity, 1), -0.9, 0)
  const targetYaw = car.yaw - 0.96 * slip(car) * follow
  car.cameraYawRate += (56 * (targetYaw - car.cameraYaw) - 15 * car.cameraYawRate) * step
  car.cameraYaw += car.cameraYawRate * step
  car.cameraSpeed += (velocity - car.cameraSpeed) * step * 4
  car.cameraSurge += (car.surgePitch * 25 - car.cameraSurge) * step * 4
  car.cameraLean += (clamp(car.cameraYawRate, -1, 1) - car.cameraLean) * step * 5
  const incline = dir.y * (dir.x * Math.sin(car.cameraYaw) - dir.z * Math.cos(car.cameraYaw))
  car.cameraGrade += (incline - car.cameraGrade) * step * 5
  return hit
}
