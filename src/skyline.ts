import * as T from 'three'
import { bodyShadows, exhaustLight, rearLight } from './vehicleLighting.ts'

// Project in attachment space. The spray stays fixed to each painted panel
// through body roll, and the dirt on the sidewalls spins with the wheels.
const roadGrime = `
  uniform sampler2D spray;
  uniform vec2 deposits;
  varying vec3 panel;

  vec3 weather(vec3 base, vec3 p, float light) {
    float load = mix(deposits.x, deposits.y, smoothstep(-.44,.44,p.x));
    if (load <= 0.) return base;
    float width = abs(p.x);
    float edge = smoothstep(.34,.83,width);
    float end = smoothstep(2.07,2.225,abs(p.z));
    float rear = smoothstep(1.87,2.23,p.z);
    float axle = p.z + (p.z < 0. ? 1.3325 : -1.3325);
    float rim = length(vec2(axle, max(p.y-.327,0.)));
    float arch = (1.-smoothstep(.37,.51,rim))*edge;
    float kick = smoothstep(.21,.42,axle)*(1.-smoothstep(.47,1.08,axle))*edge;

    // Two throws per flank, rising behind each tire. Across the bumpers
    // the outer corners catch more dirt than the centre.
    float lift = .052*kick + .065*rear + .031*edge*end;
    float v = (p.y-.046-lift) / (.60 + .22*kick + .24*rear);
    float side = texture2D(spray, vec2(.46*p.z + .16*p.x, v)).r;
    float face = texture2D(spray, vec2(.5-.55*p.x + .21*p.z, v+.035)).r;
    float flecks = mix(side,face,end);
    float grit = texture2D(spray, vec2(1.33*p.z+1.12*p.x, .27+.35*p.y)).r;
    float cake = 1.-smoothstep(.13,.41,p.y-lift);
    float powder = 1.-smoothstep(.19,.81,p.y-.1*rear);
    // The mask encodes individual droplets. Fill the largest flecks
    // first so fresh mud appears in patches and never slides up a panel.
    float falloff = 1.-smoothstep(.31,.96,p.y+.08*grit-.18*arch);
    float spots = (flecks*.95+grit*.43)*falloff;
    float splatter = smoothstep(.71,.91,spots+load*.59);
    float film = (.56*cake+.14*powder+.26*arch+.21*kick)*load;
    float cover = film*(.47+grit) + splatter*min(1.,load*5.);
    vec3 clay = mix(vec3(.045,.028,.018),vec3(.39,.281,.197),
                    clamp(.28+grit*.86+flecks*.28-.31*cake,0.,1.));
    return mix(base,clay*light,min(.98,cover));
  }
`

// Feed Three's GGX lobes from the moving probe. A PMREM conversion
// after every cube face would prefilter all six faces each frame.
const reflectionGLSL = `
  uniform samplerCube surroundings;
  vec3 reflectedScene(vec3 eye, vec3 n, float blur) {
    vec3 ray = reflect(-eye,n) * mat3(viewMatrix);
    vec3 environment = textureCube(surroundings,ray,blur).rgb;
    float below = 1.-smoothstep(-.47,-.04,ray.y);
    vec3 ground = min(environment,vec3(.29,.239,.2));
    return mix(environment,ground*(1.-.72*below),below);
  }
  vec3 radianceAt(vec3 eye, vec3 n, float rough) {
    vec3 ray = reflect(-eye,n) * mat3(viewMatrix);
    // Explicit LOD keeps fine reflected edges stable across curved
    // triangles. The road and bright sky have different exposure.
    float mip = clamp(log2(1.+185.*rough*rough*rough),0.,7.);
    vec3 env = textureLod(surroundings,ray,mip).rgb;
    float sky = smoothstep(-.06,.53,ray.y);
    float bright = smoothstep(.44,.95,min(env.g,env.b));
    float below = 1.-smoothstep(-.51,-.08,ray.y);
    env = mix(env,min(env,vec3(.26,.205,.168))*(1.-.68*below),below);
    return env*(1.07 + sky*(.47+bright*1.12));
  }
`

type Surfaces = { lacquer: T.Texture; metallic: T.Texture; prisms: T.Texture; twill: T.Texture; tread: T.Texture }

