import * as T from 'three'
import { crownForms, crownGeometry, type CrownForm } from './treeCrowns.ts'
import { leafShadows } from './light.ts'
import { coverage } from './visibility.ts'

// The existing, lighter meshes still supply the cached sun mask and the
// reflection cameras. Only layer zero gets the close branches.
const mainView = { value: false }
const coarseMaterials = new WeakSet<T.Material>()

// Use the same distances for selecting instances and for fading them on
// the GPU. Small branches need a minimum run-up even on fast straights.
const close = { base: 12, perWidth: 4.05, limit: 63 }
const middle = { base: 42, perWidth: 6.75, limit: 130 }
const reach = (band: typeof close, width: number) => Math.min(band.limit, band.base + band.perWidth * width)
const reachGLSL = (band: typeof close) =>
  `min(${band.limit.toFixed(1)},${band.base.toFixed(1)}+${band.perWidth}*treeWidth)`

// Match the distant atlas to the projected spread, centre, brightness
// and coverage of the branches, sampled around each crown. Lift a whole
// crown at its centre, but tilt individual sprays around their socket.
type Fit = { rgba: [number, number, number, number]; width: number; height: number; lift?: number; tilt?: number }
const atlas: Record<CrownForm, Fit> = {
  cedar:     { rgba: [1.46, 1.4, .94, 1.19],   width: 1.09, height: 1.08, lift: .01 },
  bough:     { rgba: [.87, .96, .65, 1.27],    width: 1.12, height: 1.06, tilt: -.48 },
  maple:     { rgba: [1.25, 1.04, 1.42, 1.3],  width: 1.25, height: .98, lift: .056 },
  shrub:     { rgba: [.59, .58, 1, .61],       width: 1.06, height: .75, lift: .03 },
  sapling:   { rgba: [.97, .87, 1.08, .84],    width: 1.11, height: .96 },
  shoot:     { rgba: [.8, .89, .73, 1.17],     width: 1.03, height: 1 },
  blossom:   { rgba: [1.63, 1.45, 1.55, 1.14], width: 1.14, height: .97, lift: .053 },
  pendant:   { rgba: [1.94, 1.69, 1.95, 1.39], width: 1.08, height: .86, tilt: -.48 },
  fan:       { rgba: [1.62, 1.31, 1.5, .87],   width: .93, height: .78, tilt: .14 },
  pear:      { rgba: [.32, .45, .28, .71],     width: 1, height: 1.1 },
  pearBloom: { rgba: [.63, .73, .47, 1.09],    width: .98, height: .98, tilt: .3 }
}

// A solid crown needs more overlap during the multisample handoff
// than an open spray. Store it per template, independent of tint.
function leafOverlap(geometry: T.BufferGeometry, form: CrownForm) {
  const dense = form === 'cedar' || form === 'maple' || form === 'shrub' || form === 'blossom'
  const weights = new Float32Array(geometry.attributes.position.count).fill(dense ? 0.74 : 0.25)
  return new T.BufferAttribute(weights, 1)
}

// Each template is shared by many stands. Fit it once, before computing
// the batch bounds. The sun and reflection cameras get the same outline.
function prepareAtlas(geometry: T.BufferGeometry, form: CrownForm) {
  if (geometry.hasAttribute('leafOverlap')) return
  const { rgba, width, height, lift = 0, tilt = 0 } = atlas[form]
  const { position } = geometry.attributes
  const tint = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    position.setXYZ(i, width * x, height * position.getY(i) + lift + tilt * x, width * position.getZ(i))
    tint.set(rgba, i * 4)
  }
  geometry.setAttribute('leafOverlap', leafOverlap(geometry, form))
  geometry.setAttribute('color', tint)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
}

