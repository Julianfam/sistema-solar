import { BODIES, bodyById } from './bodies'
import { setSound, soundMode, type SoundMode } from './audio'
import { REALTIME_DAYS_PER_SEC, formatAu, formatDate, formatDays, formatKm, formatLight, formatSpeed, isRealtime, lightSeconds, niceScaleAu, num, peaScale, sci } from './format'
import { CREDITS, FILTERS, NOTES, tx } from './i18n'
import { nowJd, surfaceGravity } from './kepler'
import { EV_RATE, EV_T_MAX, EV_T_MIN, LAUNCH_JD, T as F15T, TIMELINE, autoPhase, scrubToTime, timeToScrub } from './event/flight15'
import { BEV_T_MAX, BEV_T_MIN, T as BT, T0_JD as BEPI_JD, T0_MS as BEPI_MS, TIMELINE as BTIMELINE, bScrubToTime, bTimeToScrub, bepiPhase } from './event/bepi'
import { T0_JD as CLIP_JD, T0_MS as CLIP_MS, T_MAX as CV_MAX, T_MIN as CV_MIN, TIMELINE as CTIMELINE, cScrubToTime, cTimeToScrub, clipperPhase } from './event/clipperMeta'
import type { AppState, CompareMode } from './state'
import { CHECKOUT_URL, PRO_PRICE, previewAllowed, isLocked, isPro, proRecord, saveUnlock, verifyKey } from './pro'
import type { Body, Cat, Lang } from './types'
import type { Snapshot, createWorld } from './world'

type World = ReturnType<typeof createWorld>

const CAT_LABEL: Record<Cat, { es: string; en: string }> = {
  star: { es: 'Estrella', en: 'Star' },
  planet: { es: 'Planeta', en: 'Planet' },
  dwarf: { es: 'Planeta enano', en: 'Dwarf planet' },
  candidate: { es: 'Candidato a enano', en: 'Dwarf candidate' },
  moon: { es: 'Luna', en: 'Moon' },
  asteroid: { es: 'Asteroide', en: 'Asteroid' },
  centaur: { es: 'Centauro', en: 'Centaur' },
  comet: { es: 'Cometa', en: 'Comet' },
  kbo: { es: 'Objeto del Kuiper', en: 'Kuiper object' },
  visitor: { es: 'Visitante interestelar', en: 'Interstellar visitor' },
  zone: { es: 'Zona', en: 'Zone' },
}

