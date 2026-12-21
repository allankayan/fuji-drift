import * as T from 'three'
import { seedlings } from './crops.ts'
import { leafShadows } from './light.ts'
import { cullByBox, transition, type NearbyBatches } from './visibility.ts'

const near = 10, middle = 32, reach = 109

// Root and blade tips have the same phase in the real and reflected fans.
// Keep the waterline still even when an outer leaf bends across a row.
const blade = `
  vec3 base = instanceMatrix[3].xyz;
  float rangeToEye = distance(base,cameraPosition);
  float nearWeight = 1.-smoothstep(7.,${near}.,rangeToEye);
  float bendWeight = 1.-smoothstep(18.,${middle}.,rangeToEye);
  vec3 transformed = position + bend*bendWeight + fold*nearWeight;
  // A hill may splay wide or stay upright. Vary individual shoots as
  // well as the entire tuft without separating the leaves at their roots.
  float habit = sin(dot(base.xz,vec2(4.01,9.78)));
  float growth = sin(4.25*floor(uv.x*4.) + base.x*3.1 + base.z*5.7);
  transformed.xz *= 1.14 + .26*habit + .195*growth;
  transformed.y += (transformed.y+.46)*(.135*growth-.08*habit);
  float flex = max(0.,transformed.y+.46);
  float phase = dot(base.xz,vec2(.34,.22))-windTime*1.85;
  float flutter = sin(phase*3.1+growth*2.7);
  vec2 gust = vec2(.076,.047)*(sin(phase)+.27*flutter);
  vec2 lean = .048*vec2(sin(base.z*8.7),cos(base.x*7.9));
  transformed.xz += flex*flex*((gust+lean)*mat2(instanceMatrix[0].xz,instanceMatrix[2].xz))
                  / instanceMatrix[1].y;
`
const attributes = 'attribute vec3 bend, fold; uniform float windTime;\n'

function shoots(map: T.Texture, surface: T.Texture, clock: { value: number }) {
  const material = new T.MeshLambertMaterial({
    map, normalMap: surface, vertexColors: true, side: T.DoubleSide
  })
  material.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.windTime = clock
    shader.vertexShader = attributes + shader.vertexShader.replace('#include <begin_vertex>', blade)
    // Light from the far side transmits through the thin green lamina.
    // Keep the specular lobe out of the dark occluded leaf sheaths.
    const direct = T.ShaderChunk.lights_lambert_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `
        float back = saturate(-dot(geometryNormal,directLight.direction));
        float sunward = saturate(-dot(geometryViewDir,directLight.direction));
        vec3 through = back * (.42+.51*sunward) * vec3(1.23,1.,.51) * directLight.color;
        vec3 halfRay = normalize(geometryViewDir + directLight.direction);
        float sheen = pow(saturate(dot(geometryNormal,halfRay)),24.)*(1.-leafRoughness);
        reflectedLight.directDiffuse += (irradiance + through)*BRDF_Lambert(material.diffuseColor)
          + .053*sheen*irradiance*material.diffuseColor.g;
      `)
    shader.fragmentShader = 'float leafRoughness;\n' + shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', direct)
      .replace('#include <normal_fragment_maps>', `
        vec4 vein = texture2D(normalMap,vNormalMapUv);
        vec3 rib = tbn * vec3(vein.rg*2.-1.,1.);
        normal = normalize(rib + .35 * mat3(viewMatrix)[1]);
        leafRoughness = vein.b;
        diffuseColor.rgb *= .83+.38*vein.a;
      `)
  }
  return transition(material, reach)
}

