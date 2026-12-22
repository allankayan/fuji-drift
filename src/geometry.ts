import { wateringCan } from './wateringCan.ts'
import { flowerpot } from './earthenware.ts'
import { accessCover } from './castIron.ts'
import { fanGuard, pressureHoses } from './appliances.ts'
import { creeper } from './creeper.ts'
import { frontageBatches } from './frontageBatches.ts'
import { hydrangeaPot } from './ajisai.ts'
import { splitCurtain, wovenBlind } from './frontage.ts'
import { halfRound, pressedSheet } from './farmSurfaces.ts'
import { ambientCaster } from './ambientOcclusion.ts'
import { cabbage, harvested, greenOnions, vine, fruit, fruitSkin } from './crops.ts'
import { gableCrest,rolledCaps,tileCourses, hipCourses, eaveTiles } from './kawara.ts'
import { cullByBox, NearbyBatches, reflectionGeometry, transition } from './visibility.ts'
import { sunVectorGLSL } from './daylight.ts'
import { leafShadows } from './light.ts'
import { foldedLeaves } from './leaflets.ts'
import { TreeDetail } from './treeDetail.ts'
import { coarseWood, woodMaterial, woodRange } from './treeWood.ts'
import { buttress, fernCrown, gardenAzalea, rootBark, waxyLeaves } from './understory.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  carpentry,
  pots,
  gasTank,
  zinc,
  ajisai,
  tsuta,
  reed,
  footing,
  steelwork,
  drainPipe,
  firedClay,
  farmBoards,
  farmFloor,
  farmSteel,
  toolWall,
  abutment,
  pipework,
  bed,
  weathered,
  enamelPaint,
  flowers,
  sunflowerViews,
  sunflowerSurface,
  sunflowerParts,
  seedHeads,
  slats,
  fieldArt,
  canopy,
  sugi,
  bark,
  cherryWood,
  forestBark,
  boards,
  logs,
  branchArt,
  sprigs,
  cherrySprays,
  springArt,
  fronds,
  pearArt,
  pearLeaf,
  vegetables,
  harbour,
  hardware,
  margins,
  boulder,
  mossCushion,
  notices,
  shrubs,
  hedgeShoots,
  plaster,
  sashes,
  workshop,
  noren,
  glass,
  entry,
  store,
  tile,
  timber,
  tin
} from './materials.ts'
import { GroundCover } from './meadow.ts'
import { Planting } from './planting.ts'
import { flowerLevels, sunflower, varieties } from './sunflower.ts'
import { fieldMaterial, fieldPanel, sunflowerMaterial } from './sunflowerLight.ts'

export const V = T.Vector3
export const random = () => T.MathUtils.seededRandom()
export const pick = <A>(list: A[]) => list[Math.floor(random() * list.length)]
export const color = (hex: number, brightness = 1) => new T.Color(hex).multiplyScalar(brightness)
export const flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })

// Indexed ribbons and height fields share vertices along their rows.
export class Grid {
  positions: number[] = []
  uvs: number[] = []
  colors: number[] = []
  indices: number[] = []
  readonly columns: number
  private readonly colorSize: 3 | 4
  private stripStart = 0

  // Keep separate patches in the same draw without stitching their edges.
  startStrip() {
    this.stripStart = this.positions.length / 3
  }
  constructor(columns: number, colorSize: 3 | 4 = 3) {
    this.columns = columns
    this.colorSize = colorSize
  }
  add(x: number, y: number, z: number, c: T.Color, u = x / 7, v = z / 7, alpha = 1) {
    const i = this.positions.length / 3,
      w = this.columns
    this.positions.push(x, y, z)
    this.uvs.push(u, v)
    this.colors.push(c.r, c.g, c.b)
    if (this.colorSize === 4) this.colors.push(alpha)
    if (i >= this.stripStart + w && i % w) this.indices.push(i - w - 1, i - 1, i, i - w - 1, i, i - w)
  }
  mesh(parent: T.Object3D, material: T.Material = flat, shadows = true) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    // Keep world positions and long road UVs at full precision. Half floats
    // retain overbright tints, and signed normalized shorts resolve surface
    // slopes without retaining two copies of 32-bit unit vectors.
    const tint = new T.Float16BufferAttribute(new Uint16Array(this.colors.length), this.colorSize)
    for (let i = 0; i < this.colors.length; i++) tint.array[i] = T.DataUtils.toHalfFloat(this.colors[i])
    g.setAttribute('color', tint)
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const normals = Int16Array.from(g.attributes.normal.array, n => Math.round(n * 32767))
    g.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
    const m = new T.Mesh(g, material)
    m.receiveShadow = shadows
    parent.add(m)
    return m
  }
}

// Intersect the painted sprays at different inclinations so their crowns
// hold up from above as well as from either side of the road.
function panelAt(x: number, y: number, w: number, h: number, size = 640, height = size, columns = 1, rows = 1) {
  const panel = new T.PlaneGeometry(1, 1, columns, rows)
  const uv = panel.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (x + uv.getX(i) * w) / size, 1 - (y + (1 - uv.getY(i)) * h) / height)
  return panel
}

// Pivot at the painted stem so the branch can be aimed out from a real fork.
function spray(x: number, y: number, stemX: number, stemY: number) {
  const branch = panelAt(x, y, 880, 430, 1774, 887, 3, 1).translate(0.5 - stemX, stemY - 0.5, 0)
  const p = branch.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i), v = p.getY(i)
    // Keep the tip inside the branch's reach, including over the lookout.
    p.setXYZ(i, t, v - .062 * t * t, .088 * Math.sin(3.14 * t) + .21 * (v - .52 * t) * t)
  }
  branch.computeVertexNormals()
  return branch
}

// Young maples have open, tiered branches. Keep their painted stem bases
// on the same upright leader, with a shorter whorl of shoots at the top.
function sapling() {
  const shoots = []
  for (let i = 0; i < 10; i++) {
    const height = .22 + i * .066
    const reach = .53 - i * .026 + .063 * Math.sin(i * 3.9)
    const g = panelAt(i % 3 ? 890 : 0, 0, 880, 430, 1774, 887, 2, 1)
    g.translate(.47, .45, 0).scale(reach, .52 * reach, reach)
    g.rotateX(.76 * Math.sin(4.31 * i)).rotateZ(.046 * i - .068)
    g.rotateY(i * 2.4).translate(0, height, 0)
    shoots.push(g)
  }
  return mergeGeometries(shoots)
}

// Turn the cherry sprays up at the stem and let the smaller twigs fan
// out in depth. From the rooftops a flat branch would read as a line.
function cherrySpray(drooping: boolean) {
  const branch = panelAt(2,drooping ? 641 : 1,1250,drooping ? 611 : 635,1254,1254,3,2)
  const p = branch.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getX(i)+.488, h=p.getY(i)+.47
    const side=drooping ? -1 : 1
    p.setXYZ(i,t,h-(drooping?.33:.12)*t*t,side*(.079*Math.sin(5.2*t)+.35*(t-.44)*(h-.45)))
  }
  branch.computeVertexNormals()
  return branch
}

function blossomCrown() {
  const bloom=panelAt(891,3,880,881,1774,887,2,2)
  const p=bloom.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    p.setXYZ(i,x,y-.083*Math.sin(x*5+.42)*x,.134-.39*x*x-.58*y*y+.13*x*y)
  }
  bloom.computeVertexNormals()
  return mergeGeometries([
    bloom.clone().rotateX(.27),
    bloom.clone().rotateX(-.32).rotateY(1.71),
    bloom.rotateX(-1.35).rotateY(-.74).translate(.013,.072,.062)
  ])
}

