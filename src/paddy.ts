import * as T from 'three'
import { bed, mudbank, mudRelief, paddyMud, roadReflection, windRipples } from './materials.ts'
import { skylight } from './daylight.ts'
import { paddies } from './map.ts'

// A filtered footprint ties the meniscus and the shadow in the silt to
// each real planting. The green channel retains the rows in aerial views.
export function floodedBeds(time: { value: number }) {
  const scale = 10
  const left = Math.min(...paddies.map(([x,,,w]) => x-w))-1
  const top = Math.min(...paddies.map(([,z,,,d]) => z-d))-1
  const width = scale*(Math.max(...paddies.map(([x,,,w]) => x+w))+1-left)
  const height = scale*(Math.max(...paddies.map(([,z,,,d]) => z+d))+1-top)
  const pixels = new Uint8Array(width*height*2)
  function root(x: number, z: number, h: number) {
    const u = (x-left)*scale-.5, v = (z-top)*scale-.5
    for (let j = Math.floor(v)-2; j <= v+3; j++)
      for (let i = Math.floor(u)-2; i <= u+3; i++) {
        const k = 2*(j*width+i)
        const r2 = ((i-u)**2 + (j-v)**2)/(h*h)
        pixels[k] = Math.max(pixels[k],255*Math.max(0,1-r2*.14)**2)
        pixels[k+1] = Math.max(pixels[k+1],255*Math.max(0,1-r2*.035))
      }
  }
  const roots = new T.DataTexture(pixels,width,height,T.RGFormat)
  roots.generateMipmaps = true
  roots.minFilter = T.LinearMipmapLinearFilter
  roots.magFilter = T.LinearFilter
  roots.anisotropy = 4
  roots.needsUpdate = true

  // Keep the landscape's shadow lookup and fog. Use one opaque surface
  // for both the refracted bed and the moving air/water interface.
  const material = new T.MeshLambertMaterial()
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      time, skylight, environment: roadReflection, silt: { value: paddyMud }, relief: { value: mudRelief },
      roots: { value: roots }, bank: { value: mudbank.map }, wind: { value: windRipples }, hollows: { value: bed }
    })
    const varying = 'varying vec3 world; varying vec4 bounds;\n'
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      world = position + modelMatrix[3].xyz;
      bounds = vec4(position.xz, abs(position.xz));`)
    shader.fragmentShader = varying + `
      uniform sampler2D silt, relief, roots, wind, hollows, bank;
      uniform samplerCube environment;
      uniform float time;
      uniform vec4 skylight;
    ` + shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', `
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
    `).replace('#include <opaque_fragment>', `
      vec2 p = world.xz;
      vec3 ray = normalize(world-cameraPosition);
      float dist = length(vViewPosition);
      float sun = getShadowMask();
      vec2 margin = bounds.zw-abs(bounds.xy);
      float edge = min(margin.x,margin.y);
      vec2 crop = texture2D(roots,(p-vec2(${left}.,${top}.))*vec2(${scale/width},${scale/height})).rg;
      float elevation = texture2D(hollows,p*.17).r-.5;
      float eddy = texture2D(hollows,p*.042).r;
      float depth = smoothstep(.04,1.42,edge+elevation*.84);
      // Capillary waves cross the rows. Shelter at the banks and stems
      // damps the long waves, leaving a small bright rim around each stem.
      vec2 wave = texture2D(wind,p*vec2(.31,.17)+vec2(.025,-.039)*time).rg-.153;
      wave += .58*(texture2D(wind,p.yx*.37+vec2(.016,.052)*time).gr-.153);
      vec2 slope = wave*(.11+.162*eddy)*(.4+.6*depth)*(1.-crop.r);
      slope += vec2(.09,-.067)*crop.r;
      vec3 n = normalize(vec3(slope.x,1.,slope.y));
      vec3 bounced = reflect(ray,n);
      float cosine = saturate(-dot(ray,n));
      float fresnel = .021+.979*pow(1.-cosine,5.);
      // Snell's law places the bed slightly behind the surface. Smooth
      // turbidity obscures it in deeper pockets, especially at grazing angles.
      vec3 below = refract(ray,n,.751);
      vec2 soilUV = (p+below.xz*(.03+.132*depth)+.13*elevation)*.49;
      vec4 grain = texture2D(relief,soilUV);
      vec2 tilt = (grain.rg*2.-1.)*(1.-2.*mod(floor(soilUV),2.));
      vec3 clay = texture2D(silt,soilUV).rgb*(.7+.61*grain.a+.24*tilt.x);
      float cover = saturate(.32+.58*depth+.18*elevation-.24*grain.a);
      vec3 sediment = mix(clay,vec3(.06,.069,.038),cover)*(.61+.51*eddy);
      sediment *= (.54+.46*sun)*(1.-.84*crop.r-.14*crop.g);

      // Reuse the car's environment cube. Mask the reflected horizon
      // where the raised lip cuts the ray before it reaches the sky.
      vec2 exitDistance = (bounds.zw-sign(bounced.xz)*bounds.xy)/max(abs(bounced.xz),vec2(.001));
      float travel = min(exitDistance.x,exitDistance.y);
      vec2 hit = p + travel*bounced.xz;
      float lip = textureLod(hollows,hit*.38,1.).r;
      float rise = travel*bounced.y;
      float openSky = smoothstep(.06,.41,rise+.32*(lip-.5));
      vec3 reflected = textureLod(environment,bounced,1.1+grain.b).rgb;
      vec3 bund = textureLod(bank,hit*.39+vec2(.0,rise*.46),3.).rgb;
      bund = mix(bund,vec3(.066,.099,.013),smoothstep(.17,.52,rise)*lip);
      reflected = mix(bund*(.46+.33*sun),reflected,openSky);
      float film = smoothstep(.05,.46,edge+elevation*.36-.22*grain.a);
      reflected = reflected * vec3(1.05,1.12,1.11) + openSky*vec3(.034,.061,.084);
      // The map can open before the car's reflection cube is populated.
      #ifndef USE_FOG
        reflected = vec3(.24,.38,.55);
      #endif
      float weight = (.122+.878*fresnel)*film;
      outgoingLight = mix(sediment,reflected,weight);
      // Tiny floating fragments accumulate in sheltered corners and
      // catch the light independently of the refracted straw below.
      float footprint = log2(max(1.,256.*length(fwidth(p))));
      if (edge < 2.1 && dist < 25.) {
        float wrack = textureLod(hollows,p*1.27,footprint).r + .44*elevation;
        float fleck = smoothstep(.71,.81,wrack) * (1.-smoothstep(.2,2.1,edge));
        float seeds = textureLod(hollows,p*7.3,footprint+2.6).r;
        fleck *= smoothstep(.41,.69,seeds+.09*wrack)*(1.-smoothstep(12.,25.,dist));
        outgoingLight = mix(outgoingLight,vec3(.27,.29,.072)*(.24+.78*sun),fleck);
      }
      float alignment = saturate(dot(bounced,skylight.xyz));
      outgoingLight += vec3(1.,.84,.58)*sun*film*openSky*
        (.29*pow(alignment,190.)+3.1*pow(alignment,2800.));
      outgoingLight *= .56+.44*smoothstep(.04,.79,edge);
      float distant = smoothstep(44.,104.,dist);
      outgoingLight = mix(outgoingLight,vec3(.124,.192,.032)*(.43+.62*sun),
        distant*crop.g*.92);
      #include <opaque_fragment>
    `)
  }
  function add(scene: T.Scene, x: number, z: number, level: number, w: number, d: number) {
    // All four corners encode the same half extents for bank intersections.
    const plane = new T.PlaneGeometry(2*w,2*d).rotateX(-Math.PI/2)
    const water = new T.Mesh(plane,material)
    water.position.set(x,level,z)
    water.receiveShadow = true
    scene.add(water)
  }
  return { add, root }
}
