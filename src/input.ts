import type { Input } from './driving.ts'
import { clamp } from './map.ts'

export const driveKeys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyZ',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight'
])

export function drivingInput(keys: ReadonlySet<string>, pad?: Gamepad): Input {
  const right = keys.has('KeyD') || keys.has('ArrowRight')
  const left = keys.has('KeyA') || keys.has('ArrowLeft')
  const gas = keys.has('KeyW') || keys.has('ArrowUp')
  const partial = keys.has('KeyZ')
  const stick = pad?.axes[0] ?? 0
  const steer = Math.sign(stick) * clamp((Math.abs(stick) - 0.1) / 0.9, 0, 1)
  const trigger = pad?.buttons[7]?.value ?? 0
  const brake = pad?.buttons[6]?.value ?? 0
  return {
    steer: left || right ? Number(right) - Number(left) : steer,
    throttle: gas ? (partial ? 0.7 : 1) : trigger > 0.03 ? trigger : 0,
    brake: keys.has('KeyS') || keys.has('ArrowDown') || (brake > 0.03 && brake),
    handbrake: keys.has('Space') || !!pad?.buttons[0]?.pressed,
    nitro: keys.has('ShiftLeft') || keys.has('ShiftRight') || !!pad?.buttons[5]?.pressed
  }
}
