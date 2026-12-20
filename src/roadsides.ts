import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Grid, Props, V, color } from './geometry.ts'
import { artworkReady, guardrail, mirrorPaint, retainingWall, terrain, weathered } from './materials.ts'
import { frame, ground, nearby, rails, smooth } from './map.ts'

// Give the cut stones real profiles in cross-light. Bake once after loading,
// including in the shadow mesh. The colour and relief repeat at identical UVs.
let relief: Uint8ClampedArray | undefined
const resolution = 96
function carve(mesh: T.Mesh, side: number, rows: number) {
  if (!relief) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = resolution
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    const reliefMap = retainingWall.normalMap!
    if (!reliefMap.flipY) ctx.setTransform(1, 0, 0, -1, 0, resolution)
    ctx.drawImage(reliefMap.image as CanvasImageSource, 0, 0, resolution, resolution)
    relief = ctx.getImageData(0, 0, resolution, resolution).data
  }
  const g = mesh.geometry
  const { position, uv, normal } = g.attributes
  const point = new V(),
    direction = new V()
  const wrap = (u: number) => Math.floor((u - Math.floor(u)) * resolution) % resolution
  for (let i = 0; i < position.count; i++) {
    const h = relief[4 * (wrap(uv.getX(i)) + resolution * wrap(1 - uv.getY(i))) + 3] / 255
    const edge = Math.min(1, (i % rows) * 0.62, (rows - 1 - (i % rows)) * 0.65)
    const depth = (0.16 - 0.32 * h) * edge * side
    point.fromBufferAttribute(position, i).addScaledVector(direction.fromBufferAttribute(normal, i), depth)
    position.setXYZ(i, point.x, point.y, point.z)
  }
  g.computeVertexNormals()
}

function railings(scene: T.Scene, props: Props) {
  // Distance inwards from the post, height and ambient occlusion on a
  // rolled W beam. Rounded noses leave a thin highlight along each ridge.
  const folds = [
    [0.105, 0.542, 0.53],
    [0.08, 0.54, 0.69],
    [0.077, 0.556, 0.71],
    [0.111, 0.56, 0.78],
    [0.181, 0.601, 0.98],
    [0.191, 0.615, 1],
    [0.191, 0.648, 0.99],
    [0.184, 0.658, 0.82],
    [0.116, 0.721, 0.63],
    [0.11, 0.734, 0.61],
    [0.11, 0.766, 0.74],
    [0.116, 0.78, 0.85],
    [0.184, 0.843, 0.96],
    [0.191, 0.853, 1],
    [0.191, 0.886, 1],
    [0.181, 0.899, 1],
    [0.111, 0.94, 0.9],
    [0.077, 0.944, 0.8],
    [0.08, 0.96, 0.78],
    [0.105, 0.958, 0.64]
  ]
  for (const { start, run, side, offset } of rails) {
    const sheet = new Grid(folds.length)
    const row = frame(start).p.y < 60 ? 1 : offset > 8 ? 0 : side > 0 ? 2 : 3
    for (let i = 0; i <= run; i++) {
      const section = frame(start + i)
      const p = section.offset(side * offset)
      const yaw = Math.atan2(-section.dir.z, section.dir.x)
      if (i % 4 === 0 || i === run) {
        props.place('box', p.x, p.y + 0.09, p.z, 0.145, 1.7, 0.15, 0x92938d, yaw)
        props.place('fitting', p.x, p.y + 0.94, p.z, 0.158, 0.031, 0.16, 0x6a6b63, yaw)
        const axis = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), section.right)
        for (const dx of [-0.076, 0.076]) {
          const bolt = section.offset(side * (offset - 0.119)).addScaledVector(section.dir, dx)
          for (const y of [0.683, 0.817]) {
            props.place('peg', bolt.x, p.y + y, bolt.z, 0.054, 0.107, 0.054, 0x765741, axis)
            const head = bolt.clone().addScaledVector(section.right, -side * 0.055)
            props.place('peg', head.x, p.y + y, head.z, 0.033, 0.016, 0.033, 0xb6b0a1, axis)
          }
        }
        if (i % 12 === 0) {
          const across = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), section.dir)
          props.place('pole', p.x, p.y + 1, p.z, 0.059, 0.4, 0.059, 0x94897b)
          for (const [size, depth, tint] of [
            [0.205, 0.07, 0x423e37],
            [0.186, 0.079, 0xe7dcb0],
            [0.159, 0.087, 0xff9834]
          ])
            props.place('pole', p.x, p.y + 1.17, p.z, size, depth, size, tint, across)
        }
      }
      const undulation = 0.012 * Math.sin(i * 0.68) + 0.019 * Math.sin(i * 0.18)
      for (const [inset, y, shade] of folds) {
        const q = section.offset(side * (offset - inset))
        sheet.add(
          q.x,
          q.y + y + undulation,
          q.z,
          color(0xfffdf5, shade),
          i / 6,
          (row + 0.025 + (0.95 * (y - 0.54)) / 0.42) / 4
        )
      }
      // Sparse patches of weeds, seeded by distance so changing the plants
      // does not change the layout of any other part of the course.
      if (Math.sin(i * 0.51 + start) + 0.6 * Math.cos(3.43 * i) < -0.71) continue
      for (let j = 0; j < 3; j++) {
        const a = i * 43.13 + j * 31.83 + start
        const base = section
          .offset(side * (offset - 0.55 + 0.97 * Math.cos(a)))
          .addScaledVector(section.dir, 0.45 * Math.sin(2.27 * a))
        const h = 0.32 + 0.39 * Math.cos(a * 0.5) ** 2
        const y = props.cover.terrain.elevation(base.x, base.z)
        const plant = j === 0 ? 'foxtail' : i % 5 === 3 ? 'buttercup' : j === 2 ? 'fleabane' : 'woodFern'
        props.place(plant, base.x, y + 0.39 * h, base.z, h * 1.17, h, h, 0xf2f9d1, a)
      }
    }
    const rail = sheet.mesh(scene, guardrail)
    rail.castShadow = true
    rail.layers.enable(1)
  }
}

