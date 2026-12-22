import { groundAmbient } from './ambientOcclusion.ts'
import { cullByBox, reflectionView, splitRibbon } from './visibility.ts'
import { roadLighting } from './roadShadow.ts'
import * as T from 'three'

// The real road samples the probe. Draw a diffuse copy into it so downward
// rays pick up the local pavement and dappled sun, without
// ever binding the active colour attachment as a shader input.
export function renderRoad(scene: T.Scene, surface: T.Mesh, columns: number, pavement?: T.Material) {
  const diffuse = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  diffuse.onBeforeCompile = shader => {
    roadLighting(shader)
    groundAmbient(shader)
    shader.vertexShader = 'attribute vec4 wear; attribute float water;\n' +
      shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        vec3 road = mix(vec3(.32,.23,.17),vec3(.055,.035,.025),water);
        vColor.rgb *= mix(road,vec3(.134,.131,.126),wear.z);
        vColor.rgb *= .82 + .18*smoothstep(1.,5.,abs(uv.x));
      `)
  }

  // The main view and the probe cull each section independently.
  for (const part of splitRibbon(surface, columns, 128)) {
    const { index, attributes, drawRange } = part.geometry
    if (pavement && attributes.wear) {
      // Include both boundary rows. Even one mixed triangle needs the
      // original surface interpolants. The depth test also excludes bridges.
      const first = index!.getX(drawRange.start)
      const last = first + columns * (1 + drawRange.count / (6 * (columns - 1)))
      let paved = true
      for (let i = first; i < last; i++) {
        if (attributes.wear.getZ(i) !== 1 || attributes.wear.getW(i) > -10) {
          paved = false
          break
        }
      }
      if (paved) part.material = pavement
    }
    const reflection = new T.Mesh(part.geometry, diffuse)
    reflection.layers.set(1)
    cullByBox(reflection, part.geometry.boundingBox!)
    scene.add(reflection)
  }
}

// generateMipmap rebuilds all six faces even when only one changed. After
// the initial full capture has allocated the chain, halve each refreshed
// face in place. Each linear blit samples the centre of a 2x2 block in
// the preceding level, keeping the cube's sRGB filtering and precision.
function faceMipmaps(renderer: T.WebGLRenderer, target: T.WebGLCubeRenderTarget) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const buffers: WebGLFramebuffer[] = []
  let texture: WebGLTexture | null = null
  function reset() {
    buffers.length = 0
    texture = null
  }
  renderer.domElement.addEventListener('webglcontextrestored', reset)
  target.addEventListener('dispose', () => {
    for (const buffer of buffers) gl.deleteFramebuffer(buffer)
    reset()
  })
  return (face: number) => {
    // The just-rendered face is still bound for reading. Query its
    // attachment only once, without relying on Three's private handles.
    if (!texture) {
      texture = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,
        gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME)
      if (!texture) return // Context lost during the render.
      buffers.push(gl.createFramebuffer(), gl.createFramebuffer())
    }
    const side = gl.TEXTURE_CUBE_MAP_POSITIVE_X + face
    for (let level = 1, n = target.width; n > 1; level++, n >>= 1) {
      const buffer = buffers[level & 1]
      renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer)
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, side, texture, level)
      gl.blitFramebuffer(0, 0, n, n, 0, 0, n / 2, n / 2, gl.COLOR_BUFFER_BIT, gl.LINEAR)
      renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer)
    }
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  }
}

// Layer 1 excludes the car, spray, grass and the water pass.
export function reflections(renderer: T.WebGLRenderer, scene: T.Scene, sky: T.Mesh) {
  const target = new T.WebGLCubeRenderTarget(256, {
    colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter
  })
  const far = 115
  const filterFace = faceMipmaps(renderer, target)
  const probe = new T.CubeCamera(0.35, far, target)
  let select: ReturnType<typeof reflectionView> | undefined
  probe.layers.set(1)
  probe.coordinateSystem = renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const origin = new T.Vector3(Infinity, 0, 0)
  // The replacement texture needs all six faces even when parked.
  renderer.domElement.addEventListener('webglcontextrestored', () => { origin.x = Infinity })
  // The sloped rear window looks up into +Y. Refresh that face as the
  // car moves under trees, then one other face in round-robin order.
  const sides = [0, 4, 1, 5, 3]
  let next = 0
  let remaining = 0
  const matrix = new T.Matrix4(), frustum = new T.Frustum()
  function draw(face: number) {
    const camera = probe.children[face] as T.Camera
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const view = select!(probe.position, face, frustum)
    renderer.setRenderTarget(target, face)
    renderer.render(view, camera)
    filterFace(face)
  }
  return {
    texture: target.texture,
    update(anchor: T.Object3D) {
      const distance = origin.distanceToSquared(anchor.position)
      const moved = distance > 0.0025
      if (!moved && !remaining) return
      if (moved) origin.copy(anchor.position)
      probe.position.copy(origin)
      if (!(anchor instanceof T.Camera)) probe.position.y += 1.4
      probe.updateMatrixWorld()
      sky.position.copy(probe.position)
      select ??= reflectionView(scene, 1, far)
      if (distance > 14 ** 2) {
        probe.update(renderer, select(probe.position))
        remaining = 0
      } else {
        target.texture.mipmapsAutoUpdate = false
        if (moved) {
          draw(2)
          remaining = sides.length
        }
        draw(sides[next])
        target.texture.mipmapsAutoUpdate = true
        next = (next + 1) % sides.length
        remaining--
        renderer.setRenderTarget(null)
      }
    }
  }
}
