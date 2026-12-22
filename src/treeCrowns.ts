import { BufferGeometry, Float32BufferAttribute, Int8BufferAttribute, Vector3 as V } from 'three'

// Each form is shared by the forest. Coordinates are relative to the existing
// branch socket and reach, including the shallow aspect of the orchard limbs.
export const crownForms = {
  cedar: 'cedar', youngCedar: 'cedar', cedarBough: 'bough', cedarTip: 'bough',
  maple: 'maple', branch: 'shrub', thicket: 'shrub', sapling: 'sapling',
  sunLeaves: 'shoot', shadeLeaves: 'shoot',
  flowers: 'blossom', blossom: 'blossom', sakuraTip: 'pendant', sakuraFan: 'fan',
  pearLeaves: 'pear', pearBloom: 'pearBloom'
} as const
export type CrownForm = typeof crownForms[keyof typeof crownForms]

const up = new V(0, 1, 0)
function radial(yaw: number, reach: number, rise: number) {
  return new V(Math.cos(yaw) * reach, rise, Math.sin(yaw) * reach)
}

// Each layer draws its wood and foliage together. The growth attribute
// selects the surface and controls flexibility at the attachment and
// additional flutter at the tips.
const wood = 0, twig = 1, needles = 2, sprig = 3, leaf = 4, individual = 5, needle = 6
type Species = 'maple' | 'cherry' | 'cedar' | 'pear'

// Lobes around the petiole at (300, 263) in the top left of sprigs.webp.
export const mapleLobes = [
  [-136, 0], [-65, -17], [-19, -10], [39, -6], [91, 28],
  [48, 23], [93, 112], [21, 40], [-17, 143], [-27, 46],
  [-119, 88], [-54, 18]
]

