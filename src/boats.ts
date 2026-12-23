import { loadAsset, models as sceneModels } from './sceneAssets.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { gelcoat, scuffs, hemp } from './materials.ts'
import { piers } from './map.ts'
import { reflectionLayer } from './jetty.ts'

function finishes(envMap: T.Texture) {
  const panel = new T.MeshPhongMaterial({
    vertexColors: true,
    map: gelcoat,
    normalMap: scuffs,
    shininess: 44,
    specular: 0x797871,
    envMap,
    reflectivity: 0.13,
    combine: T.MixOperation,
    side: T.DoubleSide
  })
  panel.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      vec4 coat=texture2D(normalMap,vNormalMapUv);
      vec2 slope=(coat.xy*2.-1.)*(1.-2.*mod(floor(vNormalMapUv),2.));
      normal=normalize(tbn*vec3(slope*.39,1.));
      specularStrength *= (1.-coat.b)*.87;
    `
    )
  }
  return new Map<string, T.Material>([
    ['Hull', panel],
    [
      'Nickel',
      new T.MeshPhongMaterial({
        vertexColors: true,
        envMap,
        reflectivity: 0.53,
        combine: T.MixOperation,
        specular: 0xd9e4e6,
        shininess: 71
      })
    ],
    [
      'Equipment',
      new T.MeshPhongMaterial({
        vertexColors: true,
        map: gelcoat,
        specular: 0x505251,
        shininess: 39,
        side: T.DoubleSide
      })
    ],
    ['Canvas', new T.MeshLambertMaterial({ vertexColors: true, map: gelcoat, side: T.DoubleSide })],
    [
      'Screen',
      new T.MeshPhongMaterial({
        vertexColors: true,
        specular: 0xced3d7,
        shininess: 62,
        envMap,
        reflectivity: 0.53,
        combine: T.MixOperation,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.43,
        depthWrite: false
      })
    ]
  ])
}

// The line is fixed to a pile at one end. As the hull rolls and heaves,
// move the other eye with the cleat and vary the sag with the slack.
const segments = 20
const up = new T.Vector3(0, 1, 0)
const cord = new T.CylinderGeometry(0.026, 0.026, 1, 7)
const twine = new T.MeshLambertMaterial({ map: hemp, color: new T.Color(1.74, 1.81, 1.98) })
const uv = cord.attributes.uv
for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), 0.24 + 0.059 * uv.getX(i))

export async function moorings(scene: T.Scene, envMap: T.Texture) {
  const { scene: source } = await loadAsset(sceneModels.boats, new GLTFLoader())
  const materials = finishes(envMap)
  const t = new T.Object3D()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    axis = new T.Vector3(),
    hook = new T.Vector3()
  const models = piers.flatMap((pier) =>
    pier.boats.map(({ x, z, side }) => {
      const boat = new T.Group()
      const launch = side > 0
      const name = launch ? 'Launch' : 'Dinghy'
      for (const node of source.children) {
        // GLTFLoader normalises object names for animation tracks.
        const id: string = node.userData.name ?? node.name
        if (!id.startsWith(name) || !(node instanceof T.Mesh)) continue
        const part = id.slice(name.length).replace(/^\./, '')
        const mesh = new T.Mesh(node.geometry, materials.get(part)!)
        // The mooring has its own near reflection. Let the launch cast a
        // broad silhouette over the boards in the cached landscape pass.
        mesh.castShadow = part === 'Canvas' || part === 'Hull'
        mesh.receiveShadow = true
        mesh.layers.enable(reflectionLayer)
        mesh.name = id
        boat.add(mesh)
      }
      const lines = new T.InstancedMesh(cord, twine, segments * 2)
      lines.instanceMatrix.setUsage(T.DynamicDrawUsage)
      lines.receiveShadow = true
      lines.layers.enable(reflectionLayer)
      lines.boundingSphere = new T.Sphere(new T.Vector3(x, 1, z), 16)
      const length = launch ? 8.44 : 6.36
      const fixtures = [
        new T.Vector3(0, launch ? 1.448 : 1.196, 0.445 * length),
        new T.Vector3(-side * 0.81 * (launch ? 1.53 : 1.24), launch ? 1.205 : 0.943, -0.5 * length + 0.28)
      ]
      const posts = [1, -1].map(
        (s) => new T.Vector3(pier.x + side * 1.74, 1.428, pier.z + Math.round((z - pier.z + s * 6.6) / 8) * 8)
      )
      scene.add(boat, lines)
      return (time: number, eye: T.Vector3) => {
        const range = eye.distanceToSquared(boat.position)
        for (const part of boat.children) {
          part.visible =
            part.name.endsWith('Hull') ||
            part.name.endsWith('Canvas') ||
            range < (part.name.endsWith('Equipment') ? 245 ** 2 : 174 ** 2)
        }
        const phase = 0.39 * x + 0.08 * z
        const swell = Math.sin(time * 1.68 + phase)
        const wave = Math.cos(time * 2.37 - x * 0.43)
        boat.position.set(
          x + 0.122 * Math.sin(0.53 * time + phase),
          0.045 * swell + 0.018 * wave,
          z + 0.095 * Math.sin(0.611 * time)
        )
        boat.rotation.set(
          0.012 * wave,
          0.034 * Math.cos(phase + 0.391 * time),
          0.029 * swell + 0.014 * wave,
          'YXZ'
        )
        boat.updateMatrix()
        lines.visible = range < 155 * 155
        if (!lines.visible) return
        for (let j = 0; j < 2; j++) {
          hook.copy(fixtures[j]).applyMatrix4(boat.matrix)
          a.copy(posts[j])
          const sag = 0.172 + 0.048 * Math.max(0.2, 6 - hook.distanceTo(a))
          for (let i = 1; i <= segments; i++) {
            const f = i / segments
            b.lerpVectors(posts[j], hook, f)
            // Lift over the stem before passing through the bow fairlead.
            b.y -= 4 * f * (1 - f) * sag
            if (!j) b.y += 0.192 * Math.exp(-93 * (f - 0.814) ** 2)
            t.position.lerpVectors(a, b, 0.5)
            axis.subVectors(a, b)
            t.scale.y = axis.length() + 0.008
            t.quaternion.setFromUnitVectors(up, axis.normalize())
            t.updateMatrix()
            lines.setMatrixAt(j * segments + i - 1, t.matrix)
            a.copy(b)
          }
        }
        lines.instanceMatrix.needsUpdate = true
      }
    })
  )
  return (time: number, eye: T.Vector3) => {
    for (const move of models) move(time, eye)
  }
}