function sprays(x: number, y: number, w: number, h: number, crown = false, width = 640, height = width) {
  const panel = panelAt(x, y, w, h, width, height)
  const lean = crown ? 0.31 : 0.045
  const planes = [
    panel.clone().rotateX(lean),
    panel
      .clone()
      .rotateX(-lean)
      .rotateY(Math.PI / 2)
  ]
  if (crown) planes.push(panel.clone().rotateX(-1.32).translate(0, 0.1, 0))
  return mergeGeometries(planes)
}

// Arrange small, bowed sprays around each branch tip. Stagger the
// outside leaves in both height and depth, then close the top with a
// lighter whorl so there is no broad, straight seam across the crown.
function mapleCrown(close: boolean) {
  const divisions = close ? 2 : 1
  const spray = panelAt(2, 4, 880, 879, 1774, 887, divisions, divisions)
  const p = spray.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    const bow = close ? .051 - .31 * x * x - .34 * y * y : 0
    p.setXYZ(i, x, y - .16 * x * x, bow + .18 * x * y)
  }
  spray.computeVertexNormals()
  const branches = []
  for (let j = 0; j < (close ? 7 : 3); j++) {
    const a = j * 2.4
    const r = close ? .24 - .019 * j : .117
    const y = close ? -.16 + .061 * j : -.09 + .093 * j
    const width = (close ? .686 : .95) + .084 * Math.sin(3.72 * j)
    const g = spray.clone().scale(width, width * .92, width)
    g.rotateZ(.53 * Math.cos(2.56 * j)).rotateX(.38 * Math.sin(3.57 * j) - .22)
    g.rotateY(a).translate(r * Math.sin(a), y, r * Math.cos(a))
    branches.push(g)
  }
  branches.push(spray.scale(.84, .83, 1).rotateX(-1.17).rotateY(-.74).translate(-.043, .21, .02))
  return mergeGeometries(branches)
}

function distantTrunk() {
  const trunk = new T.CylinderGeometry(.15,.55,1.36,6,1,true).translate(0,.5,0)
  const { position, uv } = trunk.attributes
  for (let i = 0; i < position.count; i++) {
    position.setX(i,position.getX(i)+position.getY(i)*.27)
    uv.setY(i,uv.getY(i)*5)
  }
  trunk.computeVertexNormals()
  return trunk
}

// Bow the verge in two directions to break up straight edges along the road.
function daisyClump() {
  const clump = new T.PlaneGeometry(1, 1, 6, 1)
  const p = clump.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.19 - p.getX(i) ** 2 + 0.08 * p.getY(i))
  clump.computeVertexNormals()
  return mergeGeometries([clump, clump.clone().rotateY(2.4).scale(0.85, 0.84, 0.85)])
}

// Curve the lower sprays in depth, away from their supporting stem.
// The ends twist down, so overlapping needles separate as the car passes.
function cedarSpray(right: boolean) {
  const branch = panelAt(right ? 631 : 3, 635, 620, 615, 1254, 1254, 2, 1)
  const p = branch.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5
    const v = p.getY(i) + 0.5
    const bark = v - (0.91 * t + 0.05)
    const twist = (right ? -0.26 : 0.28) * Math.sin(t * 3.4)
    p.setXYZ(i, t - (right ? 0.05 : 0.08), v - 0.03 - 0.16 * t * t, twist * t + bark * (0.58 * t - 0.3))
  }
  branch.computeVertexNormals()
  return branch
}

// Wrap the silhouettes around the trunk. The lower edges spread out,
// while the three tips converge on the same leader. Bow the two wider
// sides so the crown still has depth seen from above or along a fold.
function cedarCrown() {
  function skirt(x: number, yaw: number, radius: number, height: number, folded: boolean) {
    const panel = panelAt(x, 2, 619, 626, 1254, 1254, folded ? 2 : 1, 1)
    const p = panel.attributes.position
    for (let i = 0; i < p.count; i++) {
      const side = p.getX(i), y = p.getY(i)
      const bow = folded ? .52 * side * side : 0
      // Match the long low limbs and narrower upper whorls of the
      // actual branches instead of inflating the entire crown.
      p.setXYZ(i, (.76 - .36 * y) * side, height * y, (.5 - y) * (radius - bow))
    }
    return panel.rotateY(yaw)
  }
  return mergeGeometries([
    skirt(2, 0, .32, 1, true),
    skirt(634, 2.12, .29, .93, true),
    skirt(2, 4.26, .21, .88, false)
  ])
}

// Young sugi in a clearing keep living whorls all the way down the
// leader. Let the individual boughs break up their silhouette even after
// the close branch layer fades out.
function youngCedar() {
  const tiers = [cedarCrown().scale(.78,1,.78)]
  for (let i = 0; i < 13; i++) {
    const t = i / 13
    const length = (.51 - .34*t) * (.93 + .14 * Math.cos(i * 3.28))
    const arm = panelAt(i % 2 ? 631 : 3, 635, 620, 615, 1254, 1254, 2, 1)
    arm.translate(.44, .47, 0).scale(length, length * .73, length)
    arm.rotateX(.39 + .42*Math.cos(i * 2.71)).rotateZ(-.63 + .37*t)
    arm.rotateY(i * 2.4).translate(0, -.38 + t * .73, 0)
    tiers.push(arm)
  }
  return mergeGeometries(tiers)
}

// The cherry stops at the fork. Straight trunks taper into the foliage
// above the fork, so gaps in the canopy never expose a flat cut end.
function trunk(cherry: boolean) {
  const heights = cherry ? [1, 0.71, 0.42, 0.1, 0, -0.19] : [1.18, 0.86, 0.42, 0.1, 0, -0.19]
  const radii = cherry ? [0.41, 0.35, 0.4, 0.49, 0.72, 0.77] : [0.015, 0.29, 0.4, 0.49, 0.72, 0.77]
  const sides = cherry ? 28 : 16
  const g = new T.CylinderGeometry(1, 1, 1, sides, heights.length - 1, true)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const row = Math.floor(i / (sides + 1))
    const y = heights[row]
    const theta = uv.getX(i) * Math.PI * 2
    const furrows = cherry ? .045*Math.cos(9*theta+3*y) + .032*Math.sin(13*theta-2*y) :
      .059*Math.sin(7*theta+y*4)+.036*Math.cos(11*theta-1.42*y)
    const r = radii[row] * (1 + furrows + (row >= 4 ? 0.35 : 0.085) * Math.sin(theta * 5 + 0.4 * y))
    const lean = cherry ? [1.14, 0.68, 0.43, 0.09, 0, 0][row] : [0.42, 0.28, 0.23, -0.035, 0, 0][row]
    position.setXYZ(
      i,
      position.getX(i) * r + lean,
      y,
      position.getZ(i) * r + (cherry ? 0.1 * Math.sin(y * 6.28) : 0)
    )
    uv.setXY(i, uv.getX(i)*(cherry ? 2 : 1), y * (cherry ? 1.8 : 4.5))
  }
  g.computeVertexNormals()
  return g
}

// The halfway ring doubles as the attachment for each lower maple spray.
// Twist the wood slightly around the bend and flare the collar at the trunk.
export const mapleBend = 1.04
function mapleArm() {
  const g = new T.CylinderGeometry(1, 1, 1, 8, 6, true)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const t = uv.getY(i), u = uv.getX(i)
    const turn = Math.sin(t * Math.PI)
    const r = (.075 + .485 * (1 - t) ** 1.52) * (1 + .095 * Math.sin(6 * Math.PI * u + 4 * t))
    position.setXYZ(i,
      r * position.getX(i) + turn * (mapleBend + .17 * Math.sin(2 * Math.PI * t)),
      t, r * position.getZ(i) + .21 * Math.sin(2 * Math.PI * t))
    uv.setXY(i, u + .08 * turn, 2.85 * t)
  }
  g.computeVertexNormals()
  return g
}

