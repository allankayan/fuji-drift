import * as T from 'three'
import { sunDirection, sunVectorGLSL } from './daylight.ts'

// One strip per wire, joined into a single draw for several consecutive
// spans. The unmodified strip faces the sun for the static shadow bake.
export class Conductors {
  private positions: number[] = []
  private centres: number[] = []
  private axes: number[] = []
  private uv: number[] = []
  private indices: number[] = []

  span(a: T.Vector3, b: T.Vector3, sag: number, diameter: number) {
    const run = b.clone().sub(a).setY(0)
    const length = run.length()
    const n = Math.max(8, Math.ceil(length / 1.65))
    // Shift the catenary minimum horizontally to satisfy both endpoints
    // on sloping terrain. Sag sets the tension for a level span.
    const scale = (length * length) / (8 * sag)
    const low = length / 2 - scale * Math.asinh((b.y - a.y) / (2 * scale * Math.sinh(length / (2 * scale))))
    const start = Math.cosh(low / scale)
    const centre = new T.Vector3(),
      axis = new T.Vector3(),
      edge = new T.Vector3()
    run.normalize()
    for (let i = 0; i <= n; i++) {
      const along = (length * i) / n,
        u = (along - low) / scale
      centre.copy(a).addScaledVector(run, along)
      centre.y += scale * (Math.cosh(u) - start)
      axis.copy(run).setY(Math.sinh(u)).normalize()
      edge
        .crossVectors(axis, sunDirection)
        .normalize()
        .multiplyScalar(diameter * 0.5)
      const k = this.positions.length / 3
      if (i) this.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      for (const sign of [-1, 1]) {
        this.positions.push(centre.x + sign * edge.x, centre.y + sign * edge.y, centre.z + sign * edge.z)
        this.centres.push(centre.x, centre.y, centre.z)
        this.axes.push(axis.x, axis.y, axis.z)
        this.uv.push(sign, diameter * 0.5)
      }
    }
  }

  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('centre', new T.Float32BufferAttribute(this.centres, 3))
    g.setAttribute('axis', new T.Float32BufferAttribute(this.axes, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.indices)
    g.computeBoundingBox()
    return g
  }
}

// Expand towards the eye at draw time. Include a pixel footprint outside
// each edge, then integrate the wire's coverage in the fragment shader.
// This also works in the single-sample, reduced-resolution driving pass.
export function cableMaterial() {
  const material = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true
  })
  const viewport = { value: new T.Vector4() }
  material.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(viewport.value)
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.viewportSize = viewport
    const varying = 'varying vec4 vCable;\n'
    shader.vertexShader =
      varying +
      'attribute vec3 centre, axis; uniform vec4 viewportSize;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec4 mvPosition = modelViewMatrix * vec4(centre,1.);
        vec3 line = mat3(modelViewMatrix)*axis;
        vec3 across = cross(line, mvPosition.xyz);
        across *= inversesqrt(max(dot(across,across),1.e-10));
        vec3 facing = cross(line,across);
        vec3 light = mat3(viewMatrix)*${sunVectorGLSL};
        float pixel = 2.*abs(mvPosition.z)/(projectionMatrix[1][1]*viewportSize.w);
        float offset = uv.x * (uv.y + .72*pixel);
        mvPosition.xyz += across * offset;
        vCable = vec4(offset,uv.y,dot(across,light),dot(facing,light));
        gl_Position = projectionMatrix * mvPosition;
      `
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float d = vCable.x, radius = vCable.y;
      float pixel = max(.00001,length(vec2(dFdx(d),dFdy(d))));
      float width = min(2.*radius, radius - abs(d) + .5*pixel);
      diffuseColor.a *= clamp(width / pixel,0.,1.);
      float x = clamp(d / max(radius,pixel),-1.,1.);
      float sun = max(0.,dot(vec2(x,sqrt(1.-x*x)),vCable.zw));
      diffuseColor.rgb = vec3(.009,.011,.014) + vec3(.032,.026,.018)*sun;
    `
      )
  }
  return material
}
