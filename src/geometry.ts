import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  flowers,
  sunflowers,
  sunflowerParts,
  fieldArt,
  foliage,
  canopy,
  sugi,
  bark,
  forestBark,
  branchArt,
  boulder,
  glass,
  tile,
  timber,
  tin
} from './materials.ts'
import { GroundCover } from './meadow.ts'
import { Planting } from './planting.ts'
import { sunflower } from './sunflower.ts'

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
function panelAt(x: number, y: number, w: number, h: number, size = 640, height = size) {
  const panel = new T.PlaneGeometry()
  const uv = panel.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (x + uv.getX(i) * w) / size, 1 - (y + (1 - uv.getY(i)) * h) / height)
  return panel
}

// Pivot at the painted stem so the branch can be aimed out from a real fork.
function spray(x: number, y: number, stemX: number, stemY: number) {
  return panelAt(x, y, 880, 430, 1774, 887).translate(0.5 - stemX, stemY - 0.5, 0)
}

function sprays(x: number, y: number, w: number, h: number, crown = false, width = 640, height = width) {
  const panel = panelAt(x, y, w, h, width, height)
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

// Bow the verge in two directions to break up straight edges along the road.
function daisyClump() {
  const clump = new T.PlaneGeometry(1, 1, 6, 1)
  const p = clump.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.19 - p.getX(i) ** 2 + 0.08 * p.getY(i))
  clump.computeVertexNormals()
  return mergeGeometries([clump, clump.clone().rotateY(2.4).scale(0.85, 0.84, 0.85)])
}

// Two silhouettes share a slender leader. Break up the outline below it
// with off-centre boughs and fill the gap visible from the aerial camera.
function cedarCrown() {
  const narrow = panelAt(59, 2, 529, 626, 1254)
  const broad = panelAt(634, 2, 619, 626, 1254)
  const fan = panelAt(6, 656, 614, 534, 1254)
  return mergeGeometries([
    narrow.rotateX(0.07),
    broad.clone().scale(0.93, 0.92, 1).rotateX(-0.09).rotateY(1.57).translate(0, 0.02, 0),
    fan.clone().scale(0.56, 0.43, 1).rotateZ(-0.37).translate(0.18, -0.22, 0).rotateY(0.79),
    fan.scale(0.6, 0.42, 1).rotateZ(-0.28).translate(0.2, -0.29, 0).rotateY(-2.2),
    broad.scale(0.85, 0.81, 1).rotateX(-1.36).translate(0, -0.12, 0)
  ])
}

// The cherry stops at the fork. Straight trunks taper into the foliage
// above the fork, so gaps in the canopy never expose a flat cut end.
function trunk(cherry: boolean) {
  const heights = cherry ? [1, 0.71, 0.42, 0.1, 0, -0.19] : [1.18, 0.86, 0.42, 0.1, 0, -0.19]
  const radii = cherry ? [0.41, 0.35, 0.4, 0.49, 0.72, 0.77] : [0.015, 0.29, 0.4, 0.49, 0.72, 0.77]
  const g = new T.CylinderGeometry(1, 1, 1, 16, heights.length - 1, true)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const row = Math.floor(i / 17)
    const y = heights[row]
    const theta = uv.getX(i) * Math.PI * 2
    const r = radii[row] * (1 + (row >= 4 ? 0.35 : 0.085) * Math.sin(theta * 5 + 0.4 * y))
    const lean = cherry ? [1.14, 0.68, 0.43, 0.09, 0, 0][row] : 0
    position.setXYZ(
      i,
      position.getX(i) * r + lean,
      y,
      position.getZ(i) * r + (cherry ? 0.1 * Math.sin(y * 6.28) : 0)
    )
    uv.setXY(i, uv.getX(i), y * (cherry ? 1.1 : 4.5))
  }
  g.computeVertexNormals()
  return g
}

function limb() {
  const g = new T.CylinderGeometry(0.19, 0.52, 1, 7, 4)
  const { position } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    position.setX(i, position.getX(i) + 0.42 * Math.cos(Math.PI * y))
    position.setZ(i, position.getZ(i) + 0.19 * Math.sin(2 * Math.PI * y))
  }
  g.computeVertexNormals()
  return g
}

