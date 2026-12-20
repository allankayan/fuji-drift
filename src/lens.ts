import * as T from 'three'
import { shrine } from './map.ts'
import { bed } from './materials.ts'
import { valley } from './light.ts'

// Resolve the sun visibility at quarter width and height. Project the whole
// sightline into the cached orthographic shadow map with just two transforms.
const rays = `
  uniform sampler2D depth, frame;
  uniform vec2 texel;
  uniform float forest;
  uniform highp sampler2DShadow shadows;
  uniform mat4 clipToShadow;
  uniform vec2 planes;
  varying vec2 uv0;
  float sunlight() {
    float z = texture2D(depth,uv0).r;
    float metres = planes.x / (1. - z*(1.-planes.x/planes.y));
    vec4 end = clipToShadow * vec4(uv0*2.-1., z*2.-1., 1.);
    vec4 start = clipToShadow * vec4(0.,0.,-1.,1.);
    vec3 p = start.xyz/start.w;
    float reach = min(metres, 62.);
    vec3 stride = (end.xyz/end.w-p)*(reach/metres/24.);
    float jitter = fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    p += jitter*stride;
    float light = 0.;
    for(int i=0;i<24;i++) {
      light += texture(shadows,p);
      p += stride;
    }
    return light*reach/1488.;
  }

  // Share the quarter-resolution pass with the lens diffusion kernel.
  // Alpha stores the amount of illuminated mist along this sightline.
  void main() {
    vec3 mean = vec3(0.);
    for (int i = 0; i < 8; ++i) {
      float a = float(i) * 2.4;
      vec2 offset = texel*vec2(cos(a),sin(a))*sqrt(float(i)+.5)*2.1;
      mean += texture2D(frame,uv0+offset).rgb;
    }
    gl_FragColor = vec4(mean*.125, forest>0. ? sunlight() : 0.);
  }`

