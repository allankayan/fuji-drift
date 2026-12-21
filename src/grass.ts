import { lerp } from './map.ts'
import { airflow, carSpace } from './vehicleLighting.ts'
import { coverage } from './visibility.ts'
import { Box3, DataTexture, FloatType, type Frustum, RGBAFormat, Triangle, Vector3, type WebGLProgramParametersWithUniforms } from 'three'

// Retaining wall caps bridge the gap above the height field. Sample their
// actual triangles so the back slopes stay covered on the outside of bends.
export function plantCap(cap: { positions: number[]; indices: number[] }, seed: number,
  plant: (x: number, y: number, z: number, height: number, yaw: number) => void) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const face = new Triangle(), normal = new Vector3(), root = new Vector3()
  for (let i = 0; i < cap.indices.length; i += 3) {
    face.a.fromArray(cap.positions, 3 * cap.indices[i])
    face.b.fromArray(cap.positions, 3 * cap.indices[i + 1])
    face.c.fromArray(cap.positions, 3 * cap.indices[i + 2])
    face.getNormal(normal)
    const contour = Math.atan2(normal.x, normal.z)
    const count = Math.floor(face.getArea() * 1.65 + random())
    for (let j = 0; j < count; j++) {
      const u = random(), v = random()
      root.copy(face.a).multiplyScalar(1 - Math.max(u, v))
        .addScaledVector(face.b, Math.min(u, v)).addScaledVector(face.c, Math.abs(u - v))
      plant(root.x, root.y, root.z, .59 + .68 * random(), contour + .95 * (random() - .5))
    }
  }
}

// Use the same speed and vehicle transform as the loose petals. The
// pressure field is relative to the chassis so pausing or seeking a replay
// needs no simulation history. The tips spring back behind the rear axle.
export function brushVerge(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.carSpace = { value: carSpace }
  shader.uniforms.airflow = airflow
  shader.vertexShader = `
    uniform mat4 carSpace;
    uniform float airflow;
    vec3 brush(vec3 foot, float height) {
      vec3 p = (carSpace * vec4(foot,1.)).xyz;
      if (abs(p.x)>3. || abs(p.z)>9. || abs(p.y)>1.7) return vec3(0.);
      float contact = length(max(abs(p.xz)-vec2(.88,2.24),0.));
      float press = 1.-smoothstep(.0,.54,contact);
      float wake = airflow*smoothstep(-2.8,.7,p.z)*(1.-smoothstep(2.4,8.7,p.z));
      wake *= 1.-smoothstep(.86,2.87,abs(p.x));
      float side = clamp(p.x*3.,-1.,1.)*(.46*press+(.26+.12*sin(2.3*p.z))*wake);
      vec3 push = vec3(side,-max(.97*press,.27*wake),.31*wake);
      return (push*mat3(carSpace)) * max(0.,height);
    }
  ` + shader.vertexShader
}

// Keep stems rooted at full size. Stagger the transition by plant so
// overlapping clumps don't lose the same samples along a visible line.
export function fadePlants(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.coverage = coverage
  const varying = 'varying vec2 plantFade;\n'
  shader.vertexShader = varying + `
    void setPlantFade(vec2 rootXZ, float range, float innerWeight) {
      float seed = fract(dot(rootXZ,vec2(.7147,.371)));
      float weight = 1.-smoothstep(.54+.14*seed,.9+.1*seed,range);
      plantFade = vec2(innerWeight*weight,seed);
    }
  ` + shader.vertexShader
  // Apply after the atlas alpha test. The reduced-resolution pass has
  // no MSAA, so use the same rotating threshold as the tree transitions.
  shader.fragmentShader = varying + 'uniform vec2 coverage;\n' + shader.fragmentShader.replace(
    '#include <alphahash_fragment>',
    `#include <alphahash_fragment>
     if (coverage.x > 0.) diffuseColor.a *= plantFade.x;
     else if (plantFade.x < 1.) {
       float noise = 52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)));
       if (fract(noise+coverage.y+plantFade.y) >= plantFade.x) discard;
     }`
  )
}

// Match each elevation grid exactly, including its shared tile boundaries.
// Keep building clearance separate from the path and water clearance.
// Otherwise interpolation can erase the grass in narrow gaps between them.
export const landStep = 2.5
export class GrassMap {
  readonly x: number
  readonly z: number
  readonly step: number
  readonly width: number
  readonly height: number
  readonly data: Float32Array
  readonly grid: DataTexture
  readonly origin: Vector3
  highest = -Infinity

