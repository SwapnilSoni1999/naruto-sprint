import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

await mkdir('.work', { recursive: true })
const host = await preview({ preview: { host: '127.0.0.1', port: 4189 } })
const address = host.resolvedUrls.local[0]
const testAll = process.argv.includes('--all')
const testAuto = process.argv.includes('--auto')

// Link previews and the native film player must work before React runs.
async function verifyStaticPage(browser) {
  const page = await browser.newPage({ javaScriptEnabled: false })
  page.setDefaultTimeout(5000)
  await page.goto(address)
  const site = 'https://naruto.10xdev.me/'
  const meta = (key) =>
    page.locator(`head meta:is([name="${key}"], [property="${key}"])`).getAttribute('content')
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), site)
  assert.equal(await meta('og:url'), site)
  assert.equal(await meta('twitter:card'), 'summary_large_image')
  const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
  assert.equal(schema.url, site)
  const image = await meta('og:image')
  assert.ok(image.startsWith(site))
  assert.equal(await meta('twitter:image'), image)
  assert.equal(schema.mainEntity.thumbnailUrl, image)
  const poster = await page.request.get(image.replace(site, address))
  assert.ok(poster.ok())
  assert.equal(poster.headers()['content-type'], await meta('og:image:type'))
  const robots = await page.request.get(address + 'robots.txt')
  const sitemap = await page.request.get(address + 'sitemap.xml')
  assert.ok((await robots.text()).includes(site + 'sitemap.xml'))
  assert.ok((await sitemap.text()).includes(`<loc>${site}</loc>`))
  assert.ok(await page.locator('.intro').isHidden())
  assert.ok(await page.locator('video[controls]').isVisible())
  await page.close()
  console.log('Static metadata, preview image, sitemap and native player passed')
}