function limb() {
  const g = new T.CylinderGeometry(0.19, 0.52, 1, 7, 4)
  const { position } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    position.setX(i, position.getX(i) + 0.42 * Math.cos(Math.PI * y))
    position.setZ(i, position.getZ(i) + 0.19 * Math.sin(2 * Math.PI * y))
  }
  g.computeVertexNormals()
  return g
}

export const windTime = { value: 0 }
// Give the loose petals the same gusts as the canopy. Each static
// instance spans one fall, from the end of a bough to the ground.
const airborne = new T.MeshBasicMaterial({side:T.DoubleSide})
airborne.onBeforeCompile = shader => {
  shader.uniforms.windTime=windTime
  shader.vertexShader = 'uniform float windTime;\n'+shader.vertexShader.replace(
    '#include <project_vertex>', `
      vec3 center=instanceMatrix[3].xyz;
      float width=length(instanceMatrix[0].xyz);
      float height=length(instanceMatrix[1].xyz);
      float seed=fract(dot(center,vec3(.713,.373,.196)));
      float fall=fract(windTime*(.59+.69*seed)/height+seed*3.47);
      float t=windTime*(3.46+seed*2.7)+18.*seed;
      float gust=sin(dot(center.xz,vec2(.17,.13))+windTime*1.65);
      center += vec3(fall*1.86+.25*sin(t)+.54*gust,
                     height*(.5-fall)+.083*sin(1.61*t),
                     -fall*height*.22+.26*cos(t*.793));
      float fade=smoothstep(.0,.13,fall)*(1.-smoothstep(.88,1.,fall));
      fade*=smoothstep(.7,3.8,distance(cameraPosition,center));
      vec3 blade=vec3(position.x,position.y*cos(t),position.y*sin(t));
      blade.xz=mat2(cos(.73*t),sin(.73*t),-sin(.73*t),cos(.73*t))*blade.xz;
      vec4 mvPosition=viewMatrix*vec4(center+blade*width*fade,1.);
      gl_Position=projectionMatrix*mvPosition;
    `)
}
const leaves = new T.MeshLambertMaterial({ map: canopy, alphaTest: 0.39, side: T.DoubleSide, alphaToCoverage:true })
function sway(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.windTime = windTime
  shader.vertexShader =
    'uniform float windTime;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 base = instanceMatrix[3].xyz;
      vec3 branch = mat3(instanceMatrix)*position;
      float phase = dot(base.xz+branch.xz,vec2(.34,.22))-windTime*1.85;
      float gust = sin(phase)+.23*sin(2.84*phase+branch.y*1.54);
      float flex = clamp(position.y+.5,0.,1.);
      vec3 wind = vec3(.034,.009,.02)*flex*gust;
      // Express a common wind direction in each plant's local axes.
      mat3 axes = mat3(instanceMatrix);
      transformed += (wind * axes) / max(vec3(.25),vec3(
        dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
    `
    )
}
// Light each cluster as a soft volume. Tips facing the sun transmit
// light while the bases of overlapping sprays remain cool and shaded.
function leafLight(shader: T.WebGLProgramParametersWithUniforms) {
  sway(shader)
  leafShadows(shader)
  const varying = `
    varying vec3 leafLight;
    #ifdef TREE_CROWN
      varying vec3 crownNormal;
    #endif
  `
  shader.vertexShader =
    varying +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    vec3 reach = mat3(instanceMatrix)*position;
    #ifdef TREE_CROWN
      // Match the rounded lighting of the branches on the distant mesh.
      crownNormal = mat3(viewMatrix)*normalize(vec3(reach.x,.85+abs(reach.y)*.87,reach.z));
    #endif
    float seed = fract(dot(base.xz,vec2(.5347,.2961)));
    float high = clamp(position.y+.53,0.,1.);
    float lit = dot(normalize(reach+vec3(0.,.32,0.)),${sunVectorGLSL});
    leafLight = vec3(.43+.69*high+.23*lit,.74+.38*seed,high);
  `
    )
  shader.fragmentShader =
    varying +
    shader.fragmentShader
      .replace(
        '#include <alphatest_fragment>',
        `// Evaluate the face before alpha testing discards adjacent pixels.
     // This also masks edge-on stretches in the single-sample pass.
     vec3 face = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
     vec3 toEye = normalize(vViewPosition);
     diffuseColor.a *= smoothstep(.042,.174,abs(dot(face,toEye)));
     #include <alphatest_fragment>`
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
     // Keep a soft sky-facing component but let the folded sprays catch
     // light independently. Orient both faces toward the same hemisphere.
     vec3 up = mat3(viewMatrix) * vec3(0.,1.,0.);
     normal = up + normal*(dot(normal,up) < 0. ? -.53 : .53);
     #ifdef TREE_CROWN
       // Crossed silhouettes share the crown's light. A strong response
       // to either plane's normal reveals their intersection at a distance.
       normal = .38*normal + crownNormal;
     #endif
     normal = normalize(normal);
     diffuseColor.rgb *= vec3(leafLight.y,.94+.06*leafLight.x,.94)*leafLight.x;
     float transmit = max(0.,-dot(directionalLights[0].direction,toEye));
     float through = transmit*transmit*transmit*leafLight.z;`
      )
      .replace(
        '#include <lights_fragment_end>',
        `
    #include <lights_fragment_end>
    reflectedLight.indirectDiffuse *= vec3(.93,1.06,1.27);
    reflectedLight.directDiffuse *= vec3(1.12,1.11,1.07)*(1.+vec3(1.45,1.18,.49)*through);
  `
      )
}
function broadleaf(shader: T.WebGLProgramParametersWithUniforms) {
  leafLight(shader)
  foldedLeaves(shader)
}
leaves.onBeforeCompile = broadleaf

const hedge = leaves.clone()
hedge.map = shrubs
hedge.onBeforeCompile = leaves.onBeforeCompile
const beds = leaves.clone()
beds.map = flowers
beds.onBeforeCompile = leafLight
const wild = leaves.clone()
wild.map = springArt
wild.alphaToCoverage = true
wild.alphaTest = .33
wild.onBeforeCompile = leafLight

// Keep the yellow petals luminous in the dappled shade along the bend.
function summerFlowers(map: T.Texture) {
  const m = leaves.clone()
  m.map = m.emissiveMap = map
  m.emissive.setRGB(0.16, 0.16, 0.11)
  m.onBeforeCompile = leafLight
  return m
}
const stalks = fieldMaterial(sunflowerViews, windTime)
const fading = leaves.clone()
fading.map=seedHeads
fading.alphaTest=.39
fading.alphaToCoverage=true
fading.onBeforeCompile=leafLight
const verge = summerFlowers(fieldArt)
verge.alphaTest = 0.83
const plants = sunflowerMaterial(sunflowerParts, sunflowerSurface, windTime)

const crowns = leaves.clone()
crowns.map = canopy
crowns.alphaTest = .52
crowns.color.setHex(0xb3c2b9)
crowns.onBeforeCompile = leaves.onBeforeCompile

const cedarLeaves = leaves.clone()
cedarLeaves.map = sugi
cedarLeaves.alphaTest = 0.54
cedarLeaves.alphaToCoverage = true
cedarLeaves.onBeforeCompile = shader => {
  leafLight(shader)
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
    vec4 spray = texture2D(map,vMapUv,-.63);
    // The thin leader averages with the sky first. Keep its silhouette
    // connected through the blend without filling the open lower limbs.
    spray.a *= 1. + .51*smoothstep(.68,.89,vMapUv.y);
    // Fine scale needle variation, registered in the same UVs as the
    // main branch. Fade before individual needles become subpixel.
    vec2 needleUV = vMapUv*vec2(4.1,5.3);
    vec2 dx = dFdx(needleUV), dy = dFdy(needleUV);
    // Let the neighbouring side take over before its needles smear
    // into a single stripe at grazing angles.
    float shape = 2.*abs(dx.x*dy.y-dx.y*dy.x) / max(1e-10,dot(dx,dx)+dot(dy,dy));
    spray.a *= smoothstep(.065,.25,shape);
    float local = 1. - smoothstep(.008,.04,max(length(dx),length(dy)));
    if (local > 0.) {
      vec2 uv = fract(needleUV)*.37 + vec2(.076,.575);
      vec4 needles = textureGrad(map,uv,dx*.37,dy*.37);
      spray.rgb *= mix(vec3(1.),.61+5.9*needles.rgb,local);
      spray.a *= mix(1.,.51+.65*needles.a,local);
    }
    diffuseColor *= spray;
  `
  )
}

// Leave irregular gaps between conifer sprays in the shadow pass. The
// mask is anchored in each crown, independent of the shadow camera.
const needles = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
needles.onBeforeCompile = shader => {
  shader.uniforms.gaps = { value: bed }
  shader.fragmentShader =
    'uniform sampler2D gaps;\n' +
    shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#include <alphatest_fragment>
    if (texture2D(gaps,vMapUv*vec2(7.,11.)).r < .49) discard;`
    )
}

const tips = leaves.clone()
tips.map = tips.emissiveMap = branchArt
tips.emissive.setRGB(0.04, 0.05, 0.04)
tips.color.setHex(0xbcc39e)
tips.alphaTest = 0.65
tips.onBeforeCompile = leaves.onBeforeCompile
// A sapling's entire crown fits into a few mip texels across a field.
// Retain the fine leaves through the same distance fade as the leader.
const youngLeaves = tips.clone()
youngLeaves.alphaTest = .27
youngLeaves.onBeforeCompile = broadleaf
const blooms = tips.clone()
blooms.map = blooms.emissiveMap = cherrySprays
blooms.alphaTest = .52
blooms.alphaToCoverage = true
blooms.color.setHex(0xbab9c1)
blooms.emissive.setRGB(0.055, 0.065, 0.087)
blooms.onBeforeCompile = leaves.onBeforeCompile

// A dense crown represents hundreds of leaves. Break up its shadow using
// the gaps in the smaller painted twigs, fixed to the bough's own UVs.
const canopyDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
canopyDepth.onBeforeCompile = shader => {
  shader.uniforms.branchArt = { value: branchArt }
  shader.fragmentShader =
    'uniform sampler2D branchArt;\n' +
    shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#include <alphatest_fragment>
     // Keep the leaf pattern at the same scale on rectangular crown sheets.
     vec2 atlas = vec2(textureSize(map, 0));
     vec2 leaf = fract(vMapUv * vec2(5.3, 7.8 * atlas.y / atlas.x));
     if(texture2D(branchArt, vec2(.01,.52) + leaf * vec2(.48,.47)).a < .85) discard;`
    )
}

