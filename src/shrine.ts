import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Props, V, pick } from './geometry.ts'
import { castShade } from './light.ts'
import { ground, shrine, shrinePoint } from './map.ts'
import { Joinery, joineryMaterial, type Finish } from './joinery.ts'

function nameBoard(root: T.Group) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = '#211f1a'
  c.fillRect(0, 0, 256, 512)
  c.strokeStyle = '#ab8450'
  c.lineWidth = 6
  c.strokeRect(10, 10, 236, 492)
  c.fillStyle = '#aa8149'
  c.font = 'bold 142px "Hiragino Mincho ProN", "Yu Mincho", serif'
  c.textAlign = 'center'
  Array.from('山神社').forEach((letter, i) => c.fillText(letter, 128, 157 + 149 * i))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sign = new T.Mesh(new T.PlaneGeometry(1.33, 2.19), new T.MeshLambertMaterial({ map }))
  sign.position.set(0, 9.56, 3.904)
  sign.receiveShadow = true
  root.add(sign)
}

function torii(b: Joinery) {
  for (const side of [-1, 1]) {
    const x = side * 5.34
    b.round(x, 0.12, 3, 1.02, 0.94, 0.42, 'moss')
    const post = b.round(x, 5.44, 3, 0.705, 0.544, 10.37, 'red', 0xead8ce, 0.83, 28)
    const p = post.attributes.position
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - side * p.getY(i) * 0.039)
    post.computeVertexNormals()
    b.round(x - side * 0.04, 1.11, 3, 0.78, 0.72, 1.68, 'wood', 0x565355)
    b.round(x - side * 0.07, 1.96, 3, 0.742, 0.742, 0.094, 'wood', 0x484441)
    b.round(side * 4.94, 10.12, 3, 0.597, 0.807, 0.29, 'red', 0xbb9787)
    b.round(side * 4.94, 10.29, 3, 0.81, 0.81, 0.1, 'wood', 0x8e6959)
    for (const dir of [-1, 1])
      b.box(side * 5 + dir * 0.83, 8.67, 3, 0.64, 0.21, 0.53, 'red', 0xd8b4a1, 0.77, 1, (p) => {
        p.y -= dir * 0.12 * p.x
      })
  }
  b.box(0, 8.19, 3, 15.55, 0.81, 0.68, 'red', 0xd9c8b7)
  const sweep = (p: T.Vector3) => {
    p.y += 0.68 * (p.x / 9) ** 2 + 0.17 * (p.x / 9) ** 8
    p.x *= 1 + 0.046 * p.y
  }
  b.box(0, 10.6, 3, 16.61, 0.95, 1.1, 'red', 0xddcdbf, 0.8, 32, sweep)
  b.box(0, 11.23, 3, 17.38, 0.44, 1.39, 'wood', 0x554f50, 1, 32, sweep)
  b.box(0, 11.5, 3, 17.98, 0.115, 1.61, 'stone', 0x55514b, 1, 32, sweep)
  b.box(0, 9.45, 3, 1.29, 2.25, 0.92, 'red', 0xb1876e)
  b.box(0, 9.56, 3.66, 1.66, 2.54, 0.47, 'wood', 0x766354)
  // Three lays wrap around the catenary. Stagger the folds in depth
  // so the paper has two differently lit faces even from straight ahead.
  const sag = (x: number) => 6.96 + 1.17 * (x / 5) ** 2
  for (let j = 0; j < 3; j++) {
    const points = Array.from({ length: 193 }, (_, i) => {
      const x = 10.3 * (i / 192 - 0.5),
        a = x * 7.7 + (j * 2 * Math.PI) / 3
      return new V(x, sag(x) + 0.064 * Math.cos(a), 3.67 + 0.064 * Math.sin(a))
    })
    b.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 192, 0.073, 6),
      'plain',
      [0xbc9965, 0xab8250, 0xd6b87d][j]
    )
  }
  for (const x of [-2.26, 0, 2.26]) {
    const y = sag(x)
    b.round(x, y - 0.087, 3.68, 0.074, 0.034, 0.48, 'plain', 0xe6d6ad, 1, 7)
    for (let i = 0; i < 5; i++) {
      const a = i % 2 ? 1 : -1
      const paper = new T.BoxGeometry(0.37, 0.474, 0.016).rotateZ(a * 0.74).rotateY(a * 0.48 + x * 0.084)
      b.add(
        paper.translate(x + i * x * 0.01, y - 0.42 - 0.324 * i, 3.71 + i * 0.043),
        'plain',
        i % 2 ? 0xdfdad2 : 0xfffcf5
      )
    }
  }
}