// The fine layer adds detail to the branches. Only the branches and
// distant silhouette replace each other. A signed threshold selects
// opposite sides of the very same noise sample during that handoff.
function fade(shader: T.WebGLProgramParametersWithUniforms, level: 0 | 1 | 2) {
  shader.uniforms.treeView = mainView
  shader.uniforms.treeCoverage = coverage
  shader.uniforms.treeLevel = { value: level }
  const varying = 'flat varying vec3 treeFade;\n'
  shader.vertexShader = varying + 'attribute float leafOverlap; uniform bool treeView; uniform float treeLevel;\n' + shader.vertexShader.replace(
    'void main() {', `void main() {
      float treeWidth = length(instanceMatrix[0].xyz);
      float branchSeed = fract(dot(instanceMatrix[3].xz,vec2(.7147,.371)) + dot(instanceMatrix[0].xz,vec2(.42,.56)));
      float nearEnd = ${reachGLSL(close)};
      float farEnd = ${reachGLSL(middle)} * (.91+.09*branchSeed);
      float rangeToTree = distance(cameraPosition,instanceMatrix[3].xyz);
      float branches = smoothstep(max(nearEnd,.57*farEnd),farEnd,rangeToTree);
      float tips = smoothstep(nearEnd*(.38+.11*branchSeed),nearEnd,rangeToTree);
      float fade = treeLevel == 0. ? -tips : -branches;
      if (treeLevel == 2.) fade = treeView ? 1.-branches : 0.;
      treeFade = vec3(fade,branchSeed,treeLevel == 0. ? 0. : leafOverlap);
      if (abs(treeFade.x) >= 1.) {gl_Position=vec4(2.,2.,2.,1.); return;}
    `)
  // Adjacent levels use complementary samples. Vary the pattern between
  // branches so a whole stand never reveals the same holes in the sky.
  shader.fragmentShader = varying + 'uniform vec2 treeCoverage;\n' + shader.fragmentShader.replace(
    '#include <alphatest_fragment>', `
      // Centre multisample coverage on the same cutoff as the temporal
      // pass. A one-sided ramp thins the whole forest on a quality change.
      #ifdef USE_ALPHATEST
        if (treeCoverage.x > 0.) {
          float edge = clamp(.5*fwidth(diffuseColor.a),.0001,min(alphaTest,1.-alphaTest));
          diffuseColor.a = smoothstep(alphaTest-edge,alphaTest+edge,diffuseColor.a);
          if (diffuseColor.a == 0.) discard;
        } else if (diffuseColor.a < alphaTest) discard;
      #endif
      if (treeFade.x != 0.) {
        float noise=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))+treeCoverage.y+treeFade.y);
        if (treeCoverage.x > 0.) {
          float fade = abs(treeFade.x);
          float rank = treeFade.x < 0. ? 1.-noise : noise;
          // Fade individual samples to soften silhouettes against the sky.
          // Hardware often reuses the same samples, so retain slightly
          // more coverage where dense layers of leaves overlap.
          float keep = 1.-fade;
          float mask = clamp(keep+min(fade,keep)*(treeFade.z+2.7*(rank-.5)),0.,1.);
          if (mask == 0.) discard;
          diffuseColor.a *= mask;
        } else if (noise < treeFade.x || noise >= 1.+treeFade.x) discard;
      }
    `)
}

