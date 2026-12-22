import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crownForms, crownGeometry, type CrownForm } from './treeCrowns.ts'
import { leafShadows } from './light.ts'
import { coverage } from './visibility.ts'

// The existing, lighter meshes still supply the cached sun mask and the
// reflection cameras. Only layer zero gets the close branches.
const mainView = { value: false }
const coarseMaterials = new WeakSet<T.Material>()

// Use the same distances for selecting instances and for fading them on
// the GPU. Small branches need a minimum run-up even on fast straights.
const close = { base: 12, perWidth: 4.05, limit: 33 }
const middle = { base: 42, perWidth: 6.75, limit: 130 }
const reach = (band: typeof close, width: number) => Math.min(band.limit, band.base + band.perWidth * width)
const reachGLSL = (band: typeof close) =>
  `min(${band.limit.toFixed(1)},${band.base.toFixed(1)}+${band.perWidth}*treeWidth)`

// Match the distant atlas to the projected spread, centre, brightness
// and coverage of the branches, sampled around each crown. Lift a whole
// crown at its centre, but tilt individual sprays around their socket.
type Fit = {
  rgba: [number, number, number, number]
  width: number
  height: number
  lift?: number
  tilt?: number
  cross?: [rise: number, offset: number, spread: number]
  overlap: number
}
const atlas: Record<CrownForm, Fit> = {
  cedar:     { rgba: [1.41, 1.55, .99, .78],   width: 1.26,  height: 1.08, overlap: .105, lift: .01 },
  bough:     { rgba: [.71, .92, .56, .797],    width: 1.33,  height: .82,  overlap: .07, tilt: -.33, cross: [.53, -.05, .44] },
  maple:     { rgba: [1.42, 1.2, 2.4, .66],    width: 1.36,  height: .96,  overlap: .14, lift: .066 },
  shrub:     { rgba: [.67, .69, 1.4, .423],    width: 1.12,  height: .76,  overlap: .24, lift: .03 },
  sapling:   { rgba: [1, .98, 1.1, .45],       width: 1.12,  height: 1.06, overlap: .18 },
  shoot:     { rgba: [1.65, 1.81, 1.34, .718], width: 1.21,  height: .81,  overlap: .26, cross: [.36, .12, .33] },
  blossom:   { rgba: [1.5, 1.45, 1.39, 1.14],  width: 1.14,  height: .97,  overlap: .05, lift: .068 },
  pendant:   { rgba: [1.74, 1.8, 1.9, 1.36],   width: 1.17,  height: .75,  overlap: .11, tilt: -.32, cross: [.12, .09, .59] },
  fan:       { rgba: [1.51, 1.49, 1.76, .71],  width: 1.13,  height: .68,  overlap: .09, tilt: .14, cross: [.43, .12, .41] },
  pear:      { rgba: [.25, .42, .24, .51],     width: .99,   height: .9,   overlap: .13, cross: [.47, .08, .25] },
  pearBloom: { rgba: [.44, .69, .35, .844],    width: 1.15,  height: 1.08, overlap: .03, tilt: .17, cross: [.47, .09, .44] }
}

// Compensate for the overlap of the two silhouettes at mid-fade.
// A dense crown needs less overlap than a collection of open sprays.
// Only local undergrowth has an outer limit. Keep it on the template
// since a roadside thicket and a distant crown can share a material.
function treeLod(geometry: T.BufferGeometry, form: CrownForm, reach = 0) {
  const count = geometry.attributes.position.count
  const lod = new T.BufferAttribute(new Float32Array(count * 2), 2)
  for (let i = 0; i < count; i++) lod.setXY(i, atlas[form].overlap, reach)
  return lod
}

// Each template is shared by many stands. Fit it once, before computing
// the batch bounds. The sun and reflection cameras get the same outline.
function prepareAtlas(geometry: T.BufferGeometry, form: CrownForm, reach: number) {
  if (geometry.hasAttribute('treeLod')) return
  const { rgba, width, height, lift = 0, tilt = 0, cross } = atlas[form]
  const { position } = geometry.attributes
  const tint = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    position.setXYZ(i, width * x, height * position.getY(i) + lift + tilt * x, width * position.getZ(i))
    tint.set(rgba, i * 4)
  }
  geometry.setAttribute('color', tint)
  // A single painted limb vanishes edge-on. Wrap a second spray around
  // its axis, using the rise and spread of the corresponding branch.
  if (cross) {
    const [rise, offset, spread] = cross
    const side = geometry.clone()
    const p = side.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const axis = rise * x + offset * Math.min(1, x * 4)
      p.setXYZ(i, x, axis - p.getZ(i), (p.getY(i) - axis) * spread)
    }
    geometry.copy(mergeGeometries([geometry, side]))
  }
  geometry.setAttribute('treeLod', treeLod(geometry, form, reach))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
}

