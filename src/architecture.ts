import * as T from 'three'
import { rowsUp,tilesAcross } from './kawara.ts'

// The same local probe supplies the road, car paint and village glazing.
// Keep panes out of the probe layer to avoid sampling its own framebuffer.
export const surroundings = { value: null as T.Texture | null }

export function facade(map: T.Texture, kind: 'house' | 'shop' | 'entry' | 'sashes' | 'noren' | 'workshop') {
  const panes = {
    house: 'step(.32,p.y)*step(p.y,.948)',
    sashes: 'step(.5,vMapUv.y)*step(.18,p.y)*step(p.y,.96)',
    noren: 'step(vMapUv.y,.5)*step(.385,p.y)*step(p.y,.94)',
    workshop: '0.',
    shop: 'step(.28,p.y)*step(p.y,.94)',
    entry: 'step(.575,p.x)*step(p.x,.872)*step(.544,p.y)*step(p.y,.763)'
  }
  const atlas = kind === 'sashes' || kind === 'noren' || kind === 'workshop'
  const panel = new T.MeshLambertMaterial({ map })
  panel.customProgramCacheKey = () => 'facade-' + kind
  panel.onBeforeCompile = shader => {
    shader.uniforms.street = surroundings
    shader.fragmentShader =
      'uniform samplerCube street;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      // Darker reveals and a band of occlusion beneath the overhang.
      vec2 p = vMapUv;
      ${atlas ? 'p.y = fract(2.*p.y);' : ''}
      vec2 edge = min(p,1.-p);
      float recess = smoothstep(.0,.056,min(edge.x*2.,edge.y));
      outgoingLight *= (.56+.44*recess)*(1.-.42*smoothstep(.68,1.,p.y));
      float pane = ${panes[kind]};
      // Thin wood muntins retain their grain as the sky crosses the glass.
      pane *= 1.-smoothstep(.014,.064, diffuseColor.r-diffuseColor.b);
      pane *= smoothstep(.003,.017,abs(p.x-.5))*recess;
      vec3 eye = normalize(vViewPosition);
      vec3 reflected = reflect(-eye,normal)*mat3(viewMatrix);
      // The putty beds hold each small pane at a slightly different
      // angle. Give reflected branches a discontinuity at the join.
      vec2 cell = floor(p*vec2(8.,6.));
      float warp = .006*sin(32.*p.x+3.1*p.y) + .008*cos(dot(cell,vec2(8.7,2.5)));
      reflected.y += .037 + warp;
      reflected.xz += reflected.zx*vec2(1.,-1.)*warp;
      vec3 sky = textureLod(street,reflected,.87).rgb;
      sky = mix(sky, vec3(dot(sky,vec3(.21,.72,.07))), .28);
      float grazing = 1.-clamp(dot(eye,normal),0.,1.);
      float sheen = (.167+.61*pow(grazing,3.))*pane;
      outgoingLight = mix(outgoingLight * ${kind === 'shop' ? '1.64' : '1.18'}, sky*vec3(.96,.98,1.),sheen);
      #include <opaque_fragment>`
      )
  }
  return panel
}