// Thin pink petals transmit warm light even underneath the crown.
function petals(map: T.Texture) {
  const m = leaves.clone()
  m.map = m.emissiveMap = map
  m.color.setHex(0xb3bbc1)
  m.emissive.setRGB(0.065, 0.072, 0.092)
  m.alphaToCoverage = true
  m.onBeforeCompile = leaves.onBeforeCompile
  return m
}

const hydrangeas = hydrangeaPot()
const potsByDistance = flowerpot()
const gardenFlowers = new T.MeshStandardMaterial({
  map: ajisai, vertexColors: true, alphaTest: .39, side: T.DoubleSide, alphaToCoverage: true,
  roughness: .69
})
gardenFlowers.onBeforeCompile = shader => {
  sway(shader)
  leafShadows(shader)
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <normal_fragment_maps>', `
      // The centre ribs and individual florets catch grazing highlights.
      float level=dot(sampledDiffuseColor.rgb,vec3(.21,.72,.07));
      vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);
      vec3 slope=cross(dx,normal)*dFdy(level)+cross(normal,dy)*dFdx(level);
      normal=normalize(normal+.0013*slope/max(.000001,abs(dot(cross(dx,dy),normal))));
    `)
    .replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      float through=saturate(-dot(normal,directionalLights[0].direction));
      reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.12,.154,.086)*through;
    `)
}

const ivyLeaves=gardenFlowers.clone()
ivyLeaves.map=tsuta
ivyLeaves.onBeforeCompile=gardenFlowers.onBeforeCompile

const box = new T.BoxGeometry()
const windowPanel = new T.PlaneGeometry()
const gable = new T.BufferGeometry()
gable.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3))
gable.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
gable.computeVertexNormals()
// The narrow edge meets the ridge. Keep the surface in local XZ so the
// physical tile spacing is identical on a rectangular or a hipped roof.
function hipPanel(top: number) {
  const panel = new T.BoxGeometry()
  const p = panel.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setX(i, p.getX(i) * top)
  panel.computeVertexNormals()
  return panel
}

const tiledSlope=tileCourses(1)
const eaves = { tileNoses:eaveTiles(), gateTiles:eaveTiles(12) }

function medallion(v: number){
  const disc = new T.CircleGeometry(.5,32)
  const uv=disc.attributes.uv
  for(let i=0;i<uv.count;i++)
    uv.setXY(i,.25+(uv.getX(i)-.5)*.49,v+(uv.getY(i)-.5)*.49)
  return disc
}

// A towel hangs from two clips. Tighter gathers at the top open into
// broader folds and a slightly uneven hem at the bottom.
const towel = new T.PlaneGeometry(1, 1, 18, 14)
const fabric = new T.MeshLambertMaterial({ map:harbour, side: T.DoubleSide, vertexColors: true })
// Sample a single light band of the canvas. The pegs hold the top edge
// still while the hem lifts slightly in the same gusts as the tree crowns.
fabric.onBeforeCompile=shader=>{
  shader.uniforms.windTime=windTime
  shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 anchor=instanceMatrix[3].xyz;
    float hem=1.-uv.y;
    float gust=windTime*1.65+dot(anchor.xz,vec2(.17,.13));
    float wave=.12*sin(gust+hem*.92)+.057*sin(gust*2.16+position.x*5.-3.*hem);
    transformed.z+=hem*hem*wave;
    transformed.y+=hem*abs(wave)*.13;
    vMapUv=vec2(.149+.099*uv.x,.66+.33*uv.y);
  `)
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 weave=(vMapUv-vec2(.149,.66))/vec2(.099,.33);
    vec3 cotton=texture2D(map,vMapUv).rgb;
    float stripe=2.-smoothstep(.005,.011,abs(weave.y-.092))-smoothstep(.007,.013,abs(weave.y-.14));
    diffuseColor.rgb*=mix(vec3(.71),cotton,.56)*1.84;
    diffuseColor.rgb*=1.23-.54*stripe;
  `)
}
const dyes = []
for (let i = 0; i < towel.attributes.position.count; i++) {
  const p = towel.attributes.position,
    x = p.getX(i),
    y = p.getY(i),
    t = 0.5 - y
  const fold = Math.sin(x * 23 + 0.93 * t) * 0.043 + Math.cos(x * 13 - t) * 0.057
  p.setXYZ(
    i,
    x * (0.94 + 0.06 * t),
    y - 0.058 * (1 - 4 * x * x) + t * 0.02 * Math.sin(x * 8),
    fold * (0.36 + t) + 0.085 * t * t
  )
  const dye = (.89+.07*Math.sin(x*23+.69*t))*(t > .95 ? .88 : 1)
  dyes.push(dye, dye, dye)
}
towel.setAttribute('color', new T.Float32BufferAttribute(dyes, 3))
towel.computeVertexNormals()

