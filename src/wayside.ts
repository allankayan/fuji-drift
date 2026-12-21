import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ambientCaster } from './ambientOcclusion.ts'
import { Props, V } from './geometry.ts'
import { Joinery } from './joinery.ts'
import { castShade } from './light.ts'
import { ground } from './map.ts'
import { bed, waysideAtlas, waysideSurface } from './materials.ts'
import { lantern, nameBoard, torii } from './shrine.ts'

// Match the Joinery cells, but use the packed PBR scan only on the lakeside
// shrine. Keep one draw for stone, painted and bare wood, rope and fittings.
function waysideMaterial() {
  const mat = new T.MeshStandardMaterial({
    map: waysideAtlas,
    normalMap: waysideSurface,
    vertexColors: true,
    side: T.DoubleSide
  })
  mat.customProgramCacheKey = () => 'wayside'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.weather = { value: bed }
    const vars = 'varying vec2 finishId; varying vec3 localPos;\n'
    shader.vertexShader =
      vars +
      'attribute vec2 cell;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        finishId = cell;
        localPos = position;`
      )
    shader.fragmentShader =
      vars +
      'uniform sampler2D weather;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 st = mod(vMapUv,2.) - 1.;
        vec2 atlas = .5 * finishId + .023 + .454 * (1.-abs(st));
        // Derive the footprint before the mirror seam. Reflect both tangent
        // axes as well, so dents stay recessed on alternate repeats.
        vec2 dx = -.454 * sign(st) * dFdx(vMapUv), dy = -.454 * sign(st) * dFdy(vMapUv);
        vec4 surface = vec4(.5,.5,.84,.5);
        bool brass = finishId.x > 1.5 && finishId.y > .5;
        if (finishId.x < 1.5) {
          vec3 pigment = textureGrad(map,atlas,dx,dy).rgb;
          surface = textureGrad(normalMap,atlas,dx,dy);
          if (finishId.x < .5 && finishId.y > .5) {
            // Water works its way down the grain and collects above
            // the iron sleeves. Chip to the underlying bare wood there.
            vec2 grain = vMapUv * vec2(3.2,1.36);
            float loss = texture2D(weather,grain).r + .41*texture2D(weather,grain*3.1).r;
            loss += .065 + .17*(1.-smoothstep(2.,3.7,localPos.y));
            float wear = smoothstep(.96,1.07,loss);
            vec2 raw = atlas + vec2(.5,-.5);
            vec3 wood = textureGrad(map,raw,dx,dy).rgb;
            pigment = mix(pigment * vec3(1.55,1.24,1.1),wood*vec3(.87,1.48,2.1),wear);
            surface = mix(surface,textureGrad(normalMap,raw,dx,dy),wear);
            surface.b = max(.43,surface.b);
          }
          if (finishId.x > .5 && finishId.y > .5) {
            pigment = mix(pigment,vec3(.235,.217,.19),.38);
          }
          if (finishId.x > .5 && finishId.y < .5) {
            pigment = mix(pigment,vec3(dot(pigment,vec3(.3,.6,.1))),.36);
          }
          diffuseColor.rgb *= pigment * (.76 + .48 * surface.a);
        } else if (!brass && localPos.y > 6.7) {
          // Narrow striations along each lay of the rice straw.
          diffuseColor.rgb *= .67 + .64*texture2D(weather,vMapUv*vec2(4.,8.)).r;
        }
        // Occlusion beneath the veranda and at the feet of the gate and lanterns.
        vec2 q = vec2(abs(localPos.x),localPos.z);
        float post = length(q-vec2(5.34,3.));
        float plinth = max(abs(q.x-7.65),abs(q.y-7.72));
        float base = min(post-.84,plinth-1.28);
        float shade = smoothstep(.0,.91,base+max(0.,localPos.y)*.86);
        float porch = smoothstep(.7,3.7,-localPos.z) * (1.-smoothstep(4.5,6.,localPos.y));
        diffuseColor.rgb *= mix(.37,1.,shade) * (1.-.33*porch);
      `
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = brass ? .38 : surface.b;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = brass ? .54 : 0.;')
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 slope = (surface.rg*2.-1.) * -sign(st);
        normal = normalize(tbn * vec3(slope, sqrt(max(.01,1.-dot(slope,slope)))));
      `
        )
  }
  return mat
}

const bronze = 0xc79954
function gate(b: Joinery) {
  torii(b)
  for (const sign of [-1, 1]) {
    // Moulded surround and corner nails on the gilt name board.
    b.box(0.74 * sign, 9.56, 3.93, 0.115, 2.52, 0.13, 'wood', 0xb69771)
    b.box(0, 9.56 + sign * 1.17, 3.94, 1.64, 0.125, 0.15, 'wood', 0xc7ab85)
    for (const end of [-1, 1]) {
      b.add(new T.SphereGeometry(0.052, 8, 5).translate(0.74 * sign, 9.56 + end * 1.17, 4.01), 'brass', bronze)
    }
    const x = 5.34 * sign
    // Blackened iron ferrules with rolled lips and raised bolt heads.
    for (const [y, r] of [
      [0.5, 0.79],
      [1.84, 0.75]
    ]) {
      b.round(x - sign * y * 0.039, y, 3, r, r, 0.074, 'brass', 0x635b4b, 1, 28)
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 6
        b.add(
          new T.SphereGeometry(0.045, 6, 4).translate(x - sign * y * 0.039 + r * Math.sin(a), y, 3 + r * Math.cos(a)),
          'brass',
          0xa48d68
        )
      }
    }
    // Turn the rice-straw rope around the post at the mortise.
    for (let j = 0; j < 3; j++)
      b.add(
        new T.TorusGeometry(0.637, 0.058, 5, 24).rotateX(Math.PI / 2).translate(sign * 5.02, 8.03 + j * 0.116, 3),
        'plain',
        j === 1 ? 0xb8874e : 0xcbac73
      )
    for (let i = 0; i < 4; i++)
      b.add(
        new T.TorusGeometry(0.147, 0.044, 5, 14)
          .rotateY(Math.PI / 2)
          .translate(sign * (4.88 + i * 0.083), 8.09 + i * 0.032, 3.669),
        'plain',
        0xbfa26e
      )
    const lamp = 7.65 * sign
    lantern(b, lamp)
    // Stepped stone drip edge, lotus collar and a recessed bronze light box.
    b.box(lamp, 3.31, 7.72, 2.47, 0.138, 2.47, 'stone', 0xc6bda8, 1, 8, (p) => {
      p.y += 0.14 * p.x * p.x * p.z * p.z
    })
    b.round(lamp, 4.09, 7.72, 0.39, 0.33, 0.13, 'stone')
    b.add(new T.SphereGeometry(0.39, 16, 10).scale(1, 1.09, 1).translate(lamp, 4.42, 7.72), 'moss')
    b.round(lamp, 4.81, 7.72, 0.171, 0.033, 0.24, 'stone')
    b.box(lamp, 2.63, 7.72, 0.76, 0.82, 0.76, 'brass', 0x382d22)
    for (let i = -1; i <= 1; i++) b.box(lamp + i * 0.23, 2.63, 8.12, 0.042, 0.8, 0.046, 'brass', bronze)
  }
  // Exposed lower lip of the cap follows the same camber as the lintel.
  b.box(0, 11.06, 3, 17.13, 0.098, 1.47, 'wood', 0x96765e, 1, 32, (p) => {
    p.y += 0.68 * (p.x / 9) ** 2 + 0.17 * (p.x / 9) ** 8
  })
}

function sanctuary(b: Joinery) {
  // Deep-set lattice doors behind a narrow, open veranda.
  b.box(0, 0.35, -7, 11.24, 0.75, 8.6, 'stone', 0xb3ada0)
  b.box(0, 0.86, -7, 11.5, 0.34, 9, 'wood')
  b.box(0, 3.26, -7.55, 9.7, 4.6, 6.56, 'wood', 0x957f6c)
  for (let i = 0; i < 3; i++) b.box(0, 0.08 + i * 0.32, -1.34 - i * 0.47, 5.46, 0.46, 0.54, 'stone', 0xddd2bb)
  for (let i = -2; i < 2; i++) {
    const u = (i + 0.5) * 2.34
    b.box(u, 3.51, -4.24, 2.28, 2.58, 0.18, 'plain', 0x1e1b19)
    for (let j = -2; j <= 2; j++) {
      b.box(u + j * 0.4, 3.49, -4.08, 0.105, 2.55, 0.14, 'wood', 0xffedd4, 1.38)
      b.box(u, 3.49 + j * 0.45, -4.095, 2.26, 0.085, 0.12, 'wood', 0xffedd4, 1.23)
    }
    for (const side of [-1, 1]) b.box(u + side * 1.105, 3.06, -4.01, 0.12, 4.11, 0.22, 'wood', 0xfff0d7, 1.3)
    b.box(u, 1.68, -4.19, 2.03, 0.86, 0.21, 'wood')
    for (const y of [1.15, 2.18, 4.81, 5.16]) b.box(u, y, -3.96, 2.36, 0.16, 0.22, 'wood', 0xffedd7, 1.35)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.box(side * 4.86, 3.08, -4.56 - i * 0.74, 0.17, 4.24, 0.12, 'wood')
    for (const x of [2.54, 5.01]) {
      b.round(side * x, 3.03, -2.97, 0.176, 0.162, 4.08, 'wood', 0xffe6ca, 1.75)
      b.round(side * x, 1.28, -2.97, 0.206, 0.2, 0.44, 'brass', 0x675644)
      for (let j = 0; j < 3; j++)
        b.box(side * x, 4.89 + j * 0.21, -2.97, 0.57 + j * 0.37, 0.21, 0.56 + j * 0.38, 'wood', 0xffecd4, 1.32)
    }
    for (let j = 0; j < 6; j++) b.box(side * (2.88 + j * 0.45), 1.53, -2.79, 0.084, 1, 0.12, 'wood')
    b.box(side * 4.1, 2.05, -2.79, 3.22, 0.16, 0.25, 'wood', 0xffe9cf, 1.6)
    b.box(side * 4.1, 1.31, -2.79, 3.22, 0.1, 0.18, 'wood')
  }
  // Offering chest, slotted top and bell pull.
  b.box(0, 1.47, -2.56, 2.84, 0.92, 1.2, 'wood', 0xffdfb5, 1.35)
  for (let i = -6; i <= 6; i++) b.box(i * 0.234, 1.97, -2.56, 0.148, 0.13, 1.34, 'wood')
  for (const y of [1.16, 1.88]) b.box(0, y, -1.93, 3.05, 0.14, 0.17, 'wood', 0xffe5c4, 1.8)
  for (const side of [-1, 1]) b.box(1.36 * side, 1.51, -1.89, 0.16, 0.79, 0.13, 'brass', bronze)
  b.round(0, 4.89, -2.67, 0.37, 0.14, 0.56, 'brass', bronze)
  b.round(0, 4.62, -2.67, 0.39, 0.39, 0.094, 'brass', bronze)
  b.round(0, 3.53, -2.67, 0.065, 0.065, 2.12, 'plain', 0xe3bd81)
  b.round(0, 2.48, -2.67, 0.166, 0.064, 0.43, 'plain', 0xbe854b)
  roof(b)
}

// Both pitches, the raised seams and the exposed rafter ends share a
// profile. The corners sweep up, the middle dips below the ridge line.
function roof(b: Joinery) {
  const tile = 0x85878a
  const lift = (x: number, t: number) => 5.84 + 2.32 * Math.max(0, t) ** 1.8 + 0.65 * (x / 7.26) ** 4 * (1 - 0.46 * t)
  for (const side of [-1, 1]) {
    const z = (t: number) => -7 + side * 5.86 * (1 - t)
    b.box(0, 0, z(0.5), 14.52, 0.38, 5.86, 'stone', tile, 1, 24, (p) => {
      p.y += lift(p.x, 0.5 - (side * p.z) / 5.86)
    })
    for (let i = 0; i < 10; i++) {
      const t = i / 10
      b.box(0, 0, z(t), 14.58, 0.081, 0.13, 'stone', tile, 1, 24, (p) => {
        p.y += lift(p.x, t) + 0.17
      })
    }
    b.box(0, 0, z(0), 14.6, 0.24, 0.19, 'wood', 0xb79471, 1, 24, (p) => {
      p.y += lift(p.x, 0) - 0.26
    })
    for (let i = -16; i <= 16; i++) {
      const x = i * 0.443
      b.box(x, lift(x, 0) - 0.45, z(0.16), 0.14, 0.19, 1.96, 'wood', 0xe8c299, 1, 1, (p) => {
        p.y -= side * p.z * 0.14
      })
      b.box(x, lift(x, 0) - 0.58, z(0), 0.137, 0.16, 0.06, 'brass', 0xb59a69)
      // Raised tile ribs and rounded end caps along the eaves.
      b.box(x, 0, z(0.5), 0.115, 0.127, 5.86, 'stone', 0x97969a, 1, 8, (p) => {
        p.y += lift(x, 0.5 - (side * p.z) / 5.86) + 0.238
      })
      b.add(
        new T.CylinderGeometry(0.104, 0.104, 0.18, 10).rotateX(Math.PI / 2).translate(x, lift(x, 0) + 0.2, z(0)),
        'stone',
        0xb4b0a7
      )
    }
    // Close the gable under the slates.
    for (const end of [-1, 1]) {
      b.box(end * 4.77, 0, z(0.5), 0.23, 1, 5.86, 'wood', 0x907359, 1, 8, (p) => {
        p.y = p.y < 0 ? 5.32 : lift(4.77, 0.5 - (side * p.z) / 5.86) - 0.12
      })
      b.box(end * 7.24, 0, z(0.5), 0.23, 0.38, 5.86, 'wood', 0x997450, 1, 8, (p) => {
        p.y += lift(7.24, 0.5 - (side * p.z) / 5.86) - 0.155
      })
    }
  }
  b.box(0, 0, -7, 14.95, 0.36, 0.51, 'stone', tile, 1, 24, (p) => {
    p.y += lift(p.x, 1) + 0.32
  })
  for (const side of [-1, 1]) b.box(side * 7.26, 8.96, -7, 0.42, 0.71, 0.67, 'stone', 0xa3a19b)
}

function terrace(b: Joinery, props: Props, origin: T.Group) {
  const world = (u: number, y: number, v: number) => new V(u, y, v).applyMatrix4(origin.matrix)
  // Stagger the retaining courses under the platform and cap them with moss.
  b.box(0, -6.14, -3, 20.86, 11.86, 21.88, 'stone', 0x817872)
  for (let row = 0; row < 8; row++) {
    const count = 8 + (row % 2)
    for (let i = 0; i < count; i++) {
      const u = 21.45 * ((i + 0.5) / count - 0.5)
      const y = -0.96 - 1.42 * row
      for (const side of [-1, 1]) {
        const tint = 0xc3bbac,
          size = 21.45 / count - 0.034
        b.box(u, y, -3 + side * 10.92, size, 1.38, 0.67, 'stone', tint, 0.74 + 0.21 * Math.sin(u + row))
        b.box(side * 10.47, y, u - 3, 0.59, 1.38, size, 'stone', tint, 0.78 + 0.19 * Math.sin(u - row))
      }
    }
  }
  b.box(0, -0.21, -3, 21.6, 0.41, 22.4, 'moss', 0xd3cdb3)
  // The footpath wears through the moss. Dip each tread slightly and
  // vary the height and front edge along its joints.
  for (let row = -2; row < 4; row++) {
    const count = row % 2 ? 3 : 4
    for (let i = 0; i < count; i++) {
      const x = 8.5 * ((i + 0.5) / count - 0.5)
      b.box(
        x,
        -0.084,
        row * 1.52 + 1.91,
        8.5 / count - 0.035,
        0.25,
        1.49,
        'stone',
        0xccc1ac,
        0.9 + 0.14 * Math.sin(i + 3 * row),
        4,
        (p) => {
          p.y += 0.013 * Math.cos(4 * p.x + row) + 0.002 * (x + p.x) ** 2
        }
      )
    }
  }
  for (let i = 0; i < 6; i++) {
    const z = 8.61 + i * 0.88,
      y = 0.025 - 0.32 * i
    let left = -4.5
    for (let j = 0; j < 3; j++) {
      const right = j === 2 ? 4.5 : 3 * j - 1.5 + 0.51 * Math.cos(i * 2.7 + j * 3)
      const x = (left + right) / 2
      const step = b.box(x, y - 0.31, z, right - left - 0.034, 0.62, 0.9, 'stone', 0xd2c6af, 1, 8, (p) => {
        p.y += 0.004 * (p.x + x) ** 2 + 0.013 * Math.cos(p.x * 3 + i) - 0.065 * Math.max(0, p.z)
        p.z += 0.021 * Math.sin(p.x * 5 + i + j)
      })
      const { position, color } = step.attributes
      for (let k = 0; k < position.count; k++) {
        const ao = position.getY(k) < y - 0.21 ? 0.28 : 1
        color.setXYZ(k, ao * color.getX(k), ao * color.getY(k), ao * color.getZ(k))
      }
      left = right
    }
    for (const side of [-1, 1])
      b.box(side * 4.97, y - 0.155, z, 0.91, 0.89, 0.87, 'moss', 0xeee7d9, 1, 3, (p) => {
        p.y -= p.z * 0.33
      })
  }
  for (const side of [-1, 1]) {
    // Break the lake skyline with uneven clusters of leaves behind
    // the two side gardens. Keep the centre of the approach open.
    for (let i = 0; i < 5; i++) {
      const p = world(side * (8.66 + 0.85 * Math.sin(i)), 0, -3.6 - i * 2.01)
      const height = 1.95 + 0.84 * Math.cos(1.34 * i + side)
      props.place('branch', p.x, p.y + height * 0.38, p.z, 2.03, height, 2.26, 0xcdde95, i * 0.72)
    }
    for (let i = 0; i < 17; i++) {
      const p = world(side * (5.2 + 0.49 * Math.cos(i * 3.47)), 0.04, 7.74 - i * 0.57)
      const r = 0.38 + 0.21 * Math.sin(2.4 * i + side)
      props.place('wallMoss', p.x, p.y, p.z, r, 0.42 * r, r * 1.35, 0xc3ca84, i)
      if (i % 3 === 0) props.place('swordFern', p.x, p.y, p.z, 0.47, 0.47, 0.54, 0xcbd881, i + side)
    }
    for (let i = 0; i < 10; i++) b.box(side * 10.42, 0.09, 7.1 - i * 2.24, 0.78, 0.39, 2.22, 'moss')
    for (let i = 0; i < 14; i++) {
      const u = side * (8.1 + 1.12 * Math.sin(i * 1.79))
      const p = world(u, 0, 5.7 - i * 1.23)
      const size = 1.27 + 0.44 * Math.sin(i * 4.13 + side)
      props.place(i % 4 === 0 ? 'satsuki' : 'satsukiBuds', p.x, p.y - 0.08, p.z, size, size * 0.84, size, 0xefebc9, i)
      props.place('swordFern', p.x + side * 0.23, p.y, p.z + 0.22, 0.73, 0.68, 0.73, 0xcac582, i)
    }
  }
  // Windblown petals gather on the cherry side of the paving.
  for (let i = 0; i < 320; i++) {
    const x = -4.11 + 8.22 * ((i * 0.618034) % 1) ** 2
    const p = world(x, 0.066 + 0.002 * x * x, 7.13 - 8.2 * ((i * 0.3871) % 1))
    props.place('fallenPetal', p.x, p.y, p.z, 0.048, 1, 0.031, i % 3 ? 0xffdbdb : 0xecadaf, i)
  }
}

export function hillsideGate(props: Props) {
  const x = 1255,
    z = 511,
    angle = 2.86
  const root = new T.Group()
  root.scale.setScalar(0.51)
  root.position.set(x, ground(x, z) + 3.36, z)
  root.rotation.y = angle
  root.updateMatrix()
  const b = new Joinery()
  gate(b)
  nameBoard(root)
  sanctuary(b)
  terrace(b, props, root)
  const mesh = new T.Mesh(mergeGeometries(b.pieces), waysideMaterial())
  mesh.castShadow = mesh.receiveShadow = true
  mesh.layers.enable(1)
  root.add(mesh)
  props.details.add(root)
  ambientCaster(mesh)
  castShade(x, z, 9, 0.86)
  props.planting.reserve(x, z, 7)
  props.cover.terrain.clear(x, z, 5.6, 6, angle, true)
}