// Repeat boards and roofing by physical span. The roof pitch runs along
// local Z, even for gables that face the street.
export function siding(map: T.Texture, normalMap: T.Texture, roof = false, patina?: T.Texture) {
  const skin = patina ? new T.MeshStandardMaterial({map,normalMap}) : new T.MeshPhongMaterial({
    map,normalMap,
    normalScale: new T.Vector2().setScalar(.64),
    shininess: roof ? 13 : 8,
    specular: roof ? 0x32322f : 0x15120f
  })
  skin.customProgramCacheKey = () => (patina ? 'kawara' : roof ? 'roof' : 'siding')
  skin.onBeforeCompile = shader => {
    // A soft contact band keeps deep soffits legible outside the sun map.
    const shade = 'varying float soffit;\n'
    shader.vertexShader =
      shade +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec3 scale = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 q = position*scale;
      vec2 face = abs(normal.y)>.5 ? q.xz : (abs(normal.x)>.5 ? q.zy : q.xy);
      ${roof?'':'if(abs(normal.y)<.5 && scale.y<.49 && max(scale.x,scale.z)>3.) face = face.yx;'}
      vMapUv = face/ ${roof ? 'vec2(4.4,4.0)' : 'vec2(3.35,4.8)'} + fract(instanceMatrix[3].xz*.35);
      vNormalMapUv = vMapUv;
      float fromTop = (0.5-position.y)*scale.y;
      float falloff = 1.-smoothstep(.0,1.05,fromTop);
      soffit = ${roof ? 'normal.y < -.5 ? .32 : 1.' : '1.-.49*falloff*step(2.,scale.y)*(1.-abs(normal.y))'};
    `
      )
    shader.fragmentShader =
      shade +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight *= soffit;\n#include <opaque_fragment>'
      )
    if (patina) {
      // Start both pitches with a full course at the eave. Match the
      // rolled ends of the 36 tiles across each large gable or hip.
      shader.uniforms.patina = { value: patina }
      const location = 'varying vec3 roofPoint;\n'
      shader.vertexShader = location + shader.vertexShader.replace('vNormalMapUv = vMapUv;', `
        roofPoint = vec3((instanceMatrix*vec4(position,1.)).xz,-1.);
        if (position.y>.5 || normal.y>.45) {
          float uphill = sign(instanceMatrix[2].y);
          float along = .5*scale.z + q.z*uphill;
          bool fullPitch = scale.x>7.5 && scale.z>3.;
          float courses = fullPitch ? ${tilesAcross}./8. : scale.x/3.18;
          float rows = fullPitch ? ${rowsUp}./7.*along/scale.z : along/2.71;
          // The raised rib lies about a sixth of a tile from its left edge.
          vMapUv = vec2((position.x+.5)*courses-.021, .003+rows);
          roofPoint.z = along;
        }
        vNormalMapUv = vMapUv;`)
      shader.fragmentShader = location + 'uniform sampler2D patina;\n' +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
          vec4 glaze = texture2D(normalMap, vNormalMapUv);
          // As a tile shrinks into the normal-map mips, broaden the
          // specular lobe to account for the missing curvature.
          vec2 cell = vNormalMapUv*vec2(8.,7.);
          vec2 footprint=fwidth(cell);
          float seams=1.-smoothstep(.22,.91,max(footprint.x,footprint.y));
          float diffuseGlaze=smoothstep(.04,.51,max(footprint.x,footprint.y));
          float roughnessFactor=clamp(glaze.b+.085+.261*diffuseGlaze+.282*lichen,.37,.93);
        `).replace('#include <normal_fragment_maps>',`
          vec2 shape = (glaze.xy*255.-128.)/127.;
          // Retain the low-frequency roll of the tile after the
          // raised courses fade out. Filter each axis separately.
          float phase=6.283185*(cell.x-.162);
          float crest = .5+.5*cos(phase);
          float rib=.47*sin(phase)*crest;
          shape.x += rib*(1.-smoothstep(.17,.8,footprint.x))*diffuseGlaze;
          shape.y -= .105*cos(6.283185*(cell.y-.06))*seams;
          normal = normalize(tbn*vec3(shape,sqrt(max(.1,1.-dot(shape,shape)))));
          diffuseColor.rgb *= .64+.72*glaze.a;
        `).replace('#include <color_fragment>', `
          #include <color_fragment>
          float lichen=0.;
          if (roofPoint.z>=0.) {
            float exposure = texture2D(patina,roofPoint.xy*.048).r;
            float spots = texture2D(patina,roofPoint.xy*.79).r;
            float damp = 1.-smoothstep(.0,.89,roofPoint.z);
            lichen = smoothstep(.8,1.,.86*spots+.46*exposure+.13*damp);
            float baked = .62+.66*exposure-.14*damp;
            vec3 clay = diffuseColor.rgb*vec3(.76,.84,1.076)*baked;
            diffuseColor.rgb = mix(clay,vec3(.195,.143,.05)*(.51+spots),lichen*.75);
          }`).replace('#include <lights_fragment_end>',`
          // The roof is visible to the car's reflection probe. Use a
          // diffuse horizon here so the pass never samples itself.
          vec3 ray=reflect(-geometryViewDir,normal)*mat3(viewMatrix);
          radiance=mix(vec3(.051,.042,.034),vec3(.338,.397,.512),smoothstep(-.2,.73,ray.y));
          radiance*=1.-.84*material.roughness;
          #include <lights_fragment_end>
          // Neighbouring ribs mask the reflection at a grazing angle.
          float facing = dot(nonPerturbedNormal, geometryViewDir);
          reflectedLight.directSpecular *= mix(.165,1.,smoothstep(.085,.56,facing))*(1.-.41*diffuseGlaze);`)
    }
  }
  return skin
}