export async function carSurfaces(): Promise<Surfaces> {
  const loader = new T.TextureLoader()
  const [lacquer, metallic, prisms, twill, tread] = await Promise.all([
    loader.loadAsync(new URL('../assets/r34/lacquer.webp', import.meta.url).href),
    loader.loadAsync(new URL('../assets/r34/metallic.webp', import.meta.url).href),
    loader.loadAsync(new URL('../assets/r34/prisms.webp', import.meta.url).href),
    loader.loadAsync(new URL('../assets/r34/twill.webp', import.meta.url).href),
    loader.loadAsync(new URL('../assets/r34/tread.webp', import.meta.url).href)
  ])
  for (const tile of [lacquer, metallic, twill, tread]) {
    tile.wrapS = tile.wrapT = T.RepeatWrapping
    tile.anisotropy = 4
  }
  prisms.flipY = false
  prisms.anisotropy = 4
  return { lacquer, metallic, prisms, twill, tread }
}

function lacquer(reflection: T.Texture, spray: T.Texture, deposits: T.Vector2, maps?: Surfaces) {
  const mat = new T.MeshPhysicalMaterial({
    name: 'TV2 • Bayside blue',
    vertexColors: true,
    color: new T.Color(.002, .114, .75),
    metalness: maps ? 1 : .72,
    roughness: maps ? 1 : .33,
    roughnessMap: maps?.metallic ?? null,
    metalnessMap: maps?.metallic ?? null,
    clearcoat: 1,
    clearcoatRoughness: .094,
    clearcoatNormalMap: maps?.lacquer ?? null,
    clearcoatNormalScale: new T.Vector2(.007, .007)
  })
  mat.customProgramCacheKey = () => 'bayside'
  mat.onBeforeCompile = shader => {
    bodyShadows(shader)
    shader.uniforms.surroundings = { value: reflection }
    shader.uniforms.spray = { value: spray }
    shader.uniforms.deposits = { value: deposits }
    shader.vertexShader =
      'varying vec3 panel;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panel = position;')
    shader.fragmentShader = roadGrime + reflectionGLSL + shader.fragmentShader
      .replace('#include <color_fragment>', `
        // Apply the baked contact term once, after integrating both lobes.
        float contact = vColor.r * (.63+.37*smoothstep(.095,.49,panel.y));
        float sun = visibility(panel);
        vec3 eye = normalize(vViewPosition);
      `)
      .replace('#include <lights_physical_fragment>', `
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT_NORMALMAP
          float flow = texture2D(clearcoatNormalMap,vClearcoatNormalMapUv).a;
          material.clearcoatRoughness += (flow-.5)*.084;
          // Real flakes are smaller than a pixel outside of close-up
          // views. Fade the sparkle as the projected area shrinks.
          vec4 plate = texture2D(metalnessMap,vMetalnessMapUv);
          float pixel = max(length(dFdx(panel)), length(dFdy(panel)));
          float glint = pow(saturate(1.-abs(plate.a-dot(eye,normal))),12.);
          float flake = (plate.r-.25)*.46 + glint*plate.r*2.7;
          material.diffuseColor *= 1.+flake*(1.-smoothstep(.00024,.0016,pixel));
        #endif
      `)
      .replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        reflectedLight.directDiffuse *= sun;
        reflectedLight.directSpecular *= sun;
        clearcoatSpecularDirect *= sun;
        radiance = 1.12*radianceAt(eye,normal,material.roughness);
        clearcoatRadiance = 1.32*radianceAt(eye,clearcoatNormal,material.clearcoatRoughness);
        // Keep the colour of the binder in the diffuse sky fill.
        iblIrradiance = vec3(.18,.22,.33);
      `)
      .replace('#include <opaque_fragment>', `
        float lit = saturate(reflectedLight.directDiffuse.b*3.2);
        outgoingLight = weather(outgoingLight*contact,panel,.23+.56*lit);
        #include <opaque_fragment>
      `)
  }
  return mat
}

// Draw the far pane first, then the near one. The seats and dashboard
// have already written depth so the view through both panes is unobstructed.
function glazing(reflection: T.Texture) {
  const glass = new T.MeshPhongMaterial({
    name: 'Smoked glass',
    color: 0x20344a,
    emissive: 0x0c1622,
    specular: 0x49667c,
    shininess: 95,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  })
  glass.onBeforeCompile = shader => {
    shader.uniforms.surroundings = { value: reflection }
    shader.vertexShader =
      'varying vec3 glazingPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n glazingPoint = position;')
    shader.fragmentShader =
      'varying vec3 glazingPoint;\n' +
      reflectionGLSL +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float edge = 1. - saturate(dot(normal,normalize(vViewPosition)));
      float sheen = pow(edge, 3.);
      vec3 ray = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      // Bow the reflected horizon across the glass. Sample the live
      // probe directly so trees remain visible down to the beltline.
      ray.xz += .39*glazingPoint.x*mat2(0.,1.,-1.,0.)*ray.xz;
      ray.y *= .58;
      vec3 scene = min(vec3(1.2),textureCube(surroundings,ray,-.6).rgb);
      float rear = smoothstep(1.,1.16,glazingPoint.z)*(1.-smoothstep(.65,.75,abs(glazingPoint.x)));
      float pitch = glazingPoint.y*31.;
      float wire = abs(fract(pitch)-.5);
      // Integrate the narrow heater strips over a pixel. Their apparent
      // width stays below that of the surrounding rubber seals at speed.
      float pixel = max(.022,fwidth(pitch));
      float filaments = rear * (1.-smoothstep(.008,.015+pixel*.66,wire))
        * min(1.,.075/pixel) * (1.-smoothstep(.16,.42,pixel));
      outgoingLight = outgoingLight*.21 + scene*(.45+.89*sheen);
      // A cool sun strip across the windscreen, with a ceramic border
      // just inside the bonded edge of both sloping panes.
      float front = 1.-smoothstep(-.23,-.14,glazingPoint.z);
      float y = glazingPoint.y;
      float band = front*smoothstep(1.195,1.278,y);
      float seal = min(1.274-y,y-mix(.937,.988,rear));
      float frit = (1.-smoothstep(.004,.014,seal))*max(front,rear);
      outgoingLight *= 1.-band*vec3(.35,.18,.12)-.38*frit;
      outgoingLight = mix(outgoingLight,vec3(.18,.065,.022),.48*filaments);
      diffuseColor.a = min(.98,diffuseColor.a+.20+.17*rear+.18*sheen+.09*band+.17*frit);
      #include <opaque_fragment>
    `
      )
  }
  return glass
}