// Project a virtual blade below each terrace back onto that water plane.
// The far bank clips its reflection. Only these small silhouettes blend,
// without rendering the entire landscape again for ten water levels.
function mirror(clock: { value: number }, bounds: T.Vector4) {
  return new T.ShaderMaterial({
    uniforms: { windTime: clock, plot: { value: bounds } },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -2,
    side: T.DoubleSide, forceSinglePass: true,
    vertexShader: `
      ${attributes}
      varying vec2 point;
      varying float strength;
      void main(){
        ${blade}
        vec3 tip = (instanceMatrix * vec4(transformed,1.)).xyz;
        // Project both ends of a submerged section to the interface.
        // Clipping happens at the same local waterline for every hill.
        float level = base.y - .46*instanceMatrix[1].y;
        float height = max(0.,tip.y-level);
        float eye = cameraPosition.y-level;
        float f = height / max(.001,eye+height);
        point = mix(tip.xz,cameraPosition.xz,clamp(f,0.,1.));
        point += height*.027*sin(point.yx*34.+windTime*1.6);
        strength = (1.-smoothstep(20.,${middle}.,rangeToEye))*smoothstep(.0,.3,eye)
                 * (.22+.46*pow(1.-clamp(eye/rangeToEye,0.,1.),3.));
        gl_Position = projectionMatrix*viewMatrix*vec4(point.x,level+.0015,point.y,1.);
      }`,
    fragmentShader: `
      uniform vec4 plot;
      varying vec2 point;
      varying float strength;
      void main(){
        vec2 edge = plot.zw-abs(point-plot.xy);
        gl_FragColor = vec4(.016,.038,.009,strength*smoothstep(.15,.55,min(edge.x,edge.y)));
        #include <colorspace_fragment>
      }`
  })
}

export function transplant(cx: number, cz: number, w: number, d: number,
  plant: (x: number, z: number, height: number, yaw: number, growth: number) => void) {
  // A small meander follows a whole transplanter pass. The missing hills
  // and variation within rows have their own seed, independent of scenery.
  let seed = cx * 177 + cz
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const age = .85 + next() * .32
  const nx = Math.round((2*w-1.42)/.62), nz = Math.round((2*d-1.42)/.49)
  for (let i = 0; i <= nx; i++) {
    const offset = next() * .27
    for (let j = 0; j <= nz; j++) {
      const x = cx + (w-.71)*(2*i/nx-1) + .069*Math.sin(j*.19+i*.34) + .075*(next()-.5)
      const z = cz + (d-.71)*(2*j/nz-1) + offset + .088*(next()-.5)
      const growth = .54*Math.sin(x*.48-z*.24) + .46*Math.sin(z*.93+x*.22)
      if (next() < .036-.028*growth) continue
      const height = age * (.388 + .068*growth + .162*next())
      plant(x,z,height,next()*Math.PI*2,growth)
    }
  }
}

export function riceFields(local: NearbyBatches, leaf: T.Texture, surface: T.Texture,
  clock: { value: number }, root: (x: number, z: number, h: number) => void) {
  const levels = seedlings()
  const material = shoots(leaf,surface,clock)
  const pose = new T.Object3D()
  return (cx: number, cz: number, y: number, w: number, d: number) => {
    const tiles = new Map<number, { matrix: T.Matrix4; tint: T.Color }[]>()
    transplant(cx,cz,w,d,(x,z,h,yaw,growth) => {
      const key = Math.floor(x/12) + 1024*Math.floor(z/12)
      if (!tiles.has(key)) tiles.set(key,[])
      pose.position.set(x,y+.46*h,z)
      pose.rotation.y = yaw
      pose.scale.set(h*(.97+.16*Math.cos(yaw*4)),h,h*(.92+.19*Math.sin(yaw*3)))
      pose.updateMatrix()
      const tint = new T.Color(.54-.095*growth,.49+.046*growth,.38).multiplyScalar(1+.27*Math.cos(11*yaw))
      tiles.get(key)!.push({ matrix: pose.matrix.clone(), tint })
      root(x,z,h)
    })
    const reflection = mirror(clock,new T.Vector4(cx,cz,w,d))
    for (const tile of tiles.values()) {
      // The static sunlight bake only needs the outline of each fan.
      const mesh = new T.InstancedMesh(levels.far, material, tile.length)
      tile.forEach(({matrix,tint},i) => {
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,tint)
      })
      mesh.castShadow = mesh.receiveShadow = true
      mesh.computeBoundingBox()
      const bounds = mesh.boundingBox!.expandByScalar(.33)
      cullByBox(mesh,bounds)
      local.add({ mesh, bounds, reach, detail: (plant, distance) => {
        plant.geometry = distance < near ? levels.detailed : distance < middle ? levels.middle : levels.far
      } })
      const image = new T.InstancedMesh(levels.middle, reflection, tile.length)
      image.instanceMatrix = mesh.instanceMatrix
      cullByBox(image,bounds)
      local.add({ mesh: image, bounds, reach: middle })
    }
  }
}