export function roadsides(scene: T.Scene, props: Props) {
  railings(scene, props)
  // The cut face leans back from the shoulder. Return its grassy cap
  // into the existing hillside without disturbing the road grade.
  for (const [x, z, side, run, height] of [
    [1317, 421, 1, 93, 4.7],
    [316, 342, -1, 142, 5.3],
    [136, 442, 1, 96, 3.8],
    [206, 267, 1, 75, 3.2],
    [740, 212, -1, 46, 3],
    [966, 228, -1, 68, 2.7]
  ]) {
    const start = nearby(x, z).s
    const rows = 25
    const face = new Grid(rows),
      cap = new Grid(4)
    for (let n = 0; n <= 6 * run; n++) {
      const i = n / 6
      const { offset, p } = frame(start + i)
      const rise =
        height *
        Math.min(1, i / 12, (run - i) / 12) *
        (0.93 + 0.07 * Math.cos(i * 0.28) + 0.015 * Math.sin(i * 3.1) + 0.016 * Math.sin(i * 7.42))
      const toe = 8.15 + 0.18 * Math.sin(i * 0.72)
      for (let j = 0; j < rows; j++) {
        const t = j / (rows - 1)
        const dy = rise * t
        const ledge = 0.146 * Math.cos(i * 1.52 + dy * 1.1) * Math.sin(t * Math.PI)
        const q = offset(side * (toe + dy * 0.36 + ledge))
        const y = p.y - 0.55 + dy
        const u = 0.255 * i + 0.105 * Math.sin(i * 0.65) + 0.039 * Math.cos(dy * 2.7 + i)
        const v = 0.26 * dy + 0.074 * Math.sin(i * 0.92 + dy * 0.43) + 0.028 * Math.cos(i * 2.7)
        const shade =
          (0.72 + 0.16 * Math.cos(0.67 * i + dy * 0.91) + 0.15 * Math.sin(0.31 * i - dy * 1.2)) *
          (0.42 + 0.67 * smooth(dy, 0, 1.3))
        face.add(q.x, y, q.z, color(t > 0.88 ? 0xc3d89e : 0xfffcf8, shade), u, v)
        if (dy < 0.48 || n % 2 || j % 2) continue
        const angle = n * 12.761 + j * 75.17
        const patch = Math.cos(angle * 5.27) + 0.56 * Math.cos(i * 0.79 + dy * 1.8)
        if (patch > 1.08 || (j === 2 && patch > -0.32)) {
          const r = 0.22 + 0.46 * Math.cos(angle * 0.81) ** 2
          const base = offset(side * (toe + dy * 0.36 + ledge - 0.1))
          props.place('woodFern', base.x, y + 0.23 * r, base.z, 1.34 * r, r, 1.2 * r, 0xcbdfaf, angle)
          if (patch > 1.31) {
            props.place('riverStone', q.x, y - 0.06, q.z, r * 0.94, r * 0.64, r * 1.29, 0x849161, angle)
          }
        }
      }
      if (n % 6) continue
      const base = offset(side * (toe - 0.31 - 0.26 * Math.cos(i * 2.52)))
      const foot = props.cover.terrain.elevation(base.x, base.z)
      const h = 0.46 + 0.39 * Math.cos(i * 4.2) ** 2
      if (i % 3 === 0) props.place('swordFern', base.x, foot + 0.03, base.z, h, h, h, 0xc0c199, i * 0.61)
      props.place(
        i % 5 ? 'woodFern' : 'buttercup',
        base.x,
        foot + h * 0.32,
        base.z,
        h * 1.27,
        h,
        h,
        0xd3deb6,
        i * 1.13
      )
      if (i % 3) props.place('riverStone', base.x, foot - 0.04, base.z, h, h * 0.49, h * 0.88, 0xb0a891, i)
      let previous: T.Vector3 | undefined
      for (const t of [0, 0.25, 0.6, 1]) {
        const q = offset(side * (toe + rise * 0.36 + 8 * t))
        const natural = ground(q.x, q.z)
        const y = T.MathUtils.lerp(p.y + rise - 0.55, natural - 0.36, t)
        cap.add(q.x, y, q.z, color(0x86aa37))
        // The cap is above the height field, so root its grass on the
        // same cross-section as the mesh, all the way back to the hill.
        q.y = y
        if (previous) {
          const steps = Math.ceil(previous.distanceTo(q) / 0.62)
          for (let k = 0; k < steps; k++) {
            const root = previous.clone().lerp(q, (k + 0.5) / steps)
            props.cover.add(
              root.x,
              root.z,
              k % 2 ? 'grass' : 'sedge',
              0.58 + 0.19 * Math.sin(i * 1.4 + k * 3.1),
              root.y - 0.07
            )
          }
        }
        previous = q
        if (t === 0 && rise > 0.65) {
          const size = 0.64 + 0.26 * Math.sin(i * 3.63)
          props.place(
            i % 4 ? 'woodFern' : 'foxtail',
            q.x,
            y + 0.31 * size,
            q.z,
            1.34 * size,
            size,
            size,
            0xebefbe,
            i * 1.73
          )
          if (i % 2) props.place('riverStone', q.x, y - 0.13, q.z, 1.42, 0.51, 1.37, 0x82934e, i)
        }
        // Let the understorey spill over the lip beneath the cedar trunks.
        if (t === 0 && x === 316 && rise > 1.5) {
          const fan = offset(side * (toe + rise * .36 - .12))
          const size = 1.07 + .46 * Math.cos(i * 1.229)
          props.place('swordFern', fan.x, y - .06, fan.z, size, size * 1.14, size, 0xc3d696, i * .73)
          if (Math.cos(i * 1.52) > -.24)
            props.place('fern', q.x, y + .09, q.z, 1.88 * size, size, 1.6 * size, 0xd4e7a5, i)
          else
            props.place('shadeLeaves', q.x, y, q.z, size * 1.52, size, size, 0xcad3b7, i * 1.37)
        }
        if (t === 0.25 && rise > 1.5) {
          // Root the taller shrubs uphill from the ferns, in small
          // colonies interrupted by gaps along the top of the cut.
          const patch = Math.cos(i * .49) + .42 * Math.sin(i * 1.694)
          const size = 1.42 + .37 * patch + .38 * Math.sin(i * 3.77)
          if (x === 316 && patch > .61)
            props.place('hydrangea', q.x, y + .29 * size, q.z, 1.14 * size, size, size, 0xf2e5fc, i)
          else if (patch > -.51)
            props.place('scrub', q.x, y + .33 * size, q.z, 1.57 * size, size, 1.42 * size, 0xb9c698, i)
          else
            props.place('woodFern', q.x, y + .31 * size, q.z, 1.88 * size, size, size, 0xcde3ae, i)
          if (i % 8 === 0 && (x !== 316 || i % 24 === 0)) {
            props.planting.banks.push({ x: q.x, y, z: q.z })
          }
        }
      }
    }
    const wall = face.mesh(scene, retainingWall)
    wall.castShadow = true
    wall.layers.enable(1)
    artworkReady.then(() => carve(wall, side, rows))
    cap.mesh(scene, terrain)
  }
}
// One small backward-facing camera serves all the convex traffic mirrors.
// Only update it on the approach to a bend.
export function mirrors(scene: T.Scene, props: Props) {
  const target = new T.WebGLRenderTarget(256, 256)
  target.texture.colorSpace = T.SRGBColorSpace
  // At this distance a whole car is less than a pixel wide in the mirror.
  const eye = new T.PerspectiveCamera(100, 1, 0.6, 160)
  // Share the paint reflection's skyline and add the road and car. At
  // 256px we can omit grass, flower beds, small branches and other mirrors.
  eye.layers.set(1)
  eye.layers.enable(2)
  const glass = new T.MeshBasicMaterial({ map: target.texture })
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.stain = { value: weathered.map }
    shader.fragmentShader =
      'uniform sampler2D stain;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float dust = texture2D(stain, vMapUv).g;
      float edge = smoothstep(.33,.51,length(vMapUv-.5));
      diffuseColor.rgb *= (.81 + .3*dust)*(1.-.52*edge);
      diffuseColor.rgb += vec3(.083,.084,.085)*dust*(.5+edge);
    `
      )
  }
  const disc = new T.SphereGeometry(0.65, 56, 20, 0, Math.PI * 2, 0, Math.PI / 2)
  disc.scale(1, 0.27, 1)
  disc.rotateX(Math.PI / 2)
  const { position, uv } = disc.attributes
  for (let i = 0; i < position.count; i++) {
    // Radial compression near the rim, with a horizontal reversal.
    const scale = 0.74 - position.getZ(i) * 0.97
    uv.setXY(i, 0.5 - position.getX(i) * scale, 0.5 + position.getY(i) * scale)
  }
  const mirrors: { housing: T.Mesh; facing: T.Vector3; range: number }[] = []
  const shell = new T.LatheGeometry(
    [
      [0, -0.213],
      [0.31, -0.207],
      [0.34, -0.185],
      [0.59, -0.121],
      [0.672, -0.06],
      [0.706, -0.014],
      [0.715, 0.094],
      [0.728, 0.097],
      [0.73, 0.12],
      [0.718, 0.145],
      [0.686, 0.15],
      [0.653, 0.12],
      [0.65, 0.083]
    ].map(([r, h]) => new T.Vector2(r, h)),
    56
  ).rotateX(Math.PI / 2)
  // The rolled front of the visor projects further out over the crown.
  const visor = new T.CylinderGeometry(0.751, 0.735, 0.42, 44, 1, true, 1.63, 2.0 * (Math.PI - 1.63))
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.203)
  const brim = visor.attributes.position
  for (let i = 0; i < brim.count; i++) {
    if (brim.getZ(i) > 0.1) brim.setZ(i, 0.167 + 0.39 * brim.getY(i))
  }
  visor.computeVertexNormals()
  const bracket = new T.CylinderGeometry(0.124, 0.124, 0.43, 18).translate(0, 0, -0.34)
  const mountArt = mergeGeometries([shell, visor, bracket])
  const black = new T.MeshPhongMaterial({ color: 0x2a2926, specular: 0x505054, shininess: 11 })
  const rings = mergeGeometries([
    new T.TorusGeometry(0.663, 0.027, 9, 56).translate(0, 0, 0.124),
    new T.CylinderGeometry(0.136, 0.136, 0.065, 18).translate(0, 0.14, -0.34),
    new T.CylinderGeometry(0.136, 0.136, 0.065, 18).translate(0, -0.14, -0.34),
    new T.CylinderGeometry(0.11, 0.11, 0.21, 14).rotateX(Math.PI / 2).translate(0, 0, -0.228)
  ])
  const post = new T.CylinderGeometry(0.078, 0.084, 4.1, 18)
  function mount(p: T.Vector3, facing: T.Vector3, range = 100) {
    const housing = new T.Mesh(mountArt, mirrorPaint)
    housing.position.copy(p).addScaledVector(facing, 0.34)
    housing.lookAt(housing.position.clone().add(facing))
    const stem = new T.Mesh(post, mirrorPaint)
    stem.position.copy(p).y -= 1.79
    stem.castShadow = stem.receiveShadow = housing.castShadow = housing.receiveShadow = true
    const trim = new T.Mesh(rings, black)
    trim.receiveShadow = true
    const mirror = new T.Mesh(disc, glass)
    mirror.position.z = 0.123
    housing.add(mirror, trim)
    scene.add(housing, stem)
    for (const t of [-1, 1]) {
      const axis = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), facing)
      const u = new V(0.711 * t, 0.16, 0.11).applyQuaternion(housing.quaternion).add(housing.position)
      props.place('peg', u.x, u.y, u.z, 0.048, 0.048, 0.048, 0x51372b, axis)
      props.place('peg', p.x, p.y - 0.098 + t * 0.154, p.z, 0.168, 0.044, 0.168, 0xa8a491)
    }
    mirrors.push({ housing, facing, range })
  }
  for (const [x, z, side] of [
    [102, 388, -1],
    [389, 317, 1],
    [182, 214, -1],
    [138, 595, -1],
    [1310, 453, -1],
    [1106, 531, 1]
  ]) {
    const s = nearby(x, z).s
    const p = frame(s).offset(side * (x === 1310 ? 8.65 : 7.6))
    props.place('pole', p.x, p.y + 0.043, p.z, 0.32, 0.55, 0.32, 0x868579)
    for (const h of [0.72, 0.93, 2.41, 2.62])
      props.place('peg', p.x, p.y + h, p.z, 0.169, 0.085, 0.169, 0xf2e5b7)
    p.y += 3.4
    // Bisect the two approaches so the mirror serves either direction.
    const toRoad = (delta: number) =>
      frame(s + delta)
        .p.add(new V(0, 1.35, 0))
        .sub(p)
        .normalize()
    const facing = toRoad(-14).add(toRoad(14)).normalize()
    mount(p, facing)
  }
  // The short lake lane meets the main road at an angle. Aim across the
  // junction, and refresh its small reflection only from the near approach.
  const x = 402.1,
    z = 758.7
  const y = props.cover.terrain.elevation(x, z)
  props.place('pole', x, y + 0.13, z, 0.42, 0.49, 0.42, 0x908679)
  for (const h of [0.72, 0.94, 2.92]) props.place('pole', x, y + h, z, 0.17, 0.108, 0.17, 0xf5edce)
  mount(new V(x, y + 3.51, z), new V(-0.49, -0.16, -0.86).normalize(), 44)
  const ray = new V()
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  const bounds = new T.Sphere(new V(), 0.75)
  const last = new V(Infinity, 0, 0)
  let updated = -Infinity
  return (renderer: T.WebGLRenderer, camera: T.Camera) => {
    // Include the first view of the shrine bend, but don't render mirrors off screen.
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    let nearest = 100 ** 2
    let active
    for (const mirror of mirrors) {
      bounds.center.copy(mirror.housing.position)
      const d = bounds.center.distanceToSquared(camera.position)
      if (ray.subVectors(camera.position, bounds.center).dot(mirror.facing) <= 0) continue
      if (d >= nearest || d > mirror.range ** 2 || !frustum.intersectsSphere(bounds)) continue
      nearest = d
      active = mirror
    }
    if (active) {
      const { housing, facing } = active
      // A tiny reflected image does not need a full second scene pass
      // every frame. Refresh immediately on a seek or a new bend.
      const now = performance.now()
      const travel = last.distanceToSquared(camera.position)
      if (eye.position.equals(housing.position) && (travel < 0.06 || (travel < 36 && now - updated < 75)))
        return
      last.copy(camera.position)
      updated = now
      eye.position.copy(housing.position)
      eye.lookAt(ray.subVectors(eye.position, camera.position).reflect(facing).add(eye.position))
      const pending = renderer.shadowMap.needsUpdate
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      renderer.shadowMap.needsUpdate = pending
    }
  }
}