  constructor(x: number, z: number, step: number, width: number, height: number) {
    this.x = x
    this.z = z
    this.step = step
    this.width = width
    this.height = height
    this.data = new Float32Array(width * height * 4)
    // Both the cedar roots and the grass use the final terrain samples.
    // Fill the CPU array during construction, then upload it only once.
    this.grid = new DataTexture(this.data, width, height, RGBAFormat, FloatType)
    this.grid.needsUpdate = true
    this.origin = new Vector3(x, z, step)
  }

  set(x: number, z: number, y: number, color: { r: number; g: number }, clearance: number) {
    this.highest = Math.max(this.highest, y)
    const k = 4 * ((x - this.x) / this.step + ((z - this.z) / this.step) * this.width)
    this.data[k] = y
    // Signed brightness preserves the different greens of forest and field.
    this.data[k + 1] = color.g > color.r ? color.g : -color.r
    this.data[k + 2] = Math.min(clearance, this.step * 2)
    this.data[k + 3] = this.step * 2
  }

  // Stamp the actual footprints before planting. Tree clearances include
  // extra space around paths and trunks where grass should still grow.
  clear(x: number, z: number, halfWidth: number, halfDepth: number, angle = 0, building = false) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const r = Math.hypot(halfWidth, halfDepth) + this.step * 2
    const left = Math.max(0, Math.floor((x - r - this.x) / this.step))
    const top = Math.max(0, Math.floor((z - r - this.z) / this.step))
    for (let j = top; j < this.height && this.z + j * this.step <= z + r; j++) {
      for (let i = left; i < this.width && this.x + i * this.step <= x + r; i++) {
        const dx = this.x + i * this.step - x,
          dz = this.z + j * this.step - z
        const d = Math.max(Math.abs(c * dx - s * dz) - halfWidth, Math.abs(s * dx + c * dz) - halfDepth)
        const k = 4 * (j * this.width + i) + (building ? 3 : 2)
        this.data[k] = Math.min(this.data[k], d)
      }
    }
  }

  // The terrain triangles share the NW–SE diagonal. The shader below uses
  // the same interpolation as these individually planted roadside tufts.
  elevation(x: number, z: number) {
    return this.sample(x, z, 0)
  }

  canPlant(x: number, z: number, radius: number) {
    if (x < this.x || x > this.x + (this.width - 1) * this.step ||
        z < this.z || z > this.z + (this.height - 1) * this.step) return false
    return this.sample(x, z, 1) > .04 && this.sample(x, z, 2) > radius && this.sample(x, z, 3) > radius
  }

  private sample(x: number, z: number, channel: number) {
    const u = (x - this.x) / this.step,
      v = (z - this.z) / this.step
    const i = Math.min(this.width - 2, Math.floor(u)),
      j = Math.min(this.height - 2, Math.floor(v))
    const dx = u - i,
      dz = v - j
    const k = 4 * (j * this.width + i) + channel
    const a = this.data[k],
      b = this.data[k + 4 * (this.width + 1)]
    return dx > dz
      ? lerp(a, b, dz) + (dx - dz) * (this.data[k + 4] - a)
      : lerp(a, b, dx) + (dz - dx) * (this.data[k + 4 * this.width] - a)
  }

  // A steep cut has much more surface area than its footprint. Place extra
  // roots on both triangles in proportion to the actual rise.
  banks(plant: (x: number, z: number, height: number, level: number, angle: number) => void) {
    let seed = 134
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const data = this.data
    for (let j = 0; j < this.height - 1; j++)
      for (let i = 0; i < this.width - 1; i++) {
        const a = 4 * (j * this.width + i),
          b = a + 4 * (this.width + 1)
        for (const c of [a + 4, a + 4 * this.width]) {
          const rise = Math.hypot(data[c] - data[a], data[b] - data[c])
          if (rise < 0.82 * this.step) continue
          const east = c === a + 4
          const sx = east ? data[c] - data[a] : data[b] - data[c]
          const sz = east ? data[b] - data[c] : data[c] - data[a]
          const contour = Math.atan2(sx, -sz)
          const count = Math.ceil((rise > this.step * 1.6 ? 2.1 : 1.35) * this.step * rise)
          for (let n = 0; n < count; n++) {
            const u = random(),
              v = random()
            const lo = Math.min(u, v),
              hi = Math.max(u, v)
            const sample = (k: number) => data[a + k] * (1 - hi) + data[b + k] * lo + data[c + k] * (hi - lo)
            if (sample(1) < 0.025 || Math.min(sample(2), sample(3)) < 0.3 || sample(0) < 0.1) continue
            const x = this.x + (i + (east ? hi : lo)) * this.step
            const z = this.z + (j + (east ? lo : hi)) * this.step
            plant(x, z, 0.7 + random() * 0.55, sample(0), contour + (random() - 0.5) * 0.37)
          }
        }
      }
  }
}

