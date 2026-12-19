import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { flowers, foliage, bark, boulder, glass, tile, timber, tin } from './materials.ts'

export const V = T.Vector3
export const random = () => T.MathUtils.seededRandom()
export const pick = <A>(list: A[]) => list[Math.floor(random() * list.length)]
export const color = (hex: number, brightness = 1) => new T.Color(hex).multiplyScalar(brightness)
export const flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })

// Indexed ribbons and height fields share vertices along their rows.
export class Grid {
  positions: number[] = []
  uvs: number[] = []
  colors: number[] = []
  indices: number[] = []
  readonly columns: number
  constructor(columns: number) {
    this.columns = columns
  }
  add(x: number, y: number, z: number, c: T.Color, u = x / 7, v = z / 7) {
    const i = this.positions.length / 3,
      w = this.columns
    this.positions.push(x, y, z)
    this.uvs.push(u, v)
    this.colors.push(c.r, c.g, c.b)
    if (i >= w && i % w) this.indices.push(i - w - 1, i - 1, i, i - w - 1, i, i - w)
  }
  mesh(parent: T.Object3D, material: T.Material = flat, shadows = true) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const m = new T.Mesh(g, material)
    m.receiveShadow = shadows
    parent.add(m)
    return m
  }
}

// Intersect the painted sprays at different inclinations so their crowns
// hold up from above as well as from either side of the road.
function sprays(x: number, y: number, w: number, h: number, crown = false) {
  const panel = new T.PlaneGeometry()
  const uv = panel.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (x + uv.getX(i) * w) / 640, 1 - (y + (1 - uv.getY(i)) * h) / 640)
  const lean = crown ? 0.31 : 0.045
  const planes = [
    panel.clone().rotateX(lean),
    panel
      .clone()
      .rotateX(-lean)
      .rotateY(Math.PI / 2)
  ]
  if (crown) planes.push(panel.clone().rotateX(-1.32).translate(0, 0.1, 0))
  return mergeGeometries(planes)
}

export const windTime = { value: 0 }
const leaves = new T.MeshLambertMaterial({ map: foliage, alphaTest: 0.39, side: T.DoubleSide })
// Shading is painted into the foliage. Light both sides like a canopy to
// avoid the dark cross visible where two vertical planes meet.
leaves.onBeforeCompile = (shader) => {
  shader.uniforms.windTime = windTime
  shader.vertexShader =
    'uniform float windTime;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 base = instanceMatrix[3].xyz;
      float gust = sin(dot(base.xz,vec2(.17,.13))+windTime*1.65);
      transformed.x += (position.y+.5)*gust*.035/max(1.,length(instanceMatrix[0].xyz)*.32);
    `
    )
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    `#include <normal_fragment_begin>
     // Reject nearly edge-on cards before flattening the light response.
     if (abs(dot(normal,normalize(vViewPosition))) < .14) discard;
     normal = mat3(viewMatrix) * vec3(0.,1.,0.);`
  )
}

const beds = leaves.clone()
beds.map = flowers
beds.onBeforeCompile = leaves.onBeforeCompile

const box = new T.BoxGeometry()
const shapes = {
  sunflower: sprays(0, 1, 306, 316),
  hydrangea: sprays(312, 39, 327, 270),
  fern: sprays(1, 330, 316, 308),
  wildflowers: sprays(322, 321, 316, 317),
  branch: sprays(1, 10, 314, 278, true),
  blossom: sprays(321, 6, 317, 280, true),
  cedar: sprays(15, 292, 274, 294),
  meadow: sprays(320, 318, 318, 287),
  box,
  timber: box,
  tile: box,
  glass: box,
  tin: box,
  bark: new T.CylinderGeometry(0.32, 0.6, 1, 9),
  boulder: new T.DodecahedronGeometry(0.5),
  pole: new T.CylinderGeometry(0.5, 0.5, 1, 8),
  tuft: new T.IcosahedronGeometry(0.5)
}
type Shape = keyof typeof shapes
type Batch = { shape: Shape; matrices: T.Matrix4[]; colors: T.Color[] }
const material = new T.MeshLambertMaterial({ flatShading: true })
const finishes: Partial<Record<Shape, T.Material>> = {
  timber,
  glass,
  tile,
  tin,
  bark,
  boulder,
  sunflower: beds,
  hydrangea: beds,
  fern: beds,
  wildflowers: beds,
  branch: leaves,
  blossom: leaves,
  cedar: leaves,
  meadow: leaves
}
const up = new V(0, 1, 0)

// Batch repeated props by region so a road camera can cull whole groves.
export class Props {
  private batches = new Map<string, Batch>()
  private object = new T.Object3D()
  place(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number | T.Color,
    rotation: number | T.Quaternion = 0
  ) {
    const key = shape + '_' + Math.floor(x / 220) + '_' + Math.floor(z / 220)
    if (!this.batches.has(key)) this.batches.set(key, { shape, matrices: [], colors: [] })
    const batch = this.batches.get(key)!
    const o = this.object
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    if (typeof rotation === 'number') o.rotation.set(0, rotation, 0)
    else o.quaternion.copy(rotation)
    o.updateMatrix()
    batch.matrices.push(o.matrix.clone())
    batch.colors.push(typeof tint === 'number' ? color(tint) : tint)
  }
  beam(a: T.Vector3, b: T.Vector3, size: number, tint: number, round = false) {
    const mid = a.clone().lerp(b, 0.5),
      axis = b.clone().sub(a)
    this.place(
      round ? 'pole' : 'box',
      mid.x,
      mid.y,
      mid.z,
      size,
      axis.length(),
      size,
      tint,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize())
    )
  }
  flush(parent: T.Object3D) {
    for (const { shape, matrices, colors } of this.batches.values()) {
      const mesh = new T.InstancedMesh(shapes[shape], finishes[shape] ?? material, matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, colors[i])
      })
      mesh.castShadow = shape !== 'meadow' && finishes[shape] !== beds
      mesh.receiveShadow = true
      parent.add(mesh)
    }
    this.batches.clear()
  }
}
