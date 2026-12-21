import { reflectionView } from './visibility.ts'
import * as T from 'three'
import { piers } from './map.ts'
import { reflectionLayer } from './jetty.ts'
import { windRipples } from './materials.ts'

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

// Advect two crossing wave trains in world space. Coarser, longer sets
// take over where the pixel footprint is too large to resolve wavelets.
export const openWater = `
  uniform sampler2D swells, reflection;
  uniform mat4 projectReflection;
  uniform float reflectivity;

  vec3 openWater(vec2 p, vec3 ray, float dist, float shade, vec3 baseTint) {
    vec2 wind=vec2(.014,-.029)*time;
    vec2 basin=vec2(.011*p.x+.002*p.y,.014*p.y);
    float pack=texture2D(current,basin*.144+wind*.18).r;
    float gust=texture2D(current,basin+wind).r;
    vec2 drift=.07*vec2(gust,pack);
    vec2 st=mat2(.91,.42,-.42,.91)*p;
    // The source is in linear light. Its green channel is centred on .153.
    float close=texture2D(swells,p*vec2(.076,.056)+drift+wind).g;
    float crossWind=texture2D(swells,st*.101-wind*1.32,-.33).g;
    float swell=texture2D(swells,p*vec2(.013,.009)+drift*.51+wind*.27,-.67).g;
    float fetch=texture2D(swells,st*vec2(.0023,.0017)-wind*.033,-.68).g;
    float reach=smoothstep(42.,228.,dist);
    float horizon=smoothstep(170.,1190.,dist);
    vec2 micro=mix(vec2(close,crossWind),vec2(swell,fetch),reach);
    float wave=mix(dot(micro,vec2(.67,.33)),fetch,horizon)-.153;
    float front=clamp(-ray.y,0.,1.);
    float fresnel=.022+.864*pow(1.-front,4.);
    vec2 slope=vec2(micro.x-micro.y,wave*1.71)*(.69+.72*gust);
    vec3 bounced=normalize(vec3(ray.x+slope.x*.48,abs(-ray.y+.83*slope.y),ray.z+slope.x*.36));
    vec3 sky=skyColor(bounced);
    float offshore=smoothstep(1.,82.,depth);
    vec3 body=mix(baseTint*vec3(.68,.75,.91),vec3(.009,.058,.168),offshore);
    float haze=smoothstep(1700.,4300.,dist);
    body=mix(body,vec3(.039,.126,.237),haze);
    vec3 silver=vec3(.091,.209,.417)*(.72+.56*pack);
    vec3 sheen=mix(silver,sky*vec3(.54,.65,.79),.54-.25*reach);
    vec3 water=mix(body,sheen,.145+.514*fresnel);
    if(depth<11. && dist<57.){
      // Shingle is still visible through the shallow band by the beach.
      vec2 uv=abs(fract((p+.72*slope)*.21)*2.-1.);
      vec3 stones=texture2D(riverbed,vec2(.509,.009)+.482*uv).rgb;
      float clear=(1.-smoothstep(.76,11.,depth))*(1.-smoothstep(34.,57.,dist));
      water=mix(water,stones*vec3(.684,.87,.78),clear*(1.-fresnel));
    }
    float light=clamp(.99+wave*(3.74+1.25*reach)+.21*(pack-.48)+.17*(gust-.5),.46,2.1);
    water*=light;
    // Glints travel with a crest and cluster on the sunward slopes.
    vec2 bearing=normalize(ray.xz+vec2(.0001));
    float sunward=max(0.,dot(bearing,normalize(skylight.xz)));
    float spec=pow(sunward,12.);
    float warm=pow(sunward,39.)*goldenHour;
    float shine=.027+1.57*spec+.78*warm;
    float crest=smoothstep(.094,.268,wave+.032*(gust-.42)+.026*(pack-.45));
    float glitter=smoothstep(.169,.294,micro.x-.153+.24*(micro.y-.16)+.061*(gust-.5));
    water+=vec3(.96,.982,1.)*crest*(.161+.29*shine);
    water+=mix(vec3(1.),vec3(1.,.903,.78),warm)*(glitter*(.23+2.67*shine)+.067*spec+.52*warm);
    if(reach>0.){
      // Cluster the distant, subpixel highlights in bands following the
      // shoreline. The longitudinal scale grows with the optical footprint
      // of the wave train viewed at grazing incidence from the pass.
      vec2 uv=vec2(p.x*.0057+.00032*p.y,.62-207./max(p.y-390.,280.));
      uv.y+=.0044*sin(.43*p.x+gust+time*.37);
      float crest=texture2D(swells,uv+wind*.038+drift*.066,-.49).g-.153;
      float sparkle=smoothstep(.112,.238,crest+.05*wave+.062*(pack-.47)+.043*(gust-.5));
      water*=1.+reach*(1.71*crest+.19*(gust-.46));
      water+=reach*sparkle*(.39+2.56*spec+.99*warm)*(1.-.86*haze);
    }
    water*=1.-.56*shade;
    if(reflectivity>0. && dist<136.) {
      vec4 q=projectReflection*vec4(pos,1.);
      vec2 uv=.5+.5*q.xy/q.w;
      uv+=slope*vec2(.059,.098)*(.34+.68*smoothstep(0.,16.,dist));
      vec2 edge=min(uv,1.-uv);
      float visible=smoothstep(.0,.017,min(edge.x,edge.y))*reflectivity;
      vec4 object=texture2D(reflection,uv,.33);
      float amount=visible*(.25+.69*fresnel)*(1.-smoothstep(97.,136.,dist));
      water=water*(1.-object.a*amount)+object.rgb*amount*vec3(.68,.77,.84);
    }
    return water;
  }
`
