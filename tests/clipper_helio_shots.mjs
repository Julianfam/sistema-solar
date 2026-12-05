// node tests/clipper_helio_shots.mjs [URL] — screenshots of the heliocentric Clipper orbit into review/
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
const url = (process.argv[2] || 'http://127.0.0.1:4731/').replace(/\/?$/, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
fs.mkdirSync('review', { recursive: true })
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
async function run(name, vp, steps) {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage(); await p.setViewport(vp)
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(url + '?pro=off&lang=en&event=europa-clipper', { waitUntil: 'networkidle2' }); await sleep(3500)
  for (const st of steps.slice(0, Number(process.env.STEPS) || 99)) {
    if (st.click) { await p.evaluate((s) => document.querySelector(s)?.click(), st.click); await sleep(st.wait ?? 1200) }
    if (st.wheel) { await p.mouse.move(vp.width / 2, vp.height / 2); for (let i = 0; i < st.wheel; i++) { await p.mouse.wheel({ deltaY: 400 }); await sleep(120) } await sleep(2500) }
    if (st.shot) await p.screenshot({ path: st.shot })
  }
  console.log(name, errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'ok')
  await ctx.close()
}
const pause = { click: '.ev-play.on, .ev-play', wait: 300 }
const D = { width: 1440, height: 900 }
const M = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const only = process.argv[3]
if (!only || only === 'desktop') await run('desktop', D, [
  { click: '[data-act="ev-cam"][data-cam="helio"]', wait: 60000 }, { shot: 'review/clipper_helio_orbit_desktop.png' },
  { click: '[data-act="ev-cam"][data-cam="overview"]', wait: 30000 }, { shot: 'review/clipper_trajectory_view.png' },
  { wheel: 6, shot: 'review/clipper_trajectory_zoomout.png' },
  { click: '[data-act="ev-cam"][data-cam="earth"]', wait: 30000 }, { shot: 'review/clipper_earth_closeup.png' },
])
if (!only || only === 'mobile') await run('mobile', M, [
  { click: '[data-act="ev-cam"][data-cam="helio"]', wait: 60000 }, { shot: 'review/clipper_helio_orbit_mobile.png' },
])
await b.close()