const finish = `
  uniform sampler2D frame, depth, scatterMap;
  uniform mat4 previousClip, clipToCar;
  uniform vec2 planes, texel;
  uniform float forest, motion, blossomLight, grove;
  uniform mat4 clipToWorld;
  uniform sampler2D gaps;
  uniform bool smoothEdges;
  uniform vec3 lightUV;
  varying vec2 uv0;

  float viewDistance(vec2 uv) {
    return planes.x / (1.-texture2D(depth,uv).r*(1.-planes.x/planes.y));
  }
  float cavity(float middle, vec2 offset) {
    float a = viewDistance(uv0+offset);
    float b = viewDistance(uv0-offset);
    // Opposite pairs cancel a continuous slope. Ignore silhouettes across
    // large depth gaps, which otherwise darken the horizon.
    vec2 gap = (middle - vec2(a,b))/max(.05, min(.68, middle*.009));
    gap = clamp(gap,-1.,1.)*(1.-smoothstep(1.,6.,abs(gap)));
    return max(0., gap.x+gap.y-.1);
  }
  void main() {
    float z = texture2D(depth,uv0).r;
    vec4 clip = vec4(uv0*2.-1., z*2.-1.,1.);
    float d = planes.x / (1. - z*(1.-planes.x/planes.y));
    vec3 c = texture2D(frame,uv0).rgb;
    // At reduced resolution soften stair steps along strong edges in
    // the existing resolve pass. Leave low-contrast surface detail alone.
    if (smoothEdges) {
      float y = dot(c,vec3(.2126,.7152,.0722));
      vec2 grad = vec2(dFdx(y),dFdy(y));
      float edge = length(grad);
      if (edge > .035) {
        vec2 along = vec2(-grad.y,grad.x)*texel*.85/edge;
        vec3 pair = texture2D(frame,uv0-along).rgb + texture2D(frame,uv0+along).rgb;
        c = mix(c,.5*pair,.55*smoothstep(.035,.18,edge));
      }
    }
    if (motion>0. && d<105.) {
      vec4 local = clipToCar*clip;
      vec3 p = abs(local.xyz/local.w - vec3(0.,.77,0.));
      if (any(greaterThan(p,vec3(1.05,.81,2.48)))) {
        vec4 old = previousClip*clip;
        vec2 delta = clamp(old.xy/old.w-clip.xy,vec2(-.04),vec2(.04))*.5*motion;
        c = (c*2.+texture2D(frame,uv0+.25*delta).rgb+texture2D(frame,uv0+.5*delta).rgb+
          texture2D(frame,uv0-.25*delta).rgb+texture2D(frame,uv0-.5*delta).rgb)/6.;
      }
    }
    if(d<95.) {
      vec2 r = texel * clamp(105./d,2.,12.);
      float ao = cavity(d,vec2(r.x,0.))+cavity(d,vec2(0.,r.y))+
                 cavity(d,.58*r)+cavity(d,vec2(-.58,.58)*r);
      c *= 1.-min(.42,.12*ao)*(1.-smoothstep(55.,95.,d));
    }
    // Gentle local contrast separates individual leaves and stones. Keep
    // high-contrast sky silhouettes free of sharpening halos.
    vec4 localMean = texture2D(scatterMap,uv0);
    vec3 detail = c-localMean.rgb;
    c += clamp(detail*.28,-.22*c,.048+.11*c);
    vec3 bloom = max(vec3(0.),localMean.rgb-.27);
    c += bloom*vec3(.143,.126,.112);
    c += localMean.a * forest * vec3(.083,.088,.092);
    c += forest * vec3(.011,.013,.017)*smoothstep(19.,82.,d);
    // The clearing is surrounded by high cedar crowns. Filter the
    // morning light through their gaps along the same axis as the sun.
    if(grove>0. && d<125.) {
      vec4 world = clipToWorld*clip;
      vec3 p = world.xyz/world.w;
      vec2 leaves = (p.xz-(p.y-114.)*vec2(1.03,1.176));
      float shafts = texture2D(gaps, leaves*.057).r + .46*texture2D(gaps, leaves*.23).r;
      float sun = smoothstep(.89,1.04,shafts);
      float strength = grove*smoothstep(5.,14.,d)*(1.-smoothstep(80.,125.,d));
      c *= mix(vec3(1.),vec3(.82,.84,.82)+sun*vec3(1.42,1.22,.84),strength);
      c += strength*max(0.,localMean.a-.09)*vec3(.052,.048,.036);
    }
    // Warm sky scatter through the cherry grove, strongest where a
    // gap in the branches exposes a distant patch of sky.
    if(blossomLight>.0){
      vec2 axis = (uv0-lightUV.xy)*vec2(texel.y/texel.x,1.);
      float scatter = blossomLight*lightUV.z/(.035+dot(axis,axis));
      c *= mix(vec3(1.),vec3(1.12,.94,.78),blossomLight);
      c += vec3(.012,.006,.0028)*scatter*smoothstep(3.,48.,d);
    }
    float luma = dot(c,vec3(.2126,.7152,.0722));
    float green = smoothstep(.0,.1,c.g-max(c.b,c.r*.84));
    c = mix(c,vec3(luma),.018+.27*green);
    // Lift sunlit detail and deepen the toe in the misty cedar valley.
    float exposure = smoothstep(.026,.26,luma);
    c *= mix(.94-.16*forest,1.21+.18*forest,exposure);
    c *= mix(vec3(1.,1.02,1.095),vec3(1.11,1.061,1.),exposure);
    c = mix(c,vec3(dot(c,vec3(.25,.65,.1))),.062*(1.-exposure));
    c = max(vec3(0.),c-.0025)*(1.12+.26*c)/(.97+.48*c);
    c *= 1.-.31*dot(clip.xy,clip.xy)*.5;
    c += vec3(.0019,.0021,.003);
    gl_FragColor = vec4(c,1.);
    #include <colorspace_fragment>
    float grain = fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    gl_FragColor.rgb += (grain-.5)*.021;
  }`

