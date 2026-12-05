import puppeteer from 'puppeteer-core'
const url = (process.argv[2] || 'http://127.0.0.1:4731/').replace(/\/?$/, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
async function page() {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage()
  await p.setViewport({ width: 1440, height: 900 })
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(url + '?pro=off&lang=en&event=europa-clipper', { waitUntil: 'networkidle2' })
  await sleep(3500)
  await p.evaluate(() => document.querySelector('.ev-play:not(.on)')?.click())
  return { ctx, p, errs }
}
{
  const { ctx, p, errs } = await page()
  // T−3 h is still the overview / Trajectory phase, and a time jump snaps the camera
  await p.evaluate(() => document.querySelector('[data-act="ev-jump"][data-sec="-10800"]')?.click())
  await sleep(4000)
  await p.screenshot({ path: 'review/clipper_trajectory_fixed.png' })
  console.log('trajectory', await p.evaluate(() => ({
    cam: document.querySelector('[data-act="ev-cam"].on')?.dataset.cam,
    t: document.querySelector('#ev-t')?.textContent,
  })), errs.slice(0, 3))
  await ctx.close()
}
{
  const { ctx, p, errs } = await page()
  // T−10 min is in the close-approach window; then Earth view, wait for the camera to settle
  await p.evaluate(() => document.querySelector('[data-act="ev-jump"][data-sec="-600"]')?.click())
  await sleep(800)
  await p.evaluate(() => document.querySelector('[data-act="ev-cam"][data-cam="earth"]')?.click())
  await sleep(25000)
  await p.screenshot({ path: 'review/clipper_earth_closeup_fixed.png' })
  console.log('earth', await p.evaluate(() => ({
    cam: document.querySelector('[data-act="ev-cam"].on')?.dataset.cam,
    t: document.querySelector('#ev-t')?.textContent,
  })), errs.slice(0, 3))
  await ctx.close()
}
await b.close()
