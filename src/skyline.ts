import * as T from 'three'

// Project in attachment space. The spray stays fixed to each painted panel
// through body roll, and the dirt on the sidewalls spins with the wheels.
const roadGrime = `
  uniform sampler2D spray;
  varying vec3 panel;

  vec3 weather(vec3 base, vec3 p, float light) {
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
    float v = (p.y-.046-lift) / (.55 + .16*kick + .14*rear);
    float side = texture2D(spray, vec2(.46*p.z + .16*p.x, v)).r;
    float face = texture2D(spray, vec2(.5-.55*p.x + .21*p.z, v+.035)).r;
    float flecks = mix(side,face,end);
    float grit = texture2D(spray, vec2(1.33*p.z+1.12*p.x, .27+.35*p.y)).r;
    float cake = 1.-smoothstep(.13,.41,p.y-lift);
    float powder = 1.-smoothstep(.19,.81,p.y-.1*rear);
    float cover = .075*cake + .041*powder + .103*arch + .47*flecks
                + grit*(.14*powder+.21*arch);
    vec3 clay = mix(vec3(.135,.068,.032),vec3(.62,.425,.228),
                   clamp(.33+grit*.55+flecks*.33-.27*cake,0.,1.));
    return mix(base,clay*light,min(.98,cover));
  }
`

// Use the same painted sky as the course. Compress its elevation so bands of
// cloud sweep across the shoulders as the car changes heading.
function lacquer(clouds: T.Texture, spray: T.Texture) {
  const mat = new T.MeshLambertMaterial()
  mat.customProgramCacheKey = () => 'bayside'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.cloudBank = { value: clouds }
    shader.uniforms.spray = { value: spray }
    shader.vertexShader = 'varying vec3 panel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n panel = position;'
    )
    shader.fragmentShader = `
      ${roadGrime}
      uniform sampler2D cloudBank;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 eye = normalize(vViewPosition);
      vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
      float rim = 1. - saturate(dot(normal, eye));
      float u = atan(ray.x,ray.z) / PI;
      vec3 sky = texture2D(cloudBank,vec2(u,clamp(.05 + .92*ray.y,.015,.96))).rgb;
      float sun = reflectedLight.directDiffuse.r / max(.001, diffuseColor.r);
      float lit = smoothstep(.02,.13,sun);
      float glint = smoothstep(.72,.93,sky.r);
      float height = panel.y;
      float side = smoothstep(.72,.818,abs(panel.x));
      float quarter = abs(abs(panel.z)-1.3325);
      float arch = length(vec2(quarter, height-.327));
      float line = .55 + .025*panel.z;
      float belt = height-line;
      float stepLight = .48*lit + .3*smoothstep(.34,.41,sun) + .22*smoothstep(.68,.76,sun);
      vec3 blue = mix(vec3(.001,.029,.21),vec3(.001,.099,.66),stepLight);
      blue *= .59 + .41*smoothstep(.19,.62,height);
      blue *= 1. - side*.33*smoothstep(.006,.009,belt)*(1.-smoothstep(.15,.16,belt));
      blue *= .74 + .26*smoothstep(.09,.12,ray.y);
      float reflection = smoothstep(.03,.055,ray.y)*(1.-smoothstep(.52,.56,ray.y));
      blue += vec3(.01,.19,.42)*reflection*(.24 + sky.r)*(.55 + .45*lit);

      // Narrow, anti-aliased pinlights on the lip, beltline and wheel arches.
      float edge = min(abs(height-.608) + .5*(1.-smoothstep(2.24,2.28,panel.z)),
                       mix(.3,min(abs(belt)+.1*(1.-smoothstep(.42,.51,quarter)),abs(arch-.383)),side));
      float ribbon = 1.-smoothstep(.002,.006+fwidth(edge),edge);
      ribbon = max(ribbon, smoothstep(.16,.18,ray.y)*(1.-smoothstep(.22,.25,ray.y)));
      float fresnel = smoothstep(.52,.81,rim);
      blue += vec3(.19,.51,.89)*(ribbon + fresnel*.39)*(.45+.55*lit)*(.56+.44*glint);
      blue += sky*glint*.05*lit;
      float rear = smoothstep(2.15,2.24,panel.z);
      float lip = smoothstep(.59,.61,height)*(1.-smoothstep(.634,.642,height));
      float deck = smoothstep(.86,.95,height)*(1.-smoothstep(.96,.97,height));
      blue *= 1.-rear*.32*(1.-smoothstep(.35,.52,height));
      blue += vec3(.008,.155,.38)*(lip + deck)*rear*(.61+.39*lit);
      float crease = smoothstep(.5,.505,height)*(1.-smoothstep(.55,.565,height));
      blue += vec3(.001,.013,.047)*crease*rear;
      float sparkle = pow(max(0.,cos(11.*panel.x+ray.x*14.)),20.);
      float trunkEdge = 1.-smoothstep(.001,.006+fwidth(height),abs(height-.934));
      blue += vec3(.65,.78,.9)*sparkle*rear*(lip*ribbon + trunkEdge*.5);
      float wing = smoothstep(2.,2.15,panel.z)*smoothstep(1.12,1.17,height);
      blue += vec3(.018,.19,.39)*wing;
      // Wing shade on the boot and the long highlight over the rear wheels.
      float shadow = smoothstep(1.76,1.79,panel.z)*(1.-smoothstep(2.03,2.06,panel.z));
      blue *= 1.-.39*shadow*smoothstep(.92,.96,height)*(1.-smoothstep(.99,1.,height));
      float shoulder = abs(height - .77 - .047*panel.z);
      float sweep = smoothstep(.7,1.,panel.z)*(1.-smoothstep(1.76,2.1,panel.z));
      blue += vec3(.075,.28,.56)*side*sweep*(1.-smoothstep(.002,.021,shoulder));
      blue *= 1.-.78*smoothstep(.84,.99,rim);

      outgoingLight = weather(blue,panel,.45+.6*stepLight);
      #include <opaque_fragment>
    `)
  }
  return mat
}