export function mount(state: AppState, world: World) {
  const root = document.querySelector('#ui') as HTMLElement
  let detailKey = ''
  let catalogKey = ''
  let catalogWasOpen = false

  root.innerHTML = `
    <header class="top">
      <div class="brand">
        <a class="micro" id="tiny-link" data-t="micro" href="https://tiny-worlds-sims.vercel.app/" rel="noopener"></a>
        <h1 data-t="title"></h1>
      </div>
      <div class="mode" role="group">
        <button type="button" data-mode="true"></button>
        <button type="button" data-mode="study"></button>
      </div>
      <div class="top-actions">
        <button type="button" data-act="layers" class="ghost layers-btn" aria-label="Menu" aria-haspopup="true">
          <svg class="layers-ico" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 3.5h12M2 8h12M2 12.5h12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
          <span class="layers-label" data-t="layers"></span>
        </button>
        <button type="button" data-act="pea" class="ghost"></button>
        <button type="button" data-act="compare" class="ghost"></button>
        <button type="button" data-act="credits" class="ghost"></button>
        <button type="button" data-act="share" class="ghost" data-t="share"></button>
        <button type="button" data-act="pro-open" class="ghost pro-btn"></button>
        <button type="button" data-act="lang" class="lang"></button>
      </div>
      <div class="banner" id="banner"><span class="banner-full"></span><span class="banner-short"></span></div>
    </header>
    <div class="layers" id="layers" hidden></div>
    <aside class="catalog" id="catalog">
      <div class="panel-head">
        <strong data-t="catalog"></strong>
        <button type="button" class="icon min-btn" data-act="close-catalog" aria-label="Minimize">⌄</button>
      </div>
      <input id="q" type="search" autocomplete="off" />
      <div class="filters" id="filters"></div>
      <div class="list" id="list"></div>
    </aside>
    <aside class="detail" id="detail"></aside>
    <div class="zoomctl" id="zoomctl" role="group">
      <div class="zoomctl-in">
        <button type="button" class="zbtn" data-zoom="in" aria-label="Zoom in"><svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12.6 12.6 17 17M6.3 8.5h4.4M8.5 6.3v4.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/></svg></button>
        <div class="ztrack" id="ztrack" aria-label="Drag to zoom" role="slider" aria-orientation="vertical"><i class="zthumb" id="zthumb"></i></div>
        <button type="button" class="zbtn zminus" data-zoom="out" aria-label="Zoom out">−</button>
      </div>
    </div>
    <div class="panel-pills">
      <button type="button" class="panel-pill" id="cat-pill" data-act="open-catalog" hidden></button>
      <button type="button" class="panel-pill" id="det-pill" data-act="open-detail" hidden></button>
    </div>
    <button type="button" class="evchip evchip-float" data-act="event-open" hidden><i></i><span class="evchip-label"></span></button>
    <aside class="evpanel" id="evpanel" hidden></aside>
    <div id="evlabels"></div>
    <section class="hud" id="hud">
      <div class="hud-compact">
        <button type="button" data-act="play" class="play play-mini" aria-label="play">▶</button>
        <button type="button" class="compact-main" data-act="toggle-hud">
          <span id="mini-date"></span>
          <span id="mini-look"></span>
          <span id="mini-meta"></span>
        </button>
        <button type="button" class="tip-btn" data-act="tip">i</button>
      </div>
      <div class="tip-pop" id="tip" hidden>
        <p id="tip-mode"></p>
        <p id="tip-lesson"></p>
        <p id="tip-light"></p>
        <p id="tip-warn" hidden></p>
      </div>
      <div class="hud-full">
        <div class="ev-row" id="ev-row" hidden>
          <button type="button" class="evchip" data-act="event-open"><i></i><span class="evchip-label"></span></button>
          <span class="ev-row-note"></span>
        </div>
        <div class="hud-row">
          <button type="button" data-act="play" class="play play-full"></button>
          <button type="button" data-act="today" class="ghost sm"></button>
          <button type="button" data-act="minus-h" class="ghost sm step" title="">−1 h</button>
          <button type="button" data-act="plus-h" class="ghost sm step">+1 h</button>
          <button type="button" data-act="minus-d" class="ghost sm step">−1 d</button>
          <button type="button" data-act="plus-d" class="ghost sm step">+1 d</button>
          <button type="button" data-act="minus-y" class="ghost sm step">−1 y</button>
          <button type="button" data-act="plus-y" class="ghost sm step">+1 y</button>
          <span class="date" id="date"></span>
          <span class="speed" id="speed"></span>
        </div>
        <div class="speed-row">
          <label class="slider"><span data-t="speed"></span><input id="rate" type="range" min="0" max="1000" /></label>
          <button type="button" data-act="realtime" class="ghost sm realtime">1 s = 1 s</button>
        </div>
        <div class="hud-tools">
          <button type="button" data-act="pea" class="chip"></button>
          <button type="button" data-act="compare" class="chip"></button>
          <button type="button" data-act="credits" class="chip"></button>
        </div>
        <div class="readouts">
          <span id="look"></span>
          <span id="dist"></span>
          <span id="light"></span>
          <span id="cam"></span>
          <span id="bar"></span>
        </div>
        <div class="presets" id="presets"></div>
        <p class="lesson" id="lesson"></p>
        <p class="warn" id="warn" hidden></p>
        <p class="fine" data-t="lightNorm"></p>
      </div>
    </section>
    <div class="fabs">
      <button type="button" data-act="open-catalog"></button>
      <button type="button" data-act="open-detail"></button>
      <button type="button" data-act="home"></button>
    </div>
    <div class="overlay" id="pea" hidden></div>
    <div class="overlay" id="compare" hidden></div>
    <div class="overlay" id="credits" hidden></div>
    <div class="overlay" id="pro" hidden role="dialog" aria-modal="true" aria-labelledby="pro-title"></div>
    <button type="button" class="classroom-exit" data-act="classroom" hidden></button>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <div id="labels"></div>
  `

  const q = root.querySelector('#q') as HTMLInputElement
  const list = root.querySelector('#list') as HTMLElement
  const detail = root.querySelector('#detail') as HTMLElement
  const labels = root.querySelector('#labels') as HTMLElement
  const labelsEv = root.querySelector('#evlabels') as HTMLElement
  q.value = state.query

  root.addEventListener('click', (ev) => {
    const t = (ev.target as HTMLElement).closest('button')
    if (!t) return
    const mode = t.dataset.mode
    const act = t.dataset.act
    const id = t.dataset.id
    const filter = t.dataset.filter
    const preset = t.dataset.preset
    const cmp = t.dataset.cmp as CompareMode | undefined
    if (act === 'pro-open') {
      if (phone()) quietMobile()
      proOpen = true
      proMsg = ''
      paintPro()
      paintChrome()
      return
    }
    if (act === 'pro-close') {
      proOpen = false
      paintPro()
      return
    }
    if (act === 'pro-unlock') {
      void tryUnlock()
      return
    }
    if (act === 'share') {
      state.showLayers = false
      void shareView()
      paintChrome()
      return
    }
    if (act === 'classroom') {
      if (!isPro()) {
        state.showLayers = false
        proOpen = true
        proMsg = ''
        paintPro()
        paintChrome()
        return
      }
      classroom = !classroom
      state.showLayers = false
      if (classroom) quietMobile()
      root.classList.toggle('classroom', classroom)
      document.body.classList.toggle('classroom', classroom)
      paintChrome()
      return
    }
    if (act === 'f15-open') {
      state.showLayers = false
      if (state.event) closeEvent()
      void openEvent()
      return
    }
    if (act === 'event-open-clipper') {
      state.showLayers = false
      if (state.event) closeEvent()
      void openClipper()
      return
    }
    if (act === 'event-open-bepi') {
      state.showLayers = false
      if (state.event) closeEvent()
      void openBepi()
      return
    }
    if (act === 'event-open') {
      const k = offeredKind()
      if (k === 'clipper') void openClipper()
      else if (k === 'bepi') void openBepi()
      else void openEvent()
      return
    }
    if (act === 'cv-toggle') {
      cvOpen = !cvOpen
      paintChrome()
      return
    }
    if (act === 'event-close') {
      closeEvent()
      paintChrome()
      return
    }
    if (act === "ev-jump" && t.dataset.sec) {
      world.cancelClipperIntro()
      const sec = t.dataset.sec === 'now' ? Math.max(evMin(), Math.min(evMax(), (Date.now() - evMs()) / 1000)) : Number(t.dataset.sec)
      state.jd = evBase() + sec / 86400
      state.eventFollow = true
      evAuto(true)
    }
    if (act === 'ev-step' && t.dataset.sec) {
      const now = (state.jd - evBase()) * 86400
      const next = Math.max(evMin(), Math.min(evMax(), now + Number(t.dataset.sec)))
      state.jd = evBase() + next / 86400
      state.eventFollow = true
      evAuto(false)
    }
    if (act === 'ev-cam' && (t.dataset.cam === 'close' || t.dataset.cam === 'earth' || t.dataset.cam === 'overview' || t.dataset.cam === 'helio')) {
      world.cancelClipperIntro()
      state.eventCam = t.dataset.cam
      state.eventFollow = true
      evCamManual = true
      evRateManual = false
      evAuto(false)
    }
    if (act === 'ev-rate' && t.dataset.rate) {
      state.daysPerSec = Number(t.dataset.rate) / 86400
      state.playing = true
      evPendingPlay = false
      evRateManual = true
      rate.value = String(speedToSlider(state.daysPerSec))
    }
    if (act === 'ev-follow') {
      world.cancelClipperIntro()
      state.eventFollow = true
      evAuto(true)
    }
    if (act === 'play' && state.event && evPendingPlay) {
      // it shows Pause while waiting for the camera to settle: tapping it means stay paused
      evPendingPlay = false
      state.playing = true
    }
    if (mode === 'true' || mode === 'study') {
      if (state.event) closeEvent()
      setMode(mode)
    }
    if (filter) {
      state.filter = filter
      catalogKey = ''
    }
    if (id) select(id)
    if (cmp) {
      state.compareMode = cmp
      paintCompare()
    }
    if (preset) {
      applyPreset(preset)
      if (phone()) state.hudExpanded = false
    }
    if (act === 'lang') {
      state.lang = state.lang === 'es' ? 'en' : 'es'
      try { localStorage.setItem('mm-lang', state.lang); localStorage.setItem('mm_lang', state.lang) } catch { /* ignore */ }
      detailKey = ''
      catalogKey = ''
    }
    if (act === 'play') state.playing = !state.playing
    if (act === 'toggle-hud' && phone()) {
      const next = !state.hudExpanded
      quietMobile()
      state.hudExpanded = next
    }
    if (act === 'tip' && phone()) {
      const next = !state.showTip
      quietMobile()
      state.showTip = next
    }
    if (act === 'today') state.jd = nowJd()
    if (act === 'minus-h') state.jd -= 1 / 24
    if (act === 'plus-h') state.jd += 1 / 24
    if (act === 'minus-d') state.jd -= 1
    if (act === 'plus-d') state.jd += 1
    if (act === 'minus-y') state.jd -= 365.25
    if (act === 'plus-y') state.jd += 365.25
    if (act === 'realtime') {
      state.daysPerSec = REALTIME_DAYS_PER_SEC
      rate.value = String(speedToSlider(state.daysPerSec))
    }
    if (act === 'layers') {
      const next = !state.showLayers
      if (phone()) quietMobile()
      state.showLayers = next
    }
    if (act === 'pea') {
      const next = !state.showPea
      if (phone()) quietMobile()
      state.showPea = next
    }
    if (act === 'compare') {
      const next = !state.showCompare
      if (phone()) quietMobile()
      state.showCompare = next
    }
    if (act === 'credits') {
      const next = !state.showCredits
      if (phone()) quietMobile()
      state.showCredits = next
    }
    if (act === 'sound') {
      const order: SoundMode[] = ['off', 'space', 'bass']
      void setSound(order[(order.indexOf(soundMode()) + 1) % 3]).then(() => paintLayers())
      paintLayers()
    }
    if (act === 'close-catalog') state.catalogOpen = false
    if (act === 'close-detail') state.detailOpen = false
    if (act === 'close-overlay') {
      state.showPea = false
      state.showCompare = false
      state.showCredits = false
    }
    if (act === 'open-catalog') {
      const next = !state.catalogOpen
      if (phone()) quietMobile()
      state.catalogOpen = next
    }
    if (act === 'open-detail') {
      const next = !state.detailOpen
      if (phone()) quietMobile()
      state.detailOpen = next
    }
    if (act === 'home') {
      if (state.event) closeEvent()
      state.selectedId = 'sun'
      state.lookId = 'sun'
      if (phone()) quietMobile()
      else state.detailOpen = true
      world.frameDistance(0.2)
      detailKey = ''
    }
    if (act === 'approach' && !isLocked(state.selectedId)) world.approach(state.selectedId)
    if (act === 'follow-orbit' && !isLocked(state.selectedId)) {
      state.showOrbits = true
      world.followOrbit(state.selectedId)
    }
    if (act === 'orbit' && !isLocked(state.selectedId)) world.showOrbit(state.selectedId)
    if (act === 'zone') {
      const b = bodyById(state.selectedId)
      if (b.frameAu) {
        if (b.id === 'zone-oort') state.showOort = true
        if (b.id === 'zone-belt' || b.id === 'zone-trojans') state.showBelt = true
        if (b.id === 'zone-kuiper' || b.id === 'zone-scattered') state.showKuiper = true
        world.showOrbit(b.id)
      }
    }
    if (act === 'oort-far') {
      state.showOort = true
      state.lookId = 'sun'
      world.frameDistance(state.mode === 'true' ? 50000 : Math.pow(50000, 0.42))
    }
    paintChrome()
  })

  root.addEventListener('change', (ev) => {
    const input = ev.target as HTMLInputElement
    if (input.dataset.layer) {
      const key = input.dataset.layer as 'showEcliptic' | 'showOrbits' | 'showBelt' | 'showKuiper' | 'showOort'
      state[key] = input.checked
    }
    if (input.id === 'pea-mm') {
      state.peaMm = Number(input.value)
      paintPea()
    }
  })

  q.addEventListener('input', () => {
    state.query = q.value
    catalogKey = ''
    paintCatalog()
  })

  const rate = root.querySelector('#rate') as HTMLInputElement
  rate.value = String(speedToSlider(state.daysPerSec))
  rate.addEventListener('input', () => {
    state.daysPerSec = sliderToSpeed(Number(rate.value))
    paintHud(null)
  })

  // event scrubber (delegated: the panel HTML is rebuilt when language or layout changes)
  const evPanel = root.querySelector('#evpanel') as HTMLElement
  let evDrag: { wasPlaying: boolean } | null = null
  const scrubTo = (input: HTMLInputElement) => {
    const f = Number(input.value) / 1000
    const tt = state.event === 'clipper' ? cScrubToTime(f) : state.event === 'bepi' ? bScrubToTime(f) : scrubToTime(f)
    state.jd = evBase() + tt / 86400
    state.eventFollow = true
    evAuto(true)
  }
  evPanel.addEventListener('pointerdown', (ev) => {
    const input = (ev.target as HTMLElement).closest('#ev-scrub')
    if (!input || evDrag) return
    evDrag = { wasPlaying: state.playing || evPendingPlay }
    evPendingPlay = false
    state.playing = false
  })
  evPanel.addEventListener('input', (ev) => {
    const input = ev.target as HTMLInputElement
    if (input.id === 'ev-scrub') scrubTo(input)
  })
  const endDrag = () => {
    if (!evDrag) return
    state.playing = evDrag.wasPlaying
    evDrag = null
    paintChrome()
  }
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)

  window.addEventListener('keydown', (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return
    if (ev.code === 'Space') {
      state.playing = !state.playing
      ev.preventDefault()
    }
    if (ev.key === 'Escape') {
      if (proOpen) { proOpen = false; paintPro() }
      if (classroom) { classroom = false; root.classList.remove('classroom'); document.body.classList.remove('classroom') }
      state.showPea = false
      state.showCompare = false
      state.showCredits = false
      state.showLayers = false
      state.hudExpanded = false
      state.showTip = false
      if (phone()) {
        state.catalogOpen = false
        state.detailOpen = false
      }
    }
  })

  const canvas = document.querySelector('#space') as HTMLCanvasElement
  canvas.addEventListener('pointermove', (ev) => {
    state.hoverId = state.event ? null : world.pick(ev.clientX, ev.clientY)
  })
  // A body is picked only on a genuine single-finger tap: one pointer for the whole gesture, < 8 px of
  // travel, < 300 ms. Drags, pans, pinches and the end of a zoom never select anything.
  const tap = { ids: new Set<number>(), max: 0, x: 0, y: 0, t: 0, moved: 0, ok: false }
  canvas.addEventListener('pointerdown', (ev) => {
    tap.ids.add(ev.pointerId)
    tap.max = Math.max(tap.max, tap.ids.size)
    if (tap.ids.size === 1) { tap.x = ev.clientX; tap.y = ev.clientY; tap.t = performance.now(); tap.moved = 0; tap.ok = ev.button === 0 }
  })
  canvas.addEventListener('pointermove', (ev) => {
    if (tap.ids.has(ev.pointerId)) tap.moved = Math.max(tap.moved, Math.hypot(ev.clientX - tap.x, ev.clientY - tap.y))
  })
  canvas.addEventListener('pointercancel', (ev) => {
    tap.ids.delete(ev.pointerId)
    tap.ok = false
    if (!tap.ids.size) tap.max = 0
  })
  canvas.addEventListener('pointerup', (ev) => {
    tap.ids.delete(ev.pointerId)
    if (tap.ids.size) return
    const isTap = tap.ok && tap.max === 1 && tap.moved < 8 && performance.now() - tap.t < 300
    tap.max = 0
    tap.ok = false
    if (!isTap) return
    if (state.event) {
      if (phone()) {
        state.showLayers = false
        state.hudExpanded = false
        state.showTip = false
      }
      return
    }
    const id = world.pick(ev.clientX, ev.clientY)
    if (id) select(id)
    else if (phone()) {
      state.showLayers = false
      state.hudExpanded = false
      state.showTip = false
    }
  })

  // ---- vertical zoom control (magnifier +, drag, −): never reaches the canvas ----
  const zoomCtl = root.querySelector('#zoomctl') as HTMLElement
  const ztrack = root.querySelector('#ztrack') as HTMLElement
  const zthumb = root.querySelector('#zthumb') as HTMLElement
  for (const t of ['pointerdown', 'pointerup', 'pointermove', 'click', 'wheel', 'touchstart']) {
    zoomCtl.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  }
  // Click: one gentle step. Press-and-hold: continuous smooth zoom via rAF, until up/cancel/leave.
  let ignoreZoomClick = false
  let zoomHold: { raf: number; timer: number; btn: HTMLElement } | null = null
  const stopZoomHold = () => {
    if (!zoomHold) return
    cancelAnimationFrame(zoomHold.raf)
    clearTimeout(zoomHold.timer)
    zoomHold = null
  }
  zoomCtl.addEventListener('click', (e) => {
    e.stopPropagation()
    const b = (e.target as HTMLElement).closest('[data-zoom]') as HTMLElement | null
    if (!b) return
    if (ignoreZoomClick) {
      ignoreZoomClick = false
      return
    }
    world.zoom(b.dataset.zoom === 'in' ? 0.66 : 1 / 0.66)
  })
  zoomCtl.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest('[data-zoom]') as HTMLElement | null
    if (!b) return
    e.preventDefault()
    e.stopPropagation()
    stopZoomHold()
    const inward = b.dataset.zoom === 'in'
    let held = false
    let last = performance.now()
    const timer = window.setTimeout(() => {
      held = true
      last = performance.now()
    }, 280)
    const tick = (now: number) => {
      if (held && zoomHold) {
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        world.zoom(Math.exp((inward ? -0.7 : 0.7) * dt))
      }
      if (zoomHold) zoomHold.raf = requestAnimationFrame(tick)
    }
    zoomHold = { raf: requestAnimationFrame(tick), timer, btn: b }
    const end = (ev: PointerEvent) => {
      if (!zoomHold || ev.pointerId !== e.pointerId) return
      const short = !held
      stopZoomHold()
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      b.removeEventListener('pointerleave', end)
      if (short) {
        ignoreZoomClick = true
        world.zoom(inward ? 0.66 : 1 / 0.66)
      }
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    b.addEventListener('pointerleave', end)
  })
  let zdrag: { y: number; id: number } | null = null
  ztrack.addEventListener('pointerdown', (e) => {
    zdrag = { y: e.clientY, id: e.pointerId }
    ztrack.setPointerCapture(e.pointerId)
    e.preventDefault()
  })
  ztrack.addEventListener('pointermove', (e) => {
    if (!zdrag || e.pointerId !== zdrag.id) return
    const dy = e.clientY - zdrag.y
    zdrag.y = e.clientY
    world.zoom(Math.exp(dy * 0.012)) // drag up (dy < 0) zooms in; logarithmic
    const h = ztrack.clientHeight / 2 - 14
    const off = Math.max(-h, Math.min(h, e.clientY - (ztrack.getBoundingClientRect().top + ztrack.clientHeight / 2)))
    zthumb.style.transform = `translate(-50%, ${off}px)`
  })
  const zend = (e: PointerEvent) => {
    if (!zdrag || e.pointerId !== zdrag.id) return
    zdrag = null
    zthumb.style.transform = ''
  }
  ztrack.addEventListener('pointerup', zend)
  ztrack.addEventListener('pointercancel', zend)

  // keep the Catalog and info card above the bottom bar, whatever its height
  const hudEl = root.querySelector('#hud') as HTMLElement
  const syncBar = () => {
    const r = hudEl.getBoundingClientRect()
    if (r.height) root.style.setProperty('--bar-h', `${Math.ceil(window.innerHeight - r.top)}px`)
    const banner = root.querySelector('#banner') as HTMLElement | null
    const top = Math.ceil((banner && !banner.hidden ? banner.getBoundingClientRect().bottom : 80) + 8)
    let bot = Math.floor((r.height ? r.top : window.innerHeight) - 8)
    if (phone()) {
      for (const sel of ['#detail.open', '#catalog.open'] as const) {
        const el = root.querySelector(sel) as HTMLElement | null
        if (!el) continue
        const d = el.getBoundingClientRect()
        if (d.height > 40 && d.top > 0) bot = Math.min(bot, Math.floor(d.top - 8))
      }
    }
    root.style.setProperty('--zoom-top', `${Math.max(top, 0)}px`)
    root.style.setProperty('--zoom-bot', `${Math.max(window.innerHeight - Math.max(bot, top + 120), 0)}px`)
  }
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(syncBar)
    ro.observe(hudEl)
    ro.observe(detail)
    ro.observe(root.querySelector('#catalog') as HTMLElement)
  }
  window.addEventListener('resize', syncBar)
  for (const sel of ['#detail', '#catalog']) {
    root.querySelector(sel)!.addEventListener('transitionend', syncBar)
  }
  syncBar()

  function phone() {
    return window.matchMedia('(max-width: 900px)').matches
  }

  function quietMobile() {
    state.catalogOpen = false
    state.detailOpen = false
    state.showLayers = false
    state.hudExpanded = false
    state.showTip = false
    state.showPea = false
    state.showCompare = false
    state.showCredits = false
  }

  function select(id: string) {
    if (state.event) closeEvent()
    state.selectedId = id
    if (phone()) quietMobile()
    state.detailOpen = true
    world.focusBody(id)
    detailKey = ''
  }

  // ---- Pro (freemium) ----
  let proOpen = false
  let proMsg = ''
  let proBusy = false
  let classroom = false
  let toastTimer = 0

  function toast(text: string) {
    const el = root.querySelector('#toast') as HTMLElement
    el.textContent = text
    el.hidden = false
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => { el.hidden = true }, 2200)
  }

  function shareUrl(): string {
    const u = new URL(location.href)
    for (const k of ['pro', 'event', 'hub']) u.searchParams.delete(k)
    u.searchParams.set('lang', state.lang)
    u.searchParams.set('mode', state.mode)
    if (state.event === 'flight15') u.searchParams.set('event', 'flight15')
    else if (state.event === 'bepi') u.searchParams.set('event', 'bepicolombo')
    else if (state.event === 'clipper') u.searchParams.set('event', 'europa-clipper')
    else if (state.selectedId && state.selectedId !== 'sun') u.searchParams.set('focus', state.selectedId)
    else u.searchParams.delete('focus')
    return u.href
  }

  async function shareView() {
    const url = shareUrl()
    const lang = state.lang
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
    if (phone() && typeof nav.share === 'function') {
      try {
        await nav.share({ title: tx(lang, 'title'), url })
        return
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast(tx(lang, 'shareCopied'))
    } catch {
      toast(tx(lang, 'shareFail'))
    }
  }

  async function tryUnlock() {
    if (proBusy) return
    const input = root.querySelector('#pro-key') as HTMLInputElement | null
    proBusy = true
    const res = await verifyKey(input?.value ?? '')
    proBusy = false
    if (res.ok) {
      saveUnlock(res.rec)
      proMsg = 'ok'
      detailKey = ''
      catalogKey = ''
    } else {
      proMsg = res.reason === 'not-configured' ? 'notconf' : res.reason
    }
    paintPro()
    paintChrome()
  }

  function paintPro() {
    const host = root.querySelector('#pro') as HTMLElement
    host.hidden = !proOpen
    if (!proOpen) return
    const lang = state.lang
    const pro = isPro()
    const rec = proRecord()
    const msg = proMsg === 'ok' ? `<p class="pro-msg ok" role="status">${tx(lang, 'proOk')}</p>`
      : proMsg ? `<p class="pro-msg err" role="alert">${tx(lang, 'proErr_' + proMsg)}</p>` : ''
    const buy = CHECKOUT_URL
      ? `<a class="pro-buy" href="${CHECKOUT_URL}" target="_blank" rel="noopener">${tx(lang, 'proBuy')} · ${PRO_PRICE}</a>`
      : `<button type="button" class="pro-buy" disabled aria-disabled="true">${tx(lang, 'proBuyUnset')}</button>`
    host.innerHTML = `
      <div class="sheet pro-sheet">
        <div class="panel-head"><strong id="pro-title">${tx(lang, 'proTitle')} <span class="pro-tag">${tx(lang, 'proBadge')}</span></strong><button type="button" data-act="pro-close" class="icon" aria-label="close">×</button></div>
        ${pro ? `<p class="pro-msg ok">${tx(lang, 'proActive')}${rec?.source === 'preview' ? ' · preview' : ''}</p>` : `<p>${tx(lang, 'proLead')}</p>`}
        <ul class="pro-list">
          <li>${tx(lang, 'proIncl1')}</li>
          <li>${tx(lang, 'proIncl2')}</li>
          <li>${tx(lang, 'proIncl3')}</li>
        </ul>
        <p class="fine">${tx(lang, 'proFree')}</p>
        ${pro ? '' : `
        <div class="pro-price"><span>${tx(lang, 'proPriceLbl')}</span><strong>${PRO_PRICE}</strong></div>
        <div class="pro-actions">${buy}</div>
        <label class="pro-key-lbl" for="pro-key">${tx(lang, 'proKeyLabel')}</label>
        <div class="pro-key-row">
          <input id="pro-key" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${tx(lang, 'proKeyPh')}" />
          <button type="button" class="pro-unlock" data-act="pro-unlock">${tx(lang, 'proUnlock')}</button>
        </div>`}
        ${msg}
        <p class="fine">${tx(lang, 'proDevice')}${!pro && previewAllowed() ? ' ' + tx(lang, 'proPreviewNote') : ''}</p>
      </div>`
    const input = host.querySelector('#pro-key') as HTMLInputElement | null
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') void tryUnlock() })
  }

  // ---- temporary event: Starship Flight 15 ----
  let evPrev: { jd: number; daysPerSec: number; mode: 'true' | 'study'; playing: boolean } | null = null
  let evPendingPlay = false
  let evKey = ''
  let cvOpen = false // Europa Clipper card on phones: false = compact bar, true = full card
  let evPhaseKey = ''
  let evRateManual = false
  let evCamManual = false
  let evRateSet = 0

  /**
   * Automatic camera and speed for the event: Close camera at 1 s = 10 s for launch, Super Heavy's
   * return, the insertion and deorbit burns and the Ship's return; Earth view at 1 s = 1 min for
   * the coast. A tapped speed or camera chip holds until the next automatic phase change, a jump,
   * a scrub or Follow. While the user steers the camera (Follow off) the camera is left alone.
   */
  function evAuto(force: boolean) {
    if (!state.event) return
    const tt = (state.jd - evBase()) * 86400
    const bp = state.event === 'bepi' ? bepiPhase(tt) : null
    const cp = state.event === 'clipper' ? clipperPhase(tt) : null
    const ph: { key: string; cam: 'close' | 'earth' | 'overview' } = cp
      ? { key: cp.key, cam: cp.cam === 'follow' ? 'close' : cp.cam === 'earth' ? 'earth' : 'overview' }
      : bp ? { key: bp.key, cam: bp.cam === 'close' ? 'close' : 'earth' } : autoPhase(tt)
    const changed = ph.key !== evPhaseKey || force
    if (changed) {
      evPhaseKey = ph.key
      evRateManual = false
      evCamManual = false
    }
    if (state.eventFollow && !evCamManual) state.eventCam = ph.cam
    // speed changed some other way (time-bar slider, 1 s = 1 s): honour it like a speed chip
    if (!evRateManual && !changed && evRateSet && Math.abs(state.daysPerSec - evRateSet) > 1e-12) evRateManual = true
    if (!evRateManual) {
      const want = (cp
        ? cp.key === 'pass' ? 10 : cp.key === 'near' ? 600 : 3600
        : bp
        ? state.eventCam === 'close' ? 60 : ph.key === 'descent' || ph.key === 'final' ? 6 * 3600 : 30 * 60
        : EV_RATE[state.eventCam === 'overview' || state.eventCam === 'helio' ? 'earth' : state.eventCam]) / 86400
      if (Math.abs(state.daysPerSec - want) > 1e-12) {
        state.daysPerSec = want
        rate.value = String(speedToSlider(want))
      }
      evRateSet = want
    }
  }

  async function openEvent() {
    if (state.event) return
    evPrev = { jd: state.jd, daysPerSec: state.daysPerSec, mode: state.mode, playing: state.playing }
    if (phone()) quietMobile()
    state.catalogOpen = false
    state.detailOpen = false
    state.hudExpanded = false
    state.event = 'flight15'
    state.mode = 'true' // not persisted: the event is always true scale
    state.lookId = 'earth'
    state.selectedId = 'earth'
    state.jd = LAUNCH_JD - 10 / 86400 // 10 s before window open (13 Nov 2026 22:45 UTC)
    // close camera at 1 s = 10 s for launch; the coast then runs at 1 s = 1 min (~22.5 min in all)
    state.eventCam = 'close'
    state.daysPerSec = EV_RATE.close / 86400
    rate.value = String(speedToSlider(state.daysPerSec))
    state.playing = false
    state.eventFollow = true
    evPhaseKey = ''
    evRateManual = false
    evCamManual = false
    evRateSet = state.daysPerSec
    evPendingPlay = true
    evKey = ''
    detailKey = ''
    paintChrome()
    await world.enterEvent()
    paintChrome()
  }

  // ---- temporary event: BepiColombo at Mercury (2026-11-22) ----
  function evBase(): number {
    return state.event === 'clipper' ? CLIP_JD : state.event === 'bepi' ? BEPI_JD : LAUNCH_JD
  }
  function evMs(): number {
    return state.event === 'clipper' ? CLIP_MS : BEPI_MS
  }
  function evMin(): number {
    return state.event === 'clipper' ? CV_MIN : state.event === 'bepi' ? BEV_T_MIN : EV_T_MIN
  }
  function evMax(): number {
    return state.event === 'clipper' ? CV_MAX : state.event === 'bepi' ? BEV_T_MAX : EV_T_MAX
  }
  /** Which event the chip offers: Flight 15 while it is offered (or ?event=flight15), else BepiColombo. */
  function offeredKind(): 'flight15' | 'bepi' | 'clipper' | null {
    if (state.clipperOffered) return 'clipper'
    if (state.eventOffered) return 'flight15'
    if (state.bepiOffered) return 'bepi'
    return null
  }

  async function openBepi() {
    if (state.event) return
    evPrev = { jd: state.jd, daysPerSec: state.daysPerSec, mode: state.mode, playing: state.playing }
    if (phone()) quietMobile()
    state.catalogOpen = false
    state.detailOpen = false
    state.hudExpanded = false
    state.event = 'bepi'
    state.mode = 'true'
    state.lookId = 'mercury'
    state.selectedId = 'mercury'
    state.jd = BEPI_JD - 12 * 60 / 86400 // 12 min before the burn (21 Nov 2026 18:24 UTC)
    state.eventCam = 'close'
    state.daysPerSec = 60 / 86400
    rate.value = String(speedToSlider(state.daysPerSec))
    state.playing = false
    state.eventFollow = true
    evPhaseKey = ''
    evRateManual = false
    evCamManual = false
    evRateSet = state.daysPerSec
    evPendingPlay = true
    evKey = ''
    detailKey = ''
    paintChrome()
    await world.enterBepi()
    paintChrome()
  }

  // Only the first open from ?event=europa-clipper runs the cinematic zoom-out.
  let clipperIntroPending = state.clipperAuto

  async function openClipper() {
    if (state.event) return
    const intro = clipperIntroPending
    clipperIntroPending = false
    evPrev = { jd: state.jd, daysPerSec: state.daysPerSec, mode: state.mode, playing: state.playing }
    if (phone()) quietMobile()
    state.catalogOpen = false
    state.detailOpen = false
    state.hudExpanded = false
    state.event = 'clipper'
    cvOpen = false
    state.mode = 'true'
    state.lookId = 'earth'
    state.selectedId = 'earth'
    state.jd = CLIP_JD - 10 * 60 / 86400 // 10 min before closest approach (3 Dec 2026 20:04 UTC)
    state.eventCam = intro ? 'earth' : 'close'
    state.daysPerSec = 10 / 86400
    rate.value = String(speedToSlider(state.daysPerSec))
    state.playing = false
    state.eventFollow = true
    evPhaseKey = intro ? 'pass' : ''
    evRateManual = false
    evCamManual = intro
    evRateSet = state.daysPerSec
    evPendingPlay = true
    evKey = ''
    detailKey = ''
    paintChrome()
    await world.enterClipper(intro ? { intro: true } : undefined)
    paintChrome()
  }

  function paintClipper(panel: HTMLElement, snap: Snapshot | null) {
    const lang = state.lang
    const ev = snap?.clipper
    const t = ev ? ev.t : (state.jd - CLIP_JD) * 86400
    let phase = CTIMELINE[0]
    for (const item of CTIMELINE) if (item.t <= t) phase = item
    const key = `clipper|${lang}|${phone()}`
    if (key !== evKey) {
      evKey = key
      const jumps: [string, string][] = [
        ['cevJStart', String(CV_MIN)],
        ['cevJFar', String(-3 * 3600)],
        ['cevJPass', String(-10 * 60)],
        ['cevJCa', '-30'],
        ['cevJAfter', String(3 * 3600)],
      ]
      const rates: [string, number][] = [
        [tx(lang, 'cevR1'), 1],
        ['1 s = 10 s', 10],
        ['1 s = 1 min', 60],
        ['1 s = 10 min', 600],
        ['1 s = 1 h', 3600],
      ]
      const steps: [string, number, string][] = [
        ['−1 h', -3600, '−1 h'],
        ['−1 min', -60, '−1 min'],
        ['+1 min', 60, '+1 min'],
        ['+1 h', 3600, '+1 h'],
      ]
      const ticks: [string, number][] = [
        ['cevJStart', CV_MIN],
        ['cevJFar', -3 * 3600],
        ['cevJCa', 0],
        ['cevJAfter', 3 * 3600],
      ]
      const src: [string, string][] = [
        ['NASA/JPL news, 25 Nov 2026', 'https://www.jpl.nasa.gov/news/nasas-europa-clipper-zooming-by-earth-on-way-to-jupiters-icy-moon/'],
        ['NASA Science · Earth flyby', 'https://science.nasa.gov/mission/europa-clipper/earth-flyby/'],
        ['JPL Horizons (-159)', 'https://ssd.jpl.nasa.gov/horizons/'],
      ]
      const expLabel = lang === 'es' ? 'Mostrar u ocultar detalles' : 'Show or hide details'
      panel.innerHTML = `
        <div class="cv-bar">
          <button type="button" class="cv-bar-main" data-act="cv-toggle" aria-label="${expLabel}">
            <strong>Europa Clipper</strong><b id="ev-t-bar" class="cv-bar-t"></b>
          </button>
          <button type="button" class="cv-bar-btn ev-play-mini" data-act="play" aria-label="play"></button>
          <button type="button" class="cv-bar-btn cv-chev" data-act="cv-toggle" aria-label="${expLabel}" title="${expLabel}"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <button type="button" class="cv-bar-btn" data-act="event-close" aria-label="${tx(lang, 'evClose')}" title="${tx(lang, 'evClose')}">×</button>
        </div>
        <div class="ev-head">
          <div><span class="ev-kicker">${tx(lang, Date.now() < CLIPPER_END ? 'cevKicker' : 'cevKickerPast')}</span><strong>${tx(lang, 'cevTitle')}</strong></div>
          <button type="button" class="icon" data-act="event-close" aria-label="${tx(lang, 'evClose')}" title="${tx(lang, 'evClose')}">×</button>
        </div>
        <div class="ev-timer">
          <b id="ev-t" class="ev-tbig"></b>
          <span id="ev-phase" class="ev-phase"></span>
          <button type="button" class="chip ev-play" data-act="play"></button>
        </div>
        <div class="cv-grid" id="cv-grid" role="group" aria-label="Telemetry">
          <div><span>${tx(lang, 'cevAlt')}</span><b id="cv-alt"></b></div>
          <div title="${tx(lang, 'cevSpeedT')}"><span>${tx(lang, 'cevSpeed')}</span><b id="cv-v"></b></div>
          <div title="${tx(lang, 'cevSunT')}"><span>${tx(lang, 'cevSun')}</span><b id="cv-sun"></b></div>
          <div title="${tx(lang, 'cevBoostT')}"><span>${tx(lang, 'cevBoost')}</span><b id="cv-boost"></b></div>
        </div>
        <div class="ev-ctl">
          <div class="ev-cams" role="group" aria-label="${tx(lang, 'evCamAria')}">
            <button type="button" class="chip" data-act="ev-cam" data-cam="close" title="${tx(lang, 'cevCamFollowAria')}">${tx(lang, 'cevCamFollow')}</button>
            <button type="button" class="chip" data-act="ev-cam" data-cam="earth" title="${tx(lang, 'cevCamEarthAria')}">${tx(lang, 'cevCamEarth')}</button>
            <button type="button" class="chip" data-act="ev-cam" data-cam="overview" title="${tx(lang, 'cevCamTrajAria')}">${tx(lang, 'cevCamTraj')}</button>
            <button type="button" class="chip" data-act="ev-cam" data-cam="helio" title="${tx(lang, 'cevCamHelioAria')}">${tx(lang, 'cevCamHelio')}</button>
          </div>
        </div>
        <details class="ev-info cv-more"${phone() ? '' : ' open'}>
          <summary>${tx(lang, 'cevMore')}</summary>
          <div class="ev-ctl">
          <div class="ev-steps" role="group" aria-label="${tx(lang, 'cevStepAria')}">${steps.map(([label, sec, k]) => `<button type="button" class="chip" data-act="ev-step" data-sec="${sec}" aria-label="${k}" title="${k}">${label}</button>`).join('')}</div>
          </div>
          <div class="ev-scrub">
          <input id="ev-scrub" type="range" min="0" max="1000" step="1" aria-label="${tx(lang, 'evScrubAria')}" />
          <div class="ev-ticks">${ticks.map(([k, sec], i) => {
            const f = cTimeToScrub(sec) * 100
            return `<i style="left:${f.toFixed(2)}%"></i><span class="${i % 2 ? 'lo' : 'hi'}${i === 0 ? ' first' : ''}${i === ticks.length - 1 ? ' last' : ''}" style="left:${f.toFixed(2)}%">${tx(lang, k)}</span>`
          }).join('')}</div>
        </div>
          <div class="ev-chips">${jumps.map(([k, s]) => `<button type="button" class="chip" data-act="ev-jump" data-sec="${s}">${tx(lang, k)}</button>`).join('')}<button type="button" class="chip" data-act="ev-jump" data-sec="now">${tx(lang, 'bevJNow')}</button></div>
          <div class="ev-chips">${rates.map(([label, r]) => `<button type="button" class="chip" data-act="ev-rate" data-rate="${r}">${label}</button>`).join('')}<button type="button" class="chip ev-follow" data-act="ev-follow">${tx(lang, 'evFollow')}</button></div>
        </details>
        <p class="ev-fine ev-honest">${phone() ? tx(lang, 'cevHonestShort') : tx(lang, 'cevHonest')}</p>
        <details class="ev-info">
          <summary>${tx(lang, 'cevInfo')}</summary>
          <ul>${['cevF1', 'cevF2', 'cevF3', 'cevF4'].map((k) => `<li>${tx(lang, k)}</li>`).join('')}</ul>
          <p class="ev-fine">${tx(lang, 'cevSources')}: ${src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</p>
          <p class="ev-fine ev-slip">${tx(lang, 'cevSlip')}</p>
        </details>`
    }
    const clk = bClock(t)
    ;(panel.querySelector('#ev-t') as HTMLElement).textContent = clk
    const tBar = panel.querySelector('#ev-t-bar') as HTMLElement | null
    if (tBar && tBar.textContent !== clk) tBar.textContent = clk
    const compact = phone() && !cvOpen
    panel.classList.toggle('cv-compact', compact)
    panel.querySelectorAll('.cv-chev').forEach((el) => el.setAttribute('aria-expanded', String(!compact)))
    const phaseText = t < CV_MIN + 1 ? tx(lang, 'cevPhaseBefore') : phase[lang]
    const ph = panel.querySelector('#ev-phase') as HTMLElement
    if (ph.textContent !== phaseText) ph.textContent = phaseText
    const playBtn = panel.querySelector('.ev-play') as HTMLElement
    const playingNow = state.playing || evPendingPlay
    const playText = playingNow ? `❚❚ ${tx(lang, 'pause')}` : `▶ ${tx(lang, 'play')}`
    if (playBtn.textContent !== playText) playBtn.textContent = playText
    playBtn.setAttribute('aria-label', playingNow ? tx(lang, 'pause') : tx(lang, 'play'))
    playBtn.classList.toggle('on', !playingNow)
    const miniBtn = panel.querySelector('.ev-play-mini') as HTMLElement | null
    if (miniBtn) {
      const mt = playingNow ? '❚❚' : '▶'
      if (miniBtn.textContent !== mt) miniBtn.textContent = mt
      miniBtn.setAttribute('aria-label', playingNow ? tx(lang, 'pause') : tx(lang, 'play'))
      miniBtn.classList.toggle('on', !playingNow)
    }
    const scrub = panel.querySelector('#ev-scrub') as HTMLInputElement
    if (!evDrag) scrub.value = String(Math.round(cTimeToScrub(t) * 1000))
    scrub.setAttribute('aria-valuetext', clk)
    panel.querySelectorAll('[data-act="ev-cam"]').forEach((el) => {
      const on = (el as HTMLElement).dataset.cam === state.eventCam
      el.classList.toggle('on', on)
      el.setAttribute('aria-pressed', String(on))
    })
    if (ev) {
      const set = (id: string, text: string) => {
        const e = panel.querySelector(id) as HTMLElement
        if (e.textContent !== text) e.textContent = text
      }
      set('#cv-alt', `${num(ev.altKm, lang, 0)} km`)
      set('#cv-v', `${num(ev.speedKms, lang, 2)} km/s`)
      set('#cv-sun', `${num(ev.sunKms, lang, 2)} km/s`)
      set('#cv-boost', `${ev.boostKms >= 0 ? '+' : '−'}${num(Math.abs(ev.boostKms), lang, 2)} km/s`)
    }
    panel.querySelectorAll('[data-act="ev-rate"]').forEach((el) => {
      const r = Number((el as HTMLElement).dataset.rate)
      el.classList.toggle('on', Math.abs(state.daysPerSec * 86400 - r) < 1e-6)
    })
    panel.querySelector('.ev-follow')?.classList.toggle('on', state.eventFollow)
  }

  function paintClipperLabels(snap: Snapshot) {
    const ev = snap.clipper
    const lang = state.lang
    if (!ev) {
      if (labelsEv.childElementCount) labelsEv.innerHTML = ''
      return
    }
    const want = new Set<string>(ev.pins.map((p) => p.key))
    labelsEv.querySelectorAll('.evtag').forEach((el) => {
      if (!want.has((el as HTMLElement).dataset.key || '')) el.remove()
    })
    const placed: { x: number; y: number; w: number }[] = []
    for (const p of ev.pins) {
      let el = labelsEv.querySelector(`[data-key="${p.key}"]`) as HTMLElement | null
      if (!el) {
        el = document.createElement('span')
        el.className = `evtag evtag-c${p.key}`
        el.dataset.key = p.key
        labelsEv.appendChild(el)
      }
      const text = p.key === 'ca' ? tx(lang, 'cevTagCa') : p.key === 'mars' ? tx(lang, 'cevTagMars') : p.key === 'launch' ? tx(lang, 'cevTagLaunch') : p.key === 'jupiter' ? tx(lang, 'cevTagJupiter') : tx(lang, 'cevTagClipper')
      if (el.textContent !== text) el.textContent = text
      const w = el.offsetWidth
      const x = Math.max(-6, Math.min(p.x, window.innerWidth - w - 16))
      const mt = parseFloat(getComputedStyle(el).marginTop) || 0
      let top = p.y + mt
      for (let k = 0; k < 4; k++) {
        const hit = placed.find((q) => Math.abs(q.y - top) < 23 && x < q.x + q.w + 4 && q.x < x + w + 4)
        if (!hit) break
        top = hit.y + 25
      }
      if (phone()) {
        // keep pins clear of the Back-to-the-Sun pill and the time bar
        const barH = parseFloat(root.style.getPropertyValue('--bar-h')) || 76
        top = Math.min(top, window.innerHeight - barH - 82 - mt)
      }
      placed.push({ x, y: top, w })
      el.style.transform = `translate(${x}px, ${top - mt}px)`
    }
  }

  function bClock(t: number): string {
    if (Math.abs(t) < 86400) return clock(t)
    const sign = t < 0 ? '−' : '+'
    const a = Math.floor(Math.abs(t) + 1e-3)
    const d = Math.floor(a / 86400)
    const h = Math.floor((a % 86400) / 3600)
    const m = Math.floor((a % 3600) / 60)
    return `T${sign}${d} d ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }

  function paintBepi(panel: HTMLElement, snap: Snapshot | null) {
    const lang = state.lang
    const ev = snap?.bepi
    const t = ev ? ev.t : (state.jd - BEPI_JD) * 86400
    let phase = BTIMELINE[0]
    for (const item of BTIMELINE) if (item.t <= t) phase = item
    const phaseText = t < 0 ? tx(lang, 'bevBefore') : t >= BT.science ? tx(lang, 'bevAfter') : phase[lang]
    const key = `bepi|${lang}|${phone()}`
    if (key !== evKey) {
      evKey = key
      const jumps: [string, string][] = [
        ['bevJInsert', String(-10 * 60)],
        ['bevJNow', 'now'],
        ['bevJMio', String(BT.mioSep - 15 * 60)],
        ['bevJMosif', String(BT.mosif - 15 * 60)],
        ['bevJFinal', String(BT.mpoFinal - 86400)],
      ]
      const rates: [string, number][] = [
        ['1 s = 1 min', 60],
        ['1 s = 30 min', 1800],
        [lang === 'es' ? '1 s = 6 h' : '1 s = 6 h', 21600],
      ]
      const steps: [string, number, string][] = [
        [lang === 'es' ? '−1 d' : '−1 d', -86400, `${tx(lang, 'bevStepM')} 1 ${lang === 'es' ? 'día' : 'day'}`],
        ['−1 h', -3600, `${tx(lang, 'bevStepM')} 1 h`],
        ['+1 h', 3600, `${tx(lang, 'bevStepP')} 1 h`],
        ['+1 d', 86400, `${tx(lang, 'bevStepP')} 1 ${lang === 'es' ? 'día' : 'day'}`],
      ]
      const ticks: [string, number][] = [
        ['bevTickBurn', 0],
        ['bevTickMio', BT.mioSep],
        ['bevTickMosif', BT.mosif],
        ['bevTickFinal', BT.mpoFinal],
        ['bevTickSci', BT.science],
      ]
      const src: [string, string][] = [
        ['ESA · arrival timeline', 'https://www.esa.int/media/bepicolombo-arrival-at-mercury-timeline'],
        ['ESA · entering orbit (19 Nov 2026)', 'https://www.esa.int/media/about-us/directorates/science/bepicolombo-entering-orbit-around-mercury'],
        ['ESA · latest updates', 'https://www.esa.int/cs/articles/about-us/directorates/science/bepicolombo/latest-updates-bepicolombo-s-arrival-at-mercury'],
        ['ESA · fact sheet', 'https://sci.esa.int/web/bepicolombo/-/47346-fact-sheet'],
        ['ESA · arrival media kit (PDF)', 'https://media.esa.int/global/public/common/document/2026/11/2026-07-bepicolombo-arrival-mediakit-final.pdf'],
        ['Nature, 21 Nov 2026', 'https://www.nature.com/articles/d41586-026-03803-8'],
      ]
      panel.innerHTML = `
        <div class="ev-head">
          <div><span class="ev-kicker">${tx(lang, 'bevKicker')}</span><strong>${tx(lang, 'bevTitle')}</strong></div>
          <button type="button" class="icon" data-act="event-close" aria-label="${tx(lang, 'evClose')}" title="${tx(lang, 'evClose')}">×</button>
        </div>
        <div class="ev-timer">
          <b id="ev-t" class="ev-tbig"></b>
          <span id="ev-phase" class="ev-phase"></span>
          <button type="button" class="chip ev-play" data-act="play"></button>
        </div>
        <div class="ev-ctl">
          <div class="ev-steps" role="group" aria-label="${tx(lang, 'evStepAria')}">${steps.map(([label, sec, k]) => `<button type="button" class="chip" data-act="ev-step" data-sec="${sec}" aria-label="${k}" title="${k}">${label}</button>`).join('')}</div>
          <div class="ev-cams" role="group" aria-label="${tx(lang, 'evCamAria')}"><button type="button" class="chip" data-act="ev-cam" data-cam="close" title="${tx(lang, 'evCamCloseAria')}">${tx(lang, 'evCamClose')}</button><button type="button" class="chip" data-act="ev-cam" data-cam="earth" title="${tx(lang, 'bevCamWideAria')}">${tx(lang, 'bevCamWide')}</button></div>
        </div>
        <div class="ev-scrub">
          <input id="ev-scrub" type="range" min="0" max="1000" step="1" aria-label="${tx(lang, 'evScrubAria')}" />
          <div class="ev-ticks">${ticks.map(([k, sec], i) => {
            const f = bTimeToScrub(sec) * 100
            return `<i style="left:${f.toFixed(2)}%"></i><span class="${i % 2 ? 'lo' : 'hi'}${i === 0 ? ' first' : ''}${i === ticks.length - 1 ? ' last' : ''}" style="left:${f.toFixed(2)}%">${tx(lang, k)}</span>`
          }).join('')}</div>
        </div>
        <p class="ev-meta" id="ev-meta"></p>
        <div class="ev-chips">${jumps.map(([k, s]) => `<button type="button" class="chip" data-act="ev-jump" data-sec="${s}">${tx(lang, k)}</button>`).join('')}${phone() ? '' : '</div>\n        <div class="ev-chips">'}${rates.map(([label, r]) => `<button type="button" class="chip" data-act="ev-rate" data-rate="${r}">${label}</button>`).join('')}<button type="button" class="chip ev-follow" data-act="ev-follow">${tx(lang, 'evFollow')}</button></div>
        <p class="ev-fine">${phone() ? tx(lang, 'bevWhenShort') : tx(lang, 'bevWhen')}</p>
        <p class="ev-fine ev-honest">${phone() ? tx(lang, 'bevHonestShort') : tx(lang, 'bevHonest')}</p>
        <details class="ev-info">
          <summary>${tx(lang, 'bevInfo')}</summary>
          <ul>${['bevF1', 'bevF2', 'bevF3', 'bevF4', 'bevF5', 'bevF6'].map((k) => `<li>${tx(lang, k)}</li>`).join('')}<li>${tx(lang, 'bevCapture')}</li></ul>
          <p class="ev-fine">${tx(lang, 'bevSources')}: ${src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</p>
          <p class="ev-fine ev-slip">${tx(lang, 'bevSlip')}</p>
        </details>`
    }
    ;(panel.querySelector('#ev-t') as HTMLElement).textContent = bClock(t)
    const playBtn = panel.querySelector('.ev-play') as HTMLElement
    const playingNow = state.playing || evPendingPlay
    const playText = playingNow ? `❚❚ ${tx(lang, 'pause')}` : `▶ ${tx(lang, 'play')}`
    if (playBtn.textContent !== playText) playBtn.textContent = playText
    playBtn.setAttribute('aria-label', playingNow ? tx(lang, 'pause') : tx(lang, 'play'))
    playBtn.classList.toggle('on', !playingNow)
    const scrub = panel.querySelector('#ev-scrub') as HTMLInputElement
    if (!evDrag) scrub.value = String(Math.round(bTimeToScrub(t) * 1000))
    scrub.setAttribute('aria-valuetext', bClock(t))
    panel.querySelectorAll('[data-act="ev-cam"]').forEach((el) => {
      const on = (el as HTMLElement).dataset.cam === state.eventCam
      el.classList.toggle('on', on)
      el.setAttribute('aria-pressed', String(on))
    })
    const ph = panel.querySelector('#ev-phase') as HTMLElement
    if (ph.textContent !== phaseText) ph.textContent = phaseText
    const meta = panel.querySelector('#ev-meta') as HTMLElement
    if (ev) {
      const who = ev.focus === 'stack' ? 'MPO + Mio' : ev.focus === 'mio' ? 'Mio' : 'MPO'
      let line = `${who} · ${tx(lang, 'bevAlt')} ${num(ev.altKm, lang, 0)} km · ${num(ev.speedKms, lang, 2)} km/s`
      if (t > BT.mosif) line += ` · ${tx(lang, 'bevMpoNow')} ≈ ${num(ev.mpoPeri, lang, 0)} × ${num(ev.mpoApo, lang, 0)} km`
      if (meta.textContent !== line) meta.textContent = line
    }
    panel.querySelectorAll('[data-act="ev-rate"]').forEach((el) => {
      const r = Number((el as HTMLElement).dataset.rate)
      el.classList.toggle('on', Math.abs(state.daysPerSec * 86400 - r) < 1e-6)
    })
    panel.querySelector('.ev-follow')?.classList.toggle('on', state.eventFollow)
  }

  function closeEvent() {
    if (!state.event) return
    world.exitEvent()
    state.event = null
    state.eventCam = 'close'
    evPendingPlay = false
    evDrag = null
    state.playing = false
    if (evPrev) {
      state.playing = evPrev.playing
      state.jd = evPrev.jd
      state.daysPerSec = evPrev.daysPerSec
      state.mode = evPrev.mode
    }
    rate.value = String(speedToSlider(state.daysPerSec))
    evPrev = null
    state.selectedId = 'sun'
    state.lookId = 'sun'
    detailKey = ''
    labelsEv.innerHTML = ''
    world.frameDistance(state.mode === 'true' ? 12 : Math.pow(40, 0.42))
  }

  function clock(t: number): string {
    const sign = t < 0 ? '−' : '+'
    const a = Math.floor(Math.abs(t) + 1e-3)
    const h = Math.floor(a / 3600)
    const m = Math.floor((a % 3600) / 60)
    const sec = a % 60
    return `T${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }

  const CLIPPER_END = CLIP_MS + 8 * 86400_000

  function paintEvent(snap: Snapshot | null) {
    const lang = state.lang
    const panel = root.querySelector('#evpanel') as HTMLElement
    const floatChip = root.querySelector('.evchip-float') as HTMLElement
    const row = root.querySelector('#ev-row') as HTMLElement
    const kind = state.event ? null : offeredKind()
    const offered = !!kind
    row.hidden = !offered
    floatChip.hidden = !offered
    if (kind) {
      const label = tx(lang, kind === 'clipper' ? 'cevChip' : kind === 'bepi' ? 'bevChip' : 'evChip')
      const note = tx(lang, kind === 'clipper' ? 'cevKicker' : kind === 'bepi' ? 'bevKicker' : 'evKicker')
      root.querySelectorAll('.evchip-label').forEach((el) => { if (el.textContent !== label) el.textContent = label })
      const n = row.querySelector('.ev-row-note') as HTMLElement
      if (n.textContent !== note) n.textContent = note
    }
    panel.hidden = !state.event
    panel.classList.toggle('cv-panel', state.event === 'clipper')
    if (!state.event) return
    if (state.event === 'clipper') {
      paintClipper(panel, snap)
      evShift(panel)
      return
    }
    if (state.event === 'bepi') {
      paintBepi(panel, snap)
      evShift(panel)
      return
    }
    const ev = snap?.event
    const t = ev ? ev.t : (state.jd - LAUNCH_JD) * 86400
    let phase = TIMELINE[0]
    for (const item of TIMELINE) if (item.t <= t) phase = item
    const phaseText = t < 0 ? tx(lang, 'evBefore') : t >= F15T.shipCatch ? tx(lang, 'evAfter') : phase[lang]
    const key = `${lang}|${phone()}`
    if (key !== evKey) {
      evKey = key
      const jumps: [string, number][] = [
        ['evLiftoff', -20],
        ['evBooster', F15T.boosterLandingBurn - 30],
        ['evOrbit', F15T.insertionStart + 600],
        ['evDeorbit', F15T.deorbitStart - 60],
        ['evShip', F15T.transonic - 20],
      ]
      const rates: [string, number][] = [
        [`1 s = ${lang === 'es' ? '10 s' : '10 s'}`, 10],
        [`1 s = 1 min`, 60],
        [`1 s = 5 min`, 300],
      ]
      const steps: [string, number, string][] = [
        ['−1 min', -60, 'evStepM60'],
        ['−10 s', -10, 'evStepM10'],
        ['+10 s', 10, 'evStepP10'],
        ['+1 min', 60, 'evStepP60'],
      ]
      const ticks: [string, number][] = [
        ['evTickLiftoff', 0],
        ['evTickBooster', F15T.boosterCatch],
        ['evTickOrbit', F15T.insertionStart],
        ['evTickDeorbit', F15T.deorbitStart],
        ['evTickShip', F15T.shipCatch],
      ]
      panel.innerHTML = `
        <div class="ev-head">
          <div><span class="ev-kicker">${tx(lang, state.eventOffered && !state.eventAuto ? 'evKicker' : 'evKickerPast')}</span><strong>${tx(lang, 'evTitle')}</strong></div>
          <button type="button" class="icon" data-act="event-close" aria-label="${tx(lang, 'evClose')}" title="${tx(lang, 'evClose')}">×</button>
        </div>
        <div class="ev-timer">
          <b id="ev-t" class="ev-tbig"></b>
          <span id="ev-phase" class="ev-phase"></span>
          <button type="button" class="chip ev-play" data-act="play"></button>
        </div>
        <div class="ev-ctl">
          <div class="ev-steps" role="group" aria-label="${tx(lang, 'evStepAria')}">${steps.map(([label, sec, k]) => `<button type="button" class="chip" data-act="ev-step" data-sec="${sec}" aria-label="${tx(lang, k)}" title="${tx(lang, k)}">${label}</button>`).join('')}</div>
          <div class="ev-cams" role="group" aria-label="${tx(lang, 'evCamAria')}"><button type="button" class="chip" data-act="ev-cam" data-cam="close" title="${tx(lang, 'evCamCloseAria')}">${tx(lang, 'evCamClose')}</button><button type="button" class="chip" data-act="ev-cam" data-cam="earth" title="${tx(lang, 'evCamEarthAria')}">${tx(lang, 'evCamEarth')}</button></div>
        </div>
        <div class="ev-scrub">
          <input id="ev-scrub" type="range" min="0" max="1000" step="1" aria-label="${tx(lang, 'evScrubAria')}" />
          <div class="ev-ticks">${ticks.map(([k, sec], i) => {
            const f = timeToScrub(sec) * 100
            return `<i style="left:${f.toFixed(2)}%"></i><span class="${i % 2 ? 'lo' : 'hi'}${i === 0 ? ' first' : ''}${i === ticks.length - 1 ? ' last' : ''}" style="left:${f.toFixed(2)}%">${tx(lang, k)}</span>`
          }).join('')}</div>
        </div>
        <p class="ev-meta" id="ev-meta"></p>
        <div class="ev-chips">${jumps.map(([k, s]) => `<button type="button" class="chip" data-act="ev-jump" data-sec="${s}">${tx(lang, k)}</button>`).join('')}${phone() ? '' : '</div>\n        <div class="ev-chips">'}${rates.map(([label, r]) => `<button type="button" class="chip" data-act="ev-rate" data-rate="${r}">${label}</button>`).join('')}<button type="button" class="chip ev-follow" data-act="ev-follow">${tx(lang, 'evFollow')}</button></div>
        <p class="ev-fine">${phone() ? tx(lang, 'evWindowShort') : tx(lang, 'evWindow')}</p>
        <p class="ev-fine ev-honest">${phone() ? tx(lang, 'evHonestShort') : tx(lang, 'evHonest')} ${phone() ? tx(lang, 'evPlumeShort') : tx(lang, 'evPlume')}</p>
        <p class="ev-fine ev-slip">${tx(lang, 'evSlip')}</p>`
    }
    ;(panel.querySelector('#ev-t') as HTMLElement).textContent = clock(t)
    const playBtn = panel.querySelector('.ev-play') as HTMLElement
    const playingNow = state.playing || evPendingPlay
    const playText = playingNow ? `❚❚ ${tx(lang, 'pause')}` : `▶ ${tx(lang, 'play')}`
    if (playBtn.textContent !== playText) playBtn.textContent = playText
    playBtn.setAttribute('aria-label', playingNow ? tx(lang, 'pause') : tx(lang, 'play'))
    playBtn.classList.toggle('on', !playingNow)
    const scrub = panel.querySelector('#ev-scrub') as HTMLInputElement
    if (!evDrag) scrub.value = String(Math.round(timeToScrub(t) * 1000))
    scrub.setAttribute('aria-valuetext', clock(t))
    panel.querySelectorAll('[data-act="ev-cam"]').forEach((el) => {
      const on = (el as HTMLElement).dataset.cam === state.eventCam
      el.classList.toggle('on', on)
      el.setAttribute('aria-pressed', String(on))
    })
    ;(panel.querySelector('#ev-phase') as HTMLElement).textContent = phaseText
    const meta = panel.querySelector('#ev-meta') as HTMLElement
    if (ev && t > 0 && t < F15T.shipCatch) {
      const ns = ev.shipLat >= 0 ? 'N' : 'S'
      const ew = ev.shipLon >= 0 ? 'E' : (lang === 'es' ? 'O' : 'W')
      meta.textContent = `${tx(lang, 'evShipLine')}: ${num(ev.shipAltKm, lang, 0)} km · ${num(Math.abs(ev.shipLat), lang, 1)}° ${ns}, ${num(Math.abs(ev.shipLon), lang, 1)}° ${ew}`
    } else {
      meta.textContent = 'Starbase, Pad 2 · 25.997° N, 97.158° ' + (lang === 'es' ? 'O' : 'W')
    }
    panel.querySelectorAll('[data-act="ev-rate"]').forEach((el) => {
      const r = Number((el as HTMLElement).dataset.rate)
      el.classList.toggle('on', Math.abs(state.daysPerSec * 86400 - r) < 1e-6)
    })
    panel.querySelector('.ev-follow')?.classList.toggle('on', state.eventFollow)
    evShift(panel)
  }

  /** Keep the event's subject centred in the part of the screen the panel and time bar leave free. */
  function evShift(panel: HTMLElement) {
    if (phone()) {
      const top = root.querySelector('.top') as HTMLElement
      panel.style.top = `${Math.round(top.getBoundingClientRect().bottom) + 4}px`
      panel.style.setProperty('--cv-top', panel.style.top)
    } else panel.style.top = ''
    // keep Earth centred in the part of the screen the panel and time bar leave free
    const W = window.innerWidth
    const H = window.innerHeight
    const pr = panel.getBoundingClientRect()
    let x0 = 0
    let y0 = pr.bottom
    let y1 = H
    if (phone()) {
      const fabs = root.querySelector('.fabs') as HTMLElement
      const fr = fabs.getBoundingClientRect()
      y1 = fr.height ? fr.top : (root.querySelector('#hud') as HTMLElement).getBoundingClientRect().top
    } else {
      x0 = pr.right
      const banner = (root.querySelector('#banner') as HTMLElement).getBoundingClientRect()
      y0 = banner.bottom
      y1 = (root.querySelector('#hud') as HTMLElement).getBoundingClientRect().top
    }
    const cx = (x0 + W) / 2 - W / 2
    const cy = (y0 + y1) / 2 - H / 2
    state.eventShift.x = Math.max(-W * 0.25, Math.min(W * 0.25, cx))
    state.eventShift.y = Math.max(-H * 0.25, Math.min(H * 0.25, cy))
    state.eventFree.w = Math.max(0.3, Math.min(1, (W - x0) / W))
    state.eventFree.h = Math.max(0.3, Math.min(1, (y1 - y0) / H))
  }

  function paintBepiLabels(snap: Snapshot) {
    const ev = snap.bepi
    const lang = state.lang
    if (!ev) {
      if (labelsEv.childElementCount) labelsEv.innerHTML = ''
      return
    }
    const close = ev.camM < 6000
    const stacked = ev.t < BT.mioSep
    // phones, close on the stack: one combined tag instead of three piled on a small screen
    const pins = phone() && close && stacked
      ? ev.pins.filter((p) => p.key === 'mpo').map((p) => ({ ...p, key: 'stack' as const }))
      : ev.pins
    const want = new Set<string>(pins.map((p) => p.key))
    labelsEv.querySelectorAll('.evtag').forEach((el) => {
      if (!want.has((el as HTMLElement).dataset.key || '')) el.remove()
    })
    const placed: { x: number; y: number; w: number }[] = []
    for (const p of pins) {
      let el = labelsEv.querySelector(`[data-key="${p.key}"]`) as HTMLElement | null
      if (!el) {
        el = document.createElement('span')
        el.className = `evtag evtag-b${p.key}`
        el.dataset.key = p.key
        labelsEv.appendChild(el)
      }
      let text = ''
      if (p.key === 'stack') text = close ? tx(lang, 'bevStackClose') : `${tx(lang, 'bevStack')} · ${num(ev.altKm, lang, 0)} km`
      else if (p.key === 'mio') text = close ? (stacked ? tx(lang, 'bevMioInside') : tx(lang, 'bevMioClose')) : tx(lang, 'bevMio')
      else if (p.key === 'mpo') text = close ? tx(lang, 'bevMpoClose') : tx(lang, 'bevMpo')
      else if (p.key === 'mosif') text = tx(lang, 'bevMosif')
      else if (p.key === 'orbitMio') text = tx(lang, 'bevOrbitMio')
      else text = ev.t >= BT.mpoFinal ? tx(lang, 'bevOrbitMpo') : tx(lang, 'bevOrbitMpoDesc')
      if (el.textContent !== text) el.textContent = text
      const w = el.offsetWidth
      const x = Math.max(-6, Math.min(p.x, window.innerWidth - w - 16))
      const mt = parseFloat(getComputedStyle(el).marginTop) || 0
      let top = p.y + mt
      for (let k = 0; k < 4; k++) {
        const hit = placed.find((q) => Math.abs(q.y - top) < 23 && x < q.x + q.w + 4 && q.x < x + w + 4)
        if (!hit) break
        top = hit.y + 25
      }
      placed.push({ x, y: top, w })
      el.style.transform = `translate(${x}px, ${top - mt}px)`
    }
  }

  function paintEventLabels(snap: Snapshot) {
    if (state.event === 'clipper') return paintClipperLabels(snap)
    if (state.event === 'bepi') return paintBepiLabels(snap)
    const ev = snap.event
    if (!state.event || !ev) {
      if (labelsEv.childElementCount) labelsEv.innerHTML = ''
      return
    }
    const lang = state.lang
    // zoomed out until Earth is a small disc: no Starbase/Ship tags parked on a dot (or near the Moon)
    const pins = ev.earthPx < 30 ? [] : ev.pins
    const want = new Set<string>(pins.map((p) => p.key))
    labelsEv.querySelectorAll('.evtag').forEach((el) => {
      if (!want.has((el as HTMLElement).dataset.key || '')) el.remove()
    })
    const placed: { x: number; y: number; w: number }[] = []
    for (const p of pins) {
      let el = labelsEv.querySelector(`[data-key="${p.key}"]`) as HTMLElement | null
      if (!el) {
        el = document.createElement('span')
        el.className = `evtag evtag-${p.key}`
        el.dataset.key = p.key
        labelsEv.appendChild(el)
      }
      let text = ''
      if (p.key === 'site') {
        text = ev.t >= F15T.shipCatch ? tx(lang, 'pinSiteDual') : ev.t >= F15T.boosterCatch && ev.t < F15T.boosterCatch + 3600 ? tx(lang, 'pinSiteBooster') : tx(lang, 'pinSite')
      } else if (p.key === 'ship') text = `${tx(lang, 'pinShip')} · ${num(ev.shipAltKm, lang, 0)} km`
      else if (p.key === 'booster') text = tx(lang, 'pinBooster')
      else if (p.key === 'stack') text = tx(lang, 'pinStack')
      else text = tx(lang, 'pinLeo')
      if (el.textContent !== text) el.textContent = text
      // keep the tag on screen: slide it left near the right edge (the marker stays where it is)
      const w = el.offsetWidth
      const x = Math.max(-6, Math.min(p.x, window.innerWidth - w - 16))
      // two vehicles on (nearly) the same spot: stack their tags instead of drawing one over the other
      const mt = parseFloat(getComputedStyle(el).marginTop) || 0 // site tag sits below its dot, others above
      let top = p.y + mt
      for (let k = 0; k < 4; k++) {
        const hit = placed.find((q) => Math.abs(q.y - top) < 23 && x < q.x + q.w + 4 && q.x < x + w + 4)
        if (!hit) break
        top = hit.y + 25
      }
      placed.push({ x, y: top, w })
      el.style.transform = `translate(${x}px, ${top - mt}px)`
    }
  }

  function setMode(mode: 'true' | 'study') {
    state.mode = mode
    try { localStorage.setItem('mm-mode', mode) } catch { /* ignore */ }
    state.lookId = 'sun'
    const dist = mode === 'true' ? 0.28 : Math.pow(40, 0.42)
    world.frameDistance(dist)
  }

  function applyPreset(id: string) {
    const au: Record<string, number> = { sun: 0.2, inner: 2.8, jup: 12, nep: 55, sedna: 160, oort: 7000 }
    if (id === 'oort') state.showOort = true
    state.lookId = 'sun'
    const d = au[id] ?? 1
    world.frameDistance(state.mode === 'true' ? d : id === 'sun' ? 0.2 : Math.pow(d, 0.42))
  }

  function paintChrome() {
    const lang = state.lang
    document.documentElement.lang = lang // 2026-11-10: lets ⌂ Menu pass the language back to the hub
    root.querySelectorAll('[data-t]').forEach((el) => {
      const key = (el as HTMLElement).dataset.t || ''
      el.textContent = tx(lang, key)
    })
    root.querySelector('[data-mode="true"]')!.textContent = tx(lang, 'true')
    root.querySelector('[data-mode="study"]')!.textContent = tx(lang, 'study')
    const layersBtn = root.querySelector('[data-act="layers"]') as HTMLButtonElement
    layersBtn.setAttribute('aria-label', tx(lang, 'layers'))
    layersBtn.classList.toggle('on', state.showLayers)
    ;(root.querySelector('#tiny-link') as HTMLAnchorElement).href = `https://tiny-worlds-sims.vercel.app/?lang=${lang}`
    root.querySelectorAll('[data-act="pea"]').forEach((el) => { el.textContent = tx(lang, 'pea') })
    root.querySelectorAll('[data-act="compare"]').forEach((el) => { el.textContent = tx(lang, 'compare') })
    root.querySelectorAll('[data-act="credits"]').forEach((el) => { el.textContent = tx(lang, 'credits') })
    root.querySelector('[data-act="lang"]')!.textContent = tx(lang, 'lang')
    const playing = state.playing
    root.querySelectorAll('.play-full').forEach((el) => {
      el.textContent = playing ? tx(lang, 'pause') : tx(lang, 'play')
    })
    root.querySelectorAll('.play-mini').forEach((el) => {
      el.textContent = playing ? '❚❚' : '▶'
      el.setAttribute('aria-label', playing ? tx(lang, 'pause') : tx(lang, 'play'))
    })
    const tipBtn = root.querySelector('[data-act="tip"]') as HTMLButtonElement
    tipBtn.textContent = 'i'
    tipBtn.setAttribute('aria-label', tx(lang, 'tip'))
    tipBtn.classList.toggle('on', state.showTip)
    root.querySelector('[data-act="today"]')!.textContent = tx(lang, 'today')
    const realtimeBtn = root.querySelector('[data-act="realtime"]') as HTMLButtonElement
    realtimeBtn.textContent = tx(lang, 'realtime')
    realtimeBtn.setAttribute('aria-label', tx(lang, 'realtimeAria'))
    realtimeBtn.title = tx(lang, 'realtimeAria')
    realtimeBtn.classList.toggle('on', isRealtime(state.daysPerSec))
    const stepTitle: Record<string, string> = {
      'minus-h': lang === 'es' ? 'Restar una hora' : 'Back one hour',
      'plus-h': lang === 'es' ? 'Sumar una hora' : 'Forward one hour',
      'minus-d': lang === 'es' ? 'Restar un día' : 'Back one day',
      'plus-d': lang === 'es' ? 'Sumar un día' : 'Forward one day',
      'minus-y': lang === 'es' ? 'Restar un año' : 'Back one year',
      'plus-y': lang === 'es' ? 'Sumar un año' : 'Forward one year',
    }
    const stepLbl: Record<string, string> = {
      'minus-d': `−1 ${tx(lang, 'stepD')}`, 'plus-d': `+1 ${tx(lang, 'stepD')}`,
      'minus-y': `−1 ${tx(lang, 'stepY')}`, 'plus-y': `+1 ${tx(lang, 'stepY')}`,
    }
    for (const [act, l] of Object.entries(stepLbl)) {
      const el = root.querySelector(`[data-act="${act}"]`)
      if (el && el.textContent !== l) el.textContent = l
    }
    const proBtn = root.querySelector('.top-actions [data-act="pro-open"]') as HTMLElement
    proBtn.textContent = isPro() ? `✓ ${tx(lang, 'proActive')}` : tx(lang, 'proTitle').replace(/^.* (Pro)$/, '$1')
    proBtn.classList.toggle('on', isPro())
    const cx = root.querySelector('.classroom-exit') as HTMLElement
    cx.hidden = !classroom
    cx.textContent = `× ${tx(lang, 'classroomExit')}`
    for (const [act, title] of Object.entries(stepTitle)) {
      const el = root.querySelector(`[data-act="${act}"]`) as HTMLButtonElement | null
      if (el) {
        el.title = title
        el.setAttribute('aria-label', title)
      }
    }
    root.querySelector('[data-act="open-catalog"]')!.textContent = tx(lang, 'catalog')
    root.querySelector('[data-act="open-detail"]')!.textContent = tx(lang, 'selected')
    const catMin = root.querySelector('#catalog [data-act="close-catalog"]') as HTMLElement | null
    if (catMin) {
      catMin.setAttribute('aria-label', tx(lang, 'minimize'))
      catMin.setAttribute('title', tx(lang, 'minimize'))
    }
    const evHidden = !!state.event
    const catPill = root.querySelector('#cat-pill') as HTMLButtonElement
    const detPill = root.querySelector('#det-pill') as HTMLButtonElement
    catPill.hidden = evHidden || state.catalogOpen
    detPill.hidden = evHidden || state.detailOpen
    const exp = tx(lang, 'expand')
    catPill.innerHTML = `${tx(lang, 'catalog')} <span aria-hidden="true">⌃</span>`
    catPill.setAttribute('aria-label', `${exp}: ${tx(lang, 'catalog')}`)
    const selName = bodyById(state.selectedId).name[lang]
    detPill.innerHTML = `${selName} <span aria-hidden="true">⌃</span>`
    detPill.setAttribute('aria-label', `${exp}: ${selName}`)
    requestAnimationFrame(syncBar)
    setTimeout(syncBar, 240)
    root.querySelector('[data-act="home"]')!.textContent = tx(lang, 'home')
    q.placeholder = tx(lang, 'search')
    root.querySelector('[data-mode="true"]')!.classList.toggle('on', state.mode === 'true')
    root.querySelector('[data-mode="study"]')!.classList.toggle('on', state.mode === 'study')
    root.classList.toggle('is-study', state.mode === 'study')
    const banner = root.querySelector('#banner') as HTMLElement
    banner.className = state.mode === 'study' ? 'banner study' : 'banner true'
    ;(banner.querySelector('.banner-full') as HTMLElement).textContent =
      state.mode === 'study' ? tx(lang, 'modeStudy') : tx(lang, 'modeTrue')
    ;(banner.querySelector('.banner-short') as HTMLElement).textContent =
      state.mode === 'study' ? tx(lang, 'modeStudyShort') : tx(lang, 'modeTrueShort')
    root.querySelector('#catalog')!.classList.toggle('open', state.catalogOpen)
    root.querySelector('#detail')!.classList.toggle('open', state.detailOpen)
    root.classList.toggle('panel-open', state.catalogOpen || state.detailOpen)
    root.classList.toggle('detail-open', state.detailOpen)
    root.classList.toggle('hud-open', state.hudExpanded || state.showTip)
    const hud = root.querySelector('#hud') as HTMLElement
    hud.classList.toggle('expanded', state.hudExpanded)
    if (state.catalogOpen && !catalogWasOpen) { list.scrollTop = 0; requestAnimationFrame(() => { list.scrollTop = 0 }) }
    catalogWasOpen = state.catalogOpen
    paintFilters()
    paintCatalog()
    paintLayers()
    paintPea()
    paintCompare()
    paintCredits()
    paintPresets()
    paintEvent(null)
    paintPro()
    document.documentElement.lang = lang
    document.title = lang === 'es' ? 'Sistema Solar — Micro Mundos' : 'Solar System — Tiny Worlds'
  }

  function paintFilters() {
    const host = root.querySelector('#filters') as HTMLElement
    host.innerHTML = FILTERS.map((f) => {
      const on = state.filter === f.id ? ' on' : ''
      return `<button type="button" class="chip${on}" data-filter="${f.id}">${state.lang === 'es' ? f.es : f.en}</button>`
    }).join('')
  }

  /** Free first (Sun, planets, Moon, Pluto, Ceres, Europa, Titan, Halley, zones), then two Pro teasers, then the rest. */
  const FREE_ORDER = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'ceres', 'europa', 'titan', 'halley', 'zone-belt', 'zone-trojans', 'zone-kuiper', 'zone-scattered', 'zone-oort']
  const TEASERS = ['io', 'enceladus']
  function catalogOrder<T extends { id: string }>(items: T[]): T[] {
    const rank = (b: T) => {
      const f = FREE_ORDER.indexOf(b.id)
      if (f >= 0) return f
      if (!isPro()) {
        const t = TEASERS.indexOf(b.id)
        if (t >= 0) return 100 + t
      }
      return 1000
    }
    return items.map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i).map((x) => x.b)
  }

  function paintCatalog() {
    const key = `${state.lang}|${state.filter}|${state.query}|${isPro()}`
    if (key === catalogKey) {
      list.querySelectorAll('.item').forEach((el) => {
        el.classList.toggle('on', (el as HTMLElement).dataset.id === state.selectedId)
      })
      return
    }
    catalogKey = key
    const nq = norm(state.query)
    const items = catalogOrder(BODIES.filter((b) => matchFilter(b, state.filter) && matchQuery(b, nq)))
    list.scrollTop = 0
    if (!items.length) {
      list.innerHTML = `<p class="empty">${tx(state.lang, 'empty')}</p>`
      return
    }
    list.innerHTML = items.map((b) => {
      const parent = b.parent ? bodyById(b.parent).name[state.lang] : ''
      const cat = CAT_LABEL[b.cat][state.lang]
      const on = b.id === state.selectedId ? ' on' : ''
      const mark = b.approxRadius || b.radiusKm == null && b.cat !== 'zone' && b.cat !== 'star' ? ' · ≈' : ''
      const lock = isLocked(b.id) ? ` <span class="pro-tag">${tx(state.lang, 'proBadge')}</span>` : ''
      return `<button type="button" class="item${on}${lock ? ' locked' : ''}" data-id="${b.id}">
        <span class="nm">${b.name[state.lang]}${mark}${lock}</span>
        <span class="meta">${cat}${parent ? ` · ${parent}` : ''}</span>
      </button>`
    }).join('')
  }

  function paintLayers() {
    const host = root.querySelector('#layers') as HTMLElement
    host.hidden = !state.showLayers
    const lang = state.lang
    const box = (key: 'showEcliptic' | 'showOrbits' | 'showBelt' | 'showKuiper' | 'showOort', label: string) =>
      `<label><input type="checkbox" data-layer="${key}" ${state[key] ? 'checked' : ''}/> ${tx(lang, label)}</label>`
    const pro = isPro()
    const lockTag = pro ? '' : ` <span class="pro-tag">${tx(lang, 'proBadge')}</span>`
    host.innerHTML = `<p class="menu-h">${tx(lang, 'menuEvents')}</p>
      <button type="button" class="menu-btn menu-ev" data-act="event-open-clipper">${tx(lang, 'cevChip')}</button>
      <button type="button" class="menu-btn menu-ev" data-act="event-open-bepi">${tx(lang, 'bevChip')}</button>
      <button type="button" class="menu-btn menu-ev" data-act="f15-open">${tx(lang, 'f15Replay')}</button>
      <p class="menu-h">${tx(lang, 'menuLayers')}</p>` + [
      box('showOrbits', 'orbits'),
      box('showEcliptic', 'ecliptic'),
      box('showBelt', 'belt'),
      box('showKuiper', 'kuiper'),
      box('showOort', 'oort'),
    ].join('') + `
      <p class="menu-h">${tx(lang, 'menuTools')}</p>
      <div class="menu-tools phone-only">
        <button type="button" class="menu-btn" data-act="pea">${tx(lang, 'pea')}</button>
        <button type="button" class="menu-btn" data-act="compare">${tx(lang, 'compare')}</button>
        <button type="button" class="menu-btn" data-act="credits">${tx(lang, 'credits')}</button>
      </div>
      <button type="button" class="menu-btn" data-act="sound">♪ ${tx(lang, 'soundLabel')}: ${tx(lang, soundMode() === 'space' ? 'soundSpace' : soundMode() === 'bass' ? 'soundBass' : 'soundOff')}</button>
      <button type="button" class="menu-btn" data-act="share">${tx(lang, 'share')}</button>
      <button type="button" class="menu-btn" data-act="classroom">${tx(lang, 'classroom')}${lockTag}</button>
      <button type="button" class="menu-btn menu-pro${pro ? ' on' : ''}" data-act="pro-open">${pro ? '✓ ' + tx(lang, 'proActive') : tx(lang, 'proTitle')}</button>
      <a class="menu-btn menu-tiny" href="https://tiny-worlds-sims.vercel.app/?lang=${lang}" rel="noopener" aria-label="${tx(lang, 'tinyAria')}">${tx(lang, 'menuTiny')}</a>`
  }

  function paintPresets() {
    const host = root.querySelector('#presets') as HTMLElement
    const lang = state.lang
    const items: [string, string][] = [
      ['sun', 'pSun'],
      ['inner', 'pInner'],
      ['jup', 'pJup'],
      ['nep', 'pNep'],
      ['sedna', 'pSedna'],
      ['oort', 'pOort'],
    ]
    host.innerHTML = `<span>${tx(lang, 'presets')}</span>` + items.map(([id, key]) =>
      `<button type="button" class="chip" data-preset="${id}">${tx(lang, key)}</button>`,
    ).join('')
  }

  function paintPea() {
    const host = root.querySelector('#pea') as HTMLElement
    host.hidden = !state.showPea
    if (!state.showPea) return
    const lang = state.lang
    const p = peaScale(state.peaMm)
    host.innerHTML = `
      <div class="sheet">
        <div class="panel-head"><strong>${tx(lang, 'peaTitle')}</strong><button type="button" data-act="close-overlay" class="icon">×</button></div>
        <p>${tx(lang, 'peaLead')}</p>
        <label class="slider">${tx(lang, 'peaSize')}: <b>${num(state.peaMm, lang, 1)} mm</b>
          <input id="pea-mm" type="range" min="5" max="20" step="0.1" value="${state.peaMm}" />
        </label>
        <div class="pea-figs">
          <div><span>${tx(lang, 'peaSun')}</span><strong>${num(p.sunM, lang, 2)} m</strong></div>
          <div><span>${tx(lang, 'peaNep')}</span><strong>${num(p.nepKm, lang, 2)} km</strong></div>
        </div>
        <p class="fine">${tx(lang, 'peaMyth')}</p>
      </div>`
  }

  function paintCompare() {
    const host = root.querySelector('#compare') as HTMLElement
    host.hidden = !state.showCompare
    if (!state.showCompare) return
    const lang = state.lang
    const bodies = BODIES.filter((b) => b.radiusKm && b.cat !== 'zone')
    const sun = bodyById('sun')
    const jup = bodyById('jupiter')
    const earth = bodyById('earth')
    let ref = sun
    let refPx = 200
    let pool = bodies
    if (state.compareMode === 'planets') {
      ref = jup
      refPx = 180
      pool = bodies.filter((b) => b.id !== 'sun')
    } else if (state.compareMode === 'small') {
      ref = earth
      refPx = 72
      pool = bodies.filter((b) => (b.radiusKm ?? 0) < 10000)
    }
    const pxPerKm = refPx / (2 * (ref.radiusKm || 1))
    const chips: CompareMode[] = ['all', 'planets', 'small']
    const chipLabel: Record<CompareMode, string> = {
      all: tx(lang, 'compareAll'),
      planets: tx(lang, 'comparePlanets'),
      small: tx(lang, 'compareSmall'),
    }
    const sorted = [...pool].sort((a, b) => (b.radiusKm ?? 0) - (a.radiusKm ?? 0))
    host.innerHTML = `
      <div class="sheet wide">
        <div class="panel-head"><strong>${tx(lang, 'compareTitle')}</strong><button type="button" data-act="close-overlay" class="icon">×</button></div>
        <p>${tx(lang, 'compareNote')}</p>
        <div class="filters">
          ${chips.map((c) => `<button type="button" class="chip${c === state.compareMode ? ' on' : ''}" data-cmp="${c}">${chipLabel[c]}</button>`).join('')}
        </div>
        <p class="fine">1 px = ${sci(1 / pxPerKm, lang, 3)} km</p>
        <div class="sizes">
          ${sorted.map((b) => {
            const d = Math.max(1, 2 * (b.radiusKm ?? 0) * pxPerKm)
            return `<button type="button" class="size" data-id="${b.id}" title="${b.name[lang]}">
              <i style="width:${d}px;height:${d}px;background:${dotColor(b)}"></i>
              <span>${b.name[lang]}</span>
            </button>`
          }).join('')}
        </div>
      </div>`
  }

  function paintCredits() {
    const host = root.querySelector('#credits') as HTMLElement
    host.hidden = !state.showCredits
    if (!state.showCredits) return
    const lang = state.lang
    host.innerHTML = `
      <div class="sheet">
        <div class="panel-head"><strong>${tx(lang, 'creditsTitle')}</strong><button type="button" data-act="close-overlay" class="icon">×</button></div>
        ${CREDITS[lang].map((p) => `<p>${p}</p>`).join('')}
      </div>`
  }

  function renderDetail() {
    const lang = state.lang
    const b = bodyById(state.selectedId)
    const cat = CAT_LABEL[b.cat][lang]
    const parent = b.parent ? bodyById(b.parent).name[lang] : ''
    const note = NOTES[b.note]?.[lang] ?? ''
    detail.innerHTML = `
      <div class="panel-head">
        <strong>${b.name[lang]}</strong>
        <button type="button" class="icon min-btn" data-act="close-detail" aria-label="${tx(lang, 'minimize')}" title="${tx(lang, 'minimize')}">⌄</button>
      </div>
      <p class="badge">${cat}${parent ? ` · ${parent}` : ''}${b.approxRadius ? ' · ≈' : ''}</p>
      <p class="blurb">${b.blurb[lang]}</p>
      ${isLocked(b.id) ? `<div class="pro-lock"><p>${tx(lang, 'proLocked')}</p><button type="button" class="pro-unlock" data-act="pro-open">${tx(lang, 'proSee')}</button></div>` : `
      <div class="actions">
        ${b.cat !== 'zone' && b.id !== 'sun' ? `<button type="button" data-act="approach">${tx(lang, 'approach')}</button>
        <button type="button" data-act="follow-orbit" aria-pressed="${state.lookId === b.id}">${tx(lang, 'followOrbit')}</button>` : b.cat !== 'zone' ? `<button type="button" data-act="approach">${tx(lang, 'approach')}</button>` : ''}
        <button type="button" data-act="${b.cat === 'zone' ? 'zone' : 'orbit'}">${b.cat === 'zone' ? tx(lang, 'zoneFrame') : tx(lang, 'orbit')}</button>
        ${b.id === 'zone-oort' ? `<button type="button" data-act="oort-far">${tx(lang, 'oortFar')}</button>` : ''}
      </div>
      <div class="facts" id="facts"></div>
      ${b.rings ? `<p class="fine">${b.rings.note[lang]}</p>` : ''}
      <p class="note">${note}</p>`}
    `
    detailKey = `${state.selectedId}|${lang}|${isPro()}`
  }

  function fillFacts(snap: Snapshot | null) {
    const followBtn = detail.querySelector('[data-act="follow-orbit"]') as HTMLButtonElement | null
    if (followBtn) {
      const on = state.lookId === state.selectedId && state.selectedId !== 'sun'
      followBtn.classList.toggle('on', on)
      followBtn.setAttribute('aria-pressed', String(on))
    }
    const host = detail.querySelector('#facts') as HTMLElement | null
    if (!host) return
    const lang = state.lang
    const b = bodyById(state.selectedId)
    const rows: string[] = []
    if (b.radiusKm == null && b.cat !== 'zone' && b.cat !== 'star') {
      rows.push(row(tx(lang, 'radius'), tx(lang, 'noSphere')))
    } else if (b.radiusKm != null) {
      const tag = b.approxRadius ? ` (${tx(lang, 'approx')})` : ''
      rows.push(row(tx(lang, 'radius'), `${formatKm(b.radiusKm, lang)}${tag}`))
    }
    if (b.eqRadiusKm) rows.push(row(tx(lang, 'radiusEq'), formatKm(b.eqRadiusKm, lang)))
    if (b.axes) rows.push(row(tx(lang, 'axes'), axesText(b.axes, lang)))
    if (b.massKg == null) {
      if (b.cat !== 'zone') rows.push(row(tx(lang, 'mass'), tx(lang, 'unknown')))
    } else {
      const tag = b.approxMass ? ` (${tx(lang, 'approx')})` : ''
      rows.push(row(tx(lang, 'mass'), `${sci(b.massKg, lang)} kg${tag}`))
    }
    if (b.gravityMs2 != null) {
      rows.push(row(tx(lang, 'gravity'), `${num(b.gravityMs2, lang, 2)} m/s²`, tx(lang, 'gravityNasa')))
    } else if (b.massKg && b.radiusKm) {
      rows.push(row(tx(lang, 'gravity'), `${num(surfaceGravity(b.massKg, b.radiusKm), lang, 3)} m/s²`, tx(lang, 'gravityNote')))
    }
    if (b.temp) rows.push(row(tx(lang, 'temp'), b.temp[lang]))
    if (b.obliquityDeg != null && !b.moon) {
      rows.push(row(tx(lang, 'obliquity'), `${num(b.obliquityDeg, lang, 2)}°`))
    }
    if (b.rotHours && !b.moon) {
      const retro = b.rotHours < 0 ? ` · ${tx(lang, 'retrograde')}` : ''
      rows.push(row(tx(lang, 'rotation'), `${num(Math.abs(b.rotHours), lang, 1)} ${tx(lang, 'hours')}${retro}`))
    }
    const f = snap?.facts
    if (f && b.cat !== 'zone') {
      rows.push(row(tx(lang, 'distSun'), formatAu(f.helioAu, lang)))
      rows.push(row(tx(lang, 'light'), formatLight(lightSeconds(f.lightAu), lang)))
      if (f.parentKm != null) rows.push(row(tx(lang, 'distParent'), formatKm(f.parentKm, lang)))
      if (f.a != null) {
        rows.push(row(tx(lang, 'semi'), f.unit === 'km' ? formatKm(f.a, lang) : formatAu(f.a, lang)))
      }
      if (f.e != null) rows.push(row(tx(lang, 'ecc'), num(f.e, lang, f.e < 0.01 ? 5 : 4)))
      if (f.iDeg != null) rows.push(row(tx(lang, 'inc'), `${num(f.iDeg, lang, 2)}°`))
      if (f.peri != null) rows.push(row(tx(lang, 'peri'), f.unit === 'km' ? formatKm(f.peri, lang) : formatAu(f.peri, lang)))
      if (f.apo != null) rows.push(row(tx(lang, 'apo'), f.unit === 'km' ? formatKm(f.apo, lang) : formatAu(f.apo, lang)))
      else if (f.hyperbolic) rows.push(row(tx(lang, 'apo'), lang === 'es' ? 'no hay: no está ligado' : 'none: not bound'))
      if (f.periodDays != null) rows.push(row(tx(lang, 'period'), formatDays(f.periodDays, lang)))
    }
    host.innerHTML = rows.join('')
  }

  function paintHud(snap: Snapshot | null) {
    const lang = state.lang
    const playing = state.playing
    root.querySelectorAll('.play-full').forEach((el) => {
      el.textContent = playing ? tx(lang, 'pause') : tx(lang, 'play')
    })
    root.querySelectorAll('.play-mini').forEach((el) => {
      el.textContent = playing ? '❚❚' : '▶'
    })
    const timeMode = isRealtime(state.daysPerSec) || Math.abs(state.daysPerSec) < 1 / 24 ? 'hms' : 'hm'
    const dateText = formatDate(state.jd, lang, timeMode)
    ;(root.querySelector('#date') as HTMLElement).textContent = dateText
    const speedText = `${tx(lang, 'perSec')} ${formatSpeed(state.daysPerSec, lang)}`
    ;(root.querySelector('#speed') as HTMLElement).textContent = speedText
    const realtimeBtn = root.querySelector('[data-act="realtime"]') as HTMLButtonElement | null
    realtimeBtn?.classList.toggle('on', isRealtime(state.daysPerSec))
    const look = bodyById(state.lookId)
    ;(root.querySelector('#look') as HTMLElement).textContent = `${tx(lang, 'looking')}: ${look.name[lang]}`
    ;(root.querySelector('#mini-date') as HTMLElement).textContent = `${dateText} · ${speedText}`
    ;(root.querySelector('#mini-look') as HTMLElement).textContent = look.name[lang]
    const dist = root.querySelector('#dist') as HTMLElement
    const light = root.querySelector('#light') as HTMLElement
    const cam = root.querySelector('#cam') as HTMLElement
    const bar = root.querySelector('#bar') as HTMLElement
    const lesson = root.querySelector('#lesson') as HTMLElement
    const warn = root.querySelector('#warn') as HTMLElement
    const miniMeta = root.querySelector('#mini-meta') as HTMLElement
    const tipMode = root.querySelector('#tip-mode') as HTMLElement
    const tipLesson = root.querySelector('#tip-lesson') as HTMLElement
    const tipLight = root.querySelector('#tip-light') as HTMLElement
    const tipWarn = root.querySelector('#tip-warn') as HTMLElement
    tipMode.textContent = state.mode === 'study' ? tx(lang, 'modeStudy') : tx(lang, 'modeTrue')
    tipLight.textContent = tx(lang, 'lightNorm')
    if (!snap) {
      dist.textContent = ''
      light.textContent = ''
      cam.textContent = ''
      bar.textContent = ''
      miniMeta.textContent = ''
      return
    }
    if (snap.facts) {
      const distText = formatAu(snap.facts.helioAu, lang)
      const lightText = formatLight(lightSeconds(snap.facts.lightAu), lang)
      dist.textContent = `${tx(lang, 'distSun')}: ${distText}`
      light.textContent = `${tx(lang, 'light')}: ${lightText}`
      miniMeta.textContent = `${distText} · ${lightText}`
    } else {
      dist.textContent = ''
      light.textContent = ''
      miniMeta.textContent = ''
    }
    if (snap.cameraTrueAu != null) {
      cam.textContent = `${tx(lang, 'distCam')}: ${formatAu(snap.cameraTrueAu, lang)}`
      if (snap.auPerPx) {
        const nice = niceScaleAu(snap.auPerPx, 120)
        bar.textContent = `${tx(lang, 'scalebar')}: ${formatAu(nice.au, lang)}`
        bar.style.setProperty('--bar', `${Math.max(24, Math.min(180, nice.px))}px`)
      }
      lesson.textContent = lessonFor(snap.cameraTrueAu, lang)
    } else {
      cam.textContent = ''
      bar.textContent = tx(lang, 'emptyScale')
      bar.style.removeProperty('--bar')
      lesson.textContent = lang === 'es'
        ? 'Las órbitas están comprimidas a propósito. Acércate a un cuerpo: su esfera y sus lunas siguen en kilómetros reales.'
        : 'Orbits are compressed on purpose. Approach a body: its sphere and its moons are still real kilometres.'
    }
    warn.hidden = !snap.standishOutside
    warn.textContent = snap.standishOutside ? tx(lang, 'standishWarn') : ''
    if (state.event) lesson.textContent = tx(lang, state.event === 'clipper' ? 'cevHonestShort' : state.event === 'bepi' ? 'bevHonestShort' : 'evHonest')
    tipLesson.textContent = lesson.textContent
    tipWarn.hidden = !snap.standishOutside
    tipWarn.textContent = snap.standishOutside ? tx(lang, 'standishWarn') : ''
  }

  function paintLabels(snap: Snapshot) {
    const lang = state.lang
    const want = new Set(snap.labels.map((l) => l.id))
    labels.querySelectorAll('.tag').forEach((el) => {
      if (!want.has((el as HTMLElement).dataset.id || '')) el.remove()
    })
    for (const pin of snap.labels) {
      let el = labels.querySelector(`[data-id="${pin.id}"]`) as HTMLButtonElement | null
      if (!el) {
        el = document.createElement('button')
        el.type = 'button'
        el.className = 'tag'
        el.dataset.id = pin.id
        el.addEventListener('click', () => select(pin.id))
        labels.appendChild(el)
      }
      const b = bodyById(pin.id)
      el.textContent = b.name[lang]
      el.classList.toggle('primary', pin.primary)
      el.style.transform = `translate(${pin.x}px, ${pin.y}px)`
    }
  }

  function sync(snap: Snapshot) {
    const lang = state.lang
    if (state.event) evAuto(false)
    if (evPendingPlay && (snap.event?.settled || snap.bepi?.settled || snap.clipper?.settled)) {
      evPendingPlay = false
      state.playing = true
    }
    paintEvent(snap)
    paintEventLabels(snap)
    root.classList.toggle('in-event', !!state.event)
    if (`${state.selectedId}|${lang}|${isPro()}` !== detailKey) renderDetail()
    fillFacts(snap)
    paintHud(snap)
    paintLabels(snap)
    paintCatalog()
    root.querySelector('#catalog')!.classList.toggle('open', state.catalogOpen)
    root.querySelector('#detail')!.classList.toggle('open', state.detailOpen)
    root.classList.toggle('panel-open', state.catalogOpen || state.detailOpen)
    root.classList.toggle('hud-open', state.hudExpanded || state.showTip)
    const hud = root.querySelector('#hud') as HTMLElement
    hud.classList.toggle('expanded', state.hudExpanded)
    root.querySelector('[data-act="tip"]')?.classList.toggle('on', state.showTip)
    root.querySelector('[data-act="layers"]')?.classList.toggle('on', state.showLayers)
    root.querySelector('#layers')!.toggleAttribute('hidden', !state.showLayers)
    root.querySelector('#tip')!.toggleAttribute('hidden', !state.showTip)
    root.querySelector('#pea')!.toggleAttribute('hidden', !state.showPea)
    root.querySelector('#compare')!.toggleAttribute('hidden', !state.showCompare)
    root.querySelector('#credits')!.toggleAttribute('hidden', !state.showCredits)
    if (state.showPea && !(root.querySelector('#pea-mm'))) paintPea()
  }

  paintChrome()
  renderDetail()
  if (state.eventAuto) void openEvent()
  else if (state.clipperAuto) void openClipper()
  else if (state.bepiAuto) void openBepi()
  else {
    try {
      const f = new URLSearchParams(location.search).get('focus')
      if (f && f !== 'sun' && BODIES.some((b) => b.id === f)) {
        select(f)
        if (phone()) state.detailOpen = false // shared link on a phone: show the sky first, the card is one tap away
      }
    } catch { /* ignore */ }
  }
  return { sync, paintChrome }
}

