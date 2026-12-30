import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

// Run after npm run build. Keep the animation clock alive while holding a single video frame.
const host = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await page.goto(host.resolvedUrls.local[0])
  await page.waitForSelector('.scene canvas')
  await page.waitForSelector('.intro', { state: 'detached' })
  await page.evaluate(() => {
    const video = document.querySelector('video')
    video.pause()
    video.currentTime = 1.4
  })
  await page.mouse.move(480, 270)
  const layout = () =>
    page
      .locator('header,h1,footer')
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()))

  // Match the runner's edges, ignoring the UI and allowing sparse particles to keep moving.
  const capture = async () => {
    await page.waitForTimeout(800)
    const image = await page.screenshot({ clip: { x: 510, y: 93, width: 240, height: 340 } })
    return page.evaluate(async (png) => {
      const ctx = new OffscreenCanvas(240, 340).getContext('2d')
      const blob = new Blob([Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0))])
      ctx.drawImage(await createImageBitmap(blob), 0, 0)
      return Array.from(ctx.getImageData(0, 0, 240, 340).data.filter((_, i) => i % 4 === 1))
    }, image.toString('base64'))
  }
  const origin = await capture()
  const ui = await layout()
  function displacement(frame, stride, reference = origin) {
    let best = Infinity
    let offset = 0
    const range = stride === 1 ? 48 : 35
    for (let d = -range; d <= range; d++) {
      let error = 0
      for (let y = 35; y < 305; y += 2) {
        for (let x = range; x < 240 - range; x += 2) {
          const i = 240 * y + x
          error += Math.abs(reference[i] - frame[i + stride * d])
        }
      }
      if (error < best) {
        best = error
        offset = d
      }
    }
    return offset
  }
  await page.mouse.move(930, 270)
  const dx = displacement(await capture(), 1)
  assert.deepEqual(await layout(), ui)
  await page.mouse.move(480, 35)
  const dy = displacement(await capture(), 240)
  assert.ok(dx <= -26 && dx >= -43, 'Horizontal drift: ' + dx)
  assert.ok(dy >= 18 && dy <= 30, 'Vertical drift: ' + dy)
  await page.mouse.move(-20, -20)
  const centered = await capture()
  assert.equal(displacement(centered, 1), 0)
  assert.equal(displacement(centered, 240), 0)
  await page
    .locator('canvas')
    .dispatchEvent('pointermove', { pointerType: 'touch', clientX: 50, clientY: 40 })
  const touched = await capture()
  assert.equal(displacement(touched, 1), 0)
  assert.equal(displacement(touched, 240), 0)
  for (const [width, height] of [
    [1440, 600],
    [390, 844],
    [960, 540],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(1400)
    assert.equal(await page.locator('.scene canvas').count(), 1, 'Camera lost after resize')
    for (const x of [1, width - 1])
      for (const y of [1, height - 1]) {
        await page.mouse.move(x, y)
        await page.waitForTimeout(480)
        const opaque = await page.evaluate(async () => {
          const canvas = document.querySelector('.scene canvas')
          const ctx = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
          await new Promise(requestAnimationFrame)
          for (const cx of [0, canvas.width - 1])
            for (const cy of [0, canvas.height - 1]) {
              ctx.clearRect(0, 0, 1, 1)
              ctx.drawImage(canvas, cx, cy, 1, 1, 0, 0, 1, 1)
              if (ctx.getImageData(0, 0, 1, 1).data[3] !== 255) return false
            }
          return true
        })
        assert.ok(opaque, 'Exposed edge at ' + [x, y, width, height])
      }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('.scene img')
  const still = await capture()
  await page.mouse.move(930, 270)
  const moved = await capture()
  assert.equal(displacement(moved, 1, still), 0)
  assert.equal(displacement(moved, 240, still), 0)
  console.log({ dx, dy, centered: true, fixedUI: true, ignoresTouch: true, reducedMotion: true })
} finally {
  await browser.close()
  await host.close()
}
