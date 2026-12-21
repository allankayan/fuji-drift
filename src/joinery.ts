import * as T from 'three'
import { sunVectorGLSL } from './daylight.ts'
import { V } from './geometry.ts'
import { bed, shrineAtlas, shrineRelief } from './materials.ts'

// One draw for the architecture. Mirror within each atlas cell so a long
// beam can repeat without bleeding into a different finish at its ends.
const cells = { moss: [0, 0], wood: [1, 0], red: [0, 1], stone: [1, 1], plain: [2, 0], brass: [2, 1] }
export type Finish = keyof typeof cells
export function joineryMaterial(shrine = false) {
  const mat = new T.MeshPhongMaterial({
    map: shrineAtlas,
    normalMap: shrineRelief,
    normalScale: new T.Vector2().setScalar(shrine ? 0.46 : 0.17),
    vertexColors: true,
    specular: 0x24211c,
    shininess: 19,
    side: T.DoubleSide
  })
  mat.customProgramCacheKey = () => (shrine ? 'shrine' : 'lookout')
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = { value: bed }
    const varyings = 'varying vec2 patchId, lightSlope; varying vec3 localPos;\n'
    shader.vertexShader =
      varyings +
      'attribute vec2 cell;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        patchId=cell;
        localPos=position;
        vec3 localSun = ${sunVectorGLSL} * mat3(modelMatrix);
        lightSlope = localSun.xz / localSun.y;`)
    shader.fragmentShader =
      varyings +
      'uniform sampler2D noiseMap;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 st = mod(vMapUv,2.)-1.;
        vec2 atlasUV = .5*patchId + .014 + .472*(1.-abs(st));
        vec3 pigment = texture2D(map, atlasUV).rgb;
        // The tiny aggregate of the lanterns and risers sits under
        // larger patches of lichen. Vary these across stone joints.
        vec2 face = localPos.xy + vec2(.23,.79)*localPos.z;
        float flecks = texture2D(noiseMap,face*.41).r;
        if(patchId.x>.5 && patchId.y>.5) {
          pigment=mix(pigment,vec3(.195,.18,.161),.62);
          pigment*=.78+.42*flecks;
          pigment+=.28*smoothstep(.78,.97,flecks);
        }
        if(patchId.x>1.5) pigment=vec3(1.);
        if(patchId.x<.5 && patchId.y<.5) pigment*=1.53;
        if(patchId.x<.5 && patchId.y>.5) {
          // Larger losses in the paint reveal the silvered timber below.
          vec3 grain = texture2D(map,atlasUV+vec2(.5,-.5)).rgb;
          float exposed=texture2D(noiseMap,vMapUv*vec2(2.1,.84)).r;
          float chips=texture2D(noiseMap,vMapUv*vec2(4.5,2.1)).r;
          float wear = 1.-smoothstep(.178,.23,pigment.r-.61*grain.g-.58*exposed-.154*chips);
          pigment *= vec3(.79,.88,.84);
          pigment = mix(pigment,1.25*grain,wear);
        }
        ${
          shrine
            ? `
        // Keep the deep eaves shaded even beyond the moving shadow
        // map. Project broken light along the local sun direction.
        vec2 canopy = localPos.xz - lightSlope*localPos.y;
        float sky = texture2D(noiseMap,canopy*.077).r + .42*texture2D(noiseMap,canopy*.43).r;
        float direct = smoothstep(.72,.93,sky);
        float eaves = smoothstep(7.3,9.6,-localPos.z)*(1.-smoothstep(5.8,6.45,localPos.y));
        pigment *= mix(.65,1.16,direct)*(1.-.66*eaves);
        `
            : `
        if (patchId.y < .5 && patchId.x < 1.5) {
          float grain = dot(pigment,vec3(.29,.64,.07));
          pigment = mix(pigment, vec3(.16,.124,.082)+.51*grain, .68);
        }
        if (localPos.y > 3. && patchId.y > .5) {
          float moss = texture2D(noiseMap,localPos.xz*.19).r + .46*flecks;
          vec3 lichen = texture2D(map,atlasUV-vec2(.5)).rgb;
          pigment = mix(pigment,lichen*vec3(2.4,1.93,1.18),smoothstep(.98,1.14,moss));
          pigment *= 1.37;
        }
        // Warm shafts through the canopy, aligned with the sun and
        // varying continuously across neighbouring slates and uprights.
        vec2 leaf = localPos.xz - lightSlope*localPos.y;
        float gaps = texture2D(noiseMap,leaf*.16).r + .58*texture2D(noiseMap,leaf*.59).r;
        float sun = smoothstep(.79,.99,gaps);
        float contact = smoothstep(.01,.29,localPos.y);
        pigment *= (.76+.34*flecks)*mix(.48,1.,contact)*mix(vec3(1.),vec3(2.15,1.87,1.51),sun);
        `
        }
        diffuseColor.rgb *= pigment;
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 relief = texture2D(normalMap,atlasUV).xyz*2.-1.;
        relief.xy *= -sign(st)*normalScale;
        if(patchId.x<1.5) normal=normalize(tbn*relief);
      `
        )
  }
  return mat
}

export class Joinery {
  pieces: T.BufferGeometry[] = []
  add(g: T.BufferGeometry, finish: Finish, tint = 0xffffff, light = 1) {
    const { position, uv } = g.attributes
    const rgb = new T.Color(tint).multiplyScalar(light)
    const colors = [],
      ids = []
    const offset = this.pieces.length * 0.371
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, uv.getX(i) + offset, uv.getY(i) + offset * 0.57)
      colors.push(rgb.r, rgb.g, rgb.b)
      ids.push(...cells[finish])
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('cell', new T.Float32BufferAttribute(ids, 2))
    this.pieces.push(g)
    return g
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    finish: Finish,
    tint = 0xffffff,
    light = 1,
    segments = 1,
    warp?: (v: T.Vector3) => void
  ) {
    const g = new T.BoxGeometry(w, h, d, segments, 1, warp && d > 1.8 ? Math.min(segments, 8) : 1)
    const { position, normal, uv } = g.attributes
    const p = new V()
    const horizontal = w > h && (finish === 'wood' || finish === 'red')
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      const u = normal.getX(i) ? p.z : p.x,
        v = normal.getY(i) ? p.z : p.y
      const scale = finish === 'red' ? 0.23 : 0.38
      uv.setXY(i, (horizontal ? v : u) * scale, (horizontal ? u : v) * scale)
      if (warp) warp(p)
      position.setXYZ(i, p.x + x, p.y + y, p.z + z)
    }
    if (warp) g.computeVertexNormals()
    return this.add(g, finish, tint, light)
  }

  round(
    x: number,
    y: number,
    z: number,
    r: number,
    top: number,
    h: number,
    finish: Finish,
    tint = 0xffffff,
    light = 1,
    sides = 16
  ) {
    const g = new T.CylinderGeometry(top, r, h, sides).translate(x, y, z)
    const { uv } = g.attributes
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h * 0.21)
    return this.add(g, finish, tint, light)
  }
}
