/**
 * NASA Europa Clipper — Earth gravity-assist flyby, Thursday 3 Dec 2026 (temporary event).
 *
 * OFFICIAL (NASA/JPL):
 *   - JPL news release, "NASA's Europa Clipper Zooming by Earth on Way to Jupiter's Icy Moon", 25 Nov 2026
 *     (jpl.nasa.gov/news/nasas-europa-clipper-zooming-by-earth-on-way-to-jupiters-icy-moon/):
 *     closest approach "west of Africa at 3:14 p.m. EST" on Thu 3 Dec, within about 3,140 to 3,450 km
 *     (1,950 to 2,133 mi) of Earth; 6,000 kg (12,800 lb) spacecraft; Jupiter orbit insertion April 2030;
 *     all nine instruments on during the flyby. NASA does not state a speed gain.
 *   - NASA Science, "Earth Flyby" (science.nasa.gov/mission/europa-clipper/earth-flyby/): "about 2,000 miles
 *     (3,200 kilometers)", "change its path and increase its speed".
 *   - JPL Horizons object data for Europa Clipper (-159), revised 1 Dec 2026: "When arrays are deployed, the
 *     spacecraft will span 30.5 meters"; bus 3 × 4.7 × 4 m; solar arrays 2 × 14.2 × 4.1 m; dry mass 3,241 kg,
 *     propellant 2,750 kg.
 * FROM JPL HORIZONS (computed here, not stated by NASA): the trajectory itself. Horizons target -159, predicted
 *   trajectory trj_260808-270101-dco2612011602-EFB-FINAL-PRED-OD099, sampled every 5 min from 24 h before to 24 h
 *   after closest approach (`clipperData.ts`, made by `data-src/fetch_clipper.py`). The model interpolates it with
 *   cubic Hermite (position + velocity). Altitude = distance from Earth's centre − 6,371 km (the sim's Earth
 *   radius). Speed relative to Earth is Horizons' geocentric velocity; Sun-relative speed is Horizons' heliocentric
 *   speed. "Boost" = Sun-relative speed now − 24 h before closest approach.
 * ILLUSTRATIVE (ours): the spacecraft's attitude (arrays face the Sun, dish toward Earth) and the shapes of its
 *   parts; the predicted trajectory can still move slightly with a final correction.
 */
import { GEO, R_CA_KM, STEP_S, SUNSPEED, V_CA_KMS } from './clipperData'
export { cScrubToTime, cTimeToScrub, clipperPhase, TIMELINE } from './clipperMeta'
export type { ClipperCam, TimelineItem } from './clipperMeta'

/** Earth GM (km³/s²), JPL. */
export const MU_E = 398600.4418
/** Same radius as the Earth sphere in the sim (km). */
export const RE_KM = 6371

export { NASA_CA_MS, T0_JD, T0_MS, T_MAX, T_MIN } from './clipperMeta'
import { T_MIN, T_MAX } from './clipperMeta'

const N = GEO.length / 6

/** Closest approach, from Horizons. */
export const CA = {
  rKm: R_CA_KM,
  altKm: R_CA_KM - RE_KM,
  speedKms: V_CA_KMS,
}
/** Speed relative to Earth far from Earth: energy v∞² = v² − 2μ/r. */
export const V_INF = Math.sqrt(V_CA_KMS * V_CA_KMS - (2 * MU_E) / R_CA_KM)
/** Eccentricity of the hyperbola and the angle Earth bends the path through (2·asin(1/e)). */
export const ECC = 1 + (R_CA_KM * V_INF * V_INF) / MU_E
export const BEND_DEG = (2 * Math.asin(1 / ECC) * 180) / Math.PI

export interface State {
  p: [number, number, number] // km, Earth-centred, J2000 ecliptic axes
  v: [number, number, number] // km/s
}

/** Cubic Hermite state at mission time t (s from closest approach). Clamped to the table. */
export function stateAt(t: number): State {
  const tt = Math.min(Math.max(t, T_MIN), T_MAX - 1e-6)
  const x = (tt - T_MIN) / STEP_S
  const i = Math.min(N - 2, Math.floor(x))
  const u = x - i
  const u2 = u * u
  const u3 = u2 * u
  const h00 = 2 * u3 - 3 * u2 + 1
  const h10 = u3 - 2 * u2 + u
  const h01 = -2 * u3 + 3 * u2
  const h11 = u3 - u2
  const d00 = (6 * u2 - 6 * u) / STEP_S
  const d10 = (3 * u2 - 4 * u + 1)
  const d01 = (-6 * u2 + 6 * u) / STEP_S
  const d11 = (3 * u2 - 2 * u)
  const p: number[] = [0, 0, 0]
  const v: number[] = [0, 0, 0]
  const a = i * 6
  const b = (i + 1) * 6
  for (let k = 0; k < 3; k++) {
    const p0 = GEO[a + k]
    const p1 = GEO[b + k]
    const v0 = GEO[a + 3 + k]
    const v1 = GEO[b + 3 + k]
    p[k] = h00 * p0 + h10 * STEP_S * v0 + h01 * p1 + h11 * STEP_S * v1
    v[k] = d00 * p0 + d10 * v0 + d01 * p1 + d11 * v1
  }
  return { p: p as State['p'], v: v as State['v'] }
}

/** Sun-relative speed (km/s) at t, Catmull–Rom through Horizons' 5-minute heliocentric speeds. */
export function sunSpeedAt(t: number): number {
  const tt = Math.min(Math.max(t, T_MIN), T_MAX - 1e-6)
  const x = (tt - T_MIN) / STEP_S
  const i = Math.min(N - 2, Math.floor(x))
  const u = x - i
  const g = (k: number) => SUNSPEED[Math.min(N - 1, Math.max(0, k))]
  const p0 = g(i - 1)
  const p1 = g(i)
  const p2 = g(i + 1)
  const p3 = g(i + 2)
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
}

export const SUN_SPEED_BEFORE = SUNSPEED[0]
export const SUN_SPEED_AFTER = SUNSPEED[N - 1]

const r3 = (p: number[]) => Math.hypot(p[0], p[1], p[2])
export function distKm(t: number): number {
  return r3(stateAt(t).p)
}
export function altKm(t: number): number {
  return distKm(t) - RE_KM
}
export function speedKms(t: number): number {
  return r3(stateAt(t).v)
}

/** Orbit-plane normal at closest approach (unit, scene axes) and the direction of the perigee point. */
export function planeFrame(): { n: [number, number, number]; peri: [number, number, number] } {
  const s = stateAt(0)
  const c = [s.p[1] * s.v[2] - s.p[2] * s.v[1], s.p[2] * s.v[0] - s.p[0] * s.v[2], s.p[0] * s.v[1] - s.p[1] * s.v[0]]
  const m = r3(c)
  const rr = r3(s.p)
  return { n: [c[0] / m, c[1] / m, c[2] / m], peri: [s.p[0] / rr, s.p[1] / rr, s.p[2] / rr] }
}

/** Sample the whole table as a polyline (km, Earth-centred) every `stepS` seconds. */
export function trackPts(stepS: number, t0 = T_MIN, t1 = T_MAX): [number, number, number][] {
  const out: [number, number, number][] = []
  for (let t = t0; t <= t1 + 1e-6; t += stepS) out.push(stateAt(t).p)
  return out
}