// The fine layer adds detail to the branches. Only the branches and
// distant silhouette replace each other. Keep the dissolve fixed to the wood
// and leaf textures. Screen-space noise punches moving holes through
// every overlapping spray in a crown, especially against the sky.
function fade(shader: T.WebGLProgramParametersWithUniforms, level: 0 | 1 | 2) {
  shader.uniforms.treeView = mainView
  shader.uniforms.treeCoverage = coverage
  shader.uniforms.treeLevel = { value: level }
  const varying = (level === 2 ? '#define TREE_CROWN\n' : '') +
    'flat varying float treeFade; varying float leafRank;\n'
  shader.vertexShader = varying + 'attribute vec2 treeLod; uniform bool treeView; uniform float treeLevel;\n' + shader.vertexShader.replace(
    'void main() {', `void main() {
      float treeWidth = length(instanceMatrix[0].xyz);
      float branchSeed = fract(dot(instanceMatrix[3].xz,vec2(.7147,.371)) + dot(instanceMatrix[0].xz,vec2(.42,.56)));
      float nearEnd = ${reachGLSL(close)};
      float farEnd = ${reachGLSL(middle)} * (.91+.09*branchSeed);
      float rangeToTree = distance(cameraPosition,instanceMatrix[3].xyz);
      float start = max(nearEnd,.57*farEnd);
      float branches = clamp((rangeToTree-start)/(farEnd-start),0.,1.);
      float tips = smoothstep(nearEnd*(.38+.11*branchSeed),nearEnd,rangeToTree);
      float fade = treeLevel == 0. ? tips : branches;
      if (treeLevel == 2.) fade = treeView ? 1.-branches : 0.;
      float overlap = treeLevel == 0. ? 0. : treeLod.x;
      if (treeLod.y > 0.) {
        float range = rangeToTree/treeLod.y;
        float seed = fract(dot(instanceMatrix[3].xz,vec2(.7147,.371)));
        float outer = smoothstep(.57+.11*seed,.9+.1*seed,range);
        if (outer > fade) {fade = outer; overlap = 0.;}
      }
      if (fade >= 1.) {gl_Position=vec4(2.,2.,2.,1.); return;}
      // Sweep a .36 wide ramp fully past both ends of the rank interval.
      treeFade = 1.36*fade-min(fade,1.-fade)*overlap;
      leafRank = fract(dot(position,vec3(19.37,37.71,23.41))+branchSeed);
    `)
  shader.fragmentShader = varying + 'uniform vec2 treeCoverage;\n' + shader.fragmentShader.replace(
    '#include <alphatest_fragment>', `
      #ifdef USE_ALPHATEST
        float opacity = diffuseColor.a;
        if (treeFade > 0.) {
          // Keep the outer needles for as long as the dense centre.
          // Dissolve small patches in the leaf texture, not whole faces.
          float fleck = fract(dot(floor(vMapUv*48.),vec2(.75488,.56984)));
          float rank = clamp(leafRank + .51*(fleck-.5),.01,.99);
          opacity *= smoothstep(treeFade-.36,treeFade,rank);
        }
        if (treeCoverage.x > 0.) {
          float edge = clamp(.5*fwidth(opacity),.0001,min(alphaTest,1.-alphaTest));
          diffuseColor.a = smoothstep(alphaTest-edge,alphaTest+edge,opacity);
          if (diffuseColor.a == 0.) discard;
        } else if (opacity < alphaTest) discard;
      #endif
    `)
}