// Only submit cells which can enter the view radius. Both the camera
// and the jittered root can be anywhere within their respective cells.
export function grassCells(spacing: number, reach: number) {
  const radius = reach / spacing
  const limit = Math.ceil(radius)
  const cells: number[] = []
  for (let z = -limit; z <= limit; z++) {
    for (let x = -limit; x <= limit; x++) {
      const dx = Math.max(0, Math.abs(x) - 1)
      const dz = Math.max(0, Math.abs(z) - 1)
      if (dx * dx + dz * dz < radius * radius) cells.push(x, z)
    }
  }
  return new Int16Array(cells)
}

// Each block has two 32-bit words. Clip the two ground triangles against
// the planting thresholds, then mark every cell touched by their bounds.
// The exact jittered root, species and clearance test stay in the shader.
export const blockSize = 8
export type PlantingArea = (x0: number, x1: number, z0: number, z1: number, low: number, high: number) => void

// Clip once per terrain triangle, sharing the result across all rings.
export function bakePlanting(map: GrassMap, layers: PlantingArea[]) {
  const { x, z, width, height, step, data } = map
  // Coordinates within a triangle are barycentric weights of b and c.
  // Leave a margin for float interpolation at the clearance boundaries.
  const limits = [.029, .0049, .1199, .1199]
  const polygon = new Float64Array(16), scratch = new Float64Array(16)
  function mark(a: number, b: number, c: number, u: number, v: number) {
    let count = 3, source = polygon, target = scratch
    source[0] = source[1] = source[3] = source[4] = 0
    source[2] = source[5] = 1
    for (let channel = 0; channel < 4; channel++) {
      const p = data[a + channel], q = data[b + channel], r = data[c + channel]
      const limit = limits[channel]
      if (Math.min(p, q, r) >= limit) continue
      if (Math.max(p, q, r) < limit) return
      let n = 0
      let i = source[2 * count - 2], j = source[2 * count - 1]
      let d = p + i * (q - p) + j * (r - p) - limit
      for (let k = 0; k < count; k++) {
        const s = source[2 * k], t = source[2 * k + 1]
        const e = p + s * (q - p) + t * (r - p) - limit
        if ((e >= 0) !== (d >= 0)) {
          target[n++] = i + (s - i) * (d / (d - e))
          target[n++] = j + (t - j) * (d / (d - e))
        }
        if (e >= 0) {
          target[n++] = s
          target[n++] = t
        }
        i = s
        j = t
        d = e
      }
      if (!n) return
      count = n / 2
      const swap = source
      source = target
      target = swap
    }
    const east = c === a + 4
    let x0 = Infinity, z0 = Infinity, y0 = Infinity, x1 = -Infinity, z1 = -Infinity, y1 = -Infinity
    for (let k = 0; k < count; k++) {
      const s = source[2 * k], t = source[2 * k + 1]
      const px = u + step * (east ? s + t : s)
      const pz = v + step * (east ? s : s + t)
      const y = data[a] + s * (data[b] - data[a]) + t * (data[c] - data[a])
      x0 = Math.min(x0, px)
      x1 = Math.max(x1, px)
      z0 = Math.min(z0, pz)
      z1 = Math.max(z1, pz)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    for (const layer of layers) layer(x0, x1, z0, z1, y0, y1)
  }
  for (let j = 0; j < height - 1; j++)
    for (let i = 0; i < width - 1; i++) {
      const a = 4 * (j * width + i), b = a + 4 * (width + 1)
      mark(a, b, a + 4, x + i * step, z + j * step)
      mark(a, b, a + 4 * width, x + i * step, z + j * step)
    }
}

// On the 20-unit hill grid one bit covers an entire block. It still
// generates the same individual plants, with a coarser early rejection.
function plantingGrid(map: GrassMap, spacing: number, coarse: boolean) {
  const { x, z, width, height, step } = map
  const inset = coarse ? .05 / blockSize : .05
  const stride = spacing * blockSize
  const left = Math.floor(x / stride), top = Math.floor(z / stride)
  const cols = Math.ceil((x + step * (width - 1)) / stride) - left
  const rows = Math.ceil((z + step * (height - 1)) / stride) - top
  const mask = new Uint32Array(2 * cols * rows)
  // Planting is clipped above water. Round the visibility bounds outwards
  // in 1/64-unit steps, allowing a coarser scale for unusually tall maps.
  // The actual roots still sample the full-precision terrain triangles.
  const unit = Math.max(1 / 64, (map.highest + 1) / 65535)
  const levels = new Uint16Array(mask.length)
  for (let k = 0; k < levels.length; k += 2) levels[k] = 65535
  const mark: PlantingArea = (x0, x1, z0, z1, y0, y1) => {
    // Roots are inset by at least .07 of a cell at both ends.
    const first = Math.floor(x0 / spacing + inset), last = Math.floor(x1 / spacing - inset)
    if (last < first) return
    const low = Math.max(0, Math.floor((y0 - .01) / unit))
    const high = Math.ceil((y1 + .01) / unit)
    const end = Math.floor(z1 / spacing - inset)
    for (let j = Math.floor(z0 / spacing + inset); j <= end; j++) {
      const row = ((j >> 3) - top) * cols - left
      for (let i = first >> 3; i <= last >> 3; i++) {
        const begin = Math.max(0, first - i * 8), stop = Math.min(8, last + 1 - i * 8)
        const bits = (1 << stop) - (1 << begin)
        const k = 2 * (row + i)
        mask[k + ((j & 4) >> 2)] |= bits << ((j & 3) * 8)
        levels[k] = Math.min(levels[k], low)
        levels[k + 1] = Math.max(levels[k + 1], high)
      }
    }
  }
  return { mask, levels, unit, cols, rows, left, top, mark }
}

export function grassBlocks(map: GrassMap, spacing: number, reach: number, padding: number,
  previous = 0, layers?: PlantingArea[]) {
  const stride = spacing * blockSize
  const offsets = grassCells(stride, reach)
  const blocks = new Int16Array(offsets.length)
  const roots = new Int16Array(offsets.length * blockSize ** 2)
  const box = new Box3()
  const coarse = map.step > landStep
  const { mask, levels, unit, cols, rows, left, top, mark } = plantingGrid(map, coarse ? stride : spacing, coarse)
  if (layers) layers.push(mark)
  else bakePlanting(map, [mark])
  function collect(eye: Vector3, frustum: Frustum) {
    const cx = Math.floor(eye.x / stride), cz = Math.floor(eye.z / stride)
    let count = 0
    for (let k = 0; k < offsets.length; k += 2) {
      const u = cx + offsets[k], v = cz + offsets[k + 1]
      const col = (coarse ? u >> 3 : u) - left, row = (coarse ? v >> 3 : v) - top
      if (col < 0 || row < 0 || col >= cols || row >= rows) continue
      const index = 2 * (row * cols + col)
      if (coarse) {
        const bit = (v & 7) * 8 + (u & 7)
        if (!(mask[index + (bit >> 5)] & (1 << (bit & 31)))) continue
      } else if (!(mask[index] | mask[index + 1])) continue
      const x = u * stride, z = v * stride
      const low = levels[index] * unit, high = levels[index + 1] * unit
      if (previous > 0) {
        const dx = Math.max(eye.x - x, x + stride - eye.x)
        const dz = Math.max(eye.z - z, z + stride - eye.z)
        const dy = Math.max(eye.y - low, high - eye.y)
        if (dx * dx + dy * dy + dz * dz < (previous * .46) ** 2) continue
      }
      box.min.set(x, low, z)
      box.max.set(x + stride, high, z + stride)
      if (box.distanceToPoint(eye) > reach || !frustum.intersectsBox(box.expandByScalar(padding))) continue
      blocks[count++] = u * blockSize
      blocks[count++] = v * blockSize
    }
    return count / 2
  }
  function populate(eye: Vector3, frustum: Frustum) {
    const count = collect(eye, frustum)
    let n = 0
    for (let k = 0; k < count * 2; k += 2) {
      const x = blocks[k], z = blocks[k + 1]
      const index = 2 * (((z >> 3) - top) * cols + (x >> 3) - left)
      for (let half = 0; half < 2; half++) {
        let bits = coarse ? -1 : mask[index + half]
        while (bits) {
          const bit = 31 - Math.clz32(bits & -bits)
          roots[n++] = x + (bit & 7)
          roots[n++] = z + 4 * half + (bit >> 3)
          bits &= bits - 1
        }
      }
    }
    return n / 2
  }
  return { blocks, collect, roots, populate, bytes: mask.byteLength + levels.byteLength }
}

export const groundGLSL = `
  uniform sampler2D groundGrid;
  uniform vec3 gridOrigin;
  vec4 groundAt(vec2 grid, out vec2 slope) {
    ivec2 cellId = ivec2(floor(grid));
    vec2 f = fract(grid);
    vec4 a = texelFetch(groundGrid,cellId,0);
    vec4 b = texelFetch(groundGrid,cellId+ivec2(1),0);
    bool east = f.x>f.y;
    vec4 c = texelFetch(groundGrid,cellId+(east ? ivec2(1,0) : ivec2(0,1)),0);
    slope = (east ? vec2(c.x-a.x,b.x-c.x) : vec2(b.x-c.x,c.x-a.x))/gridOrigin.z;
    return mix(a,b,min(f.x,f.y)) + abs(f.x-f.y)*(c-a);
  }
`

// Jitter and species depend only on the world cell, never its position
// in the compacted list.
export const grassUniforms = groundGLSL + `
  uniform vec2 ring;
  attribute vec2 cellOffset;
  vec3 hashCell(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q += dot(q,q.yxz+33.33);
    return fract((q.xxy+q.yzz)*q.zyx);
  }
`
export const grassRoot = `
  float spacing = ring.x;
  vec2 id = cellOffset;
  vec2 relative = (id+.5)*spacing-cameraPosition.xz;
  if (length(relative) > reach+spacing) {
    gl_Position=vec4(2.,2.,2.,1.); return;
  }
  vec3 seed = hashCell(id);
  vec2 xz = (id + .07 + .86*seed.xy)*spacing;
  vec2 grid = (xz-gridOrigin.xy)/gridOrigin.z;
  ivec2 cellId = ivec2(floor(grid));
  if(any(lessThan(grid,vec2(0.))) || any(greaterThanEqual(cellId,textureSize(groundGrid,0)-1))) {
    gl_Position=vec4(2.,2.,2.,1.); return;
  }
  vec2 slope;
  vec4 surface = groundAt(grid,slope);
  surface.z = min(surface.z,surface.w);
  vec4 root = vec4(xz.x,surface.x,xz.y,0.);
  float dist = distance(cameraPosition,root.xyz);
  if(surface.y <= .005 || surface.z <= .12 || dist >= reach || dist < ring.y*.46 || surface.x < .03) {
    gl_Position=vec4(2.,2.,2.,1.); return;
  }
  float angle = seed.z*6.283185;
  vec2 axis = vec2(cos(angle),sin(angle));
  float inset = smoothstep(.08,.52,surface.z)*smoothstep(.0,.06,surface.y);
  float growth = .83+.32*sin(xz.x*.58+xz.y*.21)+.21*sin(xz.y*.87-xz.x*.16)+.28*seed.x;
  float innerWeight = ring.y>0. ? smoothstep(ring.y*.46,ring.y*.85,dist) : 1.;
`
export const grassVertex = grassRoot + `
  // Keep the basal layer dense even on exposed slopes. Near ridges
  // follow the contour, leaving the seed heads upright across the grade.
  float grade = length(slope);
  if(grade>.73) axis = normalize(vec2(-slope.y,slope.x)+axis*.66);
  float moisture = texture2D(patchMap,xz*.086).r;
  float drift = texture2D(patchMap,xz*.024).r;
  float tufts = mix(.56,1.32,moisture)*(.83+.38*seed.y);
  root.w = (.59+.12*spacing)*mix(tufts,growth,.32)*inset;
  float diameter = min(1.67*spacing,root.w*(1.04+.72*seed.z));
  flower = step(.67,seed.x*.64+.56*drift+.28*(moisture-.5));
`
