// node tests/clipper_shots.mjs URL — Europa Clipper event screenshots into review/ (and debug frames into /tmp/cl)
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
const url = (process.argv[2] || 'http://127.0.0.1:4731/').replace(/\/?$/, '/')
const only = process.argv[3]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
fs.mkdirSync('/tmp/cl', { recursive: true })
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const M = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const D = { width: 1440, height: 900 }
async function run(name, vp, steps) {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage(); await p.setViewport(vp)
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(url + '?pro=off&lang=en&event=europa-clipper', { waitUntil: 'networkidle2' }); await sleep(3500)
  for (const st of steps) {
    if (st.click) { await p.evaluate((s) => document.querySelector(s)?.click(), st.click); await sleep(st.wait ?? 1200) }
    if (st.shot) await p.screenshot({ path: st.shot })
  }
  console.log(name, errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'ok')
  await ctx.close()
}
const pause = { click: '.ev-play.on, .ev-play', wait: 300 }
const shots = {
  desktop: [D, [
    { click: '[data-act="ev-jump"][data-sec="-30"]', wait: 6500 }, { shot: '/tmp/cl/d_follow.png' },
    { click: '[data-act="ev-cam"][data-cam="earth"]', wait: 5000 }, { shot: '/tmp/cl/d_earth.png' },
    { click: '[data-act="ev-cam"][data-cam="overview"]', wait: 5000 }, { shot: '/tmp/cl/d_traj.png' },
  ]],
  mobile: [M, [
    { click: '[data-act="ev-jump"][data-sec="-30"]', wait: 6500 }, { shot: '/tmp/cl/m_follow.png' },
    { click: '[data-act="ev-cam"][data-cam="earth"]', wait: 5000 }, { shot: '/tmp/cl/m_earth.png' },
    { click: '[data-act="ev-cam"][data-cam="overview"]', wait: 5000 }, { shot: '/tmp/cl/m_traj.png' },
  ]],
}
for (const [k, [vp, st]] of Object.entries(shots)) if (!only || only === k) await run(k, vp, st)
await b.close()
