import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoxGeometry, DoubleSide, Group, Mesh, MeshPhongMaterial, MeshStandardMaterial, Texture } from 'three'
import { finishCar } from '../src/skyline.ts'

const bytes = readFileSync(new URL('../assets/r34/r34.glb', import.meta.url))
const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))

test('the game export keeps the wheel rig, track widths and wheelbase', () => {
  const names = gltf.nodes.map((node: { name: string }) => node.name)
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    const upright = gltf.nodes[names.indexOf('Upright.' + corner)]
    assert.ok(upright.children.includes(names.indexOf('Wheel.' + corner)))
    const [x,y,z] = upright.translation
    const front = corner.startsWith('F')
    assert.ok(Math.abs(Math.abs(x) - (front ? .74 : .745)) < 1e-6)
    assert.ok(Math.abs(y - .3266) < 1e-6)
    assert.ok(Math.abs(z - (front ? -1.3325 : 1.3325)) < 1e-6)
  }
  assert.ok(names.includes('Chassis'))
})

test('the GLB has transparent glazing and embeds only the optics and tire maps', () => {
  const glass = gltf.materials.find((mat: { name: string }) => mat.name === 'Smoked glass')
  assert.equal(glass.alphaMode, 'BLEND')
  assert.ok(glass.pbrMetallicRoughness.baseColorFactor[3] < 1)
  assert.equal(glass.pbrMetallicRoughness.baseColorTexture, undefined)
  assert.deepEqual(gltf.images.map(({ name }: { name: string }) => name).sort(), ['optics', 'rubber'])
  for (const image of gltf.images) {
    assert.equal(image.mimeType, 'image/webp')
    assert.ok(gltf.bufferViews[image.bufferView].byteLength > 0)
  }
})

function model() {
  const car = new Group()
  const parts = new Map<string, Mesh>()
  for (const { name } of gltf.materials) {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name, map: new Texture() }))
    parts.set(name, mesh)
    car.add(mesh)
  }
  const brake = finishCar(car, new Texture(), new Texture())
  return { parts, brake }
}

test('the game draws both sides of the tinted glass without a window image', () => {
  const glass = model().parts.get('Smoked glass')!.material
  assert.ok(glass instanceof MeshPhongMaterial)
  assert.equal(glass.map, null)
  assert.equal(glass.side, DoubleSide)
  assert.ok(glass.transparent && !glass.depthWrite && glass.opacity > 0 && glass.opacity < 1)
})

test('braking brightens the rings and upper stop without lighting the emblems', () => {
  const { parts, brake } = model()
  function colors() {
    return ['Brake optics', 'High stop', 'Stop • lens', 'Ruby optics'].map((name) => {
      const mat = parts.get(name)!.material
      assert.ok('color' in mat)
      return mat.color.clone()
    })
  }
  brake(false)
  const idle = colors()
  brake(true)
  const lit = colors()
  assert.ok(lit[0].r > idle[0].r && lit[1].r > idle[1].r)
  assert.deepEqual(lit.slice(2), idle.slice(2))
  brake(false)
  assert.deepEqual(colors(), idle)
})
