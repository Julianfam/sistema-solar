import puppeteer from 'puppeteer-core'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
for (const [n, q, fn] of [['s', 'focus=saturn&mode=true', null], ['j', 'focus=jupiter&mode=true', null], ['n', 'mode=study', 'nep'], ['e', 'focus=earth&mode=true', null]]) {
  const p = await b.newPage(); await p.setViewport({ width: 1200, height: 630 })
  await p.goto(`http://127.0.0.1:4731/?pro=off&lang=en&${q}`, { waitUntil: 'networkidle2' }); await sleep(1500)
  if (fn) await p.evaluate((pr) => { document.querySelector(`[data-preset="${pr}"]`)?.click() }, fn)
  await sleep(6000)
  await p.evaluate(() => { for (const s of ['.top', '#hud', '.catalog', '.detail', '.evchip-float', '#hubBack', '.fabs']) document.querySelectorAll(s).forEach((e) => e.style.display = 'none') })
  await sleep(300)
  await p.screenshot({ path: `/tmp/og_${n}.png` }); await p.close()
}
await b.close()
