// Run against the existing Vite game with Chrome and Playwright installed.
// Keep the instrumentation out of the game and its frame loop.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const budget = 1_100_000_000

// Appended to the development entry point in this tab only.
function inspect() {
  const buffers = new Set(), data = new Set()
  let road, fine, lookup, ambient
  function buffer(attribute) {
    if (attribute) buffers.add(attribute.array.buffer)
  }
  scene.traverse(node => {
    if (!node.geometry) return
    buffer(node.instanceMatrix)
    buffer(node.instanceColor)
    buffer(node.geometry.index)
    // The full-detail and distant index buffers share attributes. Count
    // both index allocations even when one level is out of sight.
    const levels = window.indexLevels.get(node)
    if (levels) {
      buffer(levels.near.index)
      buffer(levels.far.index)
    }
    for (const attr of Object.values(node.geometry.attributes)) buffer(attr)
    for (const material of [node.material].flat()) {
      const uniforms = renderer.properties.get(material).uniforms
      if (!uniforms) continue
      ambient ??= uniforms.groundAO?.value
      road ??= uniforms.roadShade?.value
      fine ??= uniforms.fineDepth?.value
      lookup ??= uniforms.shadowTiles?.value
      for (const { value } of Object.values(uniforms)) {
        if (value?.isDataTexture && value.image.data) data.add(value.image.data)
      }
    }
  })
  for (const grid of [props.cover.terrain, props.cover.hills]) data.add(grid.data)
  const sum = arrays => [...arrays].reduce((n, a) => n + a.byteLength, 0)
  const pixels = texture => texture.image.width * texture.image.height
  const wide = sun.shadow.map.depthTexture
  if (!ambient || !road || !wide || (fine && !lookup)) throw Error('Missing baked lighting uniforms')
  // An R8 mip chain. The layer count stays constant at every level.
  let { width, height, depth } = road.image
  let roadBytes = 0
  for (;;) {
    roadBytes += width * height * depth
    if (width === 1 && height === 1) break
    width = Math.max(1, width >> 1)
    height = Math.max(1, height >> 1)
  }
  return {
    geometry: sum(buffers),
    reflectionInstances: window.faceBytes,
    landscapeDepth: 2 * (pixels(wide) + (fine ? pixels(fine) : 0)),
    roadShade: roadBytes,
    groundAO: pixels(ambient), // R8 base level, mips counted below
    dataTextures: sum(data),
    surfaceArrays: window.surfaceBytes,
    mipmaps: window.mipBytes
  }
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(() => {
    // Count generated mips even on artwork that never enters the test
    // camera. Count the R8 masks at one byte per texel and colour at four.
    window.mipBytes = window.surfaceBytes = 0
    const gl = WebGL2RenderingContext.prototype
    for (const name of ['texStorage2D', 'texStorage3D']) {
      const storage = gl[name]
      gl[name] = function (target, levels, format, w, h, depth = 1) {
        if (target === this.TEXTURE_2D_ARRAY && format === this.RGBA8)
          window.surfaceBytes += 4 * w * h * depth
        if (target === this.TEXTURE_2D || format === this.RGBA8) {
          for (let i = 1; i < levels; i++)
            window.mipBytes += (format === this.R8 ? 1 : 4) * Math.max(1, w >> i) * Math.max(1, h >> i) * depth
        }
        return storage.apply(this, arguments)
      }
    }
  })
  // Stress the largest reachable set, including cells the replay never
  // visits. Fill every buffer on all six faces. The heap covers CPU
  // arrays, so add only the GPU copy of each matrix and colour.
  await page.route(/\/src\/visibility\.ts(\?|$)/, async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace(/const batches = [^;]*new Map\(\);/, `
      $&
      window.indexLevels = indexLevels
      if (far) window.fillFaces = () => {
        const all = { intersectsBox: () => true }
        window.faceBytes = 0
        let largest = [], count = 0
        for (const list of regions.values()) {
          let n = 0
          for (const root of list) if (batches.has(root)) n += root.count
          if (n > count) { count = n; largest = list }
        }
        activate(largest)
        window.atPeak = () => active === largest
        for (const root of largest) {
          const batch = batches.get(root)
          if (!batch) continue
          for (let i = 0; i < 6; i++) {
            const mesh = batch(i, all)
            window.faceBytes += mesh.instanceMatrix.array.byteLength + mesh.instanceColor.array.byteLength
          }
        }
        if (!window.faceBytes) throw Error('Missing reflection batches')
      }
    `)
    await route.fulfill({ response, body })
  })
  await page.route(/\/src\/main\.ts(\?|$)/, async route => {
    const response = await route.fetch()
    const body = await response.text() + `
      window.inspectScene = ${inspect}
      window.playAll = () => {
        for (const profile of replays) watchLap(profile)
        for (const profile of replays) {
          const first = recordings.get(profile)
          watchLap(profile)
          if (first !== replay) throw Error('Replay was recomputed')
        }
      }
    `
    await route.fulfill({ response, body })
  })
  await page.goto('http://127.0.0.1:5173/#shrine')
  await page.waitForFunction(() => window.inspectScene && !document.querySelector('#loading'), null, { timeout: 90000 })
  const session = await page.context().newCDPSession(page)
  async function retained() {
    await session.send('HeapProfiler.collectGarbage')
    const heap = await session.send('Runtime.getHeapUsage')
    return heap.usedSize + heap.backingStorageSize + heap.embedderHeapUsedSize
  }
  await page.evaluate(() => window.fillFaces())
  const before = await retained()
  await page.evaluate(() => window.playAll())
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.evaluate(() => window.fillFaces())
  const after = await retained()
  assert.ok(await page.evaluate(() => window.atPeak()), 'Probe moved during peak memory measurement')
  const sizes = await page.evaluate(() => window.inspectScene())
  assert.deepEqual(errors, [])
  // Include all live JS, even unrelated game state. Leave extra room for
  // alternate detail buffers, alignment, and small generated resources.
  const usage = { ...sizes, jsAndBuffers: after, reserve: 64_000_000 }
  const total = Object.values(usage).reduce((a, b) => a + b)
  console.table(usage)
  console.log('Replay growth in bytes', after - before)
  console.log('Estimated retained precomputation including reserve', total, 'of', budget, 'bytes')
  assert.ok(total <= budget, 'Precomputation exceeds the 1.1 GB budget')
} finally {
  await browser.close()
}
