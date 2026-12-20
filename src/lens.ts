import * as T from 'three'
import { shrine } from './map.ts'
import { bed } from './materials.ts'
import { valley } from './light.ts'
import { combine, pattern } from './temporal.ts'
import { coverage } from './visibility.ts'
import { skylight, goldenHour, canopyScatter, diffraction } from './daylight.ts'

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
  ${canopyScatter}
  float sunlight() {
    float z = texture2D(depth,uv0).r;
    float metres = planes.x / (1. - z*(1.-planes.x/planes.y));
    vec4 end = clipToShadow * vec4(uv0*2.-1., z*2.-1., 1.);
    vec4 start = clipToShadow * vec4(0.,0.,-1.,1.);
    vec3 p = start.xyz/start.w;
    float reach = min(metres, 56.);
    vec3 stride = (end.xyz/end.w-p)*(reach/metres/32.);
    float jitter = fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    p += jitter*stride;
    float light = 0.;
    for(int i=0;i<32;i++) {
      light += texture(shadows,p);
      p += stride;
    }
    return light*reach/1792.;
  }

  // Share the quarter-resolution pass with the lens diffusion kernel.
  // Alpha stores the amount of illuminated mist along this sightline.
  void main() {
    vec3 mean = vec3(0.);
    for (int i = 0; i < 8; ++i) {
      float a = float(i) * 2.4;
      vec2 offset = texel*vec2(cos(a),sin(a))*sqrt(float(i)+.5)*2.1;
      mean += min(vec3(5.),texture2D(frame,uv0+offset).rgb);
    }
    float z=texture2D(depth,uv0).r;
    float d=planes.x/(1.-z*(1.-planes.x/planes.y));
    gl_FragColor = vec4(mean*.125, .37*sunlight()+3.16*shaft(d));
  }`

const finish = `
  uniform sampler2D frame, depth, scatterMap, halo;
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
  ${diffraction}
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
        vec2 delta = clamp((old.xy/old.w-clip.xy)*motion,vec2(-.039),vec2(.039))*.5;
        // A fixed shutter duration prevents changes in blur when the
        // renderer drops a frame. Avoid dragging the car into the road.
        if(dot(delta/texel,delta/texel)>1.) {
          float weight = 1.;
          for(int i=0; i<6; i++) {
            vec2 tap = uv0 + delta*((float(i)-2.5)/5.);
            float w = smoothstep(.72,.93,viewDistance(tap)/d);
            c += texture2D(frame,tap).rgb*w;
            weight += w;
          }
          c /= weight;
        }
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
    c += clamp(detail*.18,-.15*c,.038+.085*c);
    vec3 glow = texture2D(halo,uv0).rgb;
    c += glow * vec3(.162,.143,.124);
    c += max(localMean.rgb-.51,0.)*vec3(.115,.092,.076);
    float air = .024+.065*forest+.038*grove+.054*blossomLight;
    c += localMean.a * air * vec3(1.,.89,.72) * (1.-smoothstep(240.,520.,d));
    c += forest * vec3(.003,.005,.009)*smoothstep(19.,82.,d);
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
      float scatter = blossomLight*lightUV.z/(.098+dot(axis,axis));
      c *= mix(vec3(1.),vec3(1.18,.939,.758),blossomLight);
      c += vec3(.009,.0048,.0022)*scatter*smoothstep(3.,48.,d);
    }
    c += glareAtOpening(d);
    float luma = dot(c,vec3(.2126,.7152,.0722));
    float green = smoothstep(.0,.1,c.g-max(c.b,c.r*.84));
    c = mix(c,vec3(luma),.035+.21*green);
    // Expose in linear light and compress only the shoulder. Preserve
    // highlight detail above diffuse white and cool skylight in the toe.
    float key = smoothstep(.019,.21,luma);
    c *= mix(.93-.14*forest,1.52+.22*forest,key);
    c *= mix(vec3(1.,1.02,1.085),vec3(1.064,1.035,1.),key);
    c *= 1.-.123*dot(clip.xy,clip.xy);
    c = max(vec3(0.),c-.0018);
    vec3 excess = max(c-.406,0.);
    c = min(c,.406)+.605*(1.-exp(-1.653*excess));
    c += vec3(.0034,.0036,.0042);
    gl_FragColor = vec4(c,1.);
    #include <colorspace_fragment>
    float grain = fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    gl_FragColor.rgb += (grain-.5)*.016;
  }`

// Low-frequency lens scatter, evaluated once per 8x8 block. The toe of
// the soft threshold keeps mid-tones out of the veil around reflections.
const diffusion = `
  uniform sampler2D scatterMap;
  uniform vec2 texel;
  varying vec2 uv0;
  void main() {
    vec3 total = vec3(0.);
    for(int i=0; i<16; ++i) {
      float a = float(i)*2.399963;
      vec2 offset = texel*vec2(cos(a),sin(a))*(3.+float(i)*1.76);
      vec3 c = texture2D(scatterMap,uv0+offset).rgb;
      total += max(c-.34,0.);
    }
    gl_FragColor = vec4(total/16.,1.);
  }