// Some metal and plastic materials are shared by the shell and running
// gear in the GLB. Keep a separate shader for each coordinate system.
function dustyTrim(mat: T.MeshStandardMaterial, spray: T.Texture, wheel: boolean, deposits: T.Vector2) {
  const finish = mat.clone()
  const compile = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  finish.customProgramCacheKey = () => key + (wheel ? '-wheel' : '-trim')
  finish.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer)
    shader.uniforms.spray = { value: spray }
    shader.uniforms.deposits = { value: deposits }
    shader.vertexShader =
      'varying vec3 panel;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panel = position;')
    const dirt = wheel
      ? `
      float radius = length(panel.yz);
      float grit = texture2D(spray, vec2(.52+panel.z*1.35,.27+panel.y*.38)).r;
      float shoulder = smoothstep(.25,.33,radius);
      float deposit = (.12+.27*shoulder+grit*(.39+.22*shoulder))*min(1.,(deposits.x+deposits.y)*1.6);
      outgoingLight = mix(outgoingLight,vec3(.19,.132,.093)*light,deposit);
    `
      : `
      vec3 coated = weather(outgoingLight,panel,light);
      // Keep the registration legible and leave the bulk of the cabin clean.
      float plate = (1.-smoothstep(.15,.19,abs(panel.x)))*smoothstep(.29,.33,panel.y);
      float outside = smoothstep(.65,.78,abs(panel.x)) + smoothstep(1.7,2.1,abs(panel.z));
      outgoingLight = mix(outgoingLight,coated,.52*min(1.,outside)*(1.-.7*plate));
    `
    shader.fragmentShader =
      roadGrime +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float light = .44;
      #if NUM_DIR_LIGHTS > 0
        light += .57*max(0.,dot(normal,directionalLights[0].direction));
      #endif
      ${dirt}
      #include <opaque_fragment>
    `
      )
  }
  return finish
}

// The moulded facets are anchored to the lamp. Resolve their two slopes
// in the local surface directions as the camera passes around the car.
const prismGLSL = `
  vec3 prismNormal(vec3 pos, vec3 n, vec2 uv, vec2 slope) {
    vec3 u = cross(dFdy(pos),n), v = cross(n,dFdx(pos));
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec3 tangent = u*dx.x+v*dy.x;
    vec3 bitangent = u*dx.y+v*dy.y;
    float scale = max(dot(tangent,tangent),dot(bitangent,bitangent));
    return normalize(n+(tangent*slope.x+bitangent*slope.y)*inversesqrt(max(scale,1e-20)));
  }