type Artwork = { sprigs: T.Texture; branchArt: T.Texture; sugi: T.Texture; pearLeaf: T.Texture; bark: T.Texture }
function foliage(art: Artwork, windTime: {value: number}, level: 0 | 1) {
  const material = new T.MeshLambertMaterial({
    map: art.sprigs, vertexColors: true, side: T.DoubleSide, alphaTest: .32, alphaToCoverage: true
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = windTime
    shader.uniforms.twigs = {value: art.branchArt}
    shader.uniforms.sugi = {value: art.sugi}
    shader.uniforms.bark = {value: art.bark}
    shader.uniforms.pearLeaf = {value: art.pearLeaf}
    leafShadows(shader)
    const varying = 'varying float part; varying vec3 crownNormal;\n'
    shader.vertexShader = varying + 'attribute vec3 growth; uniform float windTime;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        part = growth.x;
        mat3 axes = mat3(instanceMatrix);
        vec3 base = instanceMatrix[3].xyz;
        vec3 branch = axes*position;
        float seed = fract(dot(base.xz,vec2(.539,.793)));
        vec3 sitePos = base+branch;
        float phase = dot(sitePos.xz,vec2(.34,.22))-windTime*1.85;
        float gust = sin(phase)+.23*sin(2.84*phase+branch.y*1.54);
        float flutter = sin(phase*3.3+sitePos.y*4.2)*growth.z;
        vec3 wave = growth.y*gust*vec3(.047,.011,.029)+flutter*vec3(.008,.013,.005);
        vec3 transformed = position + (wave*axes)/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
        crownNormal = mat3(viewMatrix)*normalize(vec3(branch.x,.85+abs(branch.y)*.87,branch.z));
        vColor.rgb *= vec3(.83+.29*seed,.93+.12*seed,1.);
      `)
    shader.fragmentShader = varying + 'uniform sampler2D twigs,sugi,bark,pearLeaf;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 st = vMapUv;
        vec2 dx = dFdx(st)*.78, dy = dFdy(st)*.78;
        vec4 sampleColor;
        if (part < .5) {
          sampleColor = textureGrad(bark,st,dx,dy);
          sampleColor.rgb *= vec3(.79,.65,.56);
        } else if (part < 1.5) {
          sampleColor = textureGrad(twigs,st,dx,dy);
          sampleColor.rgb *= st.y > .5 ? vec3(.61,.72,.68) : vec3(.84,.84,.93);
        } else if (part < 2.5) {
          sampleColor = textureGrad(sugi,st,dx,dy);
          sampleColor.rgb *= vec3(1.,1.13,1.05);
        } else if (part < 3.5 || part > 4.5) {
          sampleColor = textureGrad(map,st,dx,dy);
          if(st.x < .5) sampleColor.rgb *= st.y > .5 ? vec3(.28,.43,.48) : vec3(.39,.47,.64);
          else sampleColor.rgb *= vec3(.82,.83,.94);
        } else {
          sampleColor = textureGrad(pearLeaf,st,dx,dy);
          sampleColor.rgb *= st.x > .5 ? vec3(.68,.77,.84) : vec3(1.38,1.56,1.32);
        }
        if (part > .5 && part < 3.5) {
          // Suppress streaking along the grazing edges of a folded spray.
          float shape = 2.*abs(dx.x*dy.y-dx.y*dy.x) / max(1e-10,dot(dx,dx)+dot(dy,dy));
          float facing = abs(dot(normalize(vNormal),normalize(vViewPosition)));
          sampleColor.a *= smoothstep(.19,.52,shape)*smoothstep(.06,.32,facing);
        }
        diffuseColor *= sampleColor;
      `).replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        vec3 toEye = normalize(vViewPosition);
        vec3 sun = directionalLights[0].direction;
        float transmission = 0., sheen = 0.;
        if (part > .5) {
          vec3 sky = mat3(viewMatrix)[1];
          vec3 lamina = dot(normal,sky) < 0. ? -normal : normal;
          // Wrapped light on folded surfaces. Keep individual creases while
          // lighting the outside of each crown as a continuous volume.
          normal = normalize(.71*lamina + .67*sky + .61*crownNormal);
          float back = max(0.,-dot(sun,toEye));
          transmission = back*back*back*(.51+.49*abs(dot(lamina,sun)));
          // A broad wax highlight follows the bent surface of a leaf.
          // Suppress it on pale petals and modulate it by the sun shadow.
          vec3 halfVector = normalize(sun+toEye);
          float green = smoothstep(.015,.13,sampleColor.g-sampleColor.r);
          sheen = green*pow(abs(dot(lamina,halfVector)),18.);
        }
      `).replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= vec3(.96,1.05,1.21);
        reflectedLight.directDiffuse += sheen * reflectedLight.directDiffuse.g * vec3(.3,.31,.33);
        reflectedLight.directDiffuse *= 1.08+vec3(1.34,1.16,.54)*transmission;
      `)
    fade(shader, level)
  }
  return material
}

const cellSize = 32
const cell = (position: number) => Math.floor(position / cellSize)
type Stand = {
  source: T.InstancedMesh
  indices: Uint16Array | Uint32Array
  sockets: Float32Array
}
type Pool = { meshes: T.InstancedMesh[]; sections: number; regions: Map<number, Stand[]> }

