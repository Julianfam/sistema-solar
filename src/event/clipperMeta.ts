/**
 * Europa Clipper flyby: constants that need no trajectory table (kept out of the main bundle's data weight).
 * `tests/clipper.unit.ts` checks T0_JD, T_MIN and T_MAX against `clipperData.ts`.
 */
/** Time zero: Horizons' minimum geocentric distance, JD (UT) = 2026-12-03 20:14:12 UT. */
export const T0_JD = 2461378.343194445
export const T0_MS = (T0_JD - 2440587.5) * 86_400_000
/** NASA's announced closest approach: 20:14 UTC (3:14 p.m. EST). */
export const NASA_CA_MS = Date.UTC(2026, 11, 3, 20, 14, 0)
/** The event is offered in the main UI until 11 Dec 2026 05:00 UTC; after that it stays in the menu as a replay. */
export const CLIPPER_OFFER_UNTIL_MS = Date.UTC(2026, 11, 11, 5, 0, 0)
/** Table span, seconds from closest approach (24 h before to 24 h after, 5 min steps). */
export const T_MIN = -87252
export const T_MAX = 85548

export type ClipperCam = 'follow' | 'earth' | 'overview' | 'helio'

/** Camera for a mission time (a user tap on a camera chip holds until the next jump). */
export function clipperPhase(t: number): { key: string; cam: ClipperCam } {
  if (t > -1800 && t < 1800) return { key: 'pass', cam: 'follow' }
  if (Math.abs(t) < 3 * 3600) return { key: 'near', cam: 'earth' }
  return { key: 'far', cam: 'overview' }
}

export interface TimelineItem {
  t: number
  en: string
  es: string
}

/** What is happening, in mission seconds (T0 = closest approach). Times other than T0 are from the Horizons table. */
export const TIMELINE: TimelineItem[] = [
  { t: -Infinity, en: 'Falling toward Earth from the south, 11.6 km/s relative to Earth', es: 'Cayendo hacia la Tierra desde el sur, a 11,6 km/s respecto a la Tierra' },
  { t: -3 * 3600, en: 'Earth’s gravity takes over: the path starts to bend', es: 'La gravedad terrestre toma el control: la trayectoria empieza a curvarse' },
  { t: -1800, en: 'Final half hour: the Earth fills the sky', es: 'Última media hora: la Tierra llena el cielo' },
  { t: -30, en: 'Closest approach, west of Africa', es: 'Máximo acercamiento, al oeste de África' },
  { t: 1800, en: 'Climbing away, 27° off its old heading and faster around the Sun', es: 'Alejándose, 27° fuera de su rumbo y más rápida alrededor del Sol' },
  { t: 3 * 3600, en: 'Outbound to Jupiter (orbit insertion April 2030)', es: 'Rumbo a Júpiter (inserción orbital en abril de 2030)' },
]

/** Piecewise scrub mapping: the 4 hours around closest approach take the middle 60% of the bar. */
const SCRUB: [number, number][] = [
  [T_MIN, 0],
  [-3 * 3600, 0.2],
  [3 * 3600, 0.8],
  [T_MAX, 1],
]
export function cTimeToScrub(t: number): number {
  if (t <= SCRUB[0][0]) return 0
  for (let i = 1; i < SCRUB.length; i++) {
    const [t1, f1] = SCRUB[i]
    const [t0, f0] = SCRUB[i - 1]
    if (t <= t1) return f0 + ((t - t0) / (t1 - t0)) * (f1 - f0)
  }
  return 1
}
export function cScrubToTime(f: number): number {
  if (f <= 0) return SCRUB[0][0]
  for (let i = 1; i < SCRUB.length; i++) {
    const [t1, f1] = SCRUB[i]
    const [t0, f0] = SCRUB[i - 1]
    if (f <= f1) return t0 + ((f - f0) / (f1 - f0)) * (t1 - t0)
  }
  return T_MAX
}

