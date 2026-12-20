import * as T from 'three'
import { bodyShadows, rearLight } from './vehicleLighting.ts'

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

// Sample the scene along the actual reflected eye ray. The clear coat
// reflects more sky at grazing angles, with deep blue metallic flake below.
const reflectionGLSL = `
  uniform samplerCube surroundings;
  vec3 reflectedScene(vec3 eye, vec3 n, float blur) {
    vec3 ray = reflect(-eye,n) * mat3(viewMatrix);
    vec3 environment = textureCube(surroundings,ray,blur).rgb;
    // Occlude the sky at rays under the sills. Beyond the diffuse road
    // strip, the probe has no terrain at angles well below the horizon.
    float below = 1.-smoothstep(-.47,-.04,ray.y);
    vec3 ground = min(environment,vec3(.29,.239,.2));
    return mix(environment,ground*(1.-.72*below),below);
  }
`

function lacquer(reflection: T.Texture, spray: T.Texture, deposits: T.Vector2) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.customProgramCacheKey = () => 'bayside'
  mat.onBeforeCompile = shader => {
    bodyShadows(shader)
    shader.uniforms.surroundings = { value: reflection }
    shader.uniforms.spray = { value: spray }
    shader.uniforms.deposits = { value: deposits }
    shader.vertexShader =
      'varying vec3 panel;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panel = position;')
    shader.fragmentShader =
      roadGrime +
      reflectionGLSL +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye = normalize(vViewPosition);
      // The boot pressing and bumper are very gently convex. Residual
      // variation below a millimetre breaks up long reflected edges.
      float tail = smoothstep(2.21,2.26,panel.z);
      vec2 orangePeel = texture2D(spray,fract(vec2(panel.x+panel.z,.73*panel.y)*1.62)).rg;
      vec3 warp = vec3(.096*panel.x,.043*sin(22.*panel.y+panel.x),0.)*tail;
      warp.xy += .009*(orangePeel-.5);
      normal = normalize(normal + mat3(viewMatrix*modelMatrix)*warp);
      float rim = 1. - saturate(dot(normal, eye));
      vec3 ray = reflect(-eye,normal)*mat3(viewMatrix);
      vec3 environment = reflectedScene(eye,normal,-.87);
      vec3 broad = reflectedScene(eye,normal,2.05);
      float openSky = visibility(panel);
      float sun = min(1.12,reflectedLight.directDiffuse.r)*openSky;
      float lit = smoothstep(.015,.66,sun);
      float occlusion = (.59+.41*smoothstep(.10,.65,panel.y))*diffuseColor.r;
      // Aluminium flakes under a blue pigment layer. The broad coloured
      // reflection rolls off much sooner than the sharp dielectric lobe.
      vec3 sky = vec3(.0014,.137,.93);
      float up = smoothstep(-.16,.65,ray.y);
      vec3 base = vec3(.0007,.006,.047) + sky*(sun*.17+.03*up);
      base += sky*min(vec3(1.5),broad)*(.42+.24*up);
      // Sub-millimetre flakes blend into the base coat at distance.
      float footprint = max(length(dFdx(panel)),length(dFdy(panel)));
      vec3 cell = fract(floor(panel*5600.)*vec3(.1031,.11369,.13787));
      cell += dot(cell,cell.yzx+19.19);
      float flake = fract((cell.x+cell.y)*cell.z);
      base *= 1.+(flake-.5)*.38*(1.-smoothstep(.00012,.00048,footprint));
      float shade = smoothstep(1.65,1.98,panel.z)*smoothstep(.88,.96,panel.y)*(1.-smoothstep(.98,1.02,panel.y));
      // Millimetre contact at the back of the open trunk emblem is
      // smaller than the boot lid's vertex spacing.
      if (panel.z>2.24 && abs(panel.x)<.064) {
        vec2 p = panel.xy - vec2(0.,.799);
        float ring = abs(length(p)-.038);
        float bridge = max(abs(p.x)-.048,abs(p.y)-.01);
        occlusion *= .44+.56*smoothstep(.0,.009,min(ring,bridge));
      }
      float fresnel = .064 + .86*pow(rim,5.);
      vec3 coat = base*(1.-fresnel)*(1.-.39*shade);
      // The road probe is low dynamic range. Restore the energy of
      // sunlit clouds in its upper hemisphere without lifting shadows.
      float cloud = smoothstep(.48,.98,min(environment.b,environment.g));
      coat += environment*fresnel*(1.42+up*(.63+cloud*1.7));
      coat += sky*up*cloud*.13;
      #if NUM_DIR_LIGHTS > 0
        float spec = saturate(dot(normal,normalize(directionalLights[0].direction+eye)));
        coat += lit * (sky*1.35*pow(spec,48.) + vec3(5.,4.7,4.4)*pow(spec,850.));
      #endif
      outgoingLight = weather(coat*occlusion,panel,.23+.56*lit);
      #include <opaque_fragment>
    `
      )
  }
  return mat
}

// Draw the far pane first, then the near one. The seats and dashboard
// have already written depth so the view through both panes is unobstructed.
function glazing(reflection: T.Texture) {
  const glass = new T.MeshPhongMaterial({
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

// Use the original moulded reflector pattern beneath a glossy cover.
// The red ring and the amber indicator have separate electrical circuits.
function optics(reflection: T.Texture) {
  const lens = new T.MeshPhongMaterial({ specular: 0x888888, shininess: 160 })
  lens.customProgramCacheKey = () => 'rear-lens'
  lens.onBeforeCompile = shader => {
    shader.uniforms.surroundings = { value: reflection }
    shader.fragmentShader = reflectionGLSL + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec2 uv = vMapUv*1254.;
      float inner = step(620.,uv.x);
      vec2 p = (uv-vec2(mix(310.,936.,inner),320.))/vec2(280.,286.);
      float radius = length(p);
      float amber = inner*(1.-smoothstep(.46,.51,radius));
      float flutes = atan(p.y,p.x)*112.+radius*12.;
      float facets = .65+.35*cos(flutes)*(1.-smoothstep(.5,3.,fwidth(flutes)));
      vec3 ruby = diffuseColor.rgb*vec3(.28,.019,.042) + vec3(.033,.0001,.002);
      vec3 indicator = vec3(.57,.109,.002)*(.31+.69*diffuseColor.r);
      // Dark moulded borders between the concentric reflector bowls.
      float ridge = abs(radius-.47);
      float border = smoothstep(.009,.058+fwidth(radius),ridge);
      float annulus = smoothstep(.5,.63,radius)*(1.-smoothstep(.82,.93,radius));
      ruby += vec3(.062,.0007,.003)*annulus;
      vec3 optic = mix(ruby,indicator,amber)*(.19+.81*border);
      optic *= .86+.14*smoothstep(-.45,.07,p.y);
      vec3 eye = normalize(vViewPosition);
      vec3 glint = reflectedScene(eye,normal,-.3);
      float edge = 1.-saturate(dot(eye,normal));
      float power = saturate((diffuse.r-1.)/3.5);
      float focus = exp(-85.*(radius-.69)*(radius-.69));
      vec3 light = vec3(3.47,.042,.006)*power*annulus*(.27+focus*facets);
      outgoingLight = optic*(.63+.26*facets+.28*reflectedLight.directDiffuse.r)
        + glint*(.045+.31*pow(edge,4.)) + reflectedLight.directSpecular + light;
      #include <opaque_fragment>
      `
    )
  }
  return lens
}