// The chase camera often sees only the lowest whorls on a tall cedar.
// Split its index by the lowest corner of each triangle, keeping the
// original positions and normals on both sides of each cut. The bounds
// must include the complete triangles, including any that cross a cut.
export function cedarSections(crown: T.BufferGeometry) {
  const index = crown.index!.array, position = crown.attributes.position
  const sections = [0, 1, 2].map(() => ({ bounds: new T.Box3(), faces: [] as number[] }))
  const v = new T.Vector3()
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2]
    const y = Math.min(position.getY(a), position.getY(b), position.getY(c))
    const { bounds, faces } = sections[y < -.18 ? 0 : y < .13 ? 1 : 2]
    faces.push(a, b, c)
    for (let j = i; j < i + 3; j++) bounds.expandByPoint(v.fromBufferAttribute(position, index[j]))
  }
  return sections.map(({ bounds, faces }) => {
    const section = new T.BufferGeometry()
    section.attributes = { ...crown.attributes }
    section.setIndex(faces)
    section.boundingBox = bounds
    section.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
    return section
  })
}

// Rotating one box around an entire diagonal branch gives it large empty
// corners. Split the template vertices into octants before transforming,
// then union the eight world boxes. The union encloses every triangle,
// including those with vertices on opposite sides of a split.
export function branchClusters(main: T.BufferGeometry, tips: T.BufferGeometry) {
  const centre = main.boundingBox!.clone().union(tips.boundingBox!).getCenter(new T.Vector3())
  const boxes = Array.from({ length: 8 }, () => new T.Box3())
  const point = new T.Vector3()
  for (const part of [main, tips]) {
    const position = part.attributes.position
    for (const i of part.index!.array) {
      point.fromBufferAttribute(position, i)
      const octant = (point.x > centre.x ? 1 : 0) | (point.y > centre.y ? 2 : 0) | (point.z > centre.z ? 4 : 0)
      boxes[octant].expandByPoint(point)
    }
  }
  return boxes.filter(box => !box.isEmpty())
}

// Each camera cell lists only sockets whose reach overlaps it. Size the
// dynamic instance buffer for the busiest cell, including off-road views.
function nearbyStands(sources: T.InstancedMesh[], sections: T.Box3[][]) {
  const regions = new Map<number, Stand[]>()
  const matrix = new T.Matrix4(), bounds = new T.Box3(), cluster = new T.Box3(), axis = new T.Vector3()
  for (const source of sources) {
    // All the trees are static. Cache the two squared distances and the
    // world bounds of each section once, including room for wind.
    const cells = new Map<number, number[]>()
    const sockets = new Float32Array(source.count * (2 + 6 * sections.length))
    let offset = 0
    for (let i = 0; i < source.count; i++) {
      source.getMatrixAt(i, matrix)
      const width = axis.setFromMatrixColumn(matrix, 0).length()
      // Match the randomised end of the shader fade. Keep a margin
      // for float dot products and fall back at the fract discontinuity.
      const m = matrix.elements
      const phase = m[12] * .7147 + m[14] * .371 + m[0] * .42 + m[2] * .56
      const seed = phase - Math.floor(phase)
      const upper = seed < .002 ? 1 : Math.min(1, seed + .002)
      const end = reach(middle, width) * (.91 + .09 * upper) + .001
      for (let z = cell(m[14] - end); z <= cell(m[14] + end); z++) {
        const dz = Math.max(0, Math.abs(m[14] - (z + .5) * cellSize) - cellSize / 2)
        for (let x = cell(m[12] - end); x <= cell(m[12] + end); x++) {
          const dx = Math.max(0, Math.abs(m[12] - (x + .5) * cellSize) - cellSize / 2)
          if (dx * dx + dz * dz > end * end) continue
          const key = x + 1024 * z
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key)!.push(i)
        }
      }
      sockets[offset++] = reach(close, width) ** 2
      sockets[offset++] = end ** 2
      for (const boxes of sections) {
        bounds.makeEmpty()
        for (const box of boxes) bounds.union(cluster.copy(box).applyMatrix4(matrix))
        bounds.expandByScalar(.15)
        bounds.min.toArray(sockets, offset)
        bounds.max.toArray(sockets, offset + 3)
        offset += 6
      }
    }
    const Index = source.count <= 65536 ? Uint16Array : Uint32Array
    for (const [key, list] of cells) {
      if (!regions.has(key)) regions.set(key, [])
      regions.get(key)!.push({ source, indices: new Index(list), sockets })
    }
  }
  let capacity = 0
  for (const stands of regions.values()) {
    capacity = Math.max(capacity, stands.reduce((n, batch) => n + batch.indices.length, 0))
  }
  return { regions, capacity }
}

