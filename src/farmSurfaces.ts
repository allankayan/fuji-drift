import * as T from 'three'

// One press length is nine flutes across. Return to the same tangent
// at either edge so adjoining sheets can share their high rib.
export const flutes = 9
export function pressedSheet() {
  const panel = new T.PlaneGeometry(1, 1, 6 * flutes, 1).rotateX(-Math.PI / 2)
  const { position, normal } = panel.attributes
  for (let i = 0; i < position.count; i++) {
    const t = ((i % (6 * flutes + 1)) * Math.PI) / 3
    position.setY(i, 0.019 * Math.cos(t))
    const dx = 0.019 * 2 * Math.PI * flutes * Math.sin(t)
    const length = Math.hypot(1, dx)
    normal.setXYZ(i, dx / length, 1 / length, 0)
  }
  return panel
}

// A folded semicircular gutter, open along its upper edge. Its long
// axis is local Y, like the downpipes. Roll it 90° at the eave.
export function halfRound() {
  const section = [
    new T.Vector2(0.5, -0.5),
    new T.Vector2(0.5, 0.5),
    new T.Vector2(0.456, 0.5),
    new T.Vector2(0.456, -0.5),
    new T.Vector2(0.5, -0.5)
  ]
  const gutter = new T.LatheGeometry(section, 12, Math.PI, Math.PI)
  const { position, uv, normal } = gutter.attributes
  for (let i = 0; i < position.count; i++) {
    const j = i % section.length
    const radius = (j === 2 || j === 3 ? -1 : 1) * section[j].x
    normal.setXYZ(i, position.getX(i) / radius, 0, position.getZ(i) / radius)
    uv.setXY(i, uv.getX(i) * 0.5, position.getY(i) + 0.5)
  }
  return gutter
}

