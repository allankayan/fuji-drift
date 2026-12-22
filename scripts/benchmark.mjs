// Use the existing Vite game, local Chrome and Playwright.
// node scripts/benchmark.mjs [replay|drive|preview|reduced] [image directory]
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [mode = 'replay', output] = process.argv.slice(2)
assert.ok(['replay', 'drive', 'preview', 'reduced'].includes(mode), 'Choose replay, drive, preview or reduced')
const replayMode = mode === 'replay'
const positions = replayMode ? [0, 24, 40, 52, 89, 116] : [30, 650, 1000, 1300, 2520, 2770]
const width = mode === 'preview' ? 1280 : 1920
const scale = mode === 'reduced' ? 0.7 : 1
if (output) await mkdir(output, { recursive: true })

// This function runs inside the game module in the benchmark tab only.
// One readback per ten frames includes GPU work without serialising every draw.
function measurements() {
  const gl = renderer.getContext()
  const pixel = new Uint8Array(4)
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  let tick = 0
  last = 1000
  const frame = () => renderFrame(1000 + (++tick) * (1000 / 30))
  return (position, scenario, capture) => {
    if (scenario === 'replay') watchLap(replays[0], position)
    else if (scenario === 'drive') {
      s = position
      startDriving()
      keys.add('KeyW')
    } else {
      document.body.classList.add('clean')
      preview(position, true)
    }
    for (let i = 0; i < 20; i++) frame()
    sync()
    const times = []
    for (let i = 0; i < 6; i++) {
      const start = performance.now()
      for (let j = 0; j < 10; j++) frame()
      sync()
      times.push((performance.now() - start) / 10)
    }
    const moving = scenario === 'drive' ? car.forward > 0 : playing
    if (!moving || gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('Rendering failed')
    return { times, pixels: [canvas.width, canvas.height], png: capture ? canvas.toDataURL() : undefined }
  }
}

const mean = values => values.reduce((a, b) => a + b) / values.length
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const height = width * 9 / 16
  const page = await browser.newPage({ viewport: { width, height } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.route(/\/src\/main\.ts(\?|$)/, async route => {
    const response = await route.fetch()
    const source = await response.text()
    // Pin resolution so a slower run cannot hide its cost by scaling down.
    assert.match(source, /const quality = renderScale\(\)/)
    assert.match(source, /renderer\.setAnimationLoop\(renderFrame\)/)
    const body = source
      .replace('const quality = renderScale()', 'const quality = () => ' + scale)
      .replace('renderer.setAnimationLoop(renderFrame)', 'window.measure = (' + measurements + ')()')
    await route.fulfill({ response, body })
  })
  await page.goto('http://127.0.0.1:5173/#shrine')
  await page.waitForFunction(() => window.measure, null, { timeout: 90000 })
  const samples = []
  for (const position of positions) {
    const args = [position, mode, !!output]
    const { times, pixels, png } = await page.evaluate(a => window.measure(...a), args)
    assert.deepEqual(pixels, [width * scale, height * scale])
    samples.push(...times)
    console.log(replayMode ? position + ' s' : 'Station ' + position, mean(times).toFixed(2), 'ms/frame')
    if (png) await writeFile(join(output, position + '.png'), Buffer.from(png.split(',')[1], 'base64'))
  }
  assert.deepEqual(errors, [])
  console.log(mode, 'mean over', samples.length * 10, 'frames', mean(samples).toFixed(2), 'ms/frame')
} finally {
  await browser.close()
}