function lantern(b: Joinery, x: number) {
  const z = 7.72
  const square = (y: number, width: number, h: number, light: number, finish: Finish = 'stone') =>
    b.box(x, y, z, width, h, width, finish, 0xfff9eb, light)
  square(-0.29, 2.92, 1.03, 0.59, 'moss')
  square(0.38, 2, 0.4, 0.94, 'moss')
  square(0.62, 1.58, 0.22, 1.05)
  b.box(x, 1.19, z, 1.11, 1.09, 1.11, 'stone', 0xfff9ed, 1.14, 1, (p) => {
    p.x *= 1 - p.y * 0.31
    p.z *= 1 - p.y * 0.31
  })
  square(1.74, 1.28, 0.17, 0.81)
  square(1.96, 1.77, 0.31, 1.2)
  square(2.16, 1.53, 0.115, 0.83)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) b.box(x + i * 0.527, 2.65, z + j * 0.527, 0.29, 0.97, 0.29, 'stone', 0xfff9ee, 0.95)
  b.round(x, 2.46, z, 0.24, 0.18, 0.51, 'wood', 0x746956)
  square(3.12, 1.55, 0.22, 0.71)
  square(3.26, 1.89, 0.14, 0.77)
  // Upturned corners and a tapered stone hood capped with a lotus bud.
  b.box(x, 3.64, z, 2.52, 0.66, 2.52, 'moss', 0xfff4e3, 0.92, 12, (p) => {
    const k = p.x * p.x * p.z * p.z
    const scale = 1 - (p.y + 0.33) * 0.96
    p.x *= scale
    p.z *= scale
    p.y += 0.14 * k * scale
  })
  b.round(x, 4, z, 0.43, 0.32, 0.156, 'stone')
  b.round(x, 4.18, z, 0.26, 0.36, 0.24, 'moss')
  b.round(x, 4.43, z, 0.36, 0.038, 0.31, 'stone')
}

