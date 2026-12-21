import * as T from 'three'
import { sunVectorGLSL } from './daylight.ts'
import { leafShadows } from './light.ts'
import { fieldHeight, fieldViews, fieldWidth, varieties } from './sunflower.ts'

type Clock = { value: number }

// Main gust in world space, anchored to the stem base. Reuse its phase at
// every level so the mesh and the billboard move together during the fade.
const breeze = `
  vec3 root = instanceMatrix[3].xyz;
  float variation = fract(dot(root.xz,vec2(.7147,.371)));
  float phase = dot(root.xz,vec2(.34,.22))-windTime*1.85;
  float gust = sin(phase)+.23*sin(2.84*phase+variation*3.);
  vec3 wind = vec3(.044,.004,.023)*gust*(.74+.48*variation);
  mat3 axes = mat3(instanceMatrix);
  vec3 localWind = (wind * axes) / vec3(
    dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
`

export function sunflowerMaterial(map: T.Texture, surface: T.Texture, clock: Clock) {
  const material = new T.MeshLambertMaterial({
    map, normalMap: surface, side: T.DoubleSide, alphaTest: .34, alphaToCoverage: true
  })
  material.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.windTime = clock
    const varying = 'varying float vBlade;\n'
    shader.vertexShader = varying + 'uniform float windTime; attribute vec3 tissue;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        ${breeze}
        float high = position.y+.54;
        float blade = 1.-step(.5,abs(tissue.x-1.));
        float head = max(step(1.5,tissue.x),step(.24,position.y)*(1.-blade));
        float petal = step(2.5,tissue.x);
        // Heavy heads follow the gust with a delay. Leaf tips flutter
        // independently but their attachments stay on the main stem.
        float nod = .055*sin(phase-.6)+.29*(variation-.49);
        vec2 arm = position.yz-vec2(.34,.106);
        transformed.yz += head*nod*vec2(-arm.y,arm.x);
        transformed += head*(position-vec3(0.,.34,.106))*(.37*variation-.23);
        transformed += localWind*high;
        transformed.y += .008*tissue.z*sin(3.2*phase+position.x*13.+position.z*7.);
        vBlade = blade;
        vColor.rgb *= mix(vec3(1.),vec3(1.,.66+.36*variation,.8),petal);
        float seeds = 1.-step(.5,abs(tissue.x-2.));
        vColor.rgb *= 1.+seeds*(.45+.84*variation);
        vColor.rgb *= tissue.y*mix(vec3(1.),vec3(1.16,1.27,1.01),blade);
        vColor.g *= .91+.18*variation;
      `)
    // Replace just the direct BRDF so shadows, sky irradiance and fog still
    // use the game's usual paths. Both lobes receive the shadowed sun.
    const direct = T.ShaderChunk.lights_lambert_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `
        float back = saturate(-dot(geometryNormal,directLight.direction));
        float glow = saturate(-dot(geometryViewDir,directLight.direction));
        vec3 through = mix(vec3(1.12,.81,.41),vec3(.85,1.,.51),vBlade);
        vec3 transmitted = through*back*transmission*(.62+.52*glow*glow);
        vec3 halfVector = normalize(geometryViewDir+directLight.direction);
        float highlight = pow(saturate(dot(geometryNormal,halfVector)),mix(66.,8.,roughness));
        vec3 sheen = vec3(.055*(1.-roughness)*highlight);
        reflectedLight.directDiffuse += (irradiance + directLight.color*transmitted)
          * BRDF_Lambert(material.diffuseColor) + irradiance*sheen;
      `)
    shader.fragmentShader = varying + 'float transmission, roughness;\n' + shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', direct)
      .replace('#include <normal_fragment_maps>', `
        vec4 surface = texture2D(normalMap,vNormalMapUv);
        vec2 slope = surface.rg*2.-1.;
        normal = normalize(tbn*vec3(slope,1.));
        roughness = surface.b;
        transmission = surface.a;
      `)
  }
  return material
}

// Each row holds one variety, photographed at equal azimuth intervals.
export function fieldPanel(row: number) {
  const geometry = new T.PlaneGeometry(fieldWidth, fieldHeight)
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) / fieldViews, 1 - (row + 1 - uv.getY(i)) / varieties.length)
  return geometry
}

export function fieldMaterial(map: T.Texture, clock: Clock) {
  const material = new T.MeshBasicMaterial({ map, alphaTest: .22, alphaToCoverage: true, side: T.DoubleSide })
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = clock
    const varying = 'varying vec3 nextView;\n'
    shader.vertexShader = varying + 'uniform float windTime;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        ${breeze}
        vec3 eye = (cameraPosition-root)*axes;
        vec2 bearing = normalize(eye.xz+vec2(0.,.0001));
        transformed.xz = position.x*vec2(bearing.y,-bearing.x);
        transformed += localWind*(position.y+.54);
        const float views = ${fieldViews}.;
        float frame = fract(atan(bearing.x,bearing.y)/6.2831853+1.)*views;
        // The closest frame dominates. Only fetch the neighbour where
        // there is a visible contribution, narrowing the blend at distance.
        float nearest = floor(frame+.5);
        float offset = frame-nearest;
        float start = mix(.16,.42,smoothstep(60.,150.,distance(cameraPosition,root)));
        float weight = .5*smoothstep(start,.5,abs(offset));
        nextView = vec3(vMapUv+vec2(mod(nearest+sign(offset),views)/views,0.),weight);
        vMapUv.x += mod(nearest,views)/views;
        float sun = dot(normalize(axes[2]),${sunVectorGLSL});
        vColor.rgb *= (.69+.33*max(0.,sun)+.29*variation)*vec3(1.,.93,.84);
      `)
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 plant = texture2D(map,vMapUv);
      // Both atlas cells share the same UV gradients.
      vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
      if (nextView.z > 0.) plant = mix(plant,textureGrad(map,nextView.xy,dx,dy),nextView.z);
      diffuseColor *= vec4(plant.rgb/max(plant.a,.18),plant.a);
    `)
  }
  return material
}
