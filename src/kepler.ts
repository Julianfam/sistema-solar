import type { FixedOrbit } from './data/orbits'

/** IAU nominal astronomical unit (km). */
export const AU_KM = 149_597_870.7
/** Speed of light (km/s). */
export const C_KM_S = 299_792.458
/** Nominal solar radius (km), IAU 2015. */
export const SUN_RADIUS_KM = 695_700
/** Solar GM (km³/s²), JPL DE-consistent order of magnitude used only for g = GM/R². */
export const SUN_GM_KM3_S2 = 1.32712440018e11
/** Newtonian G (m³ kg⁻¹ s⁻²). */
export const G_SI = 6.6743e-11
/** JD of J2000.0 (TT noon). */
export const J2000_JD = 2_451_545.0
/** 2026-10-27 12:00 UTC, used by the orbital self-check. */
export const START_JD = 2_461_341.0

export function nowJd(): number {
  return Date.now() / 86_400_000 + 2_440_587.5
}
/** Standish & Williams table validity, used for the on-screen warning. */
export const STANDISH_JD_MIN = 2_378_497.5 // ~1800-01-01
export const STANDISH_JD_MAX = 2_469_807.5 // ~2050-01-01

/**
 * Study view: heliocentric radius r (AU) is drawn as r^STUDY_EXP.
 * Body radii and moon offsets stay in true AU. There is no single scale.
 */
export const STUDY_EXP = 0.42

export interface V3 {
  x: number
  y: number
  z: number
}

export const V0: V3 = { x: 0, y: 0, z: 0 }

export function add(a: V3, b: V3): V3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }
}
export function sub(a: V3, b: V3): V3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}
export function scale(a: V3, s: number): V3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s }
}
export function len(a: V3): number {
  return Math.hypot(a.x, a.y, a.z)
}
export function kmToAu(km: number): number {
  return km / AU_KM
}

export interface StandishRow {
  a0: number
  aD: number
  e0: number
  eD: number
  i0: number
  iD: number
  L0: number
  LD: number
  w0: number
  wD: number
  O0: number
  OD: number
}

/** Elements and rates, ecliptic J2000, valid 1800–2050. e-dot is per century, added directly (JPL convention). */
export const STANDISH: Record<string, StandishRow> = {
  mercury: {
    a0: 0.38709927, aD: 0.00000037, e0: 0.20563593, eD: 0.00001906,
    i0: 7.00497902, iD: -0.00594749, L0: 252.2503235, LD: 149472.67411175,
    w0: 77.45779628, wD: 0.16047689, O0: 48.33076593, OD: -0.12534081,
  },
  venus: {
    a0: 0.72333566, aD: 0.0000039, e0: 0.00677672, eD: -0.00004107,
    i0: 3.39467605, iD: -0.0007889, L0: 181.9790995, LD: 58517.81538729,
    w0: 131.60246718, wD: 0.00268329, O0: 76.67984255, OD: -0.27769418,
  },
  earth: {
    a0: 1.00000261, aD: 0.00000562, e0: 0.01671123, eD: -0.00004392,
    i0: -0.00001531, iD: -0.01294668, L0: 100.46457166, LD: 35999.37244981,
    w0: 102.93768193, wD: 0.32327364, O0: 0, OD: 0,
  },
  mars: {
    a0: 1.52371034, aD: 0.00001847, e0: 0.0933941, eD: 0.00007882,
    i0: 1.84969142, iD: -0.00813131, L0: -4.55343205, LD: 19140.30268499,
    w0: -23.94362959, wD: 0.44441088, O0: 49.55953891, OD: -0.29257343,
  },
  jupiter: {
    a0: 5.202887, aD: -0.00011607, e0: 0.04838624, eD: -0.00013253,
    i0: 1.30439695, iD: -0.00183714, L0: 34.39644051, LD: 3034.74612775,
    w0: 14.72847983, wD: 0.21252668, O0: 100.47390909, OD: 0.20469106,
  },
  saturn: {
    a0: 9.53667594, aD: -0.0012506, e0: 0.05386179, eD: -0.00050991,
    i0: 2.48599187, iD: 0.00193609, L0: 49.95424423, LD: 1222.49362201,
    w0: 92.59887831, wD: -0.41897216, O0: 113.66242448, OD: -0.28867794,
  },
  uranus: {
    a0: 19.18916464, aD: -0.00196176, e0: 0.04725744, eD: -0.00004397,
    i0: 0.77263783, iD: -0.00242939, L0: 313.23810451, LD: 428.48202785,
    w0: 170.9542763, wD: 0.40805281, O0: 74.01692503, OD: 0.04240589,
  },
  neptune: {
    a0: 30.06992276, aD: 0.00026291, e0: 0.00859048, eD: 0.00005105,
    i0: 1.77004347, iD: 0.00035372, L0: -55.12002969, LD: 218.45945325,
    w0: 44.96476227, wD: -0.32241464, O0: 131.78422574, OD: -0.00508664,
  },
}

