import puppeteer from 'puppeteer-core'
const base = process.argv[2] || 'http://127.0.0.1:4731/'
const tag = process.argv[3] || 'local'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const vps = tag === 'live' ? [[390, 844, true]] : [[390, 844, true], [360, 800, true], [1280, 800, false]]
for (const [w, h, mob] of vps) {
  const ctx = await b.createBrowserContext()
  const p = await ctx.newPage()
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: mob, hasTouch: mob })
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(base.replace(/\/?$/, '/') + '?pro=off&lang=en&event=europa-clipper', { waitUntil: 'networkidle2' })
  await sleep(9000)
  const sfx = `${w}x${h}`
  await p.screenshot({ path: `${tag === 'live' ? 'mobile-verify-live' : 'mobile-verify-initial-' + sfx}.png` })
  // report geometry
  const geo = await p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return cs.display === 'none' ? 'hidden' : [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }
    return { panel: r('.evpanel'), zoom: r('.zoomctl'), hud: r('.hud'), top: r('.top'), back: r('[data-act="ev-back"], .ev-back, .backsun') }
  })
  console.log(sfx, JSON.stringify(geo), errs.slice(0, 3))
  if (tag !== 'live') {
    await p.evaluate(() => document.querySelector('.evpanel [data-act="cv-toggle"].cv-chev')?.click())
    await sleep(900)
    await p.screenshot({ path: `mobile-verify-expanded-${sfx}.png` })
    console.log(sfx, 'expanded', JSON.stringify(await p.evaluate(() => { const e = document.querySelector('.evpanel'); const b = e.getBoundingClientRect(); const z = document.querySelector('.zoomctl'); return { panel: [b.left, b.top, b.right, b.bottom].map(Math.round), zoomDisplay: z && getComputedStyle(z).display, scrollW: e.scrollWidth, clientW: e.clientWidth } })))
  } else {
    await p.evaluate(() => document.querySelector('.evpanel [data-act="cv-toggle"].cv-chev')?.click())
    await sleep(900)
    await p.screenshot({ path: `mobile-verify-live-expanded.png` })
  }
  await ctx.close()
}
await b.close()