`

// Internal prism sheet behind a polished polycarbonate cover. The
// stop-light filament illuminates only the annulus, never the indicator.
function optics(name: string, reflection: T.Texture, maps?: Surfaces) {
  const lens = new T.MeshPhysicalMaterial({ name, roughness: .26, clearcoat: 1, clearcoatRoughness: .09 })
  lens.customProgramCacheKey = () => maps ? 'rear-lens' : 'rear-lens-flat'
  lens.onBeforeCompile = shader => {
    shader.uniforms.surroundings = { value: reflection }
    if (maps) shader.uniforms.prisms = { value: maps.prisms }
    shader.fragmentShader = reflectionGLSL + prismGLSL + 'uniform sampler2D prisms;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 uv = vMapUv*1254.;
        float inner = step(620.,uv.x);
        vec2 p = (uv-vec2(mix(310.,936.,inner),320.))/vec2(280.,286.);
        float radius = length(p);
        float centre = 1.-smoothstep(.462,.487,radius);
        float amber = inner*centre;
        float power = saturate((diffuse.r-1.)/3.5);
        vec4 cells = ${maps ? 'texture2D(prisms,.5+.48958*p)' : 'vec4(.5,.5,.74,.15)'};
        float pigment = texture2D(map,vMapUv).r;
        vec3 ruby = vec3(.32,.00046,.0024);
        vec3 indicator = vec3(.86,.119,.001);
        diffuseColor.rgb = mix(ruby,indicator,amber)*(.46+.54*pigment)*cells.b;
      `)
      .replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        vec3 eye = normalize(vViewPosition);
        vec3 facet = prismNormal(-vViewPosition,normal,p,(cells.rg-.5)*.83);
        vec3 bowl = radianceAt(eye,facet,.26);
        float ring = smoothstep(.49,.54,radius)*(1.-smoothstep(.864,.94,radius));
        float well = smoothstep(.002,.034,abs(radius-.479));
        float focus = exp(-48.*(radius-.711)*(radius-.711));
        vec3 backing = (.21+2.03*bowl.g+.9*cells.a)*diffuseColor.rgb;
        totalEmissiveRadiance = backing*(.42+.58*well)*(.69+.44*focus+.41*centre+.21*amber);
        totalEmissiveRadiance += vec3(3.8,.038,.006)*power*ring*(.28+focus*(cells.b+.48*cells.a));
        clearcoatRadiance = 2.5*radianceAt(eye,normal,material.clearcoatRoughness);
        radiance = .35*bowl;
      `)
  }
  return lens
}

// The clear cover is smooth. Fluting behind it redirects the return from
// the reflector, with different tooling on the smaller side repeaters.
function flutedLens(source: T.MeshStandardMaterial, reflection: T.Texture) {
  const side = source.name === 'Indicator'
  const lens = new T.MeshPhysicalMaterial({
    name: source.name, map: side ? null : source.map, vertexColors: true,
    roughness: .28, clearcoat: 1, clearcoatRoughness: .114
  })
  lens.customProgramCacheKey = () => 'fluted-' + source.name
  lens.onBeforeCompile = shader => {
    shader.uniforms.surroundings = { value: reflection }
    shader.vertexShader = 'varying vec2 marker;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n marker = (position.zy-vec2(-.89,.709))/vec2(.036,.015);'
    )
    shader.fragmentShader = reflectionGLSL + prismGLSL + 'varying vec2 marker;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec2 atlas = vMapUv*1254.;
          float red = step(939.,atlas.y);
          vec2 p = (atlas-vec2(939.,mix(817.,1060.,red)))/vec2(274.5,96.56);
          vec2 grid = vec2(15.,5.)*p;
          vec3 dye = mix(vec3(.63,.67,.71),vec3(.39,.001,.002),red);
          float backing = .27+.59*texture2D(map,vMapUv).r;
        #else
          vec2 p = marker;
          vec2 grid = vec2(9.,3.5)*p;
          vec3 dye = vec3(.94,.135,.001);
          float backing = .74;
        #endif
        vec2 pitch = fwidth(grid);
        float detail = 1.-smoothstep(.21,.89,max(pitch.x,pitch.y));
        vec2 cell = fract(grid+.5)-.5;
        float edge = smoothstep(.395,.49,max(abs(cell.x),abs(cell.y)));
        float rim = smoothstep(.76,1.,max(abs(p.x),abs(p.y)));
        float ridges = cos(6.283185*cell.x);
        diffuseColor.rgb = dye*backing*(1.-.56*rim)*(.87+detail*(.12+.17*ridges-.48*edge));
      `)
      .replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        vec3 eye = normalize(vViewPosition);
        vec3 facet = prismNormal(-vViewPosition,normal,grid,vec2(.94,.54)*cell*detail);
        vec3 returnLight = radianceAt(eye,facet,.29);
        float focus = exp(-3.*dot(p,p));
        totalEmissiveRadiance = diffuseColor.rgb*(.17+.28*focus+.79*returnLight.g);
        radiance = .42*returnLight;
        clearcoatRadiance = 1.7*radianceAt(eye,normal,material.clearcoatRoughness);
      `)
  }
  return lens
}

// Feed the same incident light to paint, mouldings, metal and the mirror.
// A brushed or oxidised surface samples a wider cone than a polished rim.
function reflectedFinish(mat: T.MeshStandardMaterial, reflection: T.Texture, gain = 1) {
  mat.customProgramCacheKey = () => 'bnr34-' + mat.name
  mat.onBeforeCompile = shader => {
    shader.uniforms.surroundings = { value: reflection }
    shader.uniforms.reflectance = { value: gain }
    shader.fragmentShader = reflectionGLSL + 'uniform float reflectance;\n' + shader.fragmentShader.replace(
      '#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        radiance = reflectance*radianceAt(geometryViewDir,normal,material.roughness);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance = radianceAt(geometryViewDir,clearcoatNormal,material.clearcoatRoughness);
        #endif
      `
    )
  }
}

