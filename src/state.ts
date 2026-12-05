import { nowJd } from './kepler'
import type { Lang } from './types'
import { EVENT_EXPIRES_MS } from './event/flight15'
import { BEPI_EXPIRES_MS } from './event/bepi'
import { CLIPPER_OFFER_UNTIL_MS } from './event/clipperMeta'

export type Mode = 'true' | 'study'
export type CompareMode = 'all' | 'planets' | 'small'

export interface AppState {
  lang: Lang
  mode: Mode
  jd: number
  daysPerSec: number
  playing: boolean
  selectedId: string
  lookId: string
  hoverId: string | null
  showEcliptic: boolean
  showOrbits: boolean
  showBelt: boolean
  showKuiper: boolean
  showOort: boolean
  catalogOpen: boolean
  detailOpen: boolean
  showPea: boolean
  showCompare: boolean
  showCredits: boolean
  showLayers: boolean
  hudExpanded: boolean
  showTip: boolean
  filter: string
  query: string
  compareMode: CompareMode
  peaMm: number
  /** Temporary event currently open (Starship Flight 15 or BepiColombo at Mercury), or null. */
  event: 'flight15' | 'bepi' | 'clipper' | null
  /** Event entry is offered in the UI (until end of 16 Nov 2026 America/Bogota, or ?event=flight15). */
  eventOffered: boolean
  /** ?event=flight15 asked to open the event on load. */
  eventAuto: boolean
  /** BepiColombo event is offered (until science starts, 6 Apr 2027) — shown when Flight 15 is not. */
  bepiOffered: boolean
  /** ?event=bepicolombo asked to open that event on load. */
  bepiAuto: boolean
  /** Europa Clipper flyby event is offered (until 11 Dec 2026, or ?event=europa-clipper). */
  clipperOffered: boolean
  /** ?event=europa-clipper asked to open that event on load. */
  clipperAuto: boolean
  /** Camera follows the event automatically until the user drags or zooms. */
  eventFollow: boolean
  /** Event camera: close chase camera on the vehicle, or the wide Earth view. Not persisted. */
  eventCam: 'close' | 'earth' | 'overview' | 'helio'
  /** Screen-space shift (px) so Earth sits in the area not covered by the event panel and time bar. */
  eventShift: { x: number; y: number }
  /** Fraction of the screen (width, height) the event panel and time bar leave free. */
  eventFree: { w: number; h: number }
}

/** Opening speed: 1 s = 5 real days. Mercury circles the Sun in ~18 s and Earth in ~73 s: clear, smooth motion. */
export const AUTOPLAY_DAYS_PER_SEC = 5

/** The sim starts playing, unless the visitor asked for reduced motion or the link says ?paused=1. */
export function autoplay(): boolean {
  try {
    if (new URLSearchParams(location.search).get('paused') === '1') return false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  } catch {
    /* ignore */
  }
  return true
}

export function initialState(): AppState {
  let lang: Lang = 'en'
  let mode: Mode = 'true'
  let eventAuto = false
  let bepiAuto = false
  let clipperAuto = false
  try {
    const ev = new URLSearchParams(location.search).get('event')
    eventAuto = ev === 'flight15'
    bepiAuto = ev === 'bepicolombo' || ev === 'bepi'
    clipperAuto = ev === 'europa-clipper' || ev === 'clipper'
  } catch {
    /* ignore */
  }
  try {
    const ql = new URLSearchParams(location.search).get('lang') // 2026-11-10: ?lang= from the hub wins
    const l = (ql === 'en' || ql === 'es') ? ql : (localStorage.getItem('mm-lang') || localStorage.getItem('mm_lang'))
    const m = localStorage.getItem('mm-mode')
    if (l === 'en' || l === 'es') lang = l
    if (m === 'study' || m === 'true') mode = m
    const qm = new URLSearchParams(location.search).get('mode') // shared links carry the scale
    if (qm === 'study' || qm === 'true') mode = qm
  } catch {
    /* private mode */
  }
  return {
    lang,
    mode,
    jd: nowJd(),
    daysPerSec: AUTOPLAY_DAYS_PER_SEC,
    playing: autoplay(),
    selectedId: 'sun',
    lookId: 'sun',
    hoverId: null,
    showEcliptic: true,
    showOrbits: true,
    showBelt: true,
    showKuiper: true,
    showOort: false,
    catalogOpen: true,
    detailOpen: true,
    showPea: false,
    showCompare: false,
    showCredits: false,
    showLayers: false,
    hudExpanded: false,
    showTip: false,
    filter: 'all',
    query: '',
    compareMode: 'all',
    peaMm: 8,
    event: null,
    eventOffered: eventAuto || Date.now() < EVENT_EXPIRES_MS,
    eventAuto,
    bepiOffered: bepiAuto || Date.now() < BEPI_EXPIRES_MS,
    bepiAuto,
    clipperOffered: clipperAuto || Date.now() < CLIPPER_OFFER_UNTIL_MS,
    clipperAuto,
    eventFollow: true,
    eventCam: 'close',
    eventShift: { x: 0, y: 0 },
    eventFree: { w: 1, h: 1 },
  }
}