export function lens(renderer: T.WebGLRenderer, sun: T.DirectionalLight) {
  const samples = Math.min(4, renderer.capabilities.maxSamples)
  const film = new T.WebGLRenderTarget(1, 1, {
    colorSpace: T.SRGBColorSpace,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples
  })
  const scatterMap = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const uniforms = {
    frame: { value: film.texture },
    depth: { value: film.depthTexture },
    scatterMap: { value: scatterMap.texture },
    shadows: { value: null as T.Texture | null },
    planes: { value: new T.Vector2() },
    texel: { value: new T.Vector2() },
    clipToShadow: { value: new T.Matrix4() },
    clipToCar: { value: new T.Matrix4() },
    previousClip: { value: new T.Matrix4() },
    forest: { value: 0 },
    grove: { value: 0 },
    gaps: { value: bed },
    clipToWorld: { value: new T.Matrix4() },
    motion: { value: 0 },
    smoothEdges: { value: false },
    blossomLight: { value: 0 },
    lightUV: { value: new T.Vector3() }
  }
  const screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const plane = new T.PlaneGeometry(2, 2)
  function pass(fragmentShader: string) {
    return new T.Mesh(
      plane,
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms,
        fragmentShader,
        vertexShader: 'varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }'
      })
    )
  }
  const scatter = pass(rays),
    resolve = pass(finish)
  const previous = new T.Matrix4(),
    inverse = new T.Matrix4()
  const size = new T.Vector2(),
    eye = new T.Vector3(Infinity, 0, 0)
  return (scene: T.Scene, camera: T.PerspectiveCamera, car: T.Object3D, dt: number, scale: number) => {
    renderer.getDrawingBufferSize(size)
    const activeSamples = scale < 1 ? 0 : samples
    if (film.samples !== activeSamples) {
      film.dispose()
      film.samples = activeSamples
    }
    uniforms.smoothEdges.value = !activeSamples
    film.setSize(size.x, size.y)
    scatterMap.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4))
    renderer.setRenderTarget(film)
    renderer.render(scene, camera)
    inverse.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    uniforms.planes.value.set(camera.near, camera.far)
    uniforms.texel.value.set(1 / size.x, 1 / size.y)
    uniforms.forest.value = valley(camera.position)
    const { x, z } = camera.position
    uniforms.grove.value = scene.fog ? 1 - T.MathUtils.smoothstep(Math.hypot(x - shrine.x,z - shrine.z), 62, 103) : 0
    uniforms.clipToWorld.value.copy(inverse)
    uniforms.blossomLight.value = 1 - T.MathUtils.smoothstep(Math.hypot((x - 870) * 0.65, z - 755), 52, 115)
    const direction = uniforms.lightUV.value.set(-0.77, 0.27, 0.68).transformDirection(camera.matrixWorldInverse)
    const ahead = -direction.z
    direction.set(
      0.5 + (0.5 * direction.x * camera.projectionMatrix.elements[0]) / Math.max(ahead, 0.1),
      0.5 + (0.5 * direction.y * camera.projectionMatrix.elements[5]) / Math.max(ahead, 0.1),
      T.MathUtils.smoothstep(ahead, 0.2, 0.76)
    )
    if (sun.shadow.map) {
      uniforms.shadows.value = sun.shadow.map.depthTexture
      uniforms.clipToShadow.value.multiplyMatrices(sun.shadow.matrix, inverse)
      renderer.setRenderTarget(scatterMap)
      renderer.render(scatter, screen)
    }
    uniforms.previousClip.value.multiplyMatrices(previous, inverse)
    uniforms.clipToCar.value.copy(car.matrixWorld).invert().multiply(inverse)
    uniforms.motion.value =
      car.visible && eye.distanceToSquared(camera.position) < 6 && dt > 0 ? Math.min(0.72, 0.006 / dt) : 0
    eye.copy(camera.position)
    previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    renderer.setRenderTarget(null)
    renderer.render(resolve, screen)
  }
}
