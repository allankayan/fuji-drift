import * as T from 'three'

// All four samples are in the same pair of textures. Material UVs remain
// unwrapped until the fragment stage, so the tangent basis and mip footprint
// are continuous across every reflection of the image.
type Finish = 'cedar' | 'concrete' | 'steel' | 'ceramic'
const stock = {
  cedar: [0, 1, 0.84, 1.83],
  concrete: [1, 1, 1.16, 1.16],
  steel: [0, 0, 0.91, 1.25],
  ceramic: [1, 0, 0.75, 0.75]
}

// Physical units for boxes and pipes. For a merged model (the
// channels and ornamental roof ends) use its own unfolded UVs.
export function villageSurface(
  map: T.Texture,
  normalMap: T.Texture,
  finish: Finish,
  shape: 'beam' | 'pipe' | 'mesh' = 'beam'
) {
  const mesh = shape === 'mesh'
  const material = new T.MeshStandardMaterial({ map, normalMap, vertexColors: mesh })
  const [col, row, width, height] = stock[finish]
  material.customProgramCacheKey = () => 'village-' + finish + '-' + shape
  material.onBeforeCompile = (shader) => {
    const varying = shape === 'beam' ? 'varying vec4 vTrim;\n' : ''
    if (!mesh) {
      shader.vertexShader =
        varying +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
        #include <uv_vertex>
        vec3 span = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        ${
          shape === 'pipe'
            ? `
        vec2 st = uv * vec2(3.14159*span.x,span.y);
        `
            : `
        vec3 p = position*span;
        vec2 st = abs(normal.y)>.5 ? p.xz : (abs(normal.x)>.5 ? p.zy : p.xy);
        vec2 size = abs(normal.y)>.5 ? span.xz : (abs(normal.x)>.5 ? span.zy : span.xy);
        if (size.x>size.y) { st=st.yx; size=size.yx; }
        vTrim = vec4(st,.5*size);
        `
        }
        vec3 origin = instanceMatrix[3].xyz;
        vMapUv = st/vec2(${width},${height}) + fract(origin.xz*vec2(.293,.719)+origin.y*.58);
        vNormalMapUv = vMapUv;
      `
        )
    }
    shader.fragmentShader =
      varying +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 turn = 1.-2.*mod(floor(vMapUv),2.);
        vec2 atlas = .5*vec2(${col}.,${row}.) + .25 + .476*turn*(fract(vMapUv)-.5);
        vec2 dx = .476*turn*dFdx(vMapUv), dy = .476*turn*dFdy(vMapUv);
        vec3 pigment = textureGrad(map,atlas,dx,dy).rgb;
        vec4 finish = textureGrad(normalMap,atlas,dx,dy);
        ${
          {
            cedar: `// Preserve the stain specified for each piece and let the
          // exposed heartwood and sapwood show through it.
          diffuseColor.rgb *= mix(vec3(.32),pigment*vec3(6.6,9.3,11.2),.82)+.22;`,
            concrete: 'diffuseColor.rgb *= .18 + 2.48*pigment;',
            steel: `float rust = smoothstep(.024,.135,pigment.r-pigment.b);
          diffuseColor.rgb *= vec3(.38) + 3.34*pigment;
          diffuseColor.rgb = mix(diffuseColor.rgb,pigment*.84,rust);`,
            ceramic: 'diffuseColor.rgb *= .16 + pigment*vec3(5.1,4.4,3.8);'
          }[finish]
        }
      `
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = finish.b;')
        .replace(
          '#include <metalnessmap_fragment>',
          `float metalnessFactor = ${finish === 'steel' ? '.58*finish.a' : '0.'};`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 slope = turn*(finish.rg*255.-128.)/127.;
        ${
          shape === 'beam'
            ? `
        // Round the exposed arrises in the normal field. Integrate over
        // a pixel so the glints die away before the timber goes subpixel.
        vec2 pixel = fwidth(vTrim.xy);
        vec2 radius = min(vTrim.zw*.31,vec2(${finish === 'concrete' ? '.027' : '.011'}));
        vec2 edge = vTrim.zw - abs(vTrim.xy);
        vec2 bevel = (1.-smoothstep(vec2(0.),radius+.5*pixel,edge))*radius/(radius+pixel);
        slope += sign(vTrim.xy)*bevel*.8;
        diffuseColor.rgb *= 1.+.33*max(bevel.x,bevel.y);
        `
            : ''
        }
        normal = normalize(tbn*vec3(slope, sqrt(max(.12,1.-dot(slope,slope)))));
        ${finish === 'steel' ? '' : 'diffuseColor.rgb *= .63+.74*finish.a;'}
      `
        )
        .replace(
          '#include <lights_fragment_end>',
          `
        ${
          finish === 'steel' || finish === 'ceramic'
            ? `
        vec3 ray = reflect(-geometryViewDir,normal)*mat3(viewMatrix);
        radiance = mix(vec3(.03,.025,.022),vec3(.39,.46,.58),smoothstep(-.4,.75,ray.y));
        radiance *= 1.-.86*material.roughness;
        `
            : ''
        }
        #include <lights_fragment_end>
      `
        )
  }
  return material
}

// Vertical planking or a weathered coat of lime above a timber plinth.
// Don't repeat the rain marks in height. Strip gable infill shares the
// clean centre of the plaster, with the upper stain near the apex.
export function houseWall(map: T.Texture, normalMap: T.Texture, plaster = false) {
  const material = new T.MeshStandardMaterial({ map, normalMap })
  material.customProgramCacheKey = () => (plaster ? 'weathered-lime' : 'village-cladding')
  material.onBeforeCompile = (shader) => {
    const varying = 'varying vec4 vWall; varying vec2 vBorder;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec3 span = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 p = position*span;
      bool side = abs(normal.x)>.5;
      bool upright = abs(normal.y)<.5;
      vec2 face = upright ? (side ? p.zy : p.xy) : p.xz;
      vec2 scale = upright ? (side ? span.zy : span.xy) : span.xz;
      // The gable triangle starts at local y=0. Rectangular courses
      // start at -.5. Both have a unit height and rise to UV.y=1.
      float rise = uv.y*scale.y;
      float drop = (1.-uv.y)*scale.y;
      bool gable = upright && position.y-uv.y>-.25;
      vBorder = vec2(face.x,scale.x*.5);
      vWall = vec4(rise,drop,gable ? position.x*2.*scale.y : 0.,upright && scale.y>1. ? 1. : 0.);
      vec2 shift = fract(instanceMatrix[3].xz*vec2(.277,.616));
      ${
        plaster
          ? `
      vMapUv = vec2(face.x/7.6+shift.x, upright && span.y>1. ? (gable ? .98-.69*drop/span.y : .01+.98*uv.y)
                                                     : .43+.18*face.y);
      `
          : `
      if(scale.y<.56 && scale.x>scale.y) face=face.yx;
      vMapUv = face/vec2(3.35,4.4)+shift;
      `
      }
      vNormalMapUv = vMapUv;
    `
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        vec4 skin = texture2D(normalMap,vNormalMapUv);
        float roughnessFactor = skin.b;
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 slope = (skin.rg*255.-128.)/127.*(1.-2.*mod(floor(vNormalMapUv),2.));
        normal = normalize(tbn*vec3(slope,sqrt(max(.05,1.-dot(slope,slope)))));
        float damp = (1.-smoothstep(.0,.68,vWall.x))*vWall.w;
        float recess = (1.-smoothstep(.02,.245,vBorder.y-abs(vBorder.x)))*vWall.w;
        diffuseColor.rgb *= (.64+.72*skin.a) * mix(vec3(1.),vec3(.51,.52,.45),damp);
        diffuseColor.rgb *= 1.-.27*recess;
      `
        )
        .replace(
          '#include <lights_fragment_end>',
          `
        #include <lights_fragment_end>
        // The narrow contact at the lintel and the wider region of sky
        // occluded by the overhang affect indirect light alone.
        float shelter = .47*exp(-max(0.,vWall.y-abs(vWall.z))*1.25)+.36*exp(-max(0.,vWall.y-abs(vWall.z))*5.);
        reflectedLight.indirectDiffuse *= 1.-vWall.w*shelter;
      `
        )
  }
  return material
}

// Fired enamel over galvanized sheet. Reuse the metal quadrant at a lower
// amplitude than the exposed downpipes. Abrasion first breaks through the
// enamel at the rolled edge, then around the rusty pits in the substrate.
export function enamelSign(map: T.Texture, normalMap: T.Texture, round: boolean) {
  const material = new T.MeshStandardMaterial({ map, normalMap })
  material.customProgramCacheKey = () => (round ? 'bus-stop' : 'enamel-sign')
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
        vec2 st = vMapUv*vec2(${round ? '1.' : '2.7'},1.)+vec2(.042,.0);
        vec2 turn = 1.-2.*mod(floor(st),2.);
        vec2 atlas = .25+.477*turn*(fract(st)-.5);
        vec4 steel = textureGrad(normalMap, atlas, .477*turn*dFdx(st), .477*turn*dFdy(st));
        vec2 border = abs(vMapUv-.5);
        float edge = ${round ? '.5-length(border)' : 'min(4.*(.5-border.x),.5-border.y)'};
        float rim = 1.-smoothstep(.0,.13,edge);
        float pitting = 1.-smoothstep(.02,.56,steel.a);
        float chip = smoothstep(.73,1.12,pitting*(.86*rim+.32)+.33*rim);
        diffuseColor.rgb *= 1.095-.31*pitting-.14*rim;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.183,.065,.028),chip);
        float roughnessFactor = .34+.24*pitting+.22*chip;
      `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec2 slope = turn*(steel.rg*255.-128.)/127.;
        normal = normalize(tbn*vec3(slope*(.32+.77*chip),1.));
      `
      )
      .replace(
        '#include <lights_fragment_end>',
        `
        vec3 ray = reflect(-geometryViewDir,normal)*mat3(viewMatrix);
        radiance = mix(vec3(.045,.037,.022),vec3(.51,.58,.68),smoothstep(-.07,.6,ray.y));
        radiance *= 1.-.91*material.roughness;
        #include <lights_fragment_end>
      `
      )
  }
  return material
}