function castMetal(mat: T.MeshStandardMaterial, reflection: T.Texture, maps?: Surfaces) {
  const chrome = mat.name === 'Badge chrome'
  const exhaust = mat.name === 'Stainless exhaust'
  const polished = chrome || mat.name === 'Machined alloy'
  mat.color.setHex(chrome ? 0xf6f5f2 : exhaust ? 0xbfb8ab : polished ? 0xc3c6c8 : 0x999790)
  mat.metalness = chrome ? .96 : polished || exhaust ? .88 : .74
  mat.roughness = chrome ? .125 : polished ? .181 : exhaust ? .22 : .264
  if (!chrome && maps) {
    mat.normalMap = maps.lacquer
    mat.normalScale.setScalar(polished ? .006 : .015)
  }
  reflectedFinish(mat, reflection, chrome ? 1.1 : 1.46)
  const compile = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer)
    if (exhaust) {
      shader.uniforms.exhaustLight = exhaustLight
      shader.fragmentShader = 'uniform float exhaustLight;\n' + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        outgoingLight += vec3(.82,.27,.078)*exhaustLight*smoothstep(2.26,2.3,panel.z)
                       * (1.-smoothstep(.064,.071,bore));
        #include <opaque_fragment>
      `)
      // The heat stain fades towards the rolled, polished lip.
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float temper = 1.-smoothstep(2.16,2.29,panel.z);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.69,.49,.32),temper);
        float bore = length(panel.xy-vec2(-.459,.211));
        diffuseColor.rgb *= .12+.88*smoothstep(.063,.069,bore);
      `)
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      // Broader sky fill on upward-facing bevels. These are smaller
      // than the local probe's texels in a normal driving view.
      float slope = (normal*mat3(viewMatrix)).y;
      outgoingLight += diffuseColor.rgb*(.033 + ${chrome ? '.42' : '.19'}*smoothstep(-.26,.24,slope));
      #include <opaque_fragment>
    `)
  }
}

function centreStop(reflection: T.Texture) {
  const mat = new T.MeshStandardMaterial({ name: 'High stop', roughness: .153 })
  reflectedFinish(mat, reflection, 1.4)
  const compile = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer)
    shader.vertexShader = 'varying vec2 lamp;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n lamp=position.xy-vec2(0.,.904);'
    )
    shader.fragmentShader = 'varying vec2 lamp;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      float cell = lamp.x*105.;
      float ribs = cos(6.283185*cell)*(1.-smoothstep(.2,.65,fwidth(cell)));
      float border = 1.-smoothstep(.006,.011,abs(lamp.y));
      outgoingLight += diffuse*(.34+.1*ribs+.62*saturate(diffuse.r-1.))*border;
      #include <opaque_fragment>
      `
    )
  }
  return mat
}

