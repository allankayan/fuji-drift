import * as T from 'three'
import { type Car, slip } from './driving.ts'
import { meters, smooth, surface } from './map.ts'

// Leave puffs in world space at the rear contact patches. Fade before the
// camera overtakes them so the driver can still see through a long slide.
export function gravelDust(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, '#fff')
  fade.addColorStop(0.55, '#ffffffa0')
  fade.addColorStop(1, '#ffffff00')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 64, 64)
  const map = new T.CanvasTexture(canvas)
  const puffs = Array.from({ length: 32 }, () => {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map, color: 0xffdfae, depthWrite: false }))
    scene.add(sprite)
    sprite.visible = false
    return { sprite, age: 1, strength: 0, drift: 0 }
  })
  let index = 0,
    emitted = 0
  return function update(dt: number, model: T.Object3D, car?: Car) {
    for (const puff of puffs) {
      const { sprite } = puff
      if (!sprite.visible) continue
      puff.age += dt
      const t = puff.age / 0.53
      sprite.visible = !!car && t < 1
      sprite.position.y += dt * 1.45
      sprite.position.x += dt * puff.drift
      sprite.scale.setScalar((0.55 + 3.2 * t) * (0.65 + puff.strength))
      sprite.material.opacity = puff.strength * (1 - t) ** 2 * 0.62
    }
    if (!car || car.forward < 3 || surface(car.s) !== 'Gravel') return
    const strength = smooth(car.forward, 3, 12) * (0.12 + 0.75 * smooth(Math.abs(slip(car)), 0.04, 0.35))
    emitted += dt * Math.min(55, car.forward * 3)
    while (emitted >= 1) {
      emitted--
      const puff = puffs[index++ % puffs.length]
      puff.age = 0
      puff.drift = Math.random() * 2 - 1
      puff.strength = strength
      const { sprite } = puff
      sprite.position
        .set(index % 2 ? -0.75 : 0.75, 0.17, 1.55 + Math.random() * 0.55)
        .multiplyScalar(1 / meters)
        .applyQuaternion(model.quaternion)
        .add(model.position)
      sprite.visible = true
      sprite.scale.setScalar(0.55)
      sprite.material.opacity = strength * 0.6
    }
  }
}
