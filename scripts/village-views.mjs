// Fixed exterior views for reviewing a village pass. Run against the
// existing Vite tab's origin with local Chrome, Playwright and ImageMagick 7.
// node scripts/village-views.mjs <capture-directory> | --benchmark
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright')
const output = process.argv[2]
assert(output, 'Specify a capture directory or --benchmark')
const timing = output === '--benchmark'

// Metres from the line, built-in scenic names, or an inspection point
// [x, y, z, azimuth, tilt] in map units and degrees. The inspection
// points only move the existing scenic camera in this browser session.
const shots = {
  start: null,
  bend: 40,
  approach: -108,
  'farm-stand': 'farm-stand',
  grocery: 'grocery',
  shop: 'shop',
  bicycle: [785.05, 8.08, 770.17, 300, -7],
  zinc: [785.01, 8.35, 766.09, 310, -22],
  'lake-lane': 'lake-lane',
  rooftops: 'rooftops',
  'inn-path': 'inn-path',
  gate: [417.51, 8.6, 755, 198, 3],
  tiles: [420, 14.6, 763, 203, -22],
  shelter: [555, 8.5, 761, 37, 2],
  counter: [783, 9.12, 775, 304, 0],
  bottles: [424.01, 7.59, 772.63, -81, -5],
  condenser: [381.9, 7.32, 770.98, -72, -5],
  casting: [468.2, 7.63, 759.74, 230, -49],
  channel: [443, 7.51, 755, 199, -11]
}

// Injected in this tab only, after Vite has transformed the entry point.
// Leave the renderer, lens, light bake and normal culling path intact.
function setup() {
  window.frameCount = 0
  window.selectShot = (point) => {
    if (typeof point === 'number') {
      preview(point / meters)
      heading = pitch = 0
    } else if (Array.isArray(point)) {
      viewpoint(0)
      camera.position.set(point[0], point[1], point[2])
      heading = (point[3] * Math.PI) / 180
      pitch = (point[4] * Math.PI) / 180
    } else if (point === 'grocery') viewpoint(0)
    else if (point) {
      history.replaceState(null, '', '#' + point)
      launch()
    }
    document.body.classList.add('clean')
  }
  window.advance = (distance) => {
    s = wrap(distance / meters)
  }
  window.renderCounts = []
  const draw = renderer.render.bind(renderer)
  renderer.render = (objects, eye) => {
    draw(objects, eye)
    if (objects === scene && eye === camera)
      window.renderCounts.push([renderer.info.render.calls, renderer.info.render.triangles])
  }
}

// Sweep the five sections in order. Discard the first 30 frames after each
// cut and include every render pass in the time between animation callbacks.
async function benchmark() {
  const results = []
  for (let pass = 0; pass < 4; pass++) {
    for (const start of [-125, -53, 7, 93, 155]) {
      await new Promise((done) => {
        let n = 0,
          last = 0
        const elapsed = []
        window.step = () => {
          if (!n) window.selectShot(start)
          window.advance(start + n * 0.42)
          const now = performance.now()
          if (n === 30) window.renderCounts.length = 0
          if (n > 30) elapsed.push(now - last)
          if (n === 132) {
            const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length
            const counts = (i) => Math.round(mean(window.renderCounts.map((row) => row[i])))
            results.push({
              pass,
              start,
              ms: mean(elapsed).toFixed(2),
              p95: elapsed.sort((a, b) => a - b)[96].toFixed(2),
              calls: counts(0),
              triangles: counts(1)
            })
            window.step = undefined
            done()
          }
          last = now
          n++
        }
      })
    }
  }
  return results
}

const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling']
if (timing) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync')
const browser = await chromium.launch({ channel: 'chrome', args })
try {
  const viewport = timing ? { width: 1280, height: 720 } : { width: 1920, height: 1080 }
  const page = await browser.newPage({ viewport })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route(/\/src\/main\.ts(\?|$)/, async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    const loop = 'renderer.setAnimationLoop((now) => {'
    const body = source
      .replace(/const next = quality\(.*?\);/, 'const next = 1;')
      .replace(loop, ';(' + setup + ')()\n' + loop + '\nwindow.frameCount++\nwindow.step?.()\n')
    assert(
      body.includes('window.frameCount++') && body.includes('const next = 1;'),
      'Development entry point changed'
    )
    await route.fulfill({ response, body })
  })
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.frameCount > 20, null, { timeout: 90000 })
  if (timing) console.table(await page.evaluate(benchmark))
  else {
    mkdirSync(output, { recursive: true })
    for (const [name, point] of Object.entries(shots)) {
      await page.evaluate(async (p) => {
        window.selectShot(p)
        const start = window.frameCount
        while (window.frameCount < start + 24) await new Promise(requestAnimationFrame)
      }, point)
      const png = await page.screenshot()
      const path = join(output, name + '.webp')
      execFileSync('magick', ['png:-', '-quality', '93', '-define', 'webp:use-sharp-yuv=true', path], {
        input: png
      })
      console.log(path)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