function stairs(b: Joinery, props: Props) {
  const { foot, run, rise, yaw } = shrine
  props.cover.terrain.clear(...shrinePoint(0, foot - run / 2), 5.3, run / 2 + 0.6, yaw)
  let seed = 12
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function petals(x: number, y: number, z: number) {
    const [u, v] = shrinePoint(x, z)
    const size = 0.048 + 0.078 * random()
    props.place(
      'fallenPetal',
      u,
      y + 0.021,
      v,
      size,
      1,
      size * 0.72,
      random() < 0.33 ? 0xf2b2ba : 0xffe6e1,
      random() * 6.28
    )
  }
  const count = 10
  const level = ground(shrine.x, shrine.z)
  for (let i = 0; i < count; i++) {
    const z = foot - ((i + 0.5) * run) / count
    const y = 0.2 - rise * (1 - (i + 1) / count)
    // Break the joints between courses and let the tread dip in the
    // middle where the stone has worn away underfoot.
    let left = -4.37
    for (let j = 0; j < 4; j++) {
      const right = j === 3 ? 4.37 : -4.37 + 2.18 * (j + 1) + random() - 0.5
      const x = (left + right) / 2
      const block = b.box(
        x,
        y - 0.39,
        z,
        right - left - 0.024,
        0.78,
        run / count + 0.014,
        'stone',
        0xddd4c6,
        0.52 + 0.18 * random(),
        7,
        (p) => {
          p.y += 0.004 * (x + p.x) ** 2 + 0.012 * Math.sin(10 * p.x + z)
          p.z += 0.022 * Math.cos(8 * p.x + z)
        }
      )
      // Dark at the joint, rounded and polished at the exposed lip.
      const { position, color } = block.attributes
      for (let k = 0; k < position.count; k++) {
        const f = position.getY(k) < y - 0.17 ? 0.26 : 0.86
        color.setXYZ(k, f * color.getX(k), f * color.getY(k), f * color.getZ(k))
      }
      b.box(
        x,
        y - 0.038,
        z + (run / count) * 0.5,
        right - left - 0.024,
        0.078,
        0.092,
        'stone',
        0xd9cdb6,
        1.58,
        7,
        (p) => {
          p.y += 0.004 * (x + p.x) ** 2 + 0.012 * Math.sin(10 * p.x + z) - 0.55 * p.z
          p.z += 0.022 * Math.cos(8 * p.x + z)
        }
      )
      left = right
    }
    for (const side of [-1, 1]) {
      b.box(
        side * 4.81,
        y - 0.31,
        z,
        0.92,
        1.02,
        run / count - 0.018,
        'moss',
        0xd7caab,
        0.84 + random() * 0.23,
        3,
        (p) => {
          p.y -= 0.304 * p.z + 0.032 * Math.sin(6 * p.x + z)
        }
      )
      const [x, v] = shrinePoint(side * (5.87 + random() * 0.83), z)
      const r = 1.35 + random() * 1.14
      props.place('boulder', x, ground(x, v) - 0.26, v, r, r * 0.74, r, 0x92a475, i)
      props.place('fern', x, ground(x, v) + 0.54, v, r, r * 0.84, r, 0xc2dc8c, i)
    }
    for (let j = 0; j < 64; j++) {
      const x = random() * 8.55 - 4.275
      petals(x, level + y + 0.004 * x * x, z - 0.47 + 0.89 * random() ** 3)
    }
  }
  for (let i = 0; i < 2350; i++) {
    const z = foot + random() ** 2 * 11.7
    const x = (random() < 0.67 ? 1 : -1) * (random() * 2.57)
    petals(x, ground(...shrinePoint(x, z)) + 0.139, z)
  }
  // Mossy outcrops press in on the path. Deform in local space so
  // adjacent faces of each boulder still share their silhouette.
  for (const side of [-1, 1])
    for (let i = 0; i < 64; i++) {
      const z = 2 + random() * 26
      const x = side * ((z < 18 ? 6.1 : 3.41) + random() ** 1.5 * 9)
      const [u, v] = shrinePoint(x, z)
      const radius = Math.min(Math.abs(x) - 2.34, 0.19 + 1.09 * random() ** 3)
      const rock = new T.SphereGeometry(radius, 9, 6)
      const p = rock.attributes.position
      for (let j = 0; j < p.count; j++) {
        const k = 0.93 + 0.13 * Math.cos(4 * p.getX(j) + 2 * p.getY(j) + z) * Math.cos(6 * p.getZ(j))
        p.setXYZ(j, p.getX(j) * k, p.getY(j) * k * 0.86, p.getZ(j) * k * 1.14)
      }
      rock.computeVertexNormals()
      const base = ground(u, v)
      b.add(rock.translate(x, base - level - 0.09, z), 'moss', 0xc7c8b3, 0.74)
      castShade(u, v, 1.6 * radius, 0.87)
      if (i % 3 === 0) props.place('fern', u, base + 0.24, v, 1.6, 1.14, 1.6, 0xdae996, i)
    }
  // A breeze carries the loose petals out towards the turnout.
  for (let i = 0; i < 880; i++) {
    const z = 24 + random() * 12,
      x = (random() - 0.34) * 9
    const [u, v] = shrinePoint(x, z)
    const height = Math.abs(x) < 2.45 ? ground(u, v) + 0.13 : props.cover.terrain.elevation(u, v)
    petals(x, height, z)
  }
  for (const side of [-1, 1]) lantern(b, side * 6.47)
}