// Compact visible sockets into shared instance buffers. No branch
// construction, scene traversal or per-tree draw calls while driving.
export class TreeDetail {
  private sources = new Map<CrownForm, T.InstancedMesh[]>()
  private pools: Pool[] = []
  private frustum = new T.Frustum()
  private matrix = new T.Matrix4()
  private bounds = new T.Box3()
  private centre = new T.Vector3()
  private tint = new T.Color()

  add(shape: string, mesh: T.InstancedMesh) {
    if (!Object.hasOwn(crownForms, shape)) return
    const form = crownForms[shape as keyof typeof crownForms]
    if (!this.sources.has(form)) this.sources.set(form, [])
    this.sources.get(form)!.push(mesh)
    prepareAtlas(mesh.geometry, form)
    mesh.onBeforeRender = (_, __, camera) => { mainView.value = camera.layers.isEnabled(0) }
    const material = mesh.material as T.Material
    if (coarseMaterials.has(material)) return
    coarseMaterials.add(material)
    material.vertexColors = true
    const prepare = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-coarse-tree'
    material.onBeforeCompile = (shader, renderer) => {
      prepare(shader, renderer)
      fade(shader, 2)
    }
  }

  attach(parent: T.Object3D, art: Artwork, windTime: {value: number}) {
    const materials = [foliage(art, windTime, 0), foliage(art, windTime, 1)]
    for (const [form, sources] of this.sources) {
      const { branches, tips } = crownGeometry(form)
      const overlap = leafOverlap(branches, form)
      branches.setAttribute('leafOverlap', overlap)
      tips.setAttribute('leafOverlap', overlap)
      const split = (g: T.BufferGeometry) => form === 'cedar' ? cedarSections(g) : [g]
      const fine = split(tips), main = split(branches)
      const sections = fine.length
      const bounds = main.map((g, i) => branchClusters(g, fine[i]))
      const { regions, capacity } = nearbyStands(sources, bounds)
      // Pair the tip and branch draws for each section so they pass
      // the same frustum test, even at the edge of the screen.
      const meshes = fine.concat(main).map((part, i) => {
        const level = i < sections ? 0 : 1
        const mesh = new T.InstancedMesh(part, materials[level], capacity)
        mesh.name = (level ? 'Branches · ' : 'Foliage · ') + form + (sections > 1 ? ' ' + i % sections : '')
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.setColorAt(0, this.tint)
        mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
        mesh.frustumCulled = false
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
      })
      this.pools.push({ meshes, sections, regions })
    }
    this.sources.clear()
  }

  cull(camera: T.Camera) {
    const eye = camera.position
    const key = cell(eye.x) + 1024 * cell(eye.z)
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const { meshes, sections, regions } of this.pools) {
      for (const mesh of meshes) {
        mesh.count = 0
        mesh.visible = false
      }
      const sources = regions.get(key)
      if (!sources) continue
      const stride = 2 + 6 * sections
      for (const { source, indices, sockets } of sources) {
        if (!source.visible) continue
        for (let n = 0; n < indices.length; n++) {
          const i = indices[n], offset = i * stride
          const d2 = this.centre.fromArray(source.instanceMatrix.array, i * 16 + 12).distanceToSquared(eye)
          if (d2 >= sockets[offset + 1]) continue
          const first = d2 < sockets[offset] ? 0 : sections
          for (let j = 0; j < sections; j++) {
            this.bounds.min.fromArray(sockets, offset + 2 + j * 6)
            this.bounds.max.fromArray(sockets, offset + 5 + j * 6)
            if (!this.frustum.intersectsBox(this.bounds)) continue
            source.getMatrixAt(i, this.matrix)
            source.getColorAt(i, this.tint)
            for (let k = first + j; k < meshes.length; k += sections) {
              const mesh = meshes[k]
              mesh.setColorAt(mesh.count, this.tint)
              mesh.setMatrixAt(mesh.count++, this.matrix)
            }
          }
        }
      }
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        for (const buffer of [mesh.instanceMatrix, mesh.instanceColor!]) {
          buffer.clearUpdateRanges()
          buffer.addUpdateRange(0, mesh.count * buffer.itemSize)
          buffer.needsUpdate = true
        }
      }
    }
  }
}
