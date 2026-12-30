import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

// Run after npm run build. Hold back either the film or the renderer during startup.
const host = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const loader = page.getByRole('progressbar', { name: /Loading Naruto/ })
  const control = page.locator('.seal').first()
  const inert = () => control.evaluate((el) => !!el.closest('[inert]'))
  for (const visit of ['initial', 'reload', 'renderer']) {
    if (visit === 'renderer' && !(await page.locator('.canvas').count())) continue
    const pattern = visit === 'renderer' ? '**/Cinema-*.js' : '**/*.mp4'
    let release
    const gate = new Promise((resolve) => (release = resolve))
    const hold = async (route) => {
      await gate
      await route.continue()
    }
    await page.route(pattern, hold)
    try {
      const request = page.waitForRequest(pattern)
      const options = { waitUntil: 'domcontentloaded' }
      if (visit === 'initial') await page.goto(host.resolvedUrls.local[0], options)
      else await page.reload(options)
      await request
      await loader.waitFor({ state: 'visible' })
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Space')
      // A fixed intro timer must not dismiss the loader before media arrives.
      await page.waitForTimeout(visit === 'renderer' ? 500 : 1500)
      assert.ok(await loader.isVisible(), visit + ' loader dismissed early')
      assert.ok(await inert(), visit + ' chapter controls active under loader')
      const value = parseInt(await loader.locator('.loading-value').textContent())
      assert.ok(value > 0 && value < 100, visit + ' should show progress')
      assert.equal(await loader.getAttribute('aria-valuenow'), String(value))
      assert.equal(await page.locator('.seal.pending').count(), 0)
      if (visit === 'renderer') {
        assert.ok(
          await page
            .locator('video')
            .first()
            .evaluate((v) => v.paused && v.readyState >= 2),
        )
      }
    } finally {
      release()
    }
    await page.locator('.intro').waitFor({ state: 'detached' })
    await page.unroute(pattern, hold)
    assert.equal(await inert(), false)
    const start = await page
      .locator('video')
      .first()
      .evaluate((video) => video.currentTime)
    await page.waitForFunction((t) => {
      const video = document.querySelector('video')
      return !video.paused && video.readyState >= 2 && video.currentTime > t + 0.15
    }, start)
    console.log(visit, 'loading and playback passed')
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.waitForSelector('.scene img')
  await page.locator('.intro').waitFor({ state: 'detached' })
  await page.locator('.seal').nth(2).click()
  await page.waitForSelector('main[data-chapter="2"]')
  assert.equal(await page.locator('video').evaluateAll((videos) => videos.every((v) => v.paused)), true)
  assert.deepEqual(errors, [])
  console.log('Reduced motion and static navigation passed')
} finally {
  await browser.close()
  await host.close()
}
