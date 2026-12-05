// Mobile/desktop audit: overflow, clipped controls, small tap targets, console errors.
// usage: node tests/audit.mjs URL OUTDIR [tag]
import puppeteer from 'puppeteer-core'
import fs from 'fs'
import path from 'path'
const [url, outDir, tag = 'a'] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const VPS = {
  p390: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  p360: { width: 360, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
}
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
function qa() {
  const W = innerWidth, H = innerHeight
  const out = { hscroll: document.documentElement.scrollWidth > W + 1 || document.body.scrollWidth > W + 1, clipped: [], small: [], blocked: [] }
  const scroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const st = getComputedStyle(p); if (/(auto|scroll)/.test(st.overflowX + st.overflowY) && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)) return p } return null }
  for (const e of document.querySelectorAll('button, a, input, select, label')) {
    const r = e.getBoundingClientRect(); const st = getComputedStyle(e)
    if (r.width < 2 || r.height < 2 || st.visibility === 'hidden' || st.display === 'none') continue
    if (r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) { continue }
    const name = (e.dataset.act || e.dataset.id || e.dataset.filter || e.dataset.mode || e.id || e.textContent.trim().slice(0, 18) || e.className)
    const cx = Math.min(W - 1, Math.max(0, (Math.max(r.left, 0) + Math.min(r.right, W)) / 2)), cy = Math.min(H - 1, Math.max(0, (Math.max(r.top, 0) + Math.min(r.bottom, H)) / 2))
    const t = document.elementFromPoint(cx, cy)
    const hit = t && (e.contains(t) || t.contains(e) || (e.tagName === 'LABEL' && e.control === t))
    if (!hit) { if (!scroller(e)) out.blocked.push(`${name} by ${t?.className || t?.tagName}`); continue }
    const sc = scroller(e)
    if (!sc && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) out.clipped.push(`${name} [${[r.left, r.top, r.right, r.bottom].map(Math.round)}]`)
    if (e.tagName === 'LABEL' && !e.querySelector('input')) continue
    if ((r.width < 44 || r.height < 44) && e.type !== 'range' && e.type !== 'checkbox' && !e.classList.contains('tag') && !e.closest('#labels, #evlabels')) out.small.push(`${name} ${Math.round(r.width)}x${Math.round(r.height)}`)
  }
  return out
}
const report = {}
const states = [
  ['home', async () => {}],
  ['hud', async (p) => p.evaluate(() => document.querySelector('[data-act="toggle-hud"]').click())],
  ['menu', async (p) => p.evaluate(() => document.querySelector('[data-act="layers"]').click())],
  ['catalog', async (p) => p.evaluate(() => document.querySelector('[data-act="open-catalog"]').click())],
  ['detail', async (p) => p.evaluate(() => document.querySelector('[data-act="open-detail"]').click())],
  ['locked', async (p) => p.evaluate(() => document.querySelector('.item[data-id="enceladus"]').click())],
  ['pro_modal', async (p) => p.evaluate(() => document.querySelector('.layers [data-act="pro-open"], [data-act="pro-open"]').click())],
  ['pea', async (p) => p.evaluate(() => document.querySelector('[data-act="pea"]').click())],
  ['compare', async (p) => p.evaluate(() => document.querySelector('[data-act="compare"]').click())],
  ['flight15', async (p) => { await p.goto(url + (url.includes('?') ? '&' : '?') + 'event=flight15', { waitUntil: 'networkidle2' }); await sleep(6000) }],
  ['bepi', async (p) => { await p.goto(url + (url.includes('?') ? '&' : '?') + 'event=bepicolombo', { waitUntil: 'networkidle2' }); await sleep(6000) }],
  ['clipper', async (p) => { await p.goto(url + (url.includes('?') ? '&' : '?') + 'event=europa-clipper', { waitUntil: 'networkidle2' }); await sleep(6000) }],
  ['pro_classroom', async (p) => { await p.goto(url + (url.includes('?') ? '&' : '?') + 'pro=preview', { waitUntil: 'networkidle2' }); await sleep(1500); await p.evaluate(() => document.querySelector('.layers [data-act="classroom"]').click()) }],
]
for (const [vn, vp] of Object.entries(VPS)) {
  for (const [sn, act] of states) {
    const page = await browser.newPage()
    const errs = []
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
    page.on('pageerror', (e) => errs.push(String(e)))
    await page.setViewport(vp)
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 })
    await sleep(2500)
    try { await act(page) } catch (e) { errs.push('act: ' + e.message) }
    await sleep(900)
    await page.screenshot({ path: path.join(outDir, `${tag}_${vn}_${sn}.png`) })
    const r = await page.evaluate(qa)
    r.errors = errs.filter((t) => !/_vercel\/insights|hubnav|fonts\.g|ERR_|404/.test(t))
    report[`${vn}_${sn}`] = r
    await page.close()
  }
}
await browser.close()
fs.writeFileSync(path.join(outDir, `${tag}_report.json`), JSON.stringify(report, null, 1))
for (const [k, r] of Object.entries(report)) console.log(k, 'hscroll', r.hscroll, 'clip', r.clipped.length, r.clipped.slice(0, 6).join(' | '), '\n   small', r.small.length, r.small.slice(0, 12).join(' | '), '\n   blocked', r.blocked.slice(0, 5).join(' | '), '\n   err', r.errors.slice(0, 3).join(' | '))
