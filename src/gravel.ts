import * as T from 'three'
import { erosionAt } from './erosion.ts'
import { smooth } from './map.ts'

// Project the same pieces of shale and cedar litter through the circuit,
// side paths and ground. Keep the peaks of light stones exposed as fine
// soil collects around them, then pick up needles in sheltered pockets.
export const vergeGLSL = `
  uniform highp sampler2DArray vergeTiles;
  vec3 vergeStone(vec2 p) {
    return texture(vergeTiles,vec3(p/2.95,0.),-.35).rgb*.79;
  }
  vec3 vergeLitter(vec2 p) {
    return texture(vergeTiles,vec3(p*.29,1.)).rgb;
  }
  vec3 vergeSoil(vec3 stone, vec3 leaves, float shade, float drift, float fleck) {
    float fines = smoothstep(.18,.84,drift+.56*(fleck-.5)-.86*(stone.g-.24));
    vec3 scree = stone*mix(vec3(.64,.62,.64),vec3(.46,.395,.32),fines);
    float cover = smoothstep(.31,.9,.65*shade+.39*drift+.41*fleck-.48*(stone.g-.22));
    vec3 earth = mix(scree,leaves*vec3(1.48,1.56,1.51),.12+.69*cover);
    return earth*(.79+.41*fleck)*(1.-.32*shade);
  }
  // Recover a small surface gradient in view space from the same grains
  // used for colour. Mip filtering flattens subpixel stones at distance.
  vec3 surfaceGradient(vec3 viewPos, vec3 n, float h) {
    vec3 dx = dFdx(viewPos), dy = dFdy(viewPos);
    vec3 slope = cross(dx,n)*dFdy(h)+cross(n,dy)*dFdx(h);
    return slope/max(.00001,abs(dot(cross(dx,dy),n)));
  }
`

// The third layer of looseSurfaces carries the height and slope of the
// crushed gravel. Trace only the foreground. An explicit footprint keeps
// all the samples on the same mip, including at the edges of a stone.
export const gravelRelief = `
  float gravelHeight(vec2 uv, float mip) {
    return textureLod(looseSurfaces,vec3(uv,2.),mip).a;
  }

  vec2 traceGravel(vec2 uv, vec2 travel, float mip) {
    // Interpolate the first crossing of the height field. The mesh lies
    // halfway through the layer, so crests and hollows move oppositely.
    float previous = 1.;
    for (int i=0; i<5; ++i) {
      float z = .9-.2*float(i);
      float gap = z-gravelHeight(uv+(z-.5)*travel,mip);
      if (gap<=0.) {
        float crossing = z-.2*gap/(previous-gap);
        return (crossing-.5)*travel;
      }
      previous = gap;
    }
    return -.4*travel;
  }

  float gravelShadow(vec2 uv, float h, vec3 sun, float depth, float mip) {
    // Two samples toward the low sun. Test the height above the ray,
    // widening the penumbra as the shadow leaves the stone.
    vec2 stepUV = sun.xy * vec2(.267,.169) * depth;
    float a = gravelHeight(uv+.62*stepUV,mip)-h-.62*sun.z;
    float b = gravelHeight(uv+1.53*stepUV,mip)-h-1.53*sun.z;
    return smoothstep(.015,.23,max(a,.66*b));
  }
`

// Scatter the largest chips directly on the graded triangles. Store only
// the centre, diameter, plane gradient and the road-lighting coordinates.
// A private seed keeps the scenery and the placement independent.
export function stonePatches(road: T.BufferGeometry, bed: T.DataTexture) {
  const { position, uv, water, wear } = road.attributes
  const indices = road.index!
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const normal = new T.Vector3(), point = new T.Vector3()
  const patches = []
  let seed = 937
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  let end = -1
  let bounds = new T.Box3()
  let chips: number[] = []
  for (let i = 0; i < indices.count; i += 3) {
    const j = indices.getX(i), k = indices.getX(i + 1), l = indices.getX(i + 2)
    if (wear.getZ(j) || wear.getZ(k) || wear.getZ(l)) continue
    if (Math.max(wear.getW(j), wear.getW(k), wear.getW(l)) > -10) continue
    const wet = water.getX(j), wetB = water.getX(k), wetC = water.getX(l)
    if (Math.min(wet, wetB, wetC) >= .45) continue
    const station = uv.getY(j)
    if (station >= end) {
      end = station + 16
      bounds = new T.Box3()
      chips = []
      patches.push({ bounds, chips })
    }
    a.fromBufferAttribute(position, j)
    b.fromBufferAttribute(position, k).sub(a)
    c.fromBufferAttribute(position, l).sub(a)
    normal.crossVectors(b, c)
    // Ten candidates per square unit of projected road. The cross
    // product gives twice the projected area.
    const count = Math.floor(Math.abs(normal.y) * 5 + random())
    for (let m = 0; m < count; m++) {
      let u = random(), v = random()
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      const dry = 1 - smooth(wet * (1 - u - v) + wetB * u + wetC * v, .22, .45)
      if (!dry) continue
      const x = uv.getX(j) * (1 - u - v) + uv.getX(k) * u + uv.getX(l) * v
      if (Math.abs(x) > 5.86) continue
      const s = station * (1 - u - v) + uv.getY(k) * u + uv.getY(l) * v
      const line = wear.getX(j) * (1 - u - v) + wear.getX(k) * u + wear.getX(l) * v
      const offset = x - line
      const rut = Math.abs(Math.abs(offset) - .97 - .045 * Math.sin(.47 * s + Math.sign(offset)))
      const lip = 1 - smooth(Math.abs(rut - .35), .035, .26)
      // Loose heaps along the lips and verges, occasional isolated stones
      // between them. The swept channels are mostly bare.
      const grit = erosionAt(bed, x * .34, s * .087)
      const loose = smooth(rut, .08, .27) * (.15 + .63 * lip + .49 * smooth(Math.abs(x), 2.4, 5)
        + .57 * smooth(grit, .43, .73))
      if (random() >= loose * dry) continue
      point.copy(a).addScaledVector(b, u).addScaledVector(c, v)
      const size = (.025 + .087 * random() ** 3) * Math.min(1.25, .48 + loose) * dry
      if (size < .016) continue
      bounds.expandByPoint(point)
      chips.push(point.x, point.y, point.z, size, -normal.x / normal.y, -normal.z / normal.y, x, s)
    }
  }
  return patches.filter(p => p.chips.length)
}
