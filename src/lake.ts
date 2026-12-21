import { reflectionView } from './visibility.ts'
import * as T from 'three'
import { piers } from './map.ts'
import { reflectionLayer } from './jetty.ts'
import { windRipples } from './materials.ts'
import { waveTile } from './waves.ts'

// Only the moorings and their fittings are drawn into the near reflection.
// Further out it resolves to the same horizon used by the sky and car.
const reflection = new T.WebGLRenderTarget(832, 468, {
  colorSpace: T.SRGBColorSpace,
  generateMipmaps: true,
  minFilter: T.LinearMipmapLinearFilter
})
export const waterLight = {
  reflection: { value: reflection.texture },
  projectReflection: { value: new T.Matrix4() },
  reflectivity: { value: 0 },
  waves: { value: waveTile() },
  swells: { value: windRipples }
}

export function harbourMirror(renderer: T.WebGLRenderer, scene: T.Scene) {
  let select: ReturnType<typeof reflectionView> | undefined
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(reflectionLayer)
  const plane = new T.Plane()
  const direction = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const clip = new T.Vector4(),
    far = new T.Vector4()
  return (eye: T.PerspectiveCamera) => {
    const point = eye.position
    let range = Infinity
    for (const { x, z, end } of piers) {
      const dz = point.z - T.MathUtils.clamp(point.z, z, end)
      range = Math.min(range, Math.hypot(point.x - x, point.y, dz))
    }
    waterLight.reflectivity.value = 1 - T.MathUtils.smoothstep(range, 58, 98)
    if (range >= 98) return
    mirror.position.copy(point)
    mirror.position.y *= -1
    eye.getWorldDirection(direction)
    direction.y *= -1
    mirror.up.set(0, 1, 0).applyQuaternion(eye.quaternion)
    mirror.up.y *= -1
    mirror.lookAt(direction.add(mirror.position))
    mirror.updateMatrixWorld()
    const projection = mirror.projectionMatrix.copy(eye.projectionMatrix)
    // An oblique near plane clips submerged keels and piles. Preserve
    // the horizontal and vertical perspective of the real camera.
    plane.set(up, 0).applyMatrix4(mirror.matrixWorldInverse)
    const n = plane.normal
    clip.set(n.x, n.y, n.z, plane.constant)
    far.set(Math.sign(n.x), Math.sign(n.y), 1, 1).applyMatrix4(eye.projectionMatrixInverse)
    if (far.dot(clip) <= 0.00001) {
      waterLight.reflectivity.value = 0
      return
    }
    clip.multiplyScalar(2 / far.dot(clip))
    const e = projection.elements
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    mirror.projectionMatrixInverse.copy(projection).invert()
    waterLight.projectReflection.value.multiplyMatrices(projection, mirror.matrixWorldInverse)
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(reflection)
    select ??= reflectionView(scene, reflectionLayer)
    renderer.render(select(point), mirror)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
  }
}

// Two long gravity waves roll toward the beach. Pass their analytic slopes
// to the fragment shader instead of lighting the individual mesh triangles.
export const swellVertex = `
  uniform float time;
  varying vec2 swellSlope;

  float lakeSwell(vec3 point, float depth) {
    swellSlope = vec2(0.);
    if (point.y != 0. || depth > 110.) return 0.;
    vec2 k1 = vec2(.089,.449), k2 = vec2(-.121,.312);
    vec2 phase = vec2(dot(point.xz,k1),dot(point.xz,k2)) + time*vec2(2.28,1.95);
    vec2 amplitude = vec2(.072,.048)*smoothstep(-2.,12.,depth)*(1.-smoothstep(68.,110.,depth));
    vec2 gradient = amplitude*cos(phase);
    swellSlope = k1*gradient.x + k2*gradient.y;
    return dot(amplitude,sin(phase));
  }
`

