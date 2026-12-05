// node tests/review_shots.mjs URL — screenshots for Andra into review/
import puppeteer from 'puppeteer-core'
const url = (process.argv[2] || 'http://127.0.0.1:4731/').replace(/\/?$/, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const M = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const S = { width: 360, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const D = { width: 1440, height: 900 }
const shots = [
  ['mobile_home', M, '?pro=off&lang=en', null],
  ['mobile_menu', M, '?pro=off&lang=en', '[data-act="layers"]'],
  ['mobile_hud', M, '?pro=off&lang=en', '[data-act="toggle-hud"]'],
  ['mobile_catalog_free', M, '?pro=off&lang=en', '[data-act="open-catalog"]'],
  ['mobile_locked_card', M, '?pro=off&lang=en&focus=enceladus', '[data-act="open-detail"]'],
  ['mobile_pro_modal', M, '?pro=off&lang=en', '.layers [data-act="pro-open"]'],
  ['mobile_flight15', M, '?pro=off&lang=en&event=flight15', null, 6000],
  ['mobile_pro_card', M, '?pro=preview&lang=en&focus=enceladus', '[data-act="open-detail"]'],
  ['mobile360_home', S, '?pro=off&lang=en', null],
  ['mobile360_menu', S, '?pro=off&lang=en', '[data-act="layers"]'],
  ['mobile360_pro_modal', S, '?pro=off&lang=en', '.layers [data-act="pro-open"]'],
  ['mobile360_flight15', S, '?pro=off&lang=en&event=flight15', null, 6000],
  ['desktop_free', D, '?pro=off&lang=en', null],
  ['desktop_pro_modal', D, '?pro=off&lang=en', '.top-actions [data-act="pro-open"]'],
  ['desktop_pro', D, '?pro=preview&lang=en&focus=saturn', null, 5000],
  ['desktop_classroom', D, '?pro=preview&lang=en&mode=study', '.layers [data-act="classroom"]', 2500],
]
for (const [name, vp, q, sel, wait = 2500] of shots) {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage(); await p.setViewport(vp)
  await p.goto(url + q, { waitUntil: 'networkidle2' }); await sleep(wait)
  if (sel) { await p.evaluate((s) => document.querySelector(s).click(), sel); await sleep(900) }
  await p.screenshot({ path: `review/${name}.png` }); await ctx.close()
  console.log('review/' + name + '.png')
}
await b.close()
