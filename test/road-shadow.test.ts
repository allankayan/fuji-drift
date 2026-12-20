import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { chaseCamera, chasePose } from '../src/chase.ts'
import { aimSun, drivingSpan, shadowCovers } from '../src/light.ts'
import { frame, length } from '../src/map.ts'
import { bakeRoadShadow, roadLighting } from '../src/roadShadow.ts'

function project(sun: T.DirectionalLight) {
  sun.updateMatrixWorld()
  sun.target.updateMatrixWorld()
  sun.shadow.updateMatrices(sun)
  return sun.shadow.matrix
}

test('reusing the local sun map still covers the full shadow fade around the chase camera', () => {
  const camera = new T.PerspectiveCamera(47.5, 16 / 9, .24, 11000)
  const sun = new T.DirectionalLight()
  sun.shadow.mapSize.set(3072, 3072)
  let redraws = 0
  for (let s = 0; s < length; s += .5) {
    chaseCamera(camera, chasePose(s), 0, 0, .84)
    if (!shadowCovers(sun.target.position, camera.position, drivingSpan)) {
      aimSun(sun, camera.position, drivingSpan)
      project(sun)
      redraws++
    }
    const p = camera.position.clone().applyMatrix4(sun.shadow.matrix)
    const clearance = Math.min(p.x, p.y, 1 - p.x, 1 - p.y) * 2 * drivingSpan
    assert.ok(clearance > 57, 'the entire near shadow must fit at station ' + s)
  }
  assert.ok(redraws < 130, 'the old radial threshold needed 147 redraws')
})

test('the bake covers both road edges and filters across strip boundaries, including the lap join', () => {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight()
  sun.shadow.mapSize.set(3072, 3072)
  scene.add(sun, sun.target)
  const shader = { ...T.ShaderLib.lambert, uniforms: {} } as T.WebGLProgramParametersWithUniforms
  roadLighting(shader)
  const texture = shader.uniforms.roadShade.value
  const layers = texture.image.depth
  const station = length / layers
  const maps: T.Matrix4[] = []
  const renderer = {
    shadowMap: { needsUpdate: false },
    setRenderTarget(target: T.WebGLArrayRenderTarget | null, i: number) {
      if (!target) return
      assert.equal(i, maps.length)
      assert.equal(target.texture, texture)
      assert.equal(texture.mipmapsAutoUpdate, i === layers - 1)
    },
    render(scene: T.Scene, camera: T.Camera) {
      assert.ok(this.shadowMap.needsUpdate)
      this.shadowMap.needsUpdate = false
      const strip = scene.children.find(obj => obj instanceof T.InstancedMesh) as T.InstancedMesh
      assert.ok(camera.layers.test(strip.layers) && !camera.layers.isEnabled(0))
      assert.ok(sun.shadow.camera.layers.isEnabled(0))
      assert.equal(strip.count, maps.length === 0 || maps.length === layers - 1 ? 2 : 1)
      maps.push(project(sun).clone())
    }
  }
  bakeRoadShadow(renderer as unknown as T.WebGLRenderer, scene, sun, new T.BufferGeometry())
  assert.equal(maps.length, layers)
  assert.equal(scene.children.length, 2)
  assert.equal(sun.layers.mask, 1)
  assert.equal(sun.shadow.camera.layers.mask, 1)
  for (let i = 0; i < layers; i++) {
    for (const edge of [-7.2, 7.2]) {
      const point = frame(i * station).offset(edge)
      const a = point.clone().applyMatrix4(maps[i])
      const b = point.clone().applyMatrix4(maps[(i + layers - 1) % layers])
      for (const axis of ['x', 'y'] as const) {
        assert.ok(Math.min(a[axis], b[axis]) > .01 && Math.max(a[axis], b[axis]) < .99)
        const shift = (a[axis] - b[axis]) * sun.shadow.mapSize.x
        assert.ok(Math.abs(shift - Math.round(shift)) < 1e-6)
      }
    }
  }
})
