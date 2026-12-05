/**
 * Europa Clipper's full heliocentric orbit (launch 14 Oct 2024 -> Mars flyby 1 Mar 2025 -> Earth flyby 3 Dec 2026 ->
 * Jupiter arrival Apr 2030). Real JPL Horizons state vectors (clipperHelio.ts), Sun-centred, J2000 ecliptic axes.
 * Between samples: cubic Hermite interpolation using the Horizons velocities (so the path has no corners).
 */
import { AU_KM } from '../kepler'
import { HELIO, JD_MARS_FLYBY } from './clipperHelio'
import { T0_JD } from './clipperMeta'

export { HELIO_REVISED, JD_MARS_FLYBY, R_MARS_KM } from './clipperHelio'
const N = HELIO.length / 7
const jdAt = (i: number) => HELIO[i * 7]
export const HELIO_JD0 = jdAt(0)
export const HELIO_JD1 = jdAt(N - 1)
export const HELIO_COUNT = N

/** Heliocentric position (km) and velocity (km/s) at a Julian date (UT). */
export function helioAt(jd: number): { p: [number, number, number]; v: [number, number, number] } {
  const t = Math.min(Math.max(jd, HELIO_JD0), HELIO_JD1)
  let lo = 0
  let hi = N - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (jdAt(mid) <= t) lo = mid
    else hi = mid
  }
  const a = lo * 7
  const b = (lo + 1) * 7
  const h = (HELIO[b] - HELIO[a]) * 86400
  const s = (t - HELIO[a]) * 86400 / h
  const s2 = s * s
  const s3 = s2 * s
  const h00 = 2 * s3 - 3 * s2 + 1
  const h10 = s3 - 2 * s2 + s
  const h01 = -2 * s3 + 3 * s2
  const h11 = s3 - s2
  const d00 = (6 * s2 - 6 * s) / h
  const d10 = 3 * s2 - 4 * s + 1
  const d01 = (-6 * s2 + 6 * s) / h
  const d11 = 3 * s2 - 2 * s
  const p: number[] = []
  const v: number[] = []
  for (let k = 0; k < 3; k++) {
    const p0 = HELIO[a + 1 + k]
    const p1 = HELIO[b + 1 + k]
    const v0 = HELIO[a + 4 + k]
    const v1 = HELIO[b + 4 + k]
    p.push(h00 * p0 + h10 * h * v0 + h01 * p1 + h11 * h * v1)
    v.push(d00 * p0 + d10 * v0 + d01 * p1 + d11 * v1)
  }
  return { p: p as [number, number, number], v: v as [number, number, number] }
}

/** The whole orbit as a dense polyline in AU (Hermite-sampled, at most `maxDays` between points) plus each point's JD. */
export function helioPolyline(maxDays = 0.5): { jd: number[]; au: Float64Array } {
  const jd: number[] = []
  for (let i = 0; i < N - 1; i++) {
    const a = jdAt(i)
    const b = jdAt(i + 1)
    const n = Math.max(1, Math.ceil((b - a) / maxDays))
    for (let k = 0; k < n; k++) jd.push(a + ((b - a) * k) / n)
  }
  jd.push(HELIO_JD1)
  const au = new Float64Array(jd.length * 3)
  jd.forEach((j, i) => {
    const p = helioAt(j).p
    au[i * 3] = p[0] / AU_KM
    au[i * 3 + 1] = p[1] / AU_KM
    au[i * 3 + 2] = p[2] / AU_KM
  })
  return { jd, au }
}

/** Dense enough for a close-up of the Earth (and Mars) flyby, sparse on the long cruise. Includes T0 exactly. */
export function helioMissionLine(): { jd: number[]; au: Float64Array } {
  const raw: number[] = []
  const push = (j: number) => {
    if (raw.length === 0 || Math.abs(raw[raw.length - 1] - j) > 1e-9) raw.push(j)
  }
  for (let i = 0; i < N - 1; i++) {
    const a = jdAt(i)
    const b = jdAt(i + 1)
    const mid = (a + b) / 2
    const dE = Math.abs(mid - T0_JD)
    const dM = Math.abs(mid - JD_MARS_FLYBY)
    let step = 0.25
    if (dE < 2 / 24 || dM < 1 / 24) step = 20 / 86400
    else if (dE < 1 || dM < 0.5) step = 2 / 1440
    else if (dE < 4 || dM < 4) step = 1 / 24
    const n = Math.max(1, Math.ceil((b - a) / step))
    for (let k = 0; k < n; k++) push(a + ((b - a) * k) / n)
  }
  push(HELIO_JD1)
  if (!raw.some((j) => Math.abs(j - T0_JD) < 1e-9)) raw.push(T0_JD)
  raw.sort((x, y) => x - y)
  const jd = raw.filter((j, i) => i === 0 || j - raw[i - 1] > 1e-9)
  const au = new Float64Array(jd.length * 3)
  jd.forEach((j, i) => {
    const p = helioAt(j).p
    au[i * 3] = p[0] / AU_KM
    au[i * 3 + 1] = p[1] / AU_KM
    au[i * 3 + 2] = p[2] / AU_KM
  })
  return { jd, au }
}

