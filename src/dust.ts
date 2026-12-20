import { fines } from './materials.ts'
import * as T from 'three'
import { type Car, slip } from './driving.ts'
import { meters, moisture, smooth, surface } from './map.ts'

// Leave puffs in world space at the rear contact patches. Fade before the
// camera overtakes them so the driver can still see through a long slide.
export function gravelDust(scene: T.Scene) {
  const puffs = Array.from({ length: 20 }, () => {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: fines, color: 0xb6aca2, depthWrite: false }))
    scene.add(sprite)
    sprite.visible = false
    return { sprite, age: 1, strength: 0, drift: 0 }
  })
  // Keep the chips low and local to the rear tires. They settle back
  // onto the grade instead of following the car through the turn.
  const chips = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.5),
    new T.MeshLambertMaterial({ flatShading: true }),
    96
  )
  chips.frustumCulled = false
  chips.receiveShadow = true
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(chips)
  const shades = [0x4e3e32, 0x684732, 0x382e23, 0x453526].map(c => new T.Color(c))
  const stones = Array.from({ length: chips.count }, (_, i) => ({
    start: new T.Vector3(),
    velocity: new T.Vector3(),
    shade: shades[i % shades.length],
    age: 1,
    lift: 0,
    size: 0
  }))
  const chip = new T.Object3D()
  let nextStone = 0
  let index = 0,
    emitted = 0
  return function update(dt: number, model: T.Object3D, car?: Car) {
    chips.count = 0
    for (const stone of stones) {
      stone.age = car ? stone.age + dt : 1
      const t = stone.age
      const height = t * (stone.lift - 4.905 * t)
      if (height <= 0) continue
      chip.position.copy(stone.start).addScaledVector(stone.velocity, t)
      chip.position.y += height / meters
      chip.rotation.set(t * 19, stone.size * 90, t * 26)
      const r = stone.size * Math.min(1, height * 24)
      chip.scale.set(r, r * 0.62, r * 1.25)
      chip.updateMatrix()
      chips.setColorAt(chips.count, stone.shade)
      chips.setMatrixAt(chips.count++, chip.matrix)
    }
    chips.visible = chips.count > 0
    if (chips.visible) {
      chips.instanceColor!.needsUpdate = true
      chips.instanceMatrix.needsUpdate = true
    }
    for (const puff of puffs) {
      const { sprite } = puff
      if (!sprite.visible) continue
      puff.age += dt
      const t = puff.age / 0.37
      sprite.visible = !!car && t < 1
      sprite.position.y += dt * 0.85
      sprite.position.x += dt * puff.drift
      sprite.scale.setScalar((0.78 + 3.65 * t) * (0.65 + puff.strength))
      sprite.material.opacity = puff.strength * (1 - t) ** 2 * 0.62
    }
    if (!car || car.forward < 3 || surface(car.s) !== 'Gravel') return
    const strength = smooth(car.forward, 3, 12) * (0.32 + 0.52 * smooth(Math.abs(slip(car)), 0.04, 0.35))
    emitted += dt * Math.min(44, car.forward * 2.5)
    while (emitted >= 1) {
      emitted--
      const puff = puffs[index++ % puffs.length]
      puff.age = 0
      puff.drift = Math.random() * 2 - 1
      const mud = moisture(car.x, car.z)
      puff.strength = strength * (0.32 - 0.27 * mud)
      const { sprite } = puff
      sprite.position
        .set(index % 2 ? -0.75 : 0.75, 0.17, 1.55 + Math.random() * 0.55)
        .multiplyScalar(1 / meters)
        .applyQuaternion(model.quaternion)
        .add(model.position)
      sprite.visible = true
      sprite.material.rotation = Math.random() * Math.PI * 2
      sprite.scale.setScalar(0.73)
      sprite.material.opacity = puff.strength * 0.6
      for (let j = 0; j < 1 + strength * 3 + mud * 4; j++) {
        const stone = stones[nextStone++ % stones.length]
        stone.start.copy(sprite.position)
        stone.start.y -= 0.15 / meters
        stone.velocity
          .set((Math.random() - 0.5) * 4, 0, 0.8 + Math.random() * 3)
          .multiplyScalar(1 / meters)
          .applyQuaternion(model.quaternion)
        stone.lift = 0.52 + Math.random() * (1.12 + strength + mud * 0.55)
        stone.size = 0.007 + Math.random() ** 2 * (0.024 + 0.029 * mud)
        stone.age = 0
      }
    }
  }
}