function castMetal(mat: T.MeshStandardMaterial, reflection: T.Texture) {
  const chrome = mat.name === 'Badge chrome'
  const polished = chrome || mat.name === 'Machined alloy'
  mat.color.setHex(chrome ? 0xfffcf5 : polished ? 0xbfc4c9 : 0x94918b)
  mat.metalness = polished ? .72 : .61
  mat.roughness = chrome ? .14 : polished ? .19 : .31
  mat.customProgramCacheKey = () => chrome ? 'badge-chrome' : 'cast-metal'
  mat.onBeforeCompile = shader => {
    shader.uniforms.surroundings = { value: reflection }
    shader.fragmentShader = reflectionGLSL + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 eye = normalize(vViewPosition);
      vec3 env = reflectedScene(eye,normal,roughness*6.);
      float edge = 1.-saturate(dot(eye,normal));
      ${chrome ? `
      // The polished chamfers pick up the sky, with a softer lobe
      // from the brushed faces of the lettering.
      float slope = (normal*mat3(viewMatrix)).y;
      vec3 soft = reflectedScene(eye,normal,3.);
      outgoingLight += diffuseColor.rgb*(vec3(.037)+.41*smoothstep(-.17,.17,slope)+.10*soft);
      ` : 'outgoingLight += diffuseColor.rgb*metalness*.23;'}
      outgoingLight += env*mix(diffuseColor.rgb,vec3(.92),pow(edge,4.))*metalness;
      #include <opaque_fragment>
      `
    )
  }
}

export function finishCar(car: T.Group, reflection: T.Texture, spray: T.Texture) {
  const deposits = new T.Vector2()
  const paint = lacquer(reflection, spray, deposits)
  const trim = new Map<string, T.MeshStandardMaterial>()
  const brake = optics(reflection)
  const high = new T.MeshBasicMaterial()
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
        mat.roughness = 0.78
        break
      case 'Brake disc':
        mat.color.setHex(0x706f6b)
        mat.roughness = 0.46
        mat.onBeforeCompile = shader => {
          shader.vertexShader = 'varying vec2 disc;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\n disc = position.yz;'
          )
          shader.fragmentShader = 'varying vec2 disc;\n' + shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            float r = length(disc);
            float wear = sin(r*2600.)*.065 + sin(r*980.)*.06;
            outgoingLight *= .75+.27*abs(disc.x)/max(.001,r)
              + wear*(1.-smoothstep(.0004,.002,fwidth(r)));
            #include <opaque_fragment>
            `
          )
        }
        break
      case 'Brembo • gold':
        mat.color.setHex(0xffad29)
        mat.emissive.setHex(0x542900)
        mat.metalness = 0.32
        mat.roughness = 0.28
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
      case 'Ruby optics':
        const ruby = optics(reflection)
        ruby.map = mat.map
        finish = ruby
        break
      case 'Clear optics':
        mat.emissiveMap = mat.map
        mat.emissive.setScalar(0.12)
        mat.roughness = 0.18
        mat.onBeforeCompile = shader => {
          shader.uniforms.surroundings = { value: reflection }
          shader.fragmentShader = reflectionGLSL + shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            vec3 eye = normalize(vViewPosition);
            float rim = 1.-saturate(dot(normal,eye));
            outgoingLight += reflectedScene(eye,normal,0.)*(.055+.48*pow(rim,4.));
            #include <opaque_fragment>
            `
          )
        }
        break
      case 'High stop':
        finish = high
        break
      case 'Badge chrome':
      case 'Machined alloy':
      case 'Gunmetal':
        castMetal(mat, reflection)
        break
    }
    const exposed = [
      'Graphite • aero',
      'Badge chrome',
      'Machined alloy',
      'Gunmetal',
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
    else high.color.setHex(0x9a0a15)
  }
}