function hall(b: Joinery, props: Props) {
  const [x, z] = shrinePoint(0, -16)
  castShade(x, z, 17, 0.92)
  props.planting.reserve(x, z, 12)
  props.cover.terrain.clear(x, z, 9, 8, shrine.yaw, true)
  const cedar = pick([0xe3ceb9, 0xf1dfd0, 0xffeddb, 0xe9d5bd])
  b.box(0, 0.04, -15.1, 15.18, 1.35, 12, 'stone', 0x89857a)
  b.box(0, 3.56, -16, 14.19, 5.85, 10.1, 'wood', cedar, 0.45)
  b.box(0, 0.84, -14.64, 15.53, 0.32, 13.12, 'wood', cedar)
  for (let i = 0; i < 4; i++) b.box(0, 0.24 + i * 0.22, -6.73 - i * 0.42, 5.57, 0.31, 0.45, 'stone', 0xaba899)
  for (let i = -3; i < 3; i++) {
    const u = (i + 0.5) * 2.22
    b.box(u, 3.45, -10.87, 2.19, 4.9, 0.18, 'wood', cedar, 0.72)
    b.box(u, 3.58, -10.76, 2.05, 2.9, 0.14, 'plain', 0x191714)
    for (let j = -2; j <= 2; j++) b.box(u + j * 0.374, 3.58, -10.63, 0.094, 2.89, 0.16, 'wood', cedar)
    for (let j = -3; j <= 3; j++) b.box(u, 3.58 + j * 0.422, -10.64, 2.1, 0.092, 0.15, 'wood', cedar)
    for (const side of [-1, 1]) b.box(u + side * 1.04, 3.37, -10.6, 0.123, 4.9, 0.21, 'wood', cedar)
  }
  for (const y of [1.19, 2.05, 5.12, 5.86]) b.box(0, y, -10.51, 14.4, 0.21, 0.23, 'wood', cedar)
  for (const side of [-1, 1]) {
    for (const u of [2.4, 6.81]) {
      b.round(side * u, 3.54, -9.6, 0.223, 0.201, 5.25, 'wood', cedar)
      for (let i = 0; i < 3; i++)
        b.box(side * u, 5.56 + i * 0.27, -9.6, 0.58 + i * 0.44, 0.26, 0.7 + i * 0.42, 'wood', cedar, 0.81)
    }
    for (let j = 0; j <= 8; j++) b.box(side * (2.88 + j * 0.54), 1.48, -8.56, 0.092, 0.97, 0.11, 'wood', cedar)
    b.box(side * 5.04, 2, -8.56, 4.84, 0.17, 0.22, 'wood', cedar)
  }
  b.round(0, 4.27, -8.94, 0.054, 0.054, 3.94, 'plain', 0xb8945c)
  b.round(0, 2.13, -8.94, 0.186, 0.06, 0.65, 'plain', 0xb69867)
  b.box(0, 1.52, -8.46, 3.72, 1.04, 1.28, 'wood', cedar)
  b.box(0, 2.07, -8.46, 3.95, 0.16, 1.45, 'wood', cedar)
  // Pick out the overlapping courses from under the eaves.
  for (let i = 1; i <= 11; i++) {
    const t = i / 12
    b.box(
      0,
      6.51 + 3.2 * t ** 1.74,
      -16 + 8.61 * (1 - t),
      19.65 * (1 - 0.38 * t),
      0.047,
      0.098,
      'stone',
      0x444246,
      1,
      24,
      (p) => {
        p.y += 0.85 * (p.x / (9.825 * (1 - 0.38 * t))) ** 4 * (1 - 0.68 * t)
      }
    )
  }
  // Flared hip roof with concave slopes and a raised ridge.
  for (const side of [-1, 1]) {
    b.box(0, 6.3, -16 + side * 4.29, 19.65, 0.42, 8.61, 'stone', 0x969493, 1, 24, (p) => {
      const t = T.MathUtils.clamp(0.5 - (side * p.z) / 8.61, 0, 1)
      const edge = (p.x / 9.825) ** 4
      p.x *= 1 - 0.38 * t
      p.y += 3.2 * t ** 1.74 + 0.85 * edge * (1 - 0.68 * t)
    })
    // Close the two hips along the same swept diagonals.
    b.box(side * 9.825, 6.3, -16, 9.825 * 0.38, 0.42, 17.22, 'stone', 0x969493, 1, 8, (p) => {
      const t = T.MathUtils.clamp(0.5 - (side * p.x) / (9.825 * 0.38), 0, 1)
      p.x = -side * 9.825 * 0.38 * t
      p.z *= 1 - t
      p.y += 3.2 * t ** 1.74 + 0.85 * (1 - 0.68 * t)
    })
    b.box(0, 6.05, -16 + side * 8.59, 19.72, 0.24, 0.25, 'wood', cedar, 0.6, 24, (p) => {
      p.y += 0.85 * (p.x / 9.825) ** 4
    })
    for (let j = -19; j <= 19; j++)
      b.box(j * 0.48, 5.91 + 0.85 * ((j * 0.48) / 9.825) ** 4, -16 + side * 7.64, 0.15, 0.19, 1.78, 'wood', cedar)
  }
  b.box(0, 9.87, -16, 12.86, 0.69, 0.65, 'stone', 0x676668)
  for (const side of [-1, 1]) b.box(side * 6.28, 10.15, -16, 0.34, 0.78, 0.74, 'stone', 0x777470)
}