export const windTime = { value: 0 }
const leaves = new T.MeshLambertMaterial({ map: foliage, alphaTest: 0.39, side: T.DoubleSide })
function sway(shader: T.WebGLProgramParametersWithUniforms) {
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
}
// Shading is painted into the foliage. Light both sides like a canopy to
// avoid the dark cross visible where two vertical planes meet.
leaves.onBeforeCompile = shader => {
  sway(shader)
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

// Keep the yellow petals luminous in the dappled shade along the bend.
function summerFlowers(map: T.Texture) {
  const m = leaves.clone()
  m.map = m.emissiveMap = map
  m.emissive.setRGB(0.35, 0.32, 0.19)
  m.onBeforeCompile = leaves.onBeforeCompile
  return m
}
const stalks = summerFlowers(sunflowers)
const verge = summerFlowers(fieldArt)
const plants = summerFlowers(sunflowerParts)
plants.onBeforeCompile = shader => {
  sway(shader)
  // Keep directional shading on the individual leaves and curved heads.
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    `#include <normal_fragment_begin>
     normal = normalize(normal + mat3(viewMatrix) * vec3(0.,1.4,0.));`
  )
}

const crowns = leaves.clone()
crowns.map = canopy
crowns.onBeforeCompile = leaves.onBeforeCompile

const cedarLeaves = leaves.clone()
cedarLeaves.map = cedarLeaves.emissiveMap = sugi
cedarLeaves.emissive.setRGB(0.33, 0.32, 0.29)
cedarLeaves.alphaTest = 0.64
cedarLeaves.onBeforeCompile = leaves.onBeforeCompile

const tips = leaves.clone()
tips.map = tips.emissiveMap = branchArt
tips.emissive.setRGB(0.68, 0.58, 0.52)
tips.alphaTest = 0.81
tips.onBeforeCompile = leaves.onBeforeCompile
const blooms = tips.clone()
blooms.emissive.setRGB(0.42, 0.17, 0.22)
blooms.onBeforeCompile = leaves.onBeforeCompile