export interface Classical {
  a: number
  e: number
  iDeg: number
  argPeriDeg: number
  nodeDeg: number
  Mdeg: number
  hyperbolic: boolean
  /** Sidereal period in days; null for hyperbolas. */
  periodDays: number | null
}

export function centuriesSinceJ2000(jd: number): number {
  return (jd - J2000_JD) / 36525
}

export function wrap180(deg: number): number {
  const x = (((deg + 180) % 360) + 360) % 360 - 180
  return x
}

export function eccentricAnomaly(M: number, e: number): number {
  let E = M + e * Math.sin(M)
  for (let k = 0; k < 40; k++) {
    const f = E - e * Math.sin(E) - M
    const fp = 1 - e * Math.cos(E)
    const d = f / fp
    E -= d
    if (Math.abs(d) < 1e-14) break
  }
  return E
}

export function hyperbolicAnomaly(M: number, e: number): number {
  let H = Math.asinh(M / Math.max(e, 1.0000001))
  for (let k = 0; k < 50; k++) {
    const f = e * Math.sinh(H) - H - M
    const fp = e * Math.cosh(H) - 1
    const d = f / fp
    H -= d
    if (Math.abs(d) < 1e-12) break
  }
  return H
}

/** JPL ecliptic rotation: x' toward perihelion, y' in the orbital plane. */
export function eclipticFromOrbital(
  x: number,
  y: number,
  argPeriDeg: number,
  iDeg: number,
  nodeDeg: number,
): V3 {
  const w = (argPeriDeg * Math.PI) / 180
  const I = (iDeg * Math.PI) / 180
  const O = (nodeDeg * Math.PI) / 180
  const cw = Math.cos(w)
  const sw = Math.sin(w)
  const cI = Math.cos(I)
  const sI = Math.sin(I)
  const cO = Math.cos(O)
  const sO = Math.sin(O)
  return {
    x: (cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y,
    y: (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y,
    z: sw * sI * x + cw * sI * y,
  }
}

export function standishAt(row: StandishRow, jd: number): Classical {
  const T = centuriesSinceJ2000(jd)
  const a = row.a0 + row.aD * T
  const e = row.e0 + row.eD * T
  const iDeg = row.i0 + row.iD * T
  const L = row.L0 + row.LD * T
  const wBar = row.w0 + row.wD * T
  const nodeDeg = row.O0 + row.OD * T
  const argPeriDeg = wBar - nodeDeg
  const Mdeg = wrap180(L - wBar)
  const nDeg = row.LD - row.wD
  const periodDays = 360 / (nDeg / 36525)
  return { a, e, iDeg, argPeriDeg, nodeDeg, Mdeg, hyperbolic: false, periodDays }
}

export function fixedAt(o: FixedOrbit, jd: number): Classical {
  const hyperbolic = o.hyperbolic === true || o.e >= 1 || o.aAu < 0
  let Mdeg = o.MDeg + o.nDegPerDay * (jd - o.epochJd)
  if (!hyperbolic) Mdeg = wrap180(Mdeg)
  const periodDays = hyperbolic ? null : 360 / o.nDegPerDay
  return {
    a: o.aAu,
    e: o.e,
    iDeg: o.iDeg,
    argPeriDeg: o.argPeriDeg,
    nodeDeg: o.nodeDeg,
    Mdeg,
    hyperbolic,
    periodDays,
  }
}

export function positionClassical(el: Classical): V3 {
  if (el.hyperbolic) {
    const M = (el.Mdeg * Math.PI) / 180
    const H = hyperbolicAnomaly(M, el.e)
    const a = Math.abs(el.a)
    const x = a * (el.e - Math.cosh(H))
    const y = a * Math.sqrt(el.e * el.e - 1) * Math.sinh(H)
    return eclipticFromOrbital(x, y, el.argPeriDeg, el.iDeg, el.nodeDeg)
  }
  const M = (el.Mdeg * Math.PI) / 180
  const E = eccentricAnomaly(M, el.e)
  const x = el.a * (Math.cos(E) - el.e)
  const y = el.a * Math.sqrt(Math.max(0, 1 - el.e * el.e)) * Math.sin(E)
  return eclipticFromOrbital(x, y, el.argPeriDeg, el.iDeg, el.nodeDeg)
}

export function sampleOrbit(el: Classical, limitAu = 400): V3[] {
  const pts: V3[] = []
  if (el.hyperbolic) {
    const a = Math.abs(el.a)
    const rOf = (H: number) => a * (el.e * Math.cosh(H) - 1)
    let Hmax = 1
    while (Hmax < 12 && rOf(Hmax) < limitAu) Hmax += 0.25
    const steps = 240
    for (let i = 0; i <= steps; i++) {
      const H = -Hmax + (2 * Hmax * i) / steps
      const x = a * (el.e - Math.cosh(H))
      const y = a * Math.sqrt(el.e * el.e - 1) * Math.sinh(H)
      pts.push(eclipticFromOrbital(x, y, el.argPeriDeg, el.iDeg, el.nodeDeg))
    }
    return pts
  }
  const steps = el.e > 0.85 ? 640 : el.e > 0.2 ? 320 : 180
  const yfac = Math.sqrt(Math.max(0, 1 - el.e * el.e))
  for (let i = 0; i <= steps; i++) {
    const E = (i / steps) * Math.PI * 2
    const x = el.a * (Math.cos(E) - el.e)
    const y = el.a * yfac * Math.sin(E)
    pts.push(eclipticFromOrbital(x, y, el.argPeriDeg, el.iDeg, el.nodeDeg))
  }
  return pts
}

export interface MoonEls {
  aKm: number
  e: number
  iDeg: number
  periodDays: number
  M0Deg: number
  epochJd: number
}

/** Relative vector, secondary minus primary, in AU. Inclination is to the parent's equator; obliquity then tilts that equator. Node is a fixed reference. */
export function moonRelativeAu(moon: MoonEls, obliquityDeg: number, jd: number): V3 {
  const Mdeg = moon.M0Deg + (360 / moon.periodDays) * (jd - moon.epochJd)
  const M = (((Mdeg % 360) + 360) % 360) * (Math.PI / 180)
  const E = eccentricAnomaly(M, moon.e)
  const aAu = moon.aKm / AU_KM
  const x = aAu * (Math.cos(E) - moon.e)
  const y = aAu * Math.sqrt(Math.max(0, 1 - moon.e * moon.e)) * Math.sin(E)
  const i = (moon.iDeg * Math.PI) / 180
  const ob = (obliquityDeg * Math.PI) / 180
  const yy = y * Math.cos(i)
  const zz = y * Math.sin(i)
  const y2 = yy * Math.cos(ob) - zz * Math.sin(ob)
  const z2 = yy * Math.sin(ob) + zz * Math.cos(ob)
  return { x, y: y2, z: z2 }
}

export function sampleMoonRelative(moon: MoonEls, obliquityDeg: number): V3[] {
  const pts: V3[] = []
  const steps = moon.e > 0.4 ? 240 : 96
  const aAu = moon.aKm / AU_KM
  const yfac = Math.sqrt(Math.max(0, 1 - moon.e * moon.e))
  const i = (moon.iDeg * Math.PI) / 180
  const ob = (obliquityDeg * Math.PI) / 180
  const ci = Math.cos(i)
  const si = Math.sin(i)
  const co = Math.cos(ob)
  const so = Math.sin(ob)
  for (let k = 0; k <= steps; k++) {
    const E = (k / steps) * Math.PI * 2
    const x = aAu * (Math.cos(E) - moon.e)
    const y = aAu * yfac * Math.sin(E)
    const yy = y * ci
    const zz = y * si
    pts.push({ x, y: yy * co - zz * so, z: yy * so + zz * co })
  }
  return pts
}

export function compressR(rAu: number): number {
  if (rAu <= 0) return 0
  return Math.pow(rAu, STUDY_EXP)
}

export function compressV(v: V3): V3 {
  const r = len(v)
  if (r < 1e-18) return { x: 0, y: 0, z: 0 }
  const s = compressR(r) / r
  return scale(v, s)
}

export function surfaceGravity(massKg: number, radiusKm: number): number {
  const r = radiusKm * 1000
  return (G_SI * massKg) / (r * r)
}

export function perihelionAu(el: Classical): number {
  if (el.hyperbolic) return Math.abs(el.a) * (el.e - 1)
  return el.a * (1 - el.e)
}

export function aphelionAu(el: Classical): number | null {
  if (el.hyperbolic) return null
  return el.a * (1 + el.e)
}

export function runSelfCheck(): string[] {
  const errors: string[] = []
  const fail = (m: string) => errors.push(m)
  const earth0 = standishAt(STANDISH.earth, J2000_JD)
  const p0 = positionClassical(earth0)
  const r0 = len(p0)
  if (Math.abs(r0 - 0.9833074348540426) > 1e-9) fail(`Earth J2000 r=${r0}`)
  const earth = standishAt(STANDISH.earth, START_JD)
  const r = len(positionClassical(earth))
  if (Math.abs(r - 0.9938627952113729) > 1e-9) fail(`Earth 2026 r=${r}`)
  const merc = STANDISH.mercury
  const rp = merc.a0 * (1 - merc.e0)
  if (Math.abs(rp - 0.3074977516112289) > 1e-12) fail(`Mercury q=${rp}`)
  const a = Math.abs(-1.27234500742808)
  const e = 1.201133796102373
  const q = a * (e - 1)
  if (Math.abs(q - 0.2559115812959116) > 1e-9) fail(`Oumuamua q=${q}`)
  if (!(compressR(1) === 1 && compressR(30) > compressR(1) && compressR(30) < 30)) {
    fail('compress')
  }
  const g = (SUN_GM_KM3_S2 * 1e9) / (SUN_RADIUS_KM * 1000) ** 2
  if (Math.abs(g - 274.2) > 0.5) fail(`sun g=${g}`)
  return errors
}
