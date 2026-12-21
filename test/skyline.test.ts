import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  BoxGeometry, DoubleSide, Group, Mesh, MeshPhongMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Texture
} from 'three'
import { finishCar } from '../src/skyline.ts'

const bytes = readFileSync(new URL('../assets/r34/r34.glb', import.meta.url))
const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))

function attribute(index: number) {
  const a = gltf.accessors[index]
  const view = gltf.bufferViews[a.bufferView]
  const offset = 28 + bytes.readUInt32LE(12) + (view.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const size = a.componentType === 5121 ? 1 : a.componentType === 5123 ? 2 : 4
  const stride = view.byteStride ?? size * (a.type === 'VEC3' ? 3 : a.type === 'VEC2' ? 2 : 1)
  return (vertex: number, component = 0) => {
    const at = offset + stride * vertex + component * size
    if (a.componentType === 5126) return bytes.readFloatLE(at)
    return bytes.readUIntLE(at, size)
  }
}

test('all exported triangles have finite positions and nonzero area', () => {
  for (const mesh of gltf.meshes) for (const part of mesh.primitives) {
    const at = attribute(part.indices)
    const p = attribute(part.attributes.POSITION)
    const count = gltf.accessors[part.indices].count
    for (let i = 0; i < count; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2)
      const x = p(b) - p(a), y = p(b, 1) - p(a, 1), z = p(b, 2) - p(a, 2)
      const u = p(c) - p(a), v = p(c, 1) - p(a, 1), w = p(c, 2) - p(a, 2)
      const area = Math.hypot(y*w-z*v, z*u-x*w, x*v-y*u)
      if (!Number.isFinite(area) || area === 0) {
        assert.fail(`${mesh.name}, ${gltf.materials[part.material].name}, triangle ${i / 3}`)
      }
    }
  }
})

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

test('body length, width below the mirrors and roof height match the scale sheet', () => {
  const body = gltf.nodes.find((node: { name: string }) => node.name === 'Bodywork')
  let front = 0, back = 0, left = 0, right = 0, roof = 0
  for (const { attributes } of gltf.meshes[body.mesh].primitives) {
    const position = gltf.accessors[attributes.POSITION]
    front = Math.min(front, position.min[2])
    back = Math.max(back, position.max[2])
    roof = Math.max(roof, position.max[1])
    const p = attribute(attributes.POSITION)
    for (let i = 0; i < position.count; i++) {
      if (p(i, 1) >= .9) continue
      left = Math.min(left, p(i))
      right = Math.max(right, p(i))
    }
  }
  assert.ok(Math.abs(back - front - 4.6) < .001)
  assert.ok(Math.abs(right - left - 1.78) < .001)
  assert.ok(Math.abs(roof - 1.36) < .001)
})

test('all four wheels have matching rims, rotors and separate fixed calipers', () => {
  function geometry(name: string) {
    const node = gltf.nodes.find((part: { name: string }) => part.name === name)
    const counts = new Map<string, number>()
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      counts.set(gltf.materials[primitive.material].name, gltf.accessors[primitive.indices].count)
    }
    return counts
  }
  const wheel = geometry('Wheel.FL.Parts')
  const upright = geometry('Upright.FL.Parts')
  for (const name of ['Gunmetal', 'Machined alloy', 'Brake disc', 'Sidewalls', 'Badge chrome', 'Stop • lens']) {
    assert.ok(wheel.has(name))
  }
  assert.ok(upright.has('Brembo • gold') && !wheel.has('Brembo • gold'))
  for (const corner of ['FR', 'RL', 'RR']) {
    assert.deepEqual(geometry(`Wheel.${corner}.Parts`), wheel)
    assert.deepEqual(geometry(`Upright.${corner}.Parts`), upright)
  }
  const rim = (corner: string) => gltf.nodes.find((n: { name: string }) => n.name === `Wheel.${corner}.Parts`).mesh
  assert.equal(rim('FL'), rim('RL'))
  assert.equal(rim('FR'), rim('RR'))
  assert.notEqual(rim('FL'), rim('FR'))
})