// A dense crown represents hundreds of leaves. Break up its shadow using
// the gaps in the smaller painted twigs, fixed to the bough's own UVs.
const canopyDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
canopyDepth.onBeforeCompile = shader => {
  shader.uniforms.branchArt = { value: branchArt }
  shader.fragmentShader =
    'uniform sampler2D branchArt;\n' +
    shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#include <alphatest_fragment>
     // Keep the leaf pattern at the same scale on rectangular crown sheets.
     vec2 atlas = vec2(textureSize(map, 0));
     vec2 leaf = fract(vMapUv * vec2(5.3, 7.8 * atlas.y / atlas.x));
     if(texture2D(branchArt, vec2(.01,.52) + leaf * vec2(.48,.47)).a < .85) discard;`
    )
}

// Thin pink petals transmit warm light even underneath the crown.
function petals(map: T.Texture) {
  const m = leaves.clone()
  m.map = m.emissiveMap = map
  m.emissive.setRGB(0.52, 0.26, 0.21)
  m.onBeforeCompile = leaves.onBeforeCompile
  return m
}

const box = new T.BoxGeometry()
const shapes = {
  sunLeaves: spray(0, 0, 0.14, 0.88),
  shadeLeaves: spray(890, 0, 0.09, 0.9),
  sakuraTip: spray(0, 449, 0.37, 0.88),
  sakuraFan: spray(890, 449, 0.21, 0.835),
  sunflower: sprays(0, 1, 306, 316),
  // Single stems have a distinct face. Crossing two copies splits the seed disc.
  sunflowerFront: panelAt(0, 0, 438, 887, 1774, 887),
  sunflowerRight: panelAt(447, 0, 440, 887, 1774, 887),
  sunflowerLeft: panelAt(893, 0, 433, 887, 1774, 887),
  sunflowerProfile: panelAt(1336, 0, 438, 887, 1774, 887),
  sunflowerTall: sunflower(0.23, 0),
  sunflowerTilted: sunflower(0.54, 1.73),
  daisies: daisyClump(),
  hydrangea: sprays(312, 39, 327, 270),
  fern: sprays(1, 330, 316, 308),
  wildflowers: sprays(322, 321, 316, 317),
  branch: sprays(1, 10, 314, 278, true),
  flowers: sprays(321, 6, 317, 280, true),
  blossom: sprays(630, 13, 623, 565, true, 1254, 627),
  maple: sprays(1, 21, 619, 548, true, 1254, 627),
  // Align the woody bases of the two painted boughs to the trunk.
  cedarBough: panelAt(6, 656, 614, 534, 1254).translate(0.42, 0.48, 0),
  cedarTip: panelAt(631, 656, 622, 534, 1254).translate(0.45, 0.46, 0),
  cedar: cedarCrown(),
  trunk: trunk(false),
  distantTrunk: new T.CylinderGeometry(0.035, 0.57, 1.36, 6, 1, true).translate(0, 0.5, 0),
  fork: trunk(true),
  limb: limb(),
  meadow: sprays(320, 318, 318, 287),
  box,
  timber: box,
  tile: box,
  glass: box,
  tin: box,
  stake: new T.CylinderGeometry(0.32, 0.6, 1, 9),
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
  stake: timber,
  sunLeaves: tips,
  shadeLeaves: tips,
  sakuraTip: blooms,
  sakuraFan: blooms,
  trunk: forestBark,
  distantTrunk: bark,
  fork: forestBark,
  limb: bark,
  boulder,
  sunflower: beds,
  sunflowerFront: stalks,
  sunflowerRight: stalks,
  sunflowerLeft: stalks,
  sunflowerProfile: stalks,
  sunflowerTall: plants,
  sunflowerTilted: plants,
  daisies: verge,
  hydrangea: beds,
  fern: beds,
  wildflowers: beds,
  branch: leaves,
  blossom: petals(canopy),
  flowers: petals(foliage),
  cedar: cedarLeaves,
  cedarBough: cedarLeaves,
  cedarTip: cedarLeaves,
  maple: crowns,
  meadow: leaves
}
const up = new V(0, 1, 0)

// Keep the full leaf and flower meshes local to the camera. Each distant
// silhouette shares the instance transforms and root of its detailed plant.
const distantTall = shapes.sunflowerFront.clone().scale(0.52, 1, 1).rotateX(-0.15)
const distantTilted = shapes.sunflowerLeft.clone().scale(0.52, 1, 1).rotateX(-0.26)
function sunflowerLOD(mesh: T.InstancedMesh) {
  const geometry = mesh.geometry === shapes.sunflowerTall ? distantTall : distantTilted
  const far = new T.InstancedMesh(geometry, stalks, mesh.count)
  far.instanceMatrix = mesh.instanceMatrix
  far.instanceColor = mesh.instanceColor
  far.receiveShadow = true
  mesh.computeBoundingSphere()
  const lod = new T.LOD()
  lod.position.copy(mesh.boundingSphere!.center)
  mesh.position.copy(lod.position).negate()
  far.position.copy(mesh.position)
  return lod.addLevel(mesh, 0).addLevel(far, 135, 0.1)
}

// Batch repeated props by region so a road camera can cull whole groves.
export class Props {
  readonly cover = new GroundCover()
  readonly planting = new Planting()
  readonly details = new T.Group()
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
    const tile = finishes[shape] === plants ? 56 : 220
    const key = shape + '_' + Math.floor(x / tile) + '_' + Math.floor(z / tile)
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
    parent.add(this.details)
    for (const { shape, matrices, colors } of this.batches.values()) {
      const mesh = new T.InstancedMesh(shapes[shape], finishes[shape] ?? material, matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, colors[i])
      })
      mesh.castShadow = shape !== 'meadow' && finishes[shape] !== beds
      if (finishes[shape] === crowns || shape === 'cedar' || shape === 'blossom' || shape === 'flowers')
        mesh.customDepthMaterial = canopyDepth
      mesh.receiveShadow = true
      parent.add(mesh.material === plants ? sunflowerLOD(mesh) : mesh)
    }
    this.batches.clear()
  }
}