/** Axis strings are stored in Spanish; English gets the same numbers with English words and decimal points. */
function axesText(s: string, lang: Lang): string {
  if (lang === 'es') return s
  return s
    .replace('radios NASA', 'NASA radii')
    .replace('diámetros NASA', 'NASA diameters')
    .replace('ejes NASA', 'NASA axes')
    .replace('(falta el tercero)', '(third axis not published)')
    .replace('longitud', 'length')
    .replace('bilobulado', 'bilobed')
    .replace('núcleo', 'nucleus')
    .replace(/(\d),(\d)/g, '$1.$2')
}

function row(label: string, value: string, sub?: string) {
  return `<div class="row"><span>${label}</span><strong>${value}</strong>${sub ? `<em>${sub}</em>` : ''}</div>`
}

function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

function matchFilter(b: Body, f: string) {
  if (f === 'all') return true
  if (f === 'dwarf') return b.cat === 'dwarf' || b.cat === 'candidate'
  if (f === 'asteroid') return b.cat === 'asteroid' || b.cat === 'kbo'
  return b.cat === f
}

function matchQuery(b: Body, q: string) {
  if (!q) return true
  const blob = norm(`${b.name.es} ${b.name.en} ${b.id} ${b.search ?? ''} ${b.parent ?? ''}`)
  return blob.includes(q)
}