const topPanel = panelAt(2, 3, 1250, 621, 1254)
const bottomPanel = panelAt(2, 630, 1250, 621, 1254)
// The two pear sprays touch at the left of the atlas. Follow the
// gap between the stems and curl the smaller twigs out of the plane.
function pearBranch(bloom: boolean) {
  const g = new T.PlaneGeometry(1,1,6,2)
  const { position, uv } = g.attributes
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    const split = u < .16 ? 482 : 416
    const row = bloom ? split * (1-v) + v : 885 * (1-v) + split*v
    uv.setXY(i, .003+.993*u, 1-row/887)
    position.setXYZ(i, u-.022, v-.106, .12*Math.sin(u*4.4)*v)
  }
  g.computeVertexNormals()
  return g
}
const pearFoliage = leaves.clone()
pearFoliage.map = pearArt
pearFoliage.onBeforeCompile = leaves.onBeforeCompile

// Water-worn boulders use a softer profile than the angular cliff
// fragments. Sink the lower half and flatten the top at a slight tilt.
function riverStone(detail: number) {
  const shape = new T.IcosahedronGeometry(.5,detail)
  const { position, uv } = shape.attributes
  const tints=[]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const r=1+.088*Math.sin(13*x+5*y)*Math.cos(11*z-4*y)
    position.setXYZ(i,x*r + .16*y,Math.min(.443,y*r)+.133*z,z*r)
    uv.setXY(i,.055+.38*uv.getX(i),.011+.478*uv.getY(i))
    const light=.37+.74*T.MathUtils.smoothstep(y,-.11,.48)
    tints.push(light,light,light)
  }
  shape.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  return shape
}

const crops=beds.clone()
crops.map=vegetables
crops.onBeforeCompile=leaves.onBeforeCompile
// Preserve flat cuts and circular end UVs while the trunk bows between them.
// Instances roll about the long axis so the swell and knots don't line up.
function sawlog() {
  const g = new T.CylinderGeometry(.483, .511, 1, 22, 6)
  const { position } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const a = Math.atan2(z, x)
    const r = 1 + .029 * Math.cos(5*a) + .022 * Math.sin(3*a+6*y)
    position.setXYZ(i, r*x + .051*Math.cos(Math.PI*y), y, r*z + .03*Math.sin(2*Math.PI*y))
  }
  g.computeVertexNormals()
  return g
}

function mossClump() {
  const g = new T.IcosahedronGeometry(.5, 2)
  const { position } = g.attributes
  for (let i=0; i<position.count; i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i)
    const lobe=1+.22*Math.sin(13*x+5*y)*Math.sin(11*z-7*x)+.12*Math.cos(23*y+11*z)
    position.setXYZ(i,x*lobe,y*lobe,z*lobe)
  }
  return g
}

// Root both sprays in the same point, bowing the leaves away from the crown.
// The second half of a clump is a little shorter and turned out of plane.
function bankPlant(index: number) {
  const first = panelAt(3 + 627 * (index % 2), 3 + 627 * Math.floor(index / 2), 621, 621, 1254, 1254, 4, 3)
  const pos = first.attributes.position
  for (let i=0; i<pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i) + .5
    pos.setZ(i, (.112 - .76*x*x) * y*y + .145*x)
  }
  first.computeVertexNormals()
  const second = first.clone().translate(0,.5,0).scale(.82,.76,.9).rotateY(1.63).translate(0,-.5,0)
  return mergeGeometries([first, second])
}

const [tall, tilted] = varieties.map(({ tilt, phase }) => sunflower(tilt, phase))
function seedHead(x: number, stem: number) {
  const panel = panelAt(x, 6, 378, 1009, 1536, 1024, 4, 6)
  const p = panel.attributes.position
  const root = (stem - x) / 378 - .5
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5
    // Cup the upper silhouette to catch oblique light. Keep the stalk
    // centred on the planted root when the card is viewed edge on.
    const tip = T.MathUtils.smoothstep(t, .57, .81)
    p.setZ(i, t * (.22 * Math.sin(5.3 * t) + (.24 + .48 * tip) * p.getX(i) ** 2))
  }
  panel.computeVertexNormals()
  return panel.translate(-root, 0, 0)
}