// The long-lived branches and the small details are disjoint sets of
// triangles. Keep every supporting spray fixed while revealing its tips.
export function crownGeometry(form: CrownForm) {
  const pos: number[] = [], uv: number[] = [], growth: number[] = [], colors: number[] = []
  const branches: number[] = [], tips: number[] = []
  const canopy = form === 'cedar' || form === 'maple' || form === 'blossom' || form === 'shrub' || form === 'sapling'
  const sprays: { centre: V; area: number; start: number; end: number }[] = []
  let seed = 134 + form.charCodeAt(0) * 157 + form.length
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const vary = (amount: number) => (rand() * 2 - 1) * amount
  const aspect = form === 'bough' ? .81 : form === 'shoot' || form === 'fan' || form === 'pendant' ? .49 :
    form === 'pear' || form === 'pearBloom' ? .36 : form === 'blossom' || form === 'maple' ? .68 : 1

  function vertex(p: V, u: number, v: number, kind: number, light: number, flutter = 0, warmth = 1) {
    pos.push(p.x, p.y / aspect, p.z)
    uv.push(u, v)
    colors.push(light * warmth, light, light * (1.5 - .5 * warmth))
    // Use the same function of position on both sides of every fork.
    growth.push(kind, Math.min(1, p.length() * .91), flutter)
  }
  function quad(indices: number[], a: number, b: number, c: number, d: number) {
    indices.push(a, b, d, b, c, d)
  }

  // Carry the ring around each bend. Adjacent segments share vertices so
  // a fork never shows an open cut or a fresh bark seam in silhouette.
  function stem(path: V[], r: number, tip: number, sides = 4) {
    const indices = sides <= 3 || (form === 'cedar' && sides === 4) ? tips : branches
    const axis = path[1].clone().sub(path[0]).normalize()
    const n = new V().crossVectors(axis, Math.abs(axis.y) > .95 ? new V(1, 0, 0) : up).normalize()
    const end = path.length - 1
    for (let j = 0; j <= end; j++) {
      axis.subVectors(path[Math.min(j + 1, end)], path[Math.max(0, j - 1)]).normalize()
      n.addScaledVector(axis, -axis.dot(n)).normalize()
      const t = j / end
      const radius = r + (tip - r) * t
      for (let i = 0; i <= sides; i++) {
        const offset = n.clone().applyAxisAngle(axis, i * Math.PI * 2 / sides)
        const k = pos.length / 3
        vertex(path[j].clone().addScaledVector(offset, radius), i / sides, t, wood, .7 + .24 * t)
        if (j && i) quad(indices, k - sides - 2, k - sides - 1, k, k - 1)
      }
    }
  }

  // Orient the actual stem in each image along the new shoot. The cedar
  // grows diagonally across its tile, the small shoots grow straight up.
  // Curve both sides away from the midrib and twist the ends independently.
  function spray(a: V, direction: V, roll: number, species: Species, small: boolean, light: number, detail = false) {
    const indices = detail ? tips : branches
    const conifer = species === 'cedar'
    // Keep individual leaf and needle clusters small. The longer shoots
    // in the canopy carry several forks, even in the middle distance.
    const fine = small && (!canopy || species === 'cherry' || detail)
    const right = !small ? rand() < .5 : fine ? species === 'cherry' || species === 'pear' : roll > 0
    const kind = fine ? sprig : conifer ? needles : twig
    const lower = fine ? conifer || species === 'pear' : conifer || species === 'cherry'
    // Sample just inside the photographed stem at the vertex attached to
    // the fork. The gaps at the bottom of the atlas cells are unequal.
    const rootU = fine ? (species === 'cherry' ? .479 : .493) :
      conifer ? (right ? .028 : .005) : lower ? (right ? .018 : .027) : .029
    const rootV = fine ? .019 : conifer ? (right ? .028 : .043) : lower ? .11 : .053
    const axis = direction.clone().normalize()
    const across = new V().crossVectors(axis, up).normalize().applyAxisAngle(axis, roll)
    const normal = new V().crossVectors(across, axis)
    const bend = .17 + vary(.12), twist = vary(.42), width = 1 + vary(.18)
    const warmth = 1 + vary(species === 'cherry' ? .055 : .18)
    if (fine && (conifer || species === 'maple')) direction.multiplyScalar(conifer ? .52 : .72)
    const span = direction.length()
    const base = pos.length / 3
    const bright = light * (1 + vary(.23))
    function point(x: number, y: number) {
      const u = fine ? rootU + x * .94 : rootU + (.995 - rootU) * x
      const v = rootV + (.995 - rootV) * y
      const t = fine ? y : conifer ? .62 * x + .47 * y : .97 * x + .12 * y
      const s = fine ? x : conifer ? .53 * y - .47 * x : .52 * y - .21 * x
      const z = bend * t * t + twist * s * t - (conifer ? .94 : .83) * s * s
      const p = a.clone().addScaledVector(direction, t)
        .addScaledVector(across, width * s * span).addScaledVector(normal, z * span)
      vertex(p, (right ? .5 : 0) + u * .5, (lower ? 0 : .5) + v * .5,
        kind, bright * (.67 + .48 * t + .18 * Math.abs(s)), t, warmth)
    }
    if (conifer && !fine) {
      // Fold along the diagonal stem, with the two skirts hanging
      // independently. Four triangles still give the spine an elbow.
      point(0, 0)
      point(1, 0)
      point(1, 1)
      point(0, 1)
      point(.5, .5)
      for (let i = 0; i < 4; i++) indices.push(base + i, base + (i + 1) % 4, base + 4)
    } else {
      const rows = conifer || form === 'shrub' ? 1 : 2
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i < 3; i++) {
          point((fine ? i - 1 : i) * .5, j / rows)
          const k = base + j * 3 + i
          if (i && j) quad(indices, k - 4, k - 3, k, k - 1)
        }
      }
    }
    sprays.push({ centre: a.clone().addScaledVector(direction, .57), area: span * span, start: base, end: pos.length / 3 })
  }

  // Soft new growth spirals around the wood. Each needle has a raised
  // ridge and two tapering faces, with its base locked to the twig.
  function needleSpiral(a: V, b: V, phase: number, light: number, count: number) {
    const axis = b.clone().sub(a)
    const span = Math.min(.13, axis.length())
    axis.normalize()
    const radial = new V().crossVectors(axis, up).normalize().applyAxisAngle(axis, phase)
    const across = new V()
    for (let j = 0; j < count; j++) {
      const t = (j + .5) / count
      const base = a.clone().lerp(b, .29 + .71 * t)
      const length = span * (.42 - .13 * t + .055 * Math.sin(phase + j * 7))
      radial.applyAxisAngle(axis, 2.4)
      across.crossVectors(axis, radial)
      const end = base.clone().addScaledVector(radial, length).addScaledVector(axis, length * (.4 + t))
      const shoulder = base.clone().lerp(end, .28).addScaledVector(radial, .09 * length)
      const k = pos.length / 3
      vertex(base, .5, 0, needle, light * .56)
      for (const sign of [-1, 1]) {
        vertex(shoulder.clone().addScaledVector(across, sign * length * .115), .5, .28, needle, light, .07)
      }
      vertex(end, .5, 1, needle, light * 1.36, .18)
      tips.push(k, k + 1, k + 3, k, k + 3, k + 2)
    }
  }

  // The closest pear leaves are individually cupped around a raised vein.
  function pearLeaf(a: V, dir: V, roll: number, detail: boolean) {
    const across = new V().crossVectors(dir, up).normalize().applyAxisAngle(dir.clone().normalize(), roll)
    const normal = new V().crossVectors(across, dir)
    const base = pos.length / 3
    const brightness = 1.08 + vary(.29)
    const width = dir.length() * (.39 + vary(.054))
    // Both petioles are slightly off-centre in nashi-leaf.webp. Pin a
    // point just inside each stem to the wood, past the transparent margin.
    const midrib = (brightness > 1.1 ? 765 : 260) / 1024
    for (let j = 0; j <= 2; j++) {
      const t = j / 2
      for (let k = -1; k <= 1; k++) {
        const p = a.clone().addScaledVector(dir, t).addScaledVector(across, k * width)
          .addScaledVector(normal, .28 * t * t - .12 * Math.abs(k))
        vertex(p, midrib + k * .24, .02 + .98 * t, leaf, brightness * (.62 + .61 * t), t, 1 + .09 * k)
        const i = base + j * 3 + k + 1
        if (j && k > -1) quad(detail ? tips : branches, i - 4, i - 3, i, i - 1)
      }
    }
  }

  // Individual flowers and lobed leaves at the ends of the low branches
  // give the silhouette depth even when the spray behind is edge-on.
  function terminal(base: V, yaw: number, maple: boolean, light: number) {
    const axis = radial(yaw, 1, Math.sin(yaw * 3.47)).normalize()
    const lateral = new V().crossVectors(axis, up).normalize().applyAxisAngle(axis, yaw * 1.53)
    const normal = new V().crossVectors(lateral, axis)
    const centre = base.clone().addScaledVector(axis, .012)
    stem([base, centre], .0009, .0005, 3)
    // Sample a single blossom from the middle of the flowering twig.
    const u = maple ? 300 : 872, v = maple ? 263 : 327
    const size = (maple ? .00017 : .00015) * (1 + .21 * Math.cos(5.1 * yaw))
    const start = pos.length / 3
    vertex(centre, u / 1254, 1 - v / 1254, individual, light * .68)
    const n = maple ? mapleLobes.length : 15
    for (let j = 0; j < n; j++) {
      const phi = j * 2 * Math.PI / n
      const radius = j % 3 ? 54 : 31
      const [x, y] = maple ? mapleLobes[j] : [radius * Math.cos(phi), radius * Math.sin(phi)]
      const fold = maple ? -.0027 * (x * x + y * y) : .39 * radius
      const p = centre.clone().addScaledVector(lateral, x * size)
        .addScaledVector(axis, y * size).addScaledVector(normal, fold * size)
      vertex(p, (u + x) / 1254, 1 - (v + y) / 1254, individual, light, .21)
      tips.push(start, start + 1 + j, start + 1 + (j + 1) % n)
    }
  }

  // Build sprays on both sides of the limb and around its end. Drooping
  // needles, horizontal maple fans and upright buds have different habits.
  function tuft(a: V, yaw: number, scale: number, rise: number, species: Species, light: number, outer = false) {
    const cedar = species === 'cedar'
    const count = cedar ? 4 : 5
    // The finer shoots share a supporting twig. It stays in silhouette
    // even when a parent spray turns edge-on and fades out.
    const fork = a.clone().add(radial(yaw, scale * .58, scale * rise * .57))
    stem([a, fork], scale * .022, scale * .006, 3)
    if (outer && cedar) needleSpiral(a, fork, yaw, light, 8)
    if (outer && species === 'maple') {
      for (let k = -1; k <= 1; k++) terminal(fork, yaw + k * 1.51, true, light)
    }
    for (let i = 0; i < count; i++) {
      const angle = yaw + (i - (count - 1) / 2) * (cedar ? .51 : .63) + vary(.21)
      const dir = radial(angle, scale * (.91 + vary(.24)), scale * (rise + vary(cedar ? .17 : .41)))
      spray(a, dir, vary(cedar ? .61 : 1.12), species, false, light)
      // Spend the triangles of the last close-up card on the real tips.
      if (i === 0 || (i === count - 1 && (cedar || (outer && species === 'maple')))) continue
      const offshoot = radial(angle + vary(.75), scale * .45, scale * (cedar ? -.34 : .12 + vary(.32)))
      spray(fork, offshoot, vary(1.6), species, true, light, i > 1)
    }
  }

  const origin = new V()
  if (form === 'cedar') {
    // Whorls grow shorter and turn upwards towards the leader. A small
    // spiral offset breaks up horizontal bands seen from below.
    stem([new V(0, -.5, 0), new V(0, .48, 0)], .024, .002, 7)
    for (let i = 0; i < 58; i++) {
      const t = i / 58
      const yaw = i * 2.4 + vary(.34)
      const r = (.323 + vary(.084)) * (1 - .92 * t) ** .76
      const root = new V(0, -.408 + .862 * t + vary(.017), 0)
      const elbow = root.clone().add(radial(yaw, r * .59, r * (.24 * t - .12 + vary(.11))))
      const end = elbow.clone().add(radial(yaw + vary(.28), r * .41, r * (.17 * t + .035)))
      stem([root, elbow, end], .026 * r, .003 * r)
      const light = .61 + .59 * t
      tuft(end, yaw, r * .56, .96 * t - .31, 'cedar', light, t < .75)
      tuft(elbow, yaw + vary(.7), r * .74, .43 * t - .17, 'cedar', light * .84)
    }
    // Narrow upright growth around the leader fills the space between
    // whorls on young trees, especially when looking down from the ridge.
    for (let i = 0; i < 29; i++) {
      const t = i / 29
      const a = new V(0, -.38 + .82 * t, 0)
      const size = .26 - .2 * t
      tuft(a, i * 2.4, size, .49 + .54 * t, 'cedar', .58 + .53 * t)
    }
  } else if (canopy) {
    const sapling = form === 'sapling', shrub = form === 'shrub'
    const species = form === 'blossom' ? 'cherry' : 'maple'
    const count = sapling || shrub ? 11 : 22
    // Distribute the forks up several short leaders inside a broad crown.
    const leaders: V[] = []
    if (!sapling) {
      for (let i = 0; i < 5; i++) {
        const node = radial(i * Math.PI * .4, .103, (i % 3 - 1) * .046)
        stem([origin, node], .016, .009, 5)
        leaders.push(node)
      }
    }
    for (let i = 0; i < count; i++) {
      const t = i / count, yaw = i * 2.4 + vary(.34)
      const r = (.31 + vary(.064)) * (sapling ? 1 - .78 * t : Math.sqrt(1 - t * t))
      const h = sapling ? .075 : (-.23 + .55 * t + vary(.052)) * aspect
      const base = sapling ? new V(0, .19 + .64 * t, 0) : origin
      const root = sapling ? base : leaders[Math.round(yaw / (Math.PI * .4)) % leaders.length]
      const joint = base.clone().add(radial(yaw + vary(.32), r * .59, h * .53 + vary(.044)))
      const tip = base.clone().add(radial(yaw, r, h))
      stem([root, joint, tip], .008, .0018)
      const size = (sapling ? .23 - .09 * t : .232) + vary(.036)
      tuft(tip, yaw, size, .38 * t - .04, species, .62 + .63 * t, true)
      if (!sapling) tuft(joint, yaw + (i % 2 ? 1 : -1), size, .25, species, .52 + .42 * t)
    }
  } else {
    const pear = form === 'pear' || form === 'pearBloom'
    const cedar = form === 'bough'
    const pendant = form === 'pendant'
    const species = cedar ? 'cedar' : form === 'shoot' ? 'maple' : 'cherry'
    const path = [origin]
    for (let i = 1; i <= 5; i++) {
      const t = i / 5
      const lift = cedar ? .51 : pear ? .17 : pendant ? .09 : .21
      const joint = new V(t * .81, lift * t + .052 * Math.sin(t * Math.PI) + vary(.024), vary(.042))
      path.push(joint)
      for (const sign of [-1, 1]) {
        const angle = sign * (1.34 - .79 * t + vary(.52))
        const size = .117 + vary(.042)
        const socket = sign < 0 ? joint.clone().lerp(path[i - 1], .28 + .11 * Math.sin(i * 4)) : joint
        const side = socket.clone().add(radial(angle, size, (cedar ? -.04 : .06) + vary(.084)))
        stem([socket, side], .0048, .0014, 3)
        if (pear) {
          for (let j = 0; j < 7; j++) {
            const yaw = j * 2.4 + angle
            const base = socket.clone().lerp(side, .28 + j * .12)
            pearLeaf(base, radial(yaw, .063 + vary(.021), .025 + vary(.058)), vary(1.3), j % 3 === 1)
          }
          if (form === 'pearBloom') {
            for (let j = 0; j < 3; j++) {
              spray(side, radial(angle + j * 2.4, .105, .096 + vary(.063)), vary(1.6), 'pear', true, 1)
            }
          }
        } else {
          const fall = cedar ? -.59 : pendant ? -.52 : .18
          const length = (cedar ? .219 : .135) * (1.17 - .38 * t)
          const light = .66 + .43 * t
          if (cedar) needleSpiral(socket, side, angle, light, 7)
          else {
            for (let k = 0; k < 3; k++) terminal(side, angle + k * 2.4, species === 'maple', light)
          }
          for (let j = 0; j < 3; j++) {
            const dir = radial(angle + (j - 1) * .85, length, length * (fall + vary(.6)))
            const fine = cedar ? j === 1 : j !== 1
            spray(side, dir, vary(1.58), species, fine, light)
          }
        }
      }
    }
    if (!pear) {
      const end = path[5]
      spray(end, new V(.169, cedar ? -.028 : .07, .042), -.41, species, false, 1.04)
      spray(end, new V(.11, pendant ? -.14 : .048, -.084), .72, species, true, .95)
    }
    stem(path, pear ? .019 : .013, .0027, 6)
  }
  // Bake the open direction as well as the amount of cover. Opposing
  // neighbours cancel out, leaving an outward normal at the canopy edge.
  // Retain the geometric normal separately for masking edge-on cards.
  const shelter = new Int8BufferAttribute(new Int8Array(pos.length / 3 * 4), 4, true)
  const opening = new V(), offset = new V(), bent = new V()
  // The individual blades sit outside the last fork. Use an outward
  // direction there without counting each needle as a separate occluder.
  for (let i = 0; i < shelter.count; i++) {
    if (growth[i * 3] < individual) continue
    bent.fromArray(pos, i * 3)
    bent.y = .3 + Math.abs(bent.y) * aspect
    bent.normalize()
    shelter.setXYZW(i, bent.x, bent.y, bent.z, .72 + .28 * growth[i * 3 + 2])
  }
  for (const { centre, area, start, end } of sprays) {
    let cover = 0
    opening.set(0, 0, 0)
    for (const other of sprays) {
      const d2 = offset.subVectors(centre, other.centre).lengthSq()
      if (d2 >= .16 || d2 === 0) continue
      const solidAngle = other.area / (other.area + 3 * d2)
      const weight = solidAngle * (1 - 6.25 * d2)
      opening.addScaledVector(offset, weight / Math.sqrt(d2))
      cover += weight * (offset.y > 0 ? .36 : 1)
    }
    opening.multiplyScalar(1 / (2 + cover * .38))
    const inverseSpan = 1 / Math.sqrt(area)
    for (let i = start; i < end; i++) {
      // Round the light around each spray. The sheltered side faces
      // the fork, while the tips see more sky between neighbouring sprays.
      offset.fromArray(pos, 3 * i)
      offset.y *= aspect
      offset.sub(centre).multiplyScalar(inverseSpan)
      const exposure = Math.max(0, Math.min(1, (1 + .42 * offset.dot(opening)) / (1 + cover * .045)))
      bent.copy(opening).addScaledVector(offset, .83)
      bent.y += .76
      bent.normalize()
      shelter.setXYZW(i, bent.x, bent.y, bent.z, exposure)
      const light = .39 + .81 * exposure
      colors[3 * i] *= light * (.83 + .23 * exposure)
      colors[3 * i + 1] *= light
      colors[3 * i + 2] *= light * (1.13 - .19 * exposure)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('growth', new Float32BufferAttribute(growth, 3))
  geometry.setAttribute('shelter', shelter)
  geometry.setIndex(branches.concat(tips))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  const detail = new BufferGeometry()
  detail.attributes = { ...geometry.attributes }
  detail.boundingBox = geometry.boundingBox
  detail.setIndex(tips)
  geometry.setIndex(branches)
  return { branches: geometry, tips: detail }
}
