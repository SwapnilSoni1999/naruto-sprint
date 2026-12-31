import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

// Build in isolation. Never use the developer's container ID or contact Google.
const site = 'https://naruto.10xdev.me/'
const id = 'GTM-' + '0'.repeat(8)
const isTag = (request) => request.url() === 'https://www.googletagmanager.com/gtm.js?id=' + id
process.env.VITE_GTM_CONTAINER_ID = id
await mkdir('.work', { recursive: true })
const outDir = await mkdtemp(resolve('.work/analytics-'))
const config = { envDir: false, logLevel: 'error', build: { outDir } }
let host, browser
try {
  await build(config)
  host = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' })
  page.setDefaultTimeout(6000)
  let requests = 0
  let unexpected = 0
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.startsWith(site)) {
      const local = url.replace(site, host.resolvedUrls.local[0])
      return route.fulfill({ response: await page.request.get(local, { maxRedirects: 0 }) })
    }
    if (isTag(route.request())) {
      requests++
      return route.fulfill({ contentType: 'application/javascript', body: '' })
    }
    unexpected++
    return route.abort()
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const settings = async () => {
    await button('Chapters').click()
    await button('Analytics settings').click()
  }
  // Return counts and booleans only, so failed assertions cannot print tag IDs.
  const checkLayer = async (starts, chapters = 0) => {
    const stats = await page.evaluate(() => {
      const layer = window.dataLayer ?? []
      const events = (name) => layer.filter((item) => item[0] === 'event' && item[1] === name)
      const selected = events('select_content')
      return {
        starts: layer.filter((item) => item[0] === 'js' && item[1] instanceof Date).length,
        directConfig: layer.some((item) => item[0] === 'config'),
        selected: selected.length,
        validChapter: selected.every(
          (item) => item[2]?.content_type === 'chapter' && item[2].item_id === 'The Bond',
        ),
        opened: events('chapter_open').length,
      }
    })
    assert.deepEqual(stats, {
      starts,
      directConfig: false,
      selected: chapters,
      validChapter: true,
      opened: chapters,
    })
    assert.equal(unexpected, 0)
  }
  const ready = () => page.locator('.intro').waitFor({ state: 'detached' })
  const decline = button('Decline')
  await page.goto(site)
  await ready()
  await checkLayer(0)
  await decline.click()
  await page.reload()
  await ready()
  assert.ok(await decline.isHidden())
  assert.equal(requests, 0)
  await checkLayer(0)

  await settings()
  await Promise.all([page.waitForRequest(isTag), button('Allow').click()])
  await page.locator('.seal').nth(2).click()
  await page.waitForSelector('main[data-chapter="2"]')
  await button('Explore chapter').click()
  await page.waitForSelector('.story-list')
  await checkLayer(1, 1)
  assert.equal(requests, 1)

  await Promise.all([page.waitForRequest(isTag), page.reload()])
  await ready()
  assert.ok(await decline.isHidden())
  await checkLayer(1)
  await settings()
  await Promise.all([page.waitForEvent('load'), decline.click()])
  await ready()
  assert.ok(await decline.isHidden())
  assert.equal(requests, 2)
  await checkLayer(0)
  console.log('Analytics consent, chapter events, reload and withdrawal passed')
} finally {
  await browser?.close()
  await host?.close()
  assert.equal(dirname(outDir), resolve('.work'))
  await rm(outDir, { recursive: true, force: true })
}