export function finishCar(car: T.Group, reflection: T.Texture, spray: T.Texture, maps?: Surfaces) {
  const deposits = new T.Vector2()
  const paint = lacquer(reflection, spray, deposits, maps)
  const trim = new Map<string, T.MeshStandardMaterial>()
  const brake = optics('Brake optics', reflection, maps)
  const high = centreStop(reflection)
  car.traverse(mesh => {
    if (!(mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)) return
    const mat = mesh.material
    mesh.receiveShadow = true
    // Only the outer shell and tires outline the sun mask.
    // Keep this separate from Three's cached landscape shadow casters.
    const wheel = mesh.parent?.name.startsWith('Wheel') ?? false
    mesh.userData.silhouette = wheel
      ? mat.name === 'Sidewalls' || mat.name === 'Rubber • tread'
      : ['TV2 • Bayside blue', 'Smoked glass', 'Graphite • aero'].includes(mat.name)
    // Fill depth before the road and foliage shade pixels hidden by the car.
    mesh.renderOrder = -1
    if (mat.map) mat.map.anisotropy = 4
    let finish: T.Material = mat
    switch (mat.name) {
      case 'TV2 • Bayside blue':
      case 'TV2 • shoulder':
        finish = paint
        break
      case 'Smoked glass':
        finish = glazing(reflection)
        break
      case 'Sidewalls':
        mat.color.setScalar(0.59)
        mat.bumpMap = mat.map
        mat.bumpScale = 0.0015
        mat.roughness = .71
        reflectedFinish(mat, reflection, .38)
        break
      case 'Rubber • tread':
        mat.roughness = .82
        mat.color.setHex(0x282728)
        mat.normalMap = maps?.tread ?? null
        mat.normalScale.setScalar(.85)
        mat.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            #ifdef USE_NORMALMAP
              float depth = texture2D(normalMap, vNormalMapUv).a;
              diffuseColor.rgb *= .12+1.13*depth;
            #endif
          `)
        }
        break
      case 'Brake disc':
        mat.color.setHex(0x898782)
        mat.metalness = .78
        mat.roughness = .435
        mat.onBeforeCompile = shader => {
          shader.vertexShader = 'varying vec2 disc;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\n disc = position.yz;'
          )
          shader.uniforms.surroundings = { value: reflection }
          shader.fragmentShader = reflectionGLSL + 'varying vec2 disc;\n' + shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            float r = length(disc);
            vec2 tangent = vec2(disc.y,-disc.x)/max(.001,r);
            vec3 env = radianceAt(normalize(vViewPosition),normal,.37);
            float highlight = pow(abs(dot(tangent,vec2(.901,.434))),14.);
            outgoingLight += diffuseColor.rgb*(.66*env+vec3(.049+.49*highlight));
            float wear = sin(r*2600.)*.091 + sin(r*980.)*.075 + sin(r*7241.)*.038;
            outgoingLight *= .75+.27*abs(disc.x)/max(.001,r)
              + wear*(1.-smoothstep(.0004,.002,fwidth(r)));
            #include <opaque_fragment>
            `
          )
        }
        break
      case 'Brembo • gold':
        mat.color.setHex(0xe69725)
        mat.emissive.setHex(0x321a00)
        mat.metalness = .51
        mat.roughness = .295
        reflectedFinish(mat, reflection, 1.4)
        break
      case 'Headlamp glass': {
        const cover = new T.MeshStandardMaterial({
          name: mat.name, color: 0x18202d, roughness: .09,
          transparent: true, depthWrite: false, opacity: .235
        })
        reflectedFinish(cover, reflection, 4.5)
        finish = cover
        break
      }
      case 'Reflector bowls':
        mat.color.setHex(0xe4e9ef)
        mat.metalness = .9
        mat.roughness = .19
        reflectedFinish(mat, reflection, 1.0)
        break
      case 'Mirror silver':
        mat.color.setHex(0xd0dde2)
        mat.metalness = .99
        mat.roughness = .072
        reflectedFinish(mat, reflection, .83)
        break
      case 'Window frames':
        mat.color.setHex(0x11151c)
        mat.roughness = .197
        reflectedFinish(mat, reflection, 1.16)
        break
      case 'Carbon twill': {
        const carbon = new T.MeshPhysicalMaterial({
          name: mat.name, vertexColors: true, color: 0x353942, metalness: .51, roughness: .34,
          normalMap: maps?.twill ?? null, normalScale: new T.Vector2(.29,.29),
          clearcoat: .76, clearcoatRoughness: .17
        })
        reflectedFinish(carbon, reflection)
        const compile = carbon.onBeforeCompile
        carbon.onBeforeCompile = (shader, renderer) => {
          compile.call(carbon, shader, renderer)
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            #ifdef USE_NORMALMAP
              float fibers = texture2D(normalMap,vNormalMapUv).a;
              diffuseColor.rgb *= .21+1.28*fibers;
            #endif
          `)
        }
        finish = carbon
        break
      }
      case 'Exhaust liner':
        mat.color.setHex(0x28231e)
        mat.metalness = .37
        mat.roughness = .51
        mat.onBeforeCompile = shader => {
          shader.uniforms.exhaustLight = exhaustLight
          shader.vertexShader = 'varying vec3 pipe;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\n pipe = position;'
          )
          shader.fragmentShader = 'varying vec3 pipe; uniform float exhaustLight;\n' + shader.fragmentShader.replace(
            '#include <opaque_fragment>', `
            vec2 radial = pipe.xy-vec2(-.459,.211);
            float row = pipe.z*122.;
            vec2 grid = vec2(atan(radial.y,radial.x)*7.6394+.5*mod(floor(row),2.),row);
            float hole = length(fract(grid)-.5);
            float lip = smoothstep(2.16,2.288,pipe.z);
            float metal = smoothstep(.18,.31,hole);
            outgoingLight = (outgoingLight+.035*lip*lip)*metal*lip;
            outgoingLight += vec3(1.6,.38,.075)*exhaustLight*(.3+.7*metal)*lip;
            #include <opaque_fragment>
            `
          )
        }
        break
      case 'Stop • lens':
        mat.roughness = .175
        reflectedFinish(mat, reflection, .78)
        break
      case 'Graphite • aero':
        mat.color.setHex(0x28282a)
        mat.roughness = 0.36
        mat.onBeforeCompile = shader => {
          shader.uniforms.surroundings = { value: reflection }
          shader.fragmentShader = reflectionGLSL + shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            vec3 eye = normalize(vViewPosition);
            float rim = 1.-saturate(dot(normal,eye));
            float exposed = (1.-smoothstep(.24,.35,panel.y))*smoothstep(1.8,2.1,abs(panel.z));
            outgoingLight += reflectedScene(eye,normal,2.1)*(.034+.25*pow(rim,4.))*exposed;
            #include <opaque_fragment>
            `
          )
        }
        break
      case 'Rubber • seals':
        mat.color.setHex(0x101114)
        mat.roughness = 0.68
        break
      case 'Plate • porcelain':
        mat.emissive.setScalar(0.15)
        mat.color.multiplyScalar(.71)
        break
      case 'Brake optics':
        brake.map = mat.map
        finish = brake
        break
      case 'Ruby optics': {
        const ruby = optics(mat.name, reflection, maps)
        ruby.map = mat.map
        finish = ruby
        break
      }
      case 'Indicator':
      case 'Clear optics':
        finish = flutedLens(mat, reflection)
        break
      case 'High stop':
        finish = high
        break
      case 'Badge chrome':
      case 'Machined alloy':
      case 'Stainless exhaust':
      case 'Gunmetal':
        castMetal(mat, reflection, maps)
        break
    }
    const exposed = [
      'Graphite • aero',
      'Badge chrome',
      'Machined alloy',
      'Gunmetal',
      'Stainless exhaust',
      'Plate • porcelain',
      'Sidewalls',
      'Rubber • tread'
    ]
    if (exposed.includes(mat.name)) {
      const key = mat.name + (wheel ? '-wheel' : '-body')
      if (!trim.has(key)) trim.set(key, dustyTrim(mat, spray, wheel, deposits))
      finish = trim.get(key)!
    }
    mesh.material = finish
  })
  return (braking: boolean, left = 0, right = 0, speed = 0) => {
    deposits.set(left, right)
    rearLight.value = braking ? 1 : .045+.21*T.MathUtils.smoothstep(Math.abs(speed),.7,11)
    brake.color.setRGB(1+3.5*rearLight.value, braking ? 3 : 1, 1)
    if (braking) high.color.setRGB(3,.042,.014)
    else high.color.setHex(0x94020c)
  }
}
