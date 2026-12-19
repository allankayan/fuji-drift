import * as T from 'three'
import { Props, V, color, pick, random } from './geometry.ts'
import { field } from './land.ts'
import { frame, ground, inPaddy, length, nearby, river, shore, width } from './map.ts'

const cherryStart = nearby(975, 715).s

export function plant(props: Props) {
  function tree(x: number, z: number, h: number, cherry = false) {
    if (nearby(x, z).d < 9 || inPaddy(x, z)) return
    const y = ground(x, z)
    const angle = random() * Math.PI
    const broad = cherry || random() < 0.32
    const tint = color(
      cherry ? 0xfffaff : pick([0xbbecdb, 0x98c9bc, 0xf3ffd9, 0xc6f4ff]),
      0.84 + random() * 0.45
    )
    if (!broad) {
      // Keep the understory open below the cedar boughs.
      const w = h * (0.38 + random() * 0.19)
      props.place('bark', x, y + h * 0.26, z, h * 0.047, h * 0.69, h * 0.047, 0x988474)
      props.place('cedar', x, y + h * 0.68, z, w, h * 0.82, w, tint, angle)
      return
    }
    props.place('bark', x, y + h * 0.22, z, h * 0.078, h * 0.65, h * 0.078, 0x997d6b)
    const size = h * (cherry ? 0.9 : 0.77)
    const count = cherry ? 6 : 3
    for (let j = 0; j < count; j++) {
      const a = angle + j * 2.4
      const top = j === count - 1
      const r = top ? 0 : size * (cherry ? 0.44 : 0.29)
      const u = x + r * Math.cos(a),
        v = z + r * Math.sin(a)
      const height = y + h * (top ? 0.84 : 0.55 + random() * 0.16)
      const w = size * (0.83 + random() * 0.23)
      if (cherry && !top) {
        props.beam(new V(x, y + h * 0.32, z), new V(u, height, v), h * 0.032, 0x483133, true)
      }
      props.place(cherry ? 'blossom' : 'branch', u, height, v, w, w * 0.73, w, tint, a)
    }
  }
  for (let i = 0; i < 29000; i++) {
    const x = random() * 1920 - 235,
      z = random() * 1150 - 230
    if (shore(x) - z < 19 || Math.abs(x - river(z)) < width(z) + 8) continue
    if (x > 75 && x < 754 && z > 557 + 39 * Math.cos(x * 0.033) && (x < 540 || z > 639)) continue
    if (z > 557 && Math.abs(x - river(z)) < 35) continue
    if (x >= 754 && z > 225 + 50 * Math.cos(x * 0.023) && x < 1360 + 40 * Math.sin(z * 0.023)) continue
    if (z > 490 && z < 569 && x > 257 && x < 475 && Math.abs(z - 539) < 20) continue
    if (x > 414 && x < 535 && z > 120 && z < 277) continue
    if (x > 831 && x < 1057 && z > 74 && z < 183) continue
    const { d } = nearby(x, z)
    if (d < 14 || (d < 22 && random() < 0.72)) continue
    if (x > 338 && x < 398 && z > 275 && z < 327) continue
    tree(x, z, (16 + random() * 19 + 3 * Math.sin(x * 0.1)) * (d < 23 ? 0.8 : 1))
  }
  for (let i = 0; i < 1900; i++) {
    const x = random() * 1450,
      z = random() * 820
    if (shore(x) - z < 12 || nearby(x, z).d < 12) continue
    if (
      Math.abs(Math.abs(x - river(z)) - width(z) - 16) < 11 ||
      (x > 741 && z > 270 && !field(x, z) && random() < 0.36)
    )
      tree(x, z, 7 + random() * 9)
  }
  for (const [x, z] of [
    [289, 601],
    [410, 781],
    [587, 719],
    [535, 627],
    [399, 602],
    [781, 764],
    [790, 813],
    [849, 802],
    [742, 831],
    [904, 783],
    [307, 600],
    [320, 874],
    [1092, 767],
    [1248, 736],
    [375, 758],
    [308, 690],
    [443, 737],
    [533, 792],
    [293, 731],
    [563, 780],
    [417, 559],
    [315, 846],
    [491, 875],
    [151, 734],
    [550, 847],
    [489, 520],
    [439, 564],
    [219, 586],
    [317, 891],
    [198, 746],
    [548, 787],
    [572, 874],
    [553, 684],
    [1251, 732],
    [1291, 742],
    [380, 178],
    [421, 162]
  ])
    tree(x, z, 16 + random() * 6, true)
  for (const [x, z] of [
    [142, 733],
    [205, 764],
    [234, 828],
    [271, 819],
    [290, 745],
    [225, 674],
    [313, 618],
    [409, 600],
    [365, 640],
    [527, 641],
    [460, 628],
    [559, 671],
    [461, 684],
    [492, 790],
    [381, 810],
    [535, 892],
    [304, 841],
    [405, 808],
    [510, 853],
    [373, 868],
    [762, 752],
    [715, 820],
    [878, 829],
    [1092, 807],
    [1161, 780],
    [1179, 754],
    [1068, 675],
    [987, 567],
    [965, 496],
    [981, 390],
    [455, 510],
    [371, 521],
    [392, 556],
    [330, 547],
    [315, 516],
    [350, 554],
    [408, 516],
    [431, 565]
  ]) {
    for (let i = 0; i < 4; i++) tree(x + random() * 11 - 5, z + random() * 10 - 5, 8 + random() * 8)
  }
  for (let i = 0; i < 16; i++) {
    const p = frame(cherryStart + i * 15).offset(-12 - random() * 9)
    tree(p.x, p.z, 13 + random() * 7, true)
  }
  for (const [x, z] of [
    [1283, 500],
    [1266, 510],
    [1312, 488],
    [1290, 518]
  ])
    tree(x, z, 9, true)
  // Seed the sunny side of the S-bend right up to the shoulder.
  const farm = nearby(1212, 491).s
  for (let i = -12; i < 114; i += 1.3) {
    const { offset } = frame(farm + i)
    for (let d = 7.6; d < 25; d += 1.55) {
      const p = offset(-d - random())
      if (nearby(p.x, p.z).d < 7.2) continue
      const h = 1.6 + random() * 0.9
      props.place('sunflower', p.x, ground(p.x, p.z) + h * 0.39, p.z, 2.25, h, 2.25, 0xffffff, i + random())
    }
  }
  for (let i = 0; i < 24500; i++) {
    const x = 745 + random() * 660,
      z = 245 + random() * 510
    if (inPaddy(x, z) || field(x, z) !== 0xffc526 || nearby(x, z).d < 12) continue
    props.place('sunflower', x, ground(x, z) + 0.88, z, 3.8, 2.5, 3.8, 0xfffcd3, random() * 6)
  }
  // Fill the shaded paths and shoreline gardens without closing the lanes.
  for (const [x, z, r] of [
    [322, 552, 22],
    [382, 525, 28],
    [411, 556, 19],
    [416, 535, 13],
    [464, 167, 11],
    [358, 828, 13],
    [320, 851, 17],
    [453, 902, 8],
    [470, 904, 7],
    [548, 791, 24],
    [280, 678, 19],
    [1041, 793, 22],
    [884, 812, 24],
    [708, 743, 20]
  ])
    for (let i = 0; i < 75; i++) {
      const u = x + (random() - 0.5) * r * 2,
        v = z + (random() - 0.5) * r
      if (nearby(u, v).d < 7 || (z > 890 && Math.abs(u - 460) < 5)) continue
      if (z < 600 && Math.abs(v - (540 + 0.13 * (u - 379))) < 4) continue
      props.place(
        pick(['fern', 'meadow', 'branch'] as const),
        u,
        ground(u, v) + 0.48,
        v,
        3,
        1 + random() * 2,
        3,
        0xe4f6b2,
        i
      )
    }
  for (let x = 306; x < 426; x += 1.25)
    for (const side of [-1, 1]) {
      const z = 530 + (x - 306) * 0.135 + side * (4.7 + random() * 3)
      props.place(
        pick(['fern', 'meadow', 'wildflowers'] as const),
        x,
        ground(x, z) + 0.42,
        z,
        2.8,
        1.8,
        2.8,
        0xf5ffd9,
        x
      )
      if (x % 10 === 6) props.place('boulder', x, ground(x, z), z, 3.2, 2.4, 3, 0xb5c990, x)
    }
  for (let s = 0; s < length; s += 0.55) {
    const { offset } = frame(s)
    for (const side of [-1, 1]) {
      const p = offset(side * (6.6 + random() ** 2 * 6))
      if (inPaddy(p.x, p.z) || Math.abs(p.x - river(p.z)) < width(p.z) + 24) continue
      const y = ground(p.x, p.z)
      const h = 0.46 + random() ** 2 * 1.18
      props.place(
        'meadow',
        p.x,
        y + h * 0.35,
        p.z,
        2.4,
        h,
        2.4,
        pick([0xfaffdf, 0xbede8a, 0xeafeca, 0x9eca84]),
        s
      )
      if (random() < 0.085)
        props.place(
          pick(['fern', 'branch', 'wildflowers'] as const),
          p.x,
          y + 0.38,
          p.z,
          2.4,
          1.9,
          2,
          0xb8dc85,
          s
        )
    }
  }
  // Continue the forest onto the coarse foothills that frame portrait maps.
  for (let i = 0; i < 4600; i++) {
    const x = i % 2 ? -235 - random() * 390 : 1685 + random() * 390
    const z = -200 + random() * 1030
    if (shore(x) - z < 12) continue
    const r = 17 + random() * 17
    props.place('branch', x, ground(x, z) + r * 0.35, z, r, r, r, 0xa2c8a9, i)
  }
}