async function verify(name) {
  const driver = { chrome: chromium, firefox, webkit }[name]
  const browser = await driver.launch(name === 'chrome' ? { channel: 'chrome' } : {})
  try {
    if (name === 'chrome') await verifyStaticPage(browser)
    const errors = []
    const page = await browser.newPage({ viewport: { width: 1280, height: 768 } })
    page.setDefaultTimeout(6000)
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await page.goto(address)
    const wait = (ms) => page.waitForTimeout(ms)
    const checkRepositoryLink = async () => {
      const link = page.getByRole('link', { name: /GitHub/ })
      assert.ok(await link.isVisible())
      assert.equal(await link.getAttribute('href'), 'https://github.com/SwapnilSoni1999/naruto-sprint')
      assert.equal(await link.getAttribute('target'), '_blank')
      assert.match(await link.getAttribute('rel'), /\bnoopener\b/)
    }
    const seal = (i) => page.locator('.seal').nth(i)
    const chapter = (i) => page.waitForSelector('main[data-chapter="' + i + '"]')
    const active = () =>
      page.evaluate(
        () => Array.from(document.querySelectorAll('video')).find((v) => !v.paused)?.currentTime,
      )
    const screenshot = (label) =>
      page.screenshot({ path: '.work/' + name + '-' + label + '.jpg', quality: 88 })
    await page.waitForSelector('.intro', { state: 'detached' })
    await checkRepositoryLink()
    await wait(900)
    await screenshot('open')
    const playing = await active()
    console.log(name, 'media time', playing, 'WebGL', !!(await page.locator('canvas').count()))
    if (playing === undefined) {
      assert.notEqual(name, 'chrome')
      await seal(1).click()
      await chapter(1)
      console.log(name, 'static fallback only', errors)
      return
    }
    if (testAuto && name === 'chrome') {
      const results = await page.evaluate(async () => {
        const video = document.querySelector('video')
        const start = performance.now()
        const initial = video.getVideoPlaybackQuality()
        const ids = []
        let callbacks = 0,
          raf = 0
        const count = () => {
          callbacks++
          raf = requestAnimationFrame(count)
        }
        count()
        do {
          const id = document.querySelector('main').dataset.chapter
          if (ids.at(-1) !== id) ids.push(id)
          if (video.playbackRate !== 1) throw Error('Unexpected automatic speed change')
          await new Promise((r) => setTimeout(r, 100))
        } while (ids.length < 5 && performance.now() - start < 40000)
        cancelAnimationFrame(raf)
        const quality = video.getVideoPlaybackQuality()
        return {
          ids,
          renderRate: (callbacks * 1000) / (performance.now() - start),
          dropped: quality.droppedVideoFrames - initial.droppedVideoFrames,
          total: quality.totalVideoFrames - initial.totalVideoFrames,
        }
      })
      console.log('Auto', results)
      assert.deepEqual(results.ids, ['0', '1', '2', '3', '0'])
    }
    await page.locator('.headline .cta').click()
    await wait(400)
    await screenshot('story')
    assert.equal(await active(), undefined)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('video')).some((v) => !v.paused),
    )
    for (const dest of name === 'chrome' ? [1, 2, 3, 0, 2, 1, 3, 2, 0, 3, 1, 0] : [2, 0]) {
      await seal(dest).click()
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll('video')).some((v) => v.playbackRate >= 2.45),
      )
      await chapter(dest)
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll('video')).some((v) => !v.paused && v.playbackRate < 0.95),
      )
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll('video')).some((v) => !v.paused && v.playbackRate === 1),
      )
      assert.equal(await seal(dest).getAttribute('aria-current'), 'step')
    }
    console.log(name, 'directed changes passed')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await chapter(3)
    await wait(1220)
    await page.locator('.run').click()
    await wait(200)
    assert.equal(await active(), undefined)
    await seal(2).click()
    await chapter(2)
    assert.equal(await active(), undefined)
    await page.locator('.run').click()
    await wait(350)
    const beforePortrait = await active()
    assert.ok(beforePortrait >= 16)
    await page.setViewportSize({ width: 390, height: 844 })
    await wait(1450)
    await screenshot('tall')
    assert.ok((await active()) >= beforePortrait)
    await page.locator('.menu').click()
    await checkRepositoryLink()
    await page.getByText('Chapters', { exact: true }).last().click()
    await page.locator('.chapter-list button').first().click()
    await chapter(0)
    if (name === 'chrome') {
      const cdp = await page.context().newCDPSession(page)
      for (const [type, x] of [
        ['touchStart', 300],
        ['touchMove', 200],
        ['touchMove', 130],
        ['touchEnd', null],
      ]) {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 390 }] : [] })
      }
      await chapter(1)
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForSelector('.scene img')
    await seal(1).click()
    await chapter(1)
    assert.equal(await active(), undefined)
    await page.locator('.headline .cta').click()
    assert.equal(await page.locator('article').count(), 3)
    assert.deepEqual(errors, [])
    console.log(name, 'rapid input, pause, orientation, menu and reduced motion passed')
    if (name === 'chrome') {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : get.call(this, type, ...args)
        }
        const play = HTMLMediaElement.prototype.play
        let first = true
        HTMLMediaElement.prototype.play = function () {
          if (!first) return play.call(this)
          first = false
          return Promise.reject(new DOMException('test restricted autoplay', 'NotAllowedError'))
        }
      })
      await page.reload()
      // Sample the portrait entrance. A final screenshot misses a late sideways slide.
      const position = await page.locator('.headline .cta').evaluate(async (button) => {
        const start = performance.now()
        const ring = document.querySelector('.seal[aria-current] svg')
        let drift = 0
        let clearance = Infinity
        do {
          await new Promise(requestAnimationFrame)
          const rect = button.getBoundingClientRect()
          drift = Math.max(drift, Math.abs(rect.left + rect.width / 2 - innerWidth / 2))
          clearance = Math.min(clearance, ring.getBoundingClientRect().top - rect.bottom)
        } while (performance.now() - start < 900)
        return { drift, clearance }
      })
      assert.ok(position.drift < 1, 'Explore chapter moved off center during its entrance')
      assert.ok(position.clearance > 10, 'Explore chapter crowded the chapter controls')
      await page.getByLabel('Resume auto run').click()
      await wait(850)
      assert.ok((await active()) > 0)
      assert.equal(await page.locator('canvas').count(), 0)
      await seal(3).click()
      await chapter(3)
      await page.route('**/*.mp4', (route) => route.abort())
      await page.reload()
      await page.waitForSelector('.run', { state: 'detached' })
      await seal(2).click()
      await chapter(2)
      assert.equal(await page.locator('.scene img').getAttribute('src'), './media/tall2.jpg')
      console.log('Swipe, restricted autoplay, native video and missing media passed')
    }
  } finally {
    await browser.close()
  }
}
try {
  for (const name of testAll ? ['firefox', 'webkit', 'chrome'] : ['chrome']) {
    try {
      await verify(name)
    } catch (err) {
      console.error(name, err)
      process.exitCode = 1
    }
  }
} finally {
  await host.close()
}
