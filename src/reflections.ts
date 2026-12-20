import * as T from 'three'

// The real road samples the probe. Draw a diffuse copy into it so downward
// rays pick up the local pavement and dappled sun, without
// ever binding the active colour attachment as a shader input.
export function reflectRoad(scene: T.Scene, surface: T.Mesh) {
  const diffuse = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  diffuse.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 wear; attribute float water;\n' +
      shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        vec3 road = mix(vec3(.32,.23,.17),vec3(.055,.035,.025),water);
        vColor.rgb *= mix(road,vec3(.134,.131,.126),wear.z);
        vColor.rgb *= .82 + .18*smoothstep(1.,5.,abs(uv.x));
      `)
  }
  const strip = new T.Mesh(surface.geometry, diffuse)
  // Traffic mirrors also see layer one, but already draw the real road.
  strip.layers.set(3)
  strip.receiveShadow = true
  scene.add(strip)
}

// Layer 1 excludes the car, spray, grass, mirrors and the water pass.
export function reflections(renderer: T.WebGLRenderer, scene: T.Scene, sky: T.Mesh) {
  const target = new T.WebGLCubeRenderTarget(256, {
    colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter
  })
  const probe = new T.CubeCamera(0.35, 115, target)
  probe.layers.set(1)
  probe.layers.enable(3)
  probe.coordinateSystem = renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const origin = new T.Vector3(Infinity, 0, 0)
  // The sloped rear window looks up into +Y. Refresh that face as the
  // car moves under trees, then one other face in round-robin order.
  const sides = [0, 4, 1, 5, 3]
  let next = 0
  let remaining = 0
  function draw(face: number) {
    renderer.setRenderTarget(target, face)
    renderer.render(scene, probe.children[face] as T.Camera)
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
      const pending = renderer.shadowMap.needsUpdate
      renderer.shadowMap.needsUpdate = false
      if (distance > 14 ** 2) {
        probe.update(renderer, scene)
        remaining = 0
      } else {
        if (moved) {
          // Generate the mip chain once, after both faces are complete.
          target.texture.mipmapsAutoUpdate = false
          draw(2)
          target.texture.mipmapsAutoUpdate = true
          remaining = sides.length
        }
        draw(sides[next])
        next = (next + 1) % sides.length
        remaining--
        renderer.setRenderTarget(null)
      }
      renderer.shadowMap.needsUpdate = pending
    }
  }
}