function sliderToSpeed(v: number): number {
  const t = v / 1000
  return Math.exp(Math.log(0.2) + t * (Math.log(36500) - Math.log(0.2)))
}

function speedToSlider(days: number): number {
  const t = (Math.log(days) - Math.log(0.2)) / (Math.log(36500) - Math.log(0.2))
  return Math.max(0, Math.min(1000, t * 1000))
}

function dotColor(b: Body): string {
  if (b.id === 'sun') return '#ffd27a'
  if (b.id === 'earth') return '#3c7dcc'
  if (b.id === 'mars') return '#c2653a'
  if (b.id === 'jupiter') return '#c9a27a'
  if (b.id === 'saturn') return '#e2c898'
  if (b.id === 'uranus') return '#b7e0dc'
  if (b.id === 'neptune') return '#3d5fbe'
  if (b.cat === 'comet') return '#8a8078'
  if (b.texture === 'ice' || b.texture === 'europa' || b.texture === 'enceladus') return '#d5e2ea'
  return '#b7aa9a'
}

function lessonFor(au: number, lang: Lang): string {
  if (lang === 'es') {
    if (au < 0.08) return 'Estás cerca de la fotosfera. El siguiente planeta, en escala real, queda muy lejos de este encuadre.'
    if (au < 1) return 'Escala real del sistema interior. Si el Sol se ve pequeño, los planetas son localizadores: su esfera aparece al acercarte.'
    if (au < 8) return 'Desde aquí la Tierra es un punto de pantalla, no un mundo. El vacío entre órbitas es el tamaño real.'
    if (au < 80) return 'Neptuno está a unas 30 UA. Un guisante-Tierra dejaría a Neptuno a kilómetros, no a palmos.'
    return 'Estás a escala de la nube exterior. Los planetas, si se ven, son solo localizadores.'
  }
  if (au < 0.08) return 'You are close to the photosphere. The next planet, at true scale, is far outside this frame.'
  if (au < 1) return 'True scale of the inner system. If the Sun looks small, planets are locators: the sphere appears when you approach.'
  if (au < 8) return 'From here Earth is a screen dot, not a world. The gap between orbits is the real size.'
  if (au < 80) return 'Neptune sits near 30 AU. A pea-sized Earth would leave Neptune kilometres away, not a few steps.'
  return 'You are at outer-cloud scale. Planets, if you can see them, are only locators.'
}