const shapes = {
  framing: box,
  batten: box,
  footing: box,
  steelwork: box,
  drainPipe: new T.CylinderGeometry(.5,.5,1,12),
  floor: box,
  board: box,
  boardEnd: gable.clone().translate(0, -0.5, 0),
  trough: halfRound(),
  downpipe: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  firewood: new T.CylinderGeometry(0.49, 0.51, 1, 10),
  washer: new T.CylinderGeometry(0.5, 0.5, 1, 6),
  joinery: box,
  totan: pressedSheet(),
  tools: windowPanel,
  slats:box,
  ripe:seedHead(8,235),
  nodding:seedHead(392,652),
  bud:seedHead(770,973),
  spent:seedHead(1152,1261),
  wallMoss: mossClump(),
  woodFern: bankPlant(1),
  swordFern: fernCrown(),
  satsuki: gardenAzalea(true),
  satsukiBuds: gardenAzalea(false),
  buttress: buttress(),
  foxtail: bankPlant(0),
  fleabane: bankPlant(2),
  buttercup: bankPlant(3),
  fruit:fruit(),
  cabbage:cabbage(),
  cabbageHead:harvested(),
  onion:greenOnions(),
  vine:vine(),
  pearBloom: pearBranch(true),
  pearLeaves: pearBranch(false),
  sunLeaves: spray(0, 0, 0.03, 0.95),
  shadeLeaves: spray(890, 0, 0.03, 0.95),
  sapling: sapling(),
  saplingStem: new T.CylinderGeometry(.004, .022, .88, 5, 1, true).translate(0, .38, 0),
  deadwood: new T.CylinderGeometry(.37, .51, 1, 6),
  sakuraTip: cherrySpray(true),
  sakuraFan: cherrySpray(false),
  sunflower: sprays(0, 1, 306, 316),
  // Single stems have a distinct face. Crossing two copies splits the seed disc.
  fieldTall: fieldPanel(0),
  fieldTilted: fieldPanel(1),
  sunflowerTall: tall.detailed,
  sunflowerTilted: tilted.detailed,
  daisies: daisyClump(),
  ajisai: hydrangeas.full,
  ivy: creeper(),
  hydrangea: sprays(322, 1, 317, 317),
  fern: sprays(1, 330, 316, 308),
  wildflowers: sprays(322, 321, 316, 317),
  branch: mapleCrown(false),
  thicket: mapleCrown(false),
  flowers: blossomCrown(),
  blossom: blossomCrown(),
  maple: mapleCrown(true),
  // Align the woody bases of the two painted boughs to the trunk.
  cedarBough: cedarSpray(false),
  cedarTip: cedarSpray(true),
  cedar: cedarCrown(),
  youngCedar: youngCedar(),
  snag: new T.CylinderGeometry(0.04, 0.48, 1, 5, 1, true),
  trunk: trunk(false),
  distantTrunk: distantTrunk(),
  forkArm: mapleArm(),
  fork: trunk(true),
  limb: limb(),
  meadow: sprays(2, 323, 312, 312),
  scrub: mergeGeometries([
    panelAt(898,172,869,545,1774,887).rotateX(.23),
    panelAt(898,172,869,545,1774,887).scale(.84,.9,1).rotateX(-.32).rotateY(1.37),
    panelAt(905,172,854,421,1774,887).scale(.71,.66,1).rotateX(-.45).rotateY(-.74).translate(.21,.17,-.1)
  ]),
  box,
  fitting: box,
  stainedStone:new RoundedBoxGeometry(1,1,1,2,.041),
  pipe:new T.CylinderGeometry(.5,.5,1,12),
  peg: new T.CylinderGeometry(0.5, 0.5, 1, 6),
  tileNoses: eaves.tileNoses.full,
  gateTiles: eaves.gateTiles.full,
  tileFront:tiledSlope,
  hipCourses:hipCourses(tiledSlope,.46),
  endCourses:hipCourses(tiledSlope,0),
  gateFront:tileCourses(1,12,3),
  gateBack:tileCourses(-1,12,3),
  tileBack:tileCourses(-1),
  ridgeCaps:rolledCaps(24),
  bargeCaps:rolledCaps(18,true),
  gableCrest:gableCrest(),
  gutter: halfRound(),
  casing: box,
  lamp: new T.LatheGeometry(
    [[.023,.137],[.192,.065],[.413,.022],[.482,-.048],[.502,-.032],
     [.488,.002],[.427,.059],[.258,.098],[.19,.137],[.144,.26],[0,.26]]
      .map(([r,h])=>new T.Vector2(r,h)),20),
  // Rolled seams on the actual profile avoid z-fighting with separate bands.
  cylinder: new T.LatheGeometry(
    [[.36,0],[.45,.026],[.5,.075],[.514,.08],[.514,.093],[.5,.096],
     [.5,.55],[.513,.556],[.513,.568],[.5,.574],
     [.5,.873],[.51,.88],[.51,.888],[.5,.9],[.465,.943],[.31,.978],[.127,1]]
    .map(([r,h])=>new T.Vector2(r,h)),16),
  hose: new T.TorusGeometry(.446,.032,5,21),
  ridgeEnd: medallion(.25),
  accessCover: accessCover(),
  powerMeter: panelAt(633,633,615,615,1254),
  fanGuard: fanGuard(),
  pressureHoses: pressureHoses(),
  condenser: panelAt(632,6,616,614,1254),
  towel,
  azalea: sprays(2, 154, 875, 584, true, 1774, 887),
  boxwood: sprays(896, 154, 875, 584, true, 1774, 887),
  plaster: box,
  plasterGable: gable,
  hip: hipPanel(0.46),
  hipEnd: hipPanel(0),
  bulletin: topPanel,
  schedule: bottomPanel,
  curtain: topPanel,
  paper: bottomPanel,
  inn: topPanel,
  drape: splitCurtain(),
  blind: wovenBlind(),
  display: bottomPanel,
  nets: topPanel,
  shutters: bottomPanel,
  lumber: box,
  timber: box,
  tile: box,
  gable,
  glass: windowPanel,
  entry: windowPanel,
  // Keep the sliding doors and kickboard. The left glazing now
  // looks through to three rows of goods behind the real mullions.
  store: mergeGeometries([
    panelAt(887,0,887,887,1774,887).scale(.5,1,1).translate(.25,0,0),
    panelAt(0,719,887,168,1774,887).scale(.5,168/887,1).translate(-.25,-.5+84/887,0)
  ]),
  tin: box,
  log: new T.CylinderGeometry(0.49, 0.51, 1, 14),
  sawlog: sawlog(),
  stake: new T.CylinderGeometry(0.32, 0.6, 1, 9),
  riverStone: riverStone(1),
  pebble: riverStone(0),
  boulder: new T.DodecahedronGeometry(0.5),
  pole: new T.CylinderGeometry(0.5, 0.5, 1, 8),
  wateringCan: wateringCan(),
  flowerpot: potsByDistance.full,
  planter: new T.LatheGeometry(
    [
      [0.29, -0.55],
      [0.34, -0.48],
      [0.35, -0.37],
      [0.486, 0.31],
      [0.543, 0.34],
      [0.548, 0.45],
      [0.518, 0.5],
      [0.45, 0.49],
      [0.413, 0.31]
    ].map(([r, h]) => new T.Vector2(r, h)),
    14
  ),
  produce: new T.SphereGeometry(0.5, 10, 7),
  fallenPetal: new T.CircleGeometry(0.5, 5).rotateX(-Math.PI / 2),
  loosePetal: new T.CircleGeometry(.5,6).scale(1,.74,1),
  tuft: new T.IcosahedronGeometry(0.5)
}
type Shape = keyof typeof shapes
const distanceModels: Partial<Record<Shape, typeof hydrangeas>> = {
  flowerpot: potsByDistance, ajisai: hydrangeas, ...eaves
}
type Batch = { shape: Shape; matrices: T.Matrix4[]; colors: T.Color[]; street: boolean }
const cobbles = new T.MeshPhongMaterial({
  map:margins, vertexColors:true, specular:0x25231f, shininess:14
})
const finishes: Partial<Record<Shape, T.Material>> = {
  wateringCan: zinc,
  flowerpot: pots,
  framing: carpentry,
  batten: carpentry,
  footing,
  steelwork,
  drainPipe,
  tileNoses: firedClay,
  gateTiles: firedClay,
  floor: farmFloor,
  board: farmBoards,
  boardEnd: farmBoards,
  gutter: drainPipe,
  trough: pipework,
  downpipe: pipework,
  firewood: logs,
  joinery: farmBoards,
  totan: farmSteel,
  tools: toolWall,
  slats,
  ripe:fading,
  nodding:fading,
  bud:fading,
  spent:fading,
  wallMoss: mossCushion,
  woodFern: wild,
  swordFern: waxyLeaves(fronds,windTime),
  satsuki: waxyLeaves(hedgeShoots,windTime),
  satsukiBuds: waxyLeaves(hedgeShoots,windTime),
  foxtail: wild,
  fleabane: wild,
  buttercup: wild,
  fruit:fruitSkin(weathered.map!),
  cabbage:crops,
  onion:crops,
  vine:crops,
  cabbageHead:new T.MeshPhongMaterial({map:vegetables,shininess:14,specular:0x1b2010}),
  produce:new T.MeshPhongMaterial({shininess:24,specular:0x3e382e}),
  riverStone: cobbles,
  pebble: cobbles,
  fallenPetal: new T.MeshLambertMaterial(),
  loosePetal:airborne,
  cylinder: gasTank,
  fanGuard: new T.MeshStandardMaterial({roughness:.48,metalness:.16,vertexColors:true}),
  pressureHoses: new T.MeshStandardMaterial({roughness:.74}),
  casing: enamelPaint,
  lamp: enamelPaint,
  accessCover: hardware,
  stainedStone: abutment,
  pipe: pipework,
  powerMeter: hardware,
  ridgeEnd: hardware,
  ridgeCaps:firedClay,
  bargeCaps:firedClay,
  gableCrest:firedClay,
  condenser: hardware,
  pearBloom: pearFoliage,
  pearLeaves: pearFoliage,
  plaster,
  towel: fabric,
  azalea: hedge,
  boxwood: hedge,
  plasterGable: plaster,
  hip: tile,
  hipEnd: tile,
  tileFront: tile,
  hipCourses:tile,
  endCourses:tile,
  gateFront:tile,
  gateBack:tile,
  tileBack: tile,
  bulletin: notices,
  schedule: notices,
  curtain: sashes,
  paper: sashes,
  inn: noren,
  drape: noren,
  blind: reed,
  display: noren,
  nets: workshop,
  shutters: workshop,
  timber,
  glass,
  entry,
  store,
  tile,
  tin,
  gable: timber,
  stake: timber,
  lumber: boards,
  log: logs,
  sawlog: logs,
  sunLeaves: tips,
  shadeLeaves: tips,
  sapling: youngLeaves,
  saplingStem: bark,
  deadwood: bark,
  sakuraTip: blooms,
  sakuraFan: blooms,
  trunk: woodMaterial(forestBark),
  distantTrunk: bark,
  forkArm: woodMaterial(bark),
  fork: cherryWood,
  limb: bark,
  snag: bark,
  boulder,
  sunflower: beds,
  fieldTall: stalks,
  fieldTilted: stalks,
  sunflowerTall: plants,
  sunflowerTilted: plants,
  daisies: verge,
  ajisai: gardenFlowers,
  ivy: ivyLeaves,
  hydrangea: beds,
  fern: beds,
  wildflowers: beds,
  branch: leaves,
  thicket: leaves,
  blossom: petals(canopy),
  flowers: petals(canopy),
  cedar: cedarLeaves,
  youngCedar: cedarLeaves,
  cedarBough: cedarLeaves,
  cedarTip: cedarLeaves,
  maple: crowns,
  meadow: beds,
  scrub: hedge
}
const up = new V(0, 1, 0)

