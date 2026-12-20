import { lerp } from './map.ts'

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
  highest = -Infinity

  constructor(x: number, z: number, step: number, width: number, height: number) {
    this.x = x
    this.z = z
    this.step = step
    this.width = width
    this.height = height
    this.data = new Float32Array(width * height * 4)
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
    const u = (x - this.x) / this.step,
      v = (z - this.z) / this.step
    const i = Math.min(this.width - 2, Math.floor(u)),
      j = Math.min(this.height - 2, Math.floor(v))
    const dx = u - i,
      dz = v - j
    const k = 4 * (j * this.width + i)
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

// Each ring is a stable world lattice. Moving the eye recycles only the
// outermost rows, where the blades have already faded out.
export const grassUniforms = `
  uniform sampler2D groundGrid;
  uniform vec3 gridOrigin;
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
  vec2 id = floor(cameraPosition.xz/spacing) + cellOffset;
  // Most ring roots are out of frame. Reject them before fetching
  // elevation or doing the more expensive wind and skylight work.
  vec2 relative = (id+.5)*spacing-cameraPosition.xz;
  float front = dot(relative,-vec2(viewMatrix[0].z,viewMatrix[2].z));
  float side = abs(dot(relative,vec2(viewMatrix[0].x,viewMatrix[2].x)));
  float margin = 1.5+spacing*(2.+projectionMatrix[0].x)+abs(viewMatrix[1].z)*reach;
  if (front+margin < side*projectionMatrix[0].x) {
    gl_Position=vec4(2.,2.,2.,1.); return;
  }
  vec3 seed = hashCell(id);
  vec2 xz = (id + .07 + .86*seed.xy)*spacing;
  relative = xz-cameraPosition.xz;
  vec2 grid = (xz-gridOrigin.xy)/gridOrigin.z;
  ivec2 cellId = ivec2(floor(grid));
  if(any(lessThan(grid,vec2(0.))) || any(greaterThanEqual(cellId,textureSize(groundGrid,0)-1))) {
    gl_Position=vec4(2.,2.,2.,1.); return;
  }
  vec2 f = fract(grid);
  vec4 a = texelFetch(groundGrid,cellId,0);
  vec4 b = texelFetch(groundGrid,cellId+ivec2(1),0);
  bool east = f.x>f.y;
  vec4 c = texelFetch(groundGrid,cellId+(east ? ivec2(1,0) : ivec2(0,1)),0);
  vec4 surface = mix(a,b,min(f.x,f.y)) + abs(f.x-f.y)*(c-a);
  surface.z = min(surface.z,surface.w);
  vec4 root = vec4(xz.x,surface.x,xz.y,0.);
  float dist = distance(cameraPosition,root.xyz);
  if(surface.y <= .005 || surface.z <= .12 || dist >= reach || dist < ring.y*.46 || surface.x < .03) {
    gl_Position=vec4(2.,2.,2.,1.); return;
  }
  vec2 slope = (east ? vec2(c.x-a.x,b.x-c.x) : vec2(b.x-c.x,c.x-a.x))/gridOrigin.z;
  float angle = seed.z*6.283185;
  vec2 axis = vec2(cos(angle),sin(angle));
  float inset = smoothstep(.08,.52,surface.z)*smoothstep(.0,.06,surface.y);
  float growth = .83+.32*sin(xz.x*.58+xz.y*.21)+.21*sin(xz.y*.87-xz.x*.16)+.28*seed.x;
  float rise = ring.y>0. ? smoothstep(ring.y*.46,ring.y*.85,dist) : 1.;
`
export const grassVertex = grassRoot + `
  // Follow the contour on steep slopes so wide tufts never hang in the air.
  if(dot(slope,slope)>.32) axis = normalize(vec2(-slope.y,slope.x)+axis*.47);
  // The viewing angle is relative to the local slope. At a grazing
  // angle the tufts merge into a continuous verge. Looking down, keep
  // the clumps small and round so the grass never draws dark stripes.
  float grazing = (cameraPosition.y-root.y+dot(slope,relative))/max(dist,1.);
  float topView = smoothstep(.07,.46,grazing);
  float exposed = topView*smoothstep(8.,42.,dist);
  root.w = (1.-.6*exposed)*(.45+.21*min(spacing,2.2))*(.68+.56*seed.y)*growth*inset*rise;
  float patchWidth = min(2.5*spacing,mix(6.,1.7,smoothstep(.35,1.,length(slope))));
  // Match width to height through the cross-fade between rings as well.
  float diameter = min(patchWidth, max(.01,root.w*mix(2.42,1.38,topView)));
  vec2 width = axis*min(diameter,surface.z*1.65)*(.76+.4*seed.x);
  float drift = .24*sin(.41*xz.x+.26*xz.y)+.21*cos(.39*xz.y-.18*xz.x);
  float variety = step(.58,seed.x+drift);
  vec4 span = vec4(width.x,dot(slope,width),width.y,variety);
`
