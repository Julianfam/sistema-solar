import puppeteer from 'puppeteer-core'
const url = (process.argv[2] || 'http://127.0.0.1:4731/').replace(/\/?$/, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
async function open(vp = { width: 1440, height: 900 }) {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage()
  await p.setViewport(vp)
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(url + '?pro=off&lang=en&event=europa-clipper', { waitUntil: 'networkidle2' })
  await sleep(3500)
  await p.evaluate(() => document.querySelector('.ev-play:not(.on)')?.click())
  return { ctx, p, errs }
}
{
  const { ctx, p, errs } = await open()
  await p.evaluate(() => document.querySelector('[data-act="ev-jump"][data-sec="-600"]')?.click())
  await sleep(800)
  await p.evaluate(() => document.querySelector('[data-act="ev-cam"][data-cam="earth"]')?.click())
  await sleep(25000)
  await p.screenshot({ path: 'review/clipper_earth_closeup_oneline.png' })
  // Unfollow, then zoom out to ~0.01–0.05 AU (Earth-view distance is ~1e-3 AU; ×1.515 nine times ≈ 0.04 AU)
  const canvas = await p.$('canvas')
  const box = await canvas.boundingBox()
  await p.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5)
  await sleep(300)
  for (let i = 0; i < 9; i++) {
    await p.evaluate(() => document.querySelector('[data-zoom="out"]')?.click())
    await sleep(250)
  }
  await sleep(1500)
  await p.screenshot({ path: 'review/clipper_earth_zoomout_oneline.png' })
  console.log('earth+zoomout', await p.evaluate(() => ({
    cam: document.querySelector('[data-act="ev-cam"].on')?.dataset.cam,
    t: document.querySelector('#ev-t')?.textContent,
    follow: document.querySelector('.ev-follow')?.classList.contains('on'),
  })), errs.slice(0, 3))
  await ctx.close()
}
{
  const { ctx, p, errs } = await open()
  await p.evaluate(() => document.querySelector('[data-act="ev-jump"][data-sec="-10800"]')?.click())
  await sleep(1000)
  await p.evaluate(() => document.querySelector('[data-act="ev-cam"][data-cam="helio"]')?.click())
  await sleep(45000)
  await p.screenshot({ path: 'review/clipper_helio_oneline.png' })
  console.log('helio', await p.evaluate(() => ({
    cam: document.querySelector('[data-act="ev-cam"].on')?.dataset.cam,
    t: document.querySelector('#ev-t')?.textContent,
  })), errs.slice(0, 3))
  await ctx.close()
}
await b.close()