const flowerReach = 58

function sunflowerField(parent: T.Object3D, { shape, matrices, colors }: Batch) {
  const upright = shape === 'sunflowerTall'
  const panel = upright ? shapes.fieldTall : shapes.fieldTilted
  const far = new T.InstancedMesh(panel, transition(stalks, flowerReach, true), matrices.length)
  matrices.forEach((m, i) => {
    far.setMatrixAt(i, m)
    far.setColorAt(i, colors[i])
  })
  parent.add(far)
  return flowerLevels(parent, upright ? tall : tilted, transition(plants, flowerReach), matrices, colors, flowerReach)
}

const courses=new Set<Shape>(['tileFront','tileBack','gateFront','gateBack','hipCourses','endCourses'])
// Omit overhead branches, leaves, suspended cables and the moving car.
const solidGroundCover = new Set<Shape>([
  'totan', 'board', 'boardEnd', 'trunk', 'distantTrunk', 'boulder', 'riverStone', 'stainedStone',
  'timber', 'plaster', 'plasterGable', 'gable', 'hip', 'hipEnd', 'tile', 'tin', 'log', 'sawlog', 'lumber'
])

const reflected = new Set<Shape>([
  'framing',
  'board',
  'boardEnd',
  'totan',
  'pipe',
  'stainedStone',
  'slats',
  'trunk',
  'distantTrunk',
  'fork',
  'plaster',
  'plasterGable',
  'hip',
  'hipEnd',
  'timber',
  'tile',
  'tin',
  'gable',
  'maple',
  'branch',
  'forkArm',
  'cedar',
  'youngCedar',
  'blossom',
  'sakuraFan',
  'cedarBough',
  'sunLeaves',
  'flowers',
  'box',
  'pole'
])

function batchWidth(shape: Shape) {
  if (shape==='fanGuard'||shape==='pressureHoses'||shape==='cylinder') return 39
  if (shape === 'ivy') return 52
  if (shape === 'flowerpot' || shape === 'ajisai') return 26
  if (shape === 'joinery' || shape === 'totan' || shape === 'board' ||
      shape === 'trough' || shape === 'downpipe' || shape === 'washer') return 64
  if (shape === 'sapling' || shape === 'saplingStem') return 80
  if (shape === 'deadwood') return 54
  if (shape === 'scrub' || shape === 'thicket') return 108
  if (shape==='wallMoss'||shape==='swordFern'||shape==='buttress') return 41
  if (finishes[shape]===fading) return 46
  if (finishes[shape] === wild) return 46
  if(finishes[shape]===crops)return 52
  if (shape === 'batten' || finishes[shape] === drainPipe || shape === 'steelwork') return 64
  if(finishes[shape]===firedClay)return 35
  if (shape==='loosePetal') return 53
  if (courses.has(shape)) return 16
  if (shape === 'tuft' || shape === 'pebble' || shape === 'fallenPetal') return 52
  if (shape === 'peg' || shape === 'fitting' || finishes[shape] === logs) return 70
  if (shape === 'trunk' || finishes[shape] === cedarLeaves || shape === 'snag') return 100
  return 165
}

function detailRange(shape: Shape) {
  if (shape === 'wateringCan') return 42
  if (shape==='fanGuard') return 26
  if (shape==='pressureHoses') return 52
  if (shape==='cylinder') return 91
  if (shape==='ajisai'||shape==='ivy') return 76
  if(shape==='drape'||shape==='blind') return 80
  if (shape === 'batten' || finishes[shape] === drainPipe || shape === 'steelwork') return 91
  if (shape === 'washer') return 46
  if (shape === 'trough' || shape === 'downpipe' || shape === 'firewood') return 90
  if (shape === 'joinery') return 103
  if (shape === 'sapling' || shape === 'saplingStem') return 154
  if (shape === 'deadwood') return 69
  if (shape === 'scrub' || shape === 'thicket') return 257
  if (shape==='satsuki' || shape==='satsukiBuds') return 56
  if (shape==='wallMoss'||shape==='swordFern'||shape==='buttress') return 47
  if (finishes[shape]===fading) return 91
  if (finishes[shape] === wild) return 60
  if(shape==='bargeCaps'||shape==='gableCrest'||shape==='gateTiles')return 49
  if (shape==='loosePetal') return 54
  if (courses.has(shape)) return 24
  if (shape === 'tileNoses' || shape === 'ridgeCaps' || finishes[shape] === enamelPaint || finishes[shape] === hardware) return 82
  if (shape === 'peg' || shape === 'fitting') return 115
  if (shape === 'riverStone') return 225
  if (shape === 'pebble') return 75
  if(finishes[shape]===crops)return 96
  if (shape === 'lumber' || finishes[shape] === logs || shape === 'towel') return 175
  if (shape === 'flowerpot' || shape === 'planter') return 82
  if (shape === 'tuft' || shape === 'cabbageHead' || shape === 'fruit' || shape === 'produce' || shape === 'fallenPetal' || shape === 'hose') return 46
  if (shape === 'snag') return 55
  if (shape === 'daisies') return 90
  const material = finishes[shape]
  if (material === beds || shape === 'meadow' || shape === 'limb')
    return 140
  return 0
}

const smallFittings = new Set<Shape>([
  'gutter','drainPipe','steelwork','batten','peg','fitting','casing',
  'washer','joinery','ivy','satsuki','satsukiBuds','swordFern','ajisai','flowerpot','planter',
  'tileNoses','gateTiles','bargeCaps','ridgeCaps','gableCrest','blind'
])

const flatSheet = new T.PlaneGeometry().rotateX(-Math.PI / 2)
const simplerWood = {
  // Keep the shoulder beneath the crown. Omitting it makes the trunk
  // visibly extend upwards as the intermediate ring is restored.
  trunk: coarseWood(shapes.trunk, 16, [0, 1, 2, 4, 5]),
  forkArm: coarseWood(shapes.forkArm, 8, [0, 3, 6])
}

// Batch repeated props by region so a road camera can cull whole groves.
export class Props {
  readonly cover = new GroundCover()
  readonly planting = new Planting()
  readonly details = new T.Group()
  readonly local = new NearbyBatches()
  private trees = new TreeDetail()
  private fields: ReturnType<typeof flowerLevels>[] = []
  private roofs: T.InstancedMesh[] = []
  private groves: { mesh: T.InstancedMesh; wood?: keyof typeof simplerWood }[] = []
  private forward = new V()
  private view = new T.Frustum()
  private clip = new T.Matrix4()
  private eye = new V()
  private batches = new Map<string, Batch>()
  private object = new T.Object3D()
  private contacts = new Map<number, Grid>()