export const openWater = `
  uniform sampler2D swells, reflection, waves;
  uniform mat4 projectReflection;
  uniform float reflectivity;
  varying vec2 swellSlope;

  vec4 waveBand(vec2 uv) {
    return texture2D(waves,uv) - 128./255.;
  }

  vec3 openWater(vec2 p, vec3 ray, float dist, float shade, vec3 baseTint) {
    // Broad wind patches and crossing trains. Different speeds let the
    // short waves bunch up on the advancing faces of the longer ones.
    float gust = texture2D(current,p*vec2(.004,.009)+time*vec2(.008,.015)).r;
    float wind = texture2D(current,p*vec2(.00067,.0016)+time*vec2(.002,.003)).r;
    // Looking along the surface, even nearby pixels can cover many
    // wavelets. Filter out their contrast before the horizon.
    float footprint = length(fwidth(p));
    float reach = smoothstep(.3,4.,footprint);
    float unresolved = smoothstep(.5,8.,footprint);
    float haze = smoothstep(1300.,4450.,dist);
    vec2 drift = vec2(gust,wind)-.5;
    const mat2 turn = mat2(.8,.6,-.6,.8);
    vec4 farSet = waveBand(p*vec2(.0023,.0036) + time*vec2(.005,.021));
    vec4 swell = waveBand(turn*p*.019 + .08*drift + time*vec2(-.014,.054));
    vec4 chop = vec4(0.), ripple = vec4(0.);
    float fine = 0., fleck = 0.;
    // Retain the fine, irregular capillary structure of the original
    // ripple photograph. Its green channel averages .153 in linear light.
    if (reach < 1.) {
      chop = waveBand(p*.089 + .093*farSet.xy + time*vec2(.017,.11));
      ripple = waveBand(transpose(turn)*p*.31 + .049*swell.xy + time*vec2(.044,.202));
      fine = texture2D(swells,p*vec2(.1,.081)+.068*swell.xy+time*vec2(.014,.049)).g-.153;
    }
    if (reach > 0.) {
      fleck = texture2D(swells,p*vec2(.0015,.0011)+.019*drift+time*vec2(.003,.007),-.55).g-.153;
    }
    float detail = mix(fine,fleck,reach);
    vec2 slope = (.35*(turn*ripple.xy) + .37*chop.xy)*(1.-reach) + .25*(transpose(turn)*swell.xy);
    slope += farSet.xy*(.047+.17*reach) + detail*vec2(.16,.33);
    float energy = (.51+.63*gust+.43*wind)*(1.-.56*haze);
    slope = swellSlope + slope*energy*vec2(.86,1.);
    vec3 n = normalize(vec3(-slope.x,1.,-slope.y));
    float cosine = clamp(dot(n,-ray),0.,1.);
    float fresnel = .021+.94*pow(1.-cosine,5.);
    vec3 bounced = reflect(ray,n);
    // At grazing angles a neighbouring wave masks facets facing below
    // the horizon. Blend those into the blue light between the crests.
    float exposed = smoothstep(-.11,.145,bounced.y);
    vec3 sky = skyColor(vec3(bounced.x,abs(bounced.y),bounced.z),false,true);
    vec3 environment = mix(vec3(.023,.076,.166),sky,exposed);
    environment = mix(environment,vec3(.102,.202,.374),.45*unresolved);
    float offshore = smoothstep(3.,68.,depth);
    vec3 body = mix(baseTint*vec3(.49,.73,.75),vec3(.008,.044,.114),offshore);
    float crest = chop.z+.68*swell.z+.49*farSet.z;
    body *= .67+.52*wind+.26*gust+.64*crest;
    if (depth < 14. && dist < 64.) {
      // The shingle sits on the same shallow grade as the beach.
      vec3 through = refract(ray,n,.752);
      float path = max(0.,depth*.047)/max(.55,-through.y);
      vec2 uv = abs(fract((p+through.xz*path)*.21)*2.-1.);
      vec3 stones = texture2D(riverbed,vec2(.509,.009)+.482*uv).rgb;
      vec3 transmission = exp(-path*vec3(2.7,1.3,1.));
      float clear = (1.-smoothstep(6.,14.,depth))*(1.-smoothstep(36.,64.,dist));
      body = mix(body,stones*vec3(.68,.87,.78),clear*transmission);
    }
    vec3 water = mix(body,environment*vec3(.69,.85,.98),.073+.71*fresnel);
    // A widening lobe accounts for the slope variance lost to mip filtering.
    vec3 halfVector = normalize(skylight.xyz-ray);
    float alignment = max(0.,dot(n,halfVector));
    float width = mix(.00056,.009,reach);
    float glint = exp((alignment-1.)/width);
    vec3 sunlight = mix(vec3(1.,.92,.78),vec3(1.,.66,.35),goldenHour);
    water += sunlight * glint * (.0033/width);
    float peak = mix(chop.w+.55*ripple.w+.36*crest,farSet.w+.65*swell.w,reach);
    float breaking = smoothstep(.33,.63,peak*.49+detail*(1.38+.86*reach)+.19*(gust-.5));
    // Retreating wash leaves a broken line of foam over the shingle.
    float wash = 1.-smoothstep(.0,.85,abs(depth-.62+.48*sin(2.28*time+.089*p.x)+.96*crest));
    breaking += wash*smoothstep(-.04,.24,detail+.36*peak);
    water *= 1.+(2.34+1.02*reach)*detail+.28*(gust-.5)+.29*(wind-.5);
    water += vec3(.46,.59,.65)*breaking;
    water = mix(water,vec3(.096,.168,.267),.49*haze);
    water *= 1.-.56*shade;
    if (reflectivity > 0. && dist < 136.) {
      vec4 q = projectReflection*vec4(pos,1.);
      vec2 uv = .5+.5*q.xy/q.w;
      vec3 offset = mat3(viewMatrix)*(bounced-vec3(ray.x,-ray.y,ray.z));
      uv += offset.xy*vec2(.091,-.122)*(.28+.72*smoothstep(0.,16.,dist));
      vec2 edge = min(uv,1.-uv);
      float visible = smoothstep(.0,.017,min(edge.x,edge.y))*reflectivity;
      vec4 object = texture2D(reflection,uv,.33);
      float amount = visible*(.28+.67*fresnel)*(1.-smoothstep(97.,136.,dist));
      water = water*(1.-object.a*amount)+object.rgb*amount*vec3(.68,.77,.84);
    }
    return water;
  }
`