// One batch of small, tumbling petals along the lakeside cherry row.
export function petals(scene: T.Scene) {
  const mesh = new T.InstancedMesh(
    new T.CircleGeometry(1, 5),
    new T.MeshBasicMaterial({ color: 0xffd9e3, side: T.DoubleSide }),
    460
  )
  const center = frame(cherryStart + 115).p
  const drops = Array.from({ length: mesh.count }, () => {
    const p = frame(cherryStart + random() * 230).offset(-4 - random() * 13)
    return { p, phase: random() * 10, rate: 0.54 + random() * 0.59 }
  })
  const petal = new T.Object3D()
  petal.scale.set(0.068, 0.042, 1)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.boundingSphere = new T.Sphere(center, 150)
  scene.add(mesh)
  return (time: number, eye: T.Vector3) => {
    mesh.visible = eye.distanceToSquared(center) < 400 ** 2
    if (!mesh.visible) return
    drops.forEach(({ p, phase, rate }, i) => {
      const fall = (phase + time * rate) % 10
      const t = time * 2.7 + phase
      petal.position.set(p.x + Math.sin(t), p.y + 9.4 - fall, p.z - fall * 0.86 + 0.48 * Math.cos(t))
      petal.rotation.set(t, t * rate, phase)
      petal.updateMatrix()
      mesh.setMatrixAt(i, petal.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}