  // The landscape shadow map cannot resolve the foot of a post or a plant pot.
  // Bake their soft contact patches onto the same triangles as the ground,
  // then multiply the patches into the lit surface in a single draw.
  contact(x: number, z: number, rx: number, rz: number, yaw = 0, opacity = 0.87, floor?: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    // A pot needs fewer samples to conform to the grade than a shed.
    // Keep each patch with its neighbours, so a lane doesn't draw the
    // contact geometry of the entire landscape.
    const r = Math.max(rx, rz) < 1 ? 2 : 4
    const key = Math.floor(x / 120) + 1024 * Math.floor(z / 120) + 65536 * r
    if (!this.contacts.has(key)) this.contacts.set(key, new Grid(2 * r + 1))
    const batch = this.contacts.get(key)!
    batch.startStrip()
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        const px = x + (i * rx * c + j * rz * s) / r
        const pz = z + (j * rz * c - i * rx * s) / r
        const strength = 1 - T.MathUtils.smoothstep(Math.hypot(i, j) / r, 0.105, 1)
        const y = (floor ?? this.cover.terrain.elevation(px, pz)) + 0.015
        batch.add(px, y, pz, color(0xffffff, 1 - opacity * strength))
      }
    }
  }
  place(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number | T.Color,
    rotation: number | T.Quaternion = 0,
    anchor?: { x: number; z: number }
  ) {
    // Tiny fittings in the village make up thousands of instances. Keep
    // them out of the reflection cube and fade them in smaller batches.
    // Long members (rails, beams and overhead wires) keep their silhouettes.
    if (x > 145 && x < 596 && z > 604 && z < 925 && Math.max(w, h, d) < 3.2) {
      if (shape === 'pole' && w < 0.44) shape = 'peg'
      if (shape === 'box' && Math.min(w, h, d) < 0.23) shape = 'fitting'
    }
    // Keep broad walls, continuous beams and the roof silhouette. Short
    // battens and angle braces join the near-only timber batch.
    if (shape === 'board' && Math.max(w, h, d) < 3.6 &&
        Math.max(Math.min(w, h), Math.min(h, d), Math.min(d, w)) < 0.25) shape = 'joinery'
    if (shape === 'framing' && Math.max(w, h, d) < 3.2) shape = 'batten'
    // The street fittings have their own 9-unit visibility cells. Share
    // a draw across the street except where LOD switches an entire mesh.
    const street = x > 150 && x < 827 && z > 607 && z < 916 &&
      smallFittings.has(shape) && !reflected.has(shape)
    const separate = Object.hasOwn(distanceModels, shape)
    const tile = batchWidth(shape)
    // Keep an entire roof or shopfront in one batch when a cell boundary
    // bisects a house. Cull using the union of the actual instance bounds.
    const key = street && !separate ? shape + '_street' : shape + '_' + Math.floor((anchor?.x ?? x) / tile) + '_' + Math.floor((anchor?.z ?? z) / tile)
    if (!this.batches.has(key)) this.batches.set(key, { shape, matrices: [], colors: [], street })
    const batch = this.batches.get(key)!
    const o = this.object
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    if (typeof rotation === 'number') o.rotation.set(0, rotation, 0)
    else o.quaternion.copy(rotation)
    o.updateMatrix()
    batch.matrices.push(o.matrix.clone())
    batch.colors.push(typeof tint === 'number' ? color(tint) : tint)
  }
  beam(a: T.Vector3, b: T.Vector3, size: number, tint: number, round = false) {
    const mid = a.clone().lerp(b, 0.5),
      axis = b.clone().sub(a)
    this.place(
      round ? 'pole' : 'box',
      mid.x,
      mid.y,
      mid.z,
      size,
      axis.length(),
      size,
      tint,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize())
    )
  }
  // Keep the large tree silhouettes, roofs and trunks on the horizon.
  // Detail meshes use bounds expanded by the full extent of their batch.
  cull(camera: T.Camera, density: number) {
    const eye = camera.position
    // Off-screen trees can still cast a shadow or appear in the car.
    const forward = camera.getWorldDirection(this.forward)
    this.eye.copy(eye)
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    this.local.cull(eye)
    for (const mesh of this.roofs)
      mesh.geometry = mesh.boundingBox!.distanceToPoint(eye) > 120 ? flatSheet : shapes.totan
    for (const update of this.fields) update(eye)
    // FogExp2 uses view depth. Beyond this plane less than .2% of the
    // colour survives. The entire sphere must lie behind it, even on turns.
    const cutoff = forward.dot(eye) + 2.53 / density
    for (const { mesh, wood } of this.groves) {
      const { center, radius } = mesh.boundingSphere!
      mesh.visible = forward.dot(center) - radius < cutoff
      if (mesh.visible && wood) {
        mesh.geometry = mesh.boundingBox!.distanceToPoint(eye) > woodRange ? simplerWood[wood] : shapes[wood]
      }
    }
    this.trees.cull(camera)
  }
  flush(parent: T.Object3D, aerial = false) {
    parent.add(this.details)
    const root = rootBark(forestBark, this.cover.terrain)
    if (this.contacts.size) {
      const shade = new T.MeshBasicMaterial({
        transparent: true,
        blending: T.MultiplyBlending,
        premultipliedAlpha: true,
        vertexColors: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        fog: false
      })
      for (const batch of this.contacts.values()) {
        const patches = batch.mesh(this.details, shade, false)
        // A multiply-only shadow consumes position and vertex colour alone.
        patches.geometry.deleteAttribute('normal')
        patches.geometry.deleteAttribute('uv')
        patches.geometry.computeBoundingBox()
        const bounds = patches.geometry.boundingBox!
        cullByBox(patches, bounds)
        if (batch.columns === 5) this.local.add({ mesh: patches, reach: 142, bounds })
      }
      this.contacts.clear()
    }
    for (const batch of this.batches.values()) {
      const { shape, matrices, colors } = batch
      if (finishes[shape] === plants) {
        this.fields.push(sunflowerField(parent, batch))
        continue
      }
      const material = shape === 'buttress' ? root.bark : finishes[shape] ?? weathered
      const mesh = new T.InstancedMesh(shapes[shape], material, matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, colors[i])
      })
      mesh.castShadow = material !== stalks &&
        shape!=='loosePetal' && !courses.has(shape) && shape !== 'pebble' && finishes[shape] !== hardware && finishes[shape] !== firedClay && shape !== 'fallenPetal' && shape !== 'meadow' && shape !== 'cedarTip' && finishes[shape] !== crops && finishes[shape] !== beds && finishes[shape] !== wild
      if (finishes[shape] === crowns || shape === 'blossom' || shape === 'flowers')
        mesh.customDepthMaterial = canopyDepth
      if (mesh.material === cedarLeaves) mesh.customDepthMaterial = needles
      if (shape === 'buttress') mesh.customDepthMaterial = root.depth

      if (reflected.has(shape)) mesh.layers.enable(1)
      if (solidGroundCover.has(shape)) ambientCaster(mesh)
      const reach = detailRange(shape)
      const tree = this.trees.add(shape, mesh, reach)
      if (shape === 'totan') {
        this.roofs.push(mesh)
        reflectionGeometry.set(mesh, flatSheet)
      }
      // Instancing scales each local sphere by the longest axis. A tall
      // thin cedar can inflate it by twice its height. Transform boxes
      // once, then use a tight sphere around the entire stand.
      mesh.computeBoundingBox()
      const padding = shape === 'loosePetal' || shape === 'buttress' ? 4 : .24
      const bounds = mesh.boundingBox!.expandByScalar(padding)
      mesh.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
      cullByBox(mesh, bounds)
      mesh.receiveShadow = true
      if (reach) {
        if (!tree) mesh.material = transition(material, reach)
        const levels = distanceModels[shape]
        const select = batch.street && mesh.count > 1 ? frontageBatches(mesh,reach) : undefined
        const detail = levels || select ? (model:T.Mesh, range:number)=>{
          if(levels) model.geometry=range<23 ? levels.full : levels.distant
          if(select) {
            select(this.eye,this.view)
            model.visible=mesh.count>0
          }
        } : undefined
        this.local.add({ mesh, reach, bounds, detail })
        continue
      }
      const wood = shape === 'trunk' || shape === 'forkArm' ? shape : undefined
      // Low boughs and hanging blossoms define the outline just as much
      // as the upper crowns. Keep their lightweight meshes through the fog.
      if (wood || mesh.material === bark || mesh.material === stalks || tree) {
        this.groves.push({ mesh, wood })
      }
      parent.add(mesh)
    }
    const finishCrowns = this.trees.attach(parent, { sprigs, branchArt, sugi, pearLeaf, bark: forestBark.map! }, windTime, aerial)
    this.local.attach(parent)
    this.batches.clear()
    return finishCrowns
  }
}