export function buildShrine(props: Props) {
  const root = new T.Group()
  root.position.set(shrine.x, ground(shrine.x, shrine.z), shrine.z)
  root.rotation.y = shrine.yaw
  props.details.add(root)
  const b = new Joinery()
  hall(b, props)
  stairs(b, props)
  torii(b)
  nameBoard(root)
  const mesh = new T.Mesh(mergeGeometries(b.pieces), joineryMaterial(true))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.layers.enable(1)
  mesh.layers.enable(2)
  root.add(mesh)
}

// The small wayside torii below the descent in study 01 stands on a
// stone terrace. Local +Z faces the narrow path along the guardrail.
export function hillsideGate(props: Props) {
  const x = 1255, z = 511, angle = 2.86
  const y = ground(x,z) + 2.75
  const b = new Joinery()
  torii(b)
  lantern(b,-7.65)
  lantern(b,7.65)
  b.box(0,-6.1,-3,21,11.9,22,'stone',0x828684)
  b.box(0,-.18,-3,21.6,.36,22.4,'moss')
  for (let i=0;i<6;i++) {
    b.box(0,-.35-.41*i,8.48+.85*i,10,.69,.88,'stone',0xc7c4c0)
    for (const side of [-1,1])
      b.box(side*5.4,-.23-.41*i,8.48+.85*i,.72,.92,.89,'moss')
  }
  // A miniature sanctuary on the far edge of the pad. Not enough
  // width here for the broad upper hall or its staircase.
  b.box(0,.57,-7,11,1.14,8,'stone',0x94918b)
  b.box(0,3.98,-7,9,5.67,6,'wood',0x7d6760)
  for (let i=-4;i<=4;i++) b.box(i,3.98,-3.93,.19,5.8,.34,'wood')
  for (const side of [-1,1]) {
    b.box(side*4.4,4,-2.61,.46,6.1,.46,'red')
    b.box(0,6.93,-7+side*2.9,13,.38,5.84,'stone',0x4c4845,1,16,p=>{
      p.y += .41*(p.x/6.5)**4-side*p.z*.5
    })
  }
  b.box(0,8.57,-7,13.3,.51,.73,'wood',0x524843)
  const mesh = new T.Mesh(mergeGeometries(b.pieces),joineryMaterial(true))
  mesh.scale.setScalar(.51)
  mesh.position.set(x,y,z)
  mesh.rotation.y = angle
  mesh.castShadow = mesh.receiveShadow = true
  mesh.layers.enable(1)
  mesh.layers.enable(2)
  props.details.add(mesh)
  castShade(x,z,9,.86)
  props.planting.reserve(x,z,7)
  props.cover.terrain.clear(x,z,5.6,6,angle,true)
}