type Artwork = { sprigs: T.Texture; branchArt: T.Texture; sugi: T.Texture; pearLeaf: T.Texture; bark: T.Texture }
function foliage(art: Artwork, windTime: {value: number}, level?: 0 | 1) {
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
    const varying = 'varying float part; varying vec3 crownNormal; varying float exposure;\n'
    shader.vertexShader = varying + 'attribute vec3 growth; attribute vec4 shelter; uniform float windTime;\n' +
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
        exposure = shelter.w;
        // Blend the local opening with the overall crown.
        vec3 outward = vec3(branch.x,.85+abs(branch.y)*.87,branch.z);
        crownNormal = mat3(viewMatrix)*normalize(outward + .44 * axes * shelter.xyz);
        vColor.rgb *= vec3(.83+.29*seed,.93+.12*seed,1.);
      `)
    shader.fragmentShader = varying + 'uniform sampler2D twigs,sugi,bark,pearLeaf;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 st = vMapUv;
        vec2 dx = dFdx(st), dy = dFdy(st);
        vec4 sampleColor;
        if (part < .5) {
          sampleColor = textureGrad(bark,st,dx,dy);
          sampleColor.rgb *= vec3(.79,.65,.56);
        } else if (part < 1.5) {
          sampleColor = textureGrad(twigs,st,.57*dx,.57*dy);
          sampleColor.a *= .91;
          sampleColor.rgb *= st.y > .5 ? vec3(.61,.72,.68) : vec3(.84,.84,.93);
        } else if (part < 2.5) {
          sampleColor = textureGrad(sugi,st,.48*dx,.48*dy);
          sampleColor *= vec4(.93,1.08,1.02,.82);
        } else if (part > 5.5) {
          // A needle's silhouette is geometry. Keep both sides opaque.
          sampleColor = vec4(.094,.16,.044,1.);
        } else if (part < 3.5 || part > 4.5) {
          sampleColor = textureGrad(map,st,.68*dx,.68*dy);
          if(st.x < .5) sampleColor.rgb *= st.y > .5 ? vec3(.28,.43,.48) : vec3(.39,.47,.64);
          else sampleColor.rgb *= vec3(.82,.83,.94);
        } else {
          sampleColor = textureGrad(pearLeaf,st,dx,dy);
          sampleColor.rgb *= st.x > .5 ? vec3(.68,.77,.84) : vec3(1.38,1.56,1.32);
        }
        if (part > .5 && part < 3.5) {
          // Fade on the interpolated surface. Only suppress extreme
          // stretching per triangle to avoid clipping along a fold.
          float facing = abs(dot(normalize(vNormal),normalize(vViewPosition)));
          float shape = 2.*abs(dx.x*dy.y-dx.y*dy.x) / max(1e-10,dot(dx,dx)+dot(dy,dy));
          sampleColor.a *= smoothstep(.015,.095,shape)*smoothstep(.06,.38,facing);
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
          normal = normalize(.28*lamina + .51*sky + 1.14*crownNormal);
          float back = max(0.,-dot(sun,toEye));
          transmission = back*back*back*(.48+.52*abs(dot(lamina,sun)))*(.24+.54*exposure);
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
        reflectedLight.directDiffuse *= 1.08;
        // The scene's single directional light already includes shadow
        // visibility. Thin leaves transmit it even on the unlit face.
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(diffuseColor.rgb)
          * vec3(.77,.69,.34)*transmission;
      `)
    if (level !== undefined) fade(shader, level)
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
type VisibleSection = { source: T.InstancedMesh; index: number; first: number }
const depthStep = 4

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
  // Three sorts draw calls, but not the overlapping branches within a
  // draw. Reuse coarse front-to-back bins across all forms and frames.
  private bins = Array.from({ length: Math.ceil(middle.limit / depthStep) }, () => ({
    items: [] as VisibleSection[], count: 0
  }))

  add(shape: string, mesh: T.InstancedMesh, reach = 0) {
    if (!Object.hasOwn(crownForms, shape)) return false
    const form = crownForms[shape as keyof typeof crownForms]
    if (!this.sources.has(form)) this.sources.set(form, [])
    this.sources.get(form)!.push(mesh)
    prepareAtlas(mesh.geometry, form, reach)
    mesh.onBeforeRender = (_, __, camera) => { mainView.value = camera.layers.isEnabled(0) }
    const material = mesh.material as T.Material
    if (coarseMaterials.has(material)) return true
    coarseMaterials.add(material)
    material.vertexColors = true
    const prepare = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-coarse-tree'
    material.onBeforeCompile = (shader, renderer) => {
      prepare(shader, renderer)
      fade(shader, 2)
    }
    return true
  }

  attach(parent: T.Object3D, art: Artwork, windTime: {value: number}, aerial = false) {
    // The map has no moving eye. After the ordinary shadow bake, reuse
    // every stand's transforms for a single fixed level of full foliage.
    if (aerial) return () => {
      const material = foliage(art, windTime)
      for (const [form, sources] of this.sources) {
        const { branches, tips } = crownGeometry(form)
        branches.setIndex([...branches.index!.array, ...tips.index!.array])
        for (const source of sources) {
          source.geometry = branches
          source.material = material
        }
      }
    }
    const materials = [foliage(art, windTime, 0), foliage(art, windTime, 1)]
    for (const [form, sources] of this.sources) {
      // Draw the overlapping distant crowns after nearby branches and
      // grass. Their depth can reject hidden sprays before shading them.
      for (const source of sources) source.renderOrder = 2
      const { branches, tips } = crownGeometry(form)
      const lod = treeLod(branches, form)
      branches.setAttribute('treeLod', lod)
      tips.setAttribute('treeLod', lod)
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
    const view = camera.matrixWorldInverse.elements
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
          const { x, y, z } = this.centre
          const depth = -(view[2] * x + view[6] * y + view[10] * z + view[14])
          const bin = this.bins[T.MathUtils.clamp(Math.floor(depth / depthStep), 0, this.bins.length - 1)]
          const first = d2 < sockets[offset] ? 0 : sections
          for (let j = 0; j < sections; j++) {
            this.bounds.min.fromArray(sockets, offset + 2 + j * 6)
            this.bounds.max.fromArray(sockets, offset + 5 + j * 6)
            if (!this.frustum.intersectsBox(this.bounds)) continue
            const item = bin.items[bin.count++]
            if (item) {
              item.source = source
              item.index = i
              item.first = first + j
            } else bin.items.push({ source, index: i, first: first + j })
          }
        }
      }
      for (const bin of this.bins) {
        for (let n = 0; n < bin.count; n++) {
          const { source, index, first } = bin.items[n]
          source.getMatrixAt(index, this.matrix)
          source.getColorAt(index, this.tint)
          for (let k = first; k < meshes.length; k += sections) {
            const mesh = meshes[k]
            mesh.setColorAt(mesh.count, this.tint)
            mesh.setMatrixAt(mesh.count++, this.matrix)
          }
        }
        bin.count = 0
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