// Both surfaces use the engine's GGX lighting and baked PCF. Store normal
// XY, perceptual roughness, and either wood cavity or exposed metal together.
export function farmSurface(map: T.Texture, normalMap: T.Texture, steel = false) {
  const skin = new T.MeshStandardMaterial({ map, normalMap, side: steel ? T.DoubleSide : T.FrontSide })
  skin.customProgramCacheKey = () => (steel ? 'zinc' : 'sugiita')
  skin.onBeforeCompile = shader => {
    const varyings = 'varying vec2 border;\n' + (steel ? '' : 'varying vec4 arris;\n')
    shader.vertexShader =
      varyings +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec3 size = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 q = position*size;
      vec2 offset = fract(instanceMatrix[3].xz*vec2(.293,.719));
      ${
        steel
          ? `
        vMapUv = vec2(q.x*.32,-q.z*.287)+offset;
        border = vec2((position.z+.5)*size.z, distance(cameraPosition,instanceMatrix[3].xyz));
      `
          : `
        vec2 face = abs(normal.y)>.5 ? q.xz : (abs(normal.x)>.5 ? q.zy : q.xy);
        vec2 span = abs(normal.y)>.5 ? size.xz : (abs(normal.x)>.5 ? size.zy : size.xy);
        if (size.y<.52 && span.x>span.y) {
          face = face.yx;
          span = span.yx;
        }
        arris = vec4(face,span*.5);
        vMapUv = face/vec2(2.93,3.54)+offset;
        border = size.y>=1.90 && abs(normal.y)<.5 ? (.5+vec2(-position.y,position.y))*size.y : vec2(5.);
      `
      }
      vNormalMapUv = vMapUv;
    `
      )
    if (steel) {
      // Filter the rib highlights when the folds become subpixel. The flat
      // distant mesh has the same UVs and keeps each patch of primer intact.
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        float farSheet = smoothstep(42.,115.,distance(cameraPosition,instanceMatrix[3].xyz));
        objectNormal = mix(objectNormal,vec3(0.,1.,0.),farSheet);
      `
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.y *= 1.-farSheet;
      `
        )
    }
    shader.fragmentShader =
      varyings +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec4 finish = texture2D(normalMap,vNormalMapUv);
      // Both texture axes mirror at tile boundaries. Reverse the normal
      // derivatives as well so light still catches the raised side.
      vec2 slope = (finish.xy*2.-1.)*sign(1.-mod(vNormalMapUv,2.));
      ${
        steel
          ? ''
          : `
        // Round the sawn edges in tangent space. Reduce their highlight
        // continuously once the pixel footprint is wider than the bevel.
        vec2 edge = arris.zw-abs(arris.xy);
        vec2 pixel = fwidth(arris.xy);
        vec2 radius = min(arris.zw*.38,vec2(.018));
        vec2 bevel = 1.-smoothstep(vec2(0.),radius+pixel*.5,edge);
        bevel *= radius/(radius+pixel*.74);
        slope += sign(arris.xy)*bevel*.54;
        diffuseColor.rgb *= 1.+.17*max(bevel.x,bevel.y);
      `
      }
      normal = normalize(tbn*vec3(slope,sqrt(max(.01,1.-dot(slope,slope)))));
      roughnessFactor = clamp(finish.b,.28,.97);
      ${
        steel
          ? `
        float repair = smoothstep(.13,.41,vColor.b-vColor.r);
        float grain = dot(diffuseColor.rgb,vec3(.29,.55,.16));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.79,.88,.92)*(.17+grain*1.25),repair*.83);
        metalnessFactor = mix(finish.a,.67,repair);
        // Keep sun glints broad once a pixel spans several corrugations.
        float filtered = smoothstep(.025,.088,fwidth(vNormalMapUv.x)+fwidth(vNormalMapUv.y));
        roughnessFactor = max(roughnessFactor, .43+.34*max(filtered,smoothstep(42.,106.,border.y)));
        float lap = smoothstep(0.,.17,border.x);
        diffuseColor.rgb *= gl_FrontFacing ? .57+.43*lap : .34;
      `
          : `
        // Evaluate the falloff after interpolation. There are only two
        // vertices along each upright, so vertex shading flattens the bay.
        float cap = 1.-smoothstep(0.,1.02,border.x);
        float foot = 1.-smoothstep(0.,.52,border.y);
        diffuseColor.rgb *= 1.18*finish.a*(1.-.56*cap-.35*foot);
      `
      }
    `
      )
    if (steel)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      // Broad sky lobe on exposed zinc. This roof is itself in the car
      // probe, so never sample the active cube face during its update.
      vec3 ray = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      vec3 sky = mix(vec3(.085,.074,.044),vec3(.48,.58,.74),smoothstep(-.16,.65,ray.y));
      float grazing = 1.-saturate(dot(normal,normalize(vViewPosition)));
      vec3 f0 = mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
      reflectedLight.indirectSpecular += sky*mix(f0,vec3(1.),pow(grazing,5.))*(1.-.72*roughnessFactor);
    `
      )
  }
  return skin
}

// A concrete floor runs from the light at the threshold to the darker
// rear wall. Local distances keep the grime line the same width on a
// narrow lean-to and on the full shop apron.
export function workFloor(map: T.Texture, normalMap: T.Texture) {
  const material = new T.MeshStandardMaterial({ map, normalMap })
  material.onBeforeCompile = shader => {
    const varying = 'varying vec3 margin;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec3 dims = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 local = position*dims;
      vec2 p = abs(normal.y)>.5 ? local.xz : (abs(normal.x)>.5 ? local.zy : local.xy);
      vMapUv = p*.44+fract(instanceMatrix[3].xz);
      vNormalMapUv = vMapUv;
      margin = vec3((.5-position.z)*dims.z,(.5+position.z)*dims.z,normal.y);
    `
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec4 grit = texture2D(normalMap,vNormalMapUv);
      vec2 slope = (grit.xy*2.-1.)*sign(1.-mod(vNormalMapUv,2.));
      normal = normalize(tbn*vec3(slope,1.));
      roughnessFactor = clamp(grit.b,.68,.96);
      float dirt = .56+.48*grit.a;
      float shade = (1.-.53*smoothstep(.22,3.54,margin.x))*(.36+.64*smoothstep(.03,.86,margin.y));
      diffuseColor.rgb *= dirt*(margin.z>.5 ? shade : .83);
    `
      )
  }
  return material
}

export function toolRack(map: T.Texture) {
  const material = new T.MeshLambertMaterial({ map })
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 edge = min(vMapUv,1.-vMapUv);
      float open = smoothstep(0.,.13,min(2.*edge.x,edge.y));
      diffuseColor.rgb *= (.28+.58*open)*(1.-.52*smoothstep(.48,1.,vMapUv.y));
    `
    )
  }
  return material
}