`

export function filmFormat(renderer: T.WebGLRenderer) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')
  return hdr
    ? { type: T.HalfFloatType, colorSpace: T.LinearSRGBColorSpace } as const
    : { type: T.UnsignedByteType, colorSpace: T.SRGBColorSpace } as const
}

export function lens(renderer: T.WebGLRenderer, sun: T.DirectionalLight) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const {type,colorSpace} = filmFormat(renderer)
  const formats: number[] = gl.getInternalformatParameter(gl.RENDERBUFFER, type === T.HalfFloatType ? gl.RGBA16F : gl.SRGB8_ALPHA8, gl.SAMPLES)
  const samples = Math.max(0, ...formats.filter(n => n <= 4))
  const film = new T.WebGLRenderTarget(1, 1, {
    type, colorSpace,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples
  })
  const scatterMap = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type })
  const halo = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type })
  const temporal = type === T.HalfFloatType
  let previousFrame = new T.WebGLRenderTarget(1,1,{depthBuffer:false,type})
  let result = previousFrame.clone()
  let sample = 0
  const uniforms = {
    frame: { value: film.texture },
    depth: { value: film.depthTexture },
    scatterMap: { value: scatterMap.texture },
    halo: { value: halo.texture },
    shadows: { value: null as T.Texture | null },
    planes: { value: new T.Vector2() },
    texel: { value: new T.Vector2() },
    clipToShadow: { value: new T.Matrix4() },
    clipToCar: { value: new T.Matrix4() },
    previousClip: { value: new T.Matrix4() },
    previousCar: { value: new T.Matrix4() },
    history: { value: previousFrame.texture },
    persistence: { value: 0 },
    hasCar: { value: false },
    still: { value: false },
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
    accumulate = pass(combine),
    spread = pass(diffusion),
    resolve = pass(finish)
  const previous = new T.Matrix4(),
    inverse = new T.Matrix4()
  const attitude = new T.Quaternion()
  const size = new T.Vector2(),
    eye = new T.Vector3(Infinity, 0, 0)
  let oldFov = 0
  return (scene: T.Scene, camera: T.PerspectiveCamera, car: T.Object3D, dt: number, scale: number) => {
    renderer.getDrawingBufferSize(size)
    const travel = eye.distanceToSquared(camera.position)
    const angle = attitude.angleTo(camera.quaternion)
    const reset = travel>12 || angle>.16 || Math.abs(camera.fov-oldFov)>2 || dt>=.1 ||
      size.x!==film.width || size.y!==film.height || uniforms.hasCar.value!==car.visible
    const still = travel<1e-8 && angle<1e-5 && Math.abs(camera.fov-oldFov)<.001
    if(reset) sample=0
    const activeSamples = scale < 1 ? 0 : samples
    coverage.value.set(activeSamples,temporal?(sample%8)*.618034:0)
    if (film.samples !== activeSamples) {
      film.dispose()
      film.samples = activeSamples
    }
    uniforms.smoothEdges.value = !activeSamples && !temporal
    film.setSize(size.x, size.y)
    scatterMap.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4))
    halo.setSize(Math.ceil(size.x / 8), Math.ceil(size.y / 8))
    renderer.setRenderTarget(film)
    const projection=camera.projectionMatrix.elements
    const x0=projection[8], y0=projection[9]
    if(temporal && !reset) {
      const [x,y]=pattern[sample % pattern.length]
      const spread=still ? 2 : 1.48
      projection[8]+=x*spread/size.x
      projection[9]+=y*spread/size.y
    }
    renderer.render(scene, camera)
    projection[8]=x0
    projection[9]=y0
    inverse.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    uniforms.planes.value.set(camera.near, camera.far)
    uniforms.texel.value.set(1 / size.x, 1 / size.y)
    uniforms.forest.value = valley(camera.position)
    const { x, z } = camera.position
    uniforms.grove.value = scene.fog ? 1 - T.MathUtils.smoothstep(Math.hypot(x - shrine.x,z - shrine.z), 62, 103) : 0
    uniforms.clipToWorld.value.copy(inverse)
    uniforms.previousClip.value.multiplyMatrices(previous,inverse)
    uniforms.clipToCar.value.copy(car.matrixWorld).invert().multiply(inverse)
    uniforms.hasCar.value=car.visible
    uniforms.still.value=still
    if (temporal) {
      result.setSize(size.x,size.y)
      uniforms.frame.value=film.texture
      uniforms.history.value=previousFrame.texture
      uniforms.persistence.value=Math.min(still ? .88 : .74,sample/(sample+1))
      renderer.setRenderTarget(result)
      renderer.render(accumulate,screen)
      uniforms.frame.value=result.texture
      const swap=previousFrame
      previousFrame=result
      result=swap
      sample++
    }
    uniforms.blossomLight.value = goldenHour.value
    const window=skylight.value
    const direction = uniforms.lightUV.value.set(window.x,window.y,window.z).transformDirection(camera.matrixWorldInverse)
    const ahead = -direction.z
    direction.set(
      0.5 + (0.5 * direction.x * camera.projectionMatrix.elements[0]) / Math.max(ahead, 0.1),
      0.5 + (0.5 * direction.y * camera.projectionMatrix.elements[5]) / Math.max(ahead, 0.1),
      window.w*T.MathUtils.smoothstep(ahead, 0.21, 0.73)
    )
    direction.z *= 1-T.MathUtils.smoothstep(Math.max(Math.abs(direction.x-.5),Math.abs(direction.y-.5)),.44,.58)
    if (sun.shadow.map) {
      uniforms.shadows.value = sun.shadow.map.depthTexture
      uniforms.clipToShadow.value.multiplyMatrices(sun.shadow.matrix, inverse)
      renderer.setRenderTarget(scatterMap)
      renderer.render(scatter, screen)
      renderer.setRenderTarget(halo)
      renderer.render(spread, screen)
    }
    uniforms.motion.value = car.visible && !reset && dt>0 ? Math.min(.85,.007 / dt) : 0
    eye.copy(camera.position)
    attitude.copy(camera.quaternion)
    oldFov=camera.fov
    previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    uniforms.previousCar.value.multiplyMatrices(previous,car.matrixWorld)
    renderer.setRenderTarget(null)
    renderer.render(resolve, screen)
    coverage.value.set(0,0)
  }
}