test('body paint uses the exported contact shading and has no outline hull', () => {
  assert.ok(!gltf.materials.some((mat: { name: string }) => mat.name === 'Contour'))
  const body = gltf.nodes.find((node: { name: string }) => node.name === 'Bodywork')
  const paint = gltf.meshes[body.mesh].primitives.find(
    (part: { material: number }) => gltf.materials[part.material].name === 'TV2 • Bayside blue'
  )
  const { POSITION, COLOR_0 } = paint.attributes
  assert.equal(gltf.accessors[COLOR_0].count, gltf.accessors[POSITION].count)
  assert.equal(model().parts.get('TV2 • Bayside blue')!.material.vertexColors, true)
  for (const name of ['TV2 • Bayside blue', 'Carbon twill']) {
    const mat = gltf.materials.find((m: { name: string }) => m.name === name)
    const coat = mat.extensions.KHR_materials_clearcoat
    assert.ok(coat.clearcoatFactor > 0 && coat.clearcoatRoughnessFactor < mat.pbrMetallicRoughness.roughnessFactor)
  }
})

test('the mapped panels, lenses and tires have a usable first UV channel', () => {
  for (const mesh of gltf.meshes) for (const { material, attributes } of mesh.primitives) {
    const mat = gltf.materials[material]
    const texture = mat.pbrMetallicRoughness.baseColorTexture
    if (texture) assert.equal(texture.texCoord ?? 0, 0)
    else if (!['TV2 • Bayside blue', 'Carbon twill', 'Rubber • tread'].includes(mat.name)) continue
    const count = gltf.accessors[attributes.POSITION].count
    assert.equal(gltf.accessors[attributes.TEXCOORD_0].count, count)
    const uv = attribute(attributes.TEXCOORD_0)
    for (const axis of [0, 1]) {
      let min = Infinity, max = -Infinity
      for (let i = 0; i < count; i++) {
        min = Math.min(min, uv(i, axis))
        max = Math.max(max, uv(i, axis))
      }
      assert.ok(Number.isFinite(max - min) && max > min, mat.name)
    }
  }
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
  const maps = {
    lacquer: new Texture(), metallic: new Texture(), prisms: new Texture(), twill: new Texture(), tread: new Texture()
  }
  const brake = finishCar(car, new Texture(), new Texture(), maps)
  return { parts, brake, maps }
}

test('the game applies the generated surfaces to the paint, carbon, tread and optics', () => {
  const { parts, maps } = model()
  const paint = parts.get('TV2 • Bayside blue')!.material
  assert.ok(paint instanceof MeshPhysicalMaterial)
  assert.equal(paint.clearcoatNormalMap, maps.lacquer)
  assert.equal(paint.roughnessMap, maps.metallic)
  assert.equal(paint.metalnessMap, maps.metallic)
  const carbon = parts.get('Carbon twill')!.material
  assert.ok(carbon instanceof MeshPhysicalMaterial && carbon.clearcoat > 0)
  assert.equal(carbon.normalMap, maps.twill)
  const tread = parts.get('Rubber • tread')!.material
  assert.ok(tread instanceof MeshStandardMaterial)
  assert.equal(tread.normalMap, maps.tread)
  for (const name of ['Ruby optics', 'Brake optics', 'Clear optics', 'Indicator']) {
    const lens = parts.get(name)!.material
    assert.ok(lens instanceof MeshPhysicalMaterial && lens.clearcoat > 0, name)
  }
  for (const name of Object.keys(maps)) {
    const file = readFileSync(new URL(`../assets/r34/${name}.webp`, import.meta.url))
    // Lossless WebP preserves the four independent channels.
    assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8L')
    assert.equal(file.readUInt32LE(4) + 8, file.length)
    assert.ok(file.readUInt32LE(21) & (1 << 28), name)
  }
})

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
    return ['Brake optics', 'High stop', 'Stop • lens', 'Ruby optics', 'Badge chrome'].map((name) => {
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
