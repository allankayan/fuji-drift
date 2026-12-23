import * as T from 'three'
import type { Car } from './driving.ts'
import { afterfire } from './powertrain.ts'
import { exhaustLight } from './vehicleLighting.ts'

// Integrate emission through a small volume just outside the rolled lip.
// Looking down the bore stacks the hot core over the blue flame root.
// From the side the same plume has a thin, torn trailing edge.
export function fitAfterfire(chassis: T.Object3D) {
  const age = { value: 0 }
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { age, heat: exhaustLight },
    vertexShader: `
      varying vec3 entry, ray;
      void main() {
        vec4 view = modelViewMatrix * vec4(position,1.);
        entry = position;
        // The chassis scale is uniform, so the transposed rotation
        // takes the view ray back to tailpipe space after normalization.
        ray = view.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec3 entry, ray;
      uniform float age, heat;

      vec3 emission(vec3 p) {
        float z = p.z / (.09 + .24*heat);
        if (z > 1.13) return vec3(0.);
        float flow = p.z*36. - age*96.;
        vec2 swirl = sin(vec2(flow,1.37*flow) + p.yx*43.);
        vec2 q = p.xy + (.002+.013*z)*swirl;
        float folds = sin(q.x*141.+flow)*sin(q.y*126.-flow*.67);
        float r = length(q) + (.003+.009*z)*folds;
        float width = .048 + .017*sin(4.*z) - .025*z;
        float body = 1.-smoothstep(.2*width,width+.012,r);
        float tail = 1.-smoothstep(.43,1.,z+.13*folds);
        float blue = 1.-smoothstep(.045,.31,z);
        vec3 amber = mix(vec3(1.7,.22,.022),vec3(3.9,1.54,.38),body*tail);
        return mix(amber,vec3(.29,.54,1.46),blue)*body*tail;
      }

      void main() {
        vec3 dir = normalize(ray);
        vec3 edge = (vec3(.10,.10,.19)-sign(dir)*entry)/max(abs(dir),vec3(.00001));
        float stride = min(min(edge.x,edge.y),edge.z)/18.;
        vec3 p = entry + vec3(0.,0.,.19) + dir*(.5*stride);
        vec3 light = vec3(0.);
        for (int i=0; i<18; ++i) {
          light += emission(p);
          p += dir*stride;
        }
        gl_FragColor = vec4(light*(stride*8.*heat),1.);
      }`
  })
  const plume = new T.Mesh(new T.BoxGeometry(.2, .2, .38), material)
  plume.name = 'Exhaust afterfire'
  plume.position.set(-.459, .211, 2.3 + .19)
  plume.visible = false
  chassis.add(plume)
  return (car?: Car) => {
    age.value = car?.afterfireAge ?? 0
    exhaustLight.value = car ? afterfire(car) : 0
    plume.visible = exhaustLight.value > 0
  }
}