// Draw the far pane first, then the near one. The seats and dashboard
// have already written depth so the view through both panes is unobstructed.
function glazing() {
  const glass = new T.MeshPhongMaterial({
    color: 0x20344a,
    emissive: 0x0c1622,
    specular: 0x49667c,
    shininess: 95,
    side: T.DoubleSide,
    transparent: true,
    opacity: .42,
    depthWrite: false
  })
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1. - saturate(dot(normal,normalize(vViewPosition)));
      float sheen = pow(edge, 3.);
      outgoingLight += vec3(.095,.165,.29)*sheen;
      diffuseColor.a += .39*sheen;
      #include <opaque_fragment>
    `)
  }
  return glass
}

// Some metal and plastic materials are shared by the shell and running
// gear in the GLB. Keep a separate shader for each coordinate system.
function dustyTrim(mat: T.MeshStandardMaterial, spray: T.Texture, wheel: boolean) {
  const finish = mat.clone()
  const compile = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  finish.customProgramCacheKey = () => key + (wheel ? '-wheel' : '-trim')
  finish.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer)
    shader.uniforms.spray = { value: spray }
    shader.vertexShader = 'varying vec3 panel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n panel = position;'
    )
    const dirt = wheel ? `
      float radius = length(panel.yz);
      float grit = texture2D(spray, vec2(.52+panel.z*1.35,.27+panel.y*.38)).r;
      float shoulder = smoothstep(.25,.33,radius);
      float deposit = .018+.046*shoulder+grit*(.09+.18*shoulder);
      outgoingLight = mix(outgoingLight,vec3(.31,.19,.102)*light,deposit);
    ` : `
      vec3 coated = weather(outgoingLight,panel,light);
      // Keep the registration legible and leave the bulk of the cabin clean.
      float plate = (1.-smoothstep(.15,.19,abs(panel.x)))*smoothstep(.29,.33,panel.y);
      float outside = smoothstep(.65,.78,abs(panel.x)) + smoothstep(1.7,2.1,abs(panel.z));
      outgoingLight = mix(outgoingLight,coated,.52*min(1.,outside)*(1.-.7*plate));
    `
    shader.fragmentShader = roadGrime + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float light = .44;
      #if NUM_DIR_LIGHTS > 0
        light += .57*max(0.,dot(normal,directionalLights[0].direction));
      #endif
      ${dirt}
      #include <opaque_fragment>
    `)
  }
  return finish
}

export function finishCar(car: T.Group, clouds: T.Texture, spray: T.Texture) {
  const paint = lacquer(clouds, spray)
  const trim = new Map<string, T.MeshStandardMaterial>()
  const brake = new T.MeshBasicMaterial()
  const high = new T.MeshBasicMaterial()
  const ink = new T.MeshBasicMaterial({ color: 0x060e26 })
  car.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)) return
    const mat = mesh.material
    mesh.receiveShadow = true
    if (mat.map) mat.map.anisotropy = 4
    let finish: T.Material = mat
    switch (mat.name) {
      case 'Contour':
        finish = ink
        break
      case 'TV2 • Bayside blue':
      case 'TV2 • shoulder':
        finish = paint
        break
      case 'Smoked glass':
        finish = glazing()
        break
      case 'Sidewalls':
        mat.color.setScalar(.32)
        mat.roughness = .78
        break
      case 'Brake disc':
        mat.color.setHex(0x303138)
        mat.roughness = .56
        break
      case 'Rubber • seals':
      case 'Graphite • aero':
        mat.roughness = .72
        break
      case 'Plate • porcelain':
        mat.emissive.setScalar(.19)
        break
      case 'Brake optics':
        brake.map = mat.map
        finish = brake
        break
      case 'Ruby optics':
        finish = new T.MeshBasicMaterial({ map: mat.map })
        break
      case 'Clear optics':
        mat.emissiveMap = mat.map
        mat.emissive.setScalar(.43)
        break
      case 'High stop':
        finish = high
        break
      case 'Machined alloy':
      case 'Gunmetal':
        mat.color.setHex(mat.name === 'Gunmetal' ? 0x757887 : 0xbfc6d1)
        mat.metalness = .34
        mat.roughness = .33
        mat.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
            vec3 r = reflect(-normalize(vViewPosition), normal);
            float band = transformDirectionByInverseViewMatrix(r,viewMatrix).y;
            outgoingLight += diffuseColor.rgb*(.17+.59*smoothstep(.03,.16,band)
              -.47*smoothstep(.22,.6,band));
            #include <opaque_fragment>
          `)
        }
        break
    }
    const wheel = mesh.parent?.name.startsWith('Wheel') ?? false
    const exposed = ['Graphite • aero', 'Machined alloy', 'Gunmetal', 'Plate • porcelain', 'Sidewalls', 'Rubber • tread']
    if (exposed.includes(mat.name)) {
      const key = mat.name + (wheel ? '-wheel' : '-body')
      if (!trim.has(key)) trim.set(key, dustyTrim(mat, spray, wheel))
      finish = trim.get(key)!
    }
    mesh.material = finish
  })
  return (braking: boolean) => {
    brake.color.setScalar(braking ? 5 : 1.4)
    high.color.setHex(braking ? 0xff5237 : 0xb30c24)
  }
}
