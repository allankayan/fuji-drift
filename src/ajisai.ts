import * as T from 'three'

// One potted Hydrangea macrophylla. Keep the low branches below the
// flowers, with pairs of toothed, folded leaves on opposing nodes. The
// distant index stops before the individual florets. Both levels share
// their exact flower centres, vertex data, silhouette and wind motion.
export function hydrangeaPot() {
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    index: number[] = []
  const up = new T.Vector3(0, 1, 0)
  const radial = (a: number) => new T.Vector3(Math.cos(a), 0, Math.sin(a))
  function vertex(p: T.Vector3, tile: number, u: number, v: number, c: T.Color, light: number) {
    pos.push(p.x, p.y, p.z)
    uv.push(((tile % 2) + 0.012 + 0.976 * u) * 0.5, (Number(tile < 2) + 0.012 + 0.976 * v) * 0.5)
    tint.push(c.r * light, c.g * light, c.b * light)
  }
  function quad(row: number, reverse = false) {
    const d = pos.length / 3 - 1,
      a = d - row - 1
    if (reverse) index.push(a, d, a + 1, a, d - 1, d)
    else index.push(a, a + 1, d, a, d, d - 1)
  }

  const heads: { center: T.Vector3; axis: T.Vector3; radius: number; pink: boolean }[] = []
  for (let i = 0; i < 10; i++) {
    const angle = 2.4 * i
    const direction = radial(angle)
    const length = i === 0 ? 0.37 : i <= 5 ? 0.218 + 0.064 * Math.sin(7.84 * i) : 0.07
    const root = direction.clone().multiplyScalar(0.086).setY(-0.383)
    const top = direction
      .clone()
      .multiplyScalar(i === 0 ? 0.047 : 0.247 + 0.049 * Math.cos(4 * i))
      .setY(length)
    const green = new T.Color(0xc9d497)
    const stalk = (t: number) =>
      root
        .clone()
        .lerp(top, t)
        .addScaledVector(direction, 0.045 * Math.sin(t * Math.PI))
    for (let j = 0; j <= 3; j++) {
      for (let k = 0; k <= 4; k++) {
        const p = stalk(j / 3).addScaledVector(radial((k * Math.PI) / 2), 0.0062 - j * 0.0008)
        vertex(p, 2, 0.48 + 0.009 * k, 0.12 + 0.17 * j, green, 0.78)
        if (j && k) quad(5, true)
      }
    }
    const flower = i <= 5
    for (let j = 0; j < 3; j++)
      for (const s of [-1, 1]) {
        const centre = stalk(0.325 + j * 0.233)
        const phase = 3.817 * i + j * 1.58 + s
        const axis = radial(angle + j * 1.52 + 0.37 * Math.sin(phase)).multiplyScalar(s)
        const perp = axis.clone().cross(up)
        const len = (0.208 + 0.05 * Math.sin(phase)) * (flower ? 1 : 1.16)
        const slope = 0.19 + 0.18 * j + 0.26 * Math.cos(phase)
        const dye = new T.Color(j === 2 ? 0xeef4b1 : 0xaabd8f)
        for (let v = 0; v <= 4; v++)
          for (let u = -1; u <= 1; u++) {
            const t = v / 4,
              width = len * 0.367 * u
            const rise =
              t * (slope - t * 0.55) +
              0.13 * Math.sin(t * Math.PI) +
              0.14 * Math.abs(u) +
              0.072 * u * Math.sin(phase + t)
            const p = centre
              .clone()
              .addScaledVector(axis, t * len)
              .addScaledVector(perp, width)
            p.y += len * rise
            vertex(
              p,
              2,
              0.5 + u * 0.463,
              t,
              dye,
              (0.51 + 0.27 * t + 0.095 * j) * (1 + 0.23 * Math.cos(phase))
            )
            if (u > -1 && v) quad(3)
          }
      }
    if (flower)
      heads.push({
        center: top,
        axis: direction
          .clone()
          .setY(i === 0 ? 2.54 : 0.56 + 0.37 * Math.sin(angle * 5))
          .normalize(),
        radius: 0.104 + 0.025 * Math.cos(2.58 * i),
        pink: i === 2 || i === 5
      })
  }
  const white = new T.Color(0xfffdff)
  for (const { center, axis, radius, pink } of heads) {
    const side = axis.clone().cross(up).normalize()
    const front = axis.clone().cross(side)
    // Project the whole flower head onto a domed core. Continue the
    // surface under the rim so it has volume in a low, lateral view.
    const tip = pos.length / 3
    vertex(center.clone().addScaledVector(axis, radius), +pink, 0.5, 0.5, white, 1)
    for (let j = 1; j <= 4; j++) {
      const theta = 0.557 * j,
        r = Math.sin(theta),
        h = Math.cos(theta)
      const scale = [0, 0.19, 0.346, 0.44, 0.487][j]
      for (let k = 0; k <= 10; k++) {
        const u = Math.cos((k * Math.PI) / 5),
          v = Math.sin((k * Math.PI) / 5)
        const p = center.clone().addScaledVector(axis, h * radius)
        p.addScaledVector(side, r * radius * u).addScaledVector(front, r * radius * v)
        vertex(p, +pink, 0.5 + u * scale, 0.5 + v * scale, white, 0.68 + 0.076 * h + 0.13 * p.y)
        if (!k) continue
        const d = pos.length / 3 - 1
        if (j === 1) index.push(tip, d - 1, d)
        else quad(11, true)
      }
    }
  }
  const count = index.length
  for (const { center, axis, radius, pink } of heads) {
    const side = axis.clone().cross(up).normalize()
    const front = axis.clone().cross(side)
    for (let i = 0; i < 44; i++) {
      // Golden angle spacing along the curved inflorescence.
      const a = i * 2.399963,
        y = 1 - ((i + 0.5) * 1.31) / 44,
        r = Math.sqrt(1 - y * y)
      const n = axis
        .clone()
        .multiplyScalar(y)
        .addScaledVector(side, r * Math.cos(a))
        .addScaledVector(front, r * Math.sin(a))
      const x = n.clone().cross(front).normalize(),
        z = n.clone().cross(x)
      const floret = center.clone().addScaledVector(n, radius * (0.985 + 0.052 * Math.sin(4.17 * i)))
      const size = radius * (0.227 + 0.055 * Math.sin(i * 1.12))
      const c = pink ? new T.Color(1.69, 0.84, 0.83) : new T.Color(0.86, 0.95, 1.04)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const p = floret
            .clone()
            .addScaledVector(x, j * size)
            .addScaledVector(z, k * size)
          p.addScaledVector(n, (j * j + k * k) * size * 0.21)
          vertex(
            p,
            3,
            0.5 + 0.484 * j,
            0.5 + 0.484 * k,
            c,
            (0.83 + 0.18 * y) * (0.95 + 0.18 * Math.cos(1.48 * i))
          )
          if (j > -1 && k > -1) quad(3, true)
        }
    }
  }
  const full = new T.BufferGeometry()
  full.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  full.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  full.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  full.setIndex(index)
  full.computeVertexNormals()
  const distant = new T.BufferGeometry()
  distant.attributes = { ...full.attributes }
  distant.setIndex(full.index)
  distant.setDrawRange(0, count)
  return { full, distant }
}
