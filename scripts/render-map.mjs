// Run against the existing Vite server with local Chrome and ImageMagick 7.
import { chromium } from 'playwright'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const folder = await mkdtemp(join(tmpdir(), 'north-shore-'))
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', error => errors.push(error.message))
  // A file change on the dev server must not reload the scene halfway through.
  await page.route('**/src/start.ts*', route => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.route('**/@vite/client', route => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('http://127.0.0.1:5173/')
  assert.match(await page.title(), /Fuji Dirt Rally/)
  const columns = 4, rows = 3
  await page.evaluate(async ({ columns, rows }) => {
    const { buildWorld, worldRenderer } = await import('/src/world.ts')
    const { mapCamera, mapWidth, mapHeight } = await import('/src/mapProjection.ts')
    const { coverage } = await import('/src/visibility.ts')
    const renderer = worldRenderer(document.querySelector('canvas'), true)
    const camera = mapCamera()
    const { scene, sun, skyLight, sky, vehicle, floatBoats, reflectMountains } =
      await buildWorld(renderer, () => {}, true)
    vehicle.car.visible = false
    sun.intensity = 6.9
    skyLight.intensity = 2.45
    sky.position.copy(camera.position)
    floatBoats(0, camera.position)
    reflectMountains(renderer, camera.position)
    coverage.value.x = 1

    // Keep the static meadow, river stones, roofs, rice and village detail
    // present after the bake. Skip only the moving grass rings at the eye.
    const materials = new Set()
    scene.traverse(mesh => {
      if (!mesh.isMesh) return
      if (mesh.geometry.attributes.cellOffset) mesh.visible = false
      for (const material of [mesh.material].flat()) materials.add(material)
    })
    for (const material of materials) {
      const prepare = material.onBeforeCompile.bind(material)
      const key = material.customProgramCacheKey()
      material.customProgramCacheKey = () => key + '-aerial'
      material.onBeforeCompile = (shader, renderer) => {
        prepare(shader, renderer)
        if (shader.uniforms.reach) shader.uniforms.reach.value = 10000
      }
      material.needsUpdate = true
    }

    // One projection, tiled at twice the reference size. Each multisampled
    // tile fits in a modest drawing buffer and uses the same fixed light.
    const width = mapWidth * 2, height = mapHeight * 2
    const w = width / columns, h = height / rows
    renderer.setSize(w, h)
    window.tile = (x, y) => {
      camera.setViewOffset(width, height, x * w, y * h, w, h)
      renderer.render(scene, camera)
      const result = renderer.domElement.toDataURL()
      if (renderer.getContext().isContextLost()) throw Error('Map render lost its WebGL context')
      return result
    }
  }, { columns, rows })
  const tiles = []
  for (let y = 0; y < rows; y++) {
    tiles.push('(')
    for (let x = 0; x < columns; x++) {
      const image = await page.evaluate(([x, y]) => window.tile(x, y), [x, y])
      assert.deepEqual(errors, [])
      assert.match(image, /^data:image\/png;base64,/)
      const path = join(folder, x + '-' + y + '.png')
      await writeFile(path, Buffer.from(image.split(',')[1], 'base64'))
      tiles.push(path)
      console.log('Captured tile', x + y * columns + 1, 'of', columns * rows)
    }
    tiles.push('+append', ')')
  }
  await page.close()
  // Resolve alpha-to-coverage before filtering, then sharpen at each
  // destination size. Keep the much larger file off the normal load path.
  const output = name => fileURLToPath(new URL('../assets/' + name + '.webp', import.meta.url))
  execFileSync('magick', [...tiles, '-append', '-background', 'black', '-alpha', 'remove', '-alpha', 'off',
    '-sigmoidal-contrast', '2.7,35%',
    '-unsharp', '0x6+.22+.015', '-define', 'webp:use-sharp-yuv=true',
    '(', '+clone', '-resize', '7680x', '-unsharp', '0x.85+.28+.02', '-quality', '87',
    '-write', output('north-shore-detail'), '+delete', ')',
    '-resize', '3456x', '-unsharp', '0x.95+.54+.015', '-quality', '89', output('north-shore')])
} finally {
  await browser.close()
  await rm(folder, { recursive: true, force: true })
}
