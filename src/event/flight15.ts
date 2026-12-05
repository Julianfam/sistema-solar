/**
 * Starship Flight 15 — temporary event model (Nov 2026).
 *
 * OFFICIAL (spacex.com/launches/starship-flight-15, read 11 Nov 2026):
 *   window 13 Nov 2026 17:45–19:00 ET (22:45–00:00 UTC), ~275 km, ~14 orbits, >22 h,
 *   both stages return to Starbase for catch, and the event-time table used in TIMELINE.
 * APPROXIMATE (ours): inclination, ground track, ascent/booster/entry shapes.
 *   SpaceX has not published the inclination. We solve for the circular 275 km orbit
 *   (with J2 nodal drift) whose ground track brings the ship back over Pad 2 exactly at the
 *   official catch time when launched at window open. It is a physically consistent
 *   approximation, not the official ground track.
 */
import type { V3 } from '../kepler'

export const DEG = Math.PI / 180
export const RE_KM = 6371 // same mean radius as the Earth sphere in the sim
const RE_EQ_KM = 6378.137
const MU = 398600.4418 // km^3/s^2
const J2 = 1.08263e-3
export const ALT_KM = 275
const A_KM = RE_KM + ALT_KM
const OMEGA_E = 7.2921159e-5 // rad/s

/** Orbital Launch Pad 2 (Orbital Launch Mount B), Starbase, Boca Chica, Texas. Launch Library 2 pad 235. */
export const PAD2 = { lat: 25.99677, lon: -97.15799 }

/** Window open: 13 Nov 2026 22:45:00 UTC = 17:45 ET = 16:45 CT. */
export const LAUNCH_MS = Date.UTC(2026, 10, 13, 22, 45, 0)
export const LAUNCH_JD = LAUNCH_MS / 86_400_000 + 2_440_587.5
export const WINDOW_CLOSE_MS = Date.UTC(2026, 10, 14, 0, 0, 0)

/** Event visible in the main UI until the end of 16 Nov 2026 in America/Bogota (UTC-5) = 17 Nov 05:00 UTC. */
export const EVENT_EXPIRES_MS = Date.UTC(2026, 10, 17, 5, 0, 0)

/** SpaceX's official flight timeline (seconds after liftoff, "all times approximate"). */
export const T = {
  maxQ: 58,
  meco: 139,
  staging: 141,
  boostbackStart: 146,
  boostbackEnd: 182,
  boosterLandingBurn: 370,
  boosterCatch: 395,
  seco: 489,
  insertionStart: 1570,
  insertionEnd: 1590,
  deployStart: 2101,
  deployEnd: 4660,
  deorbitStart: 77757,
  deorbitEnd: 77767,
  entry: 79846,
  transonic: 80974,
  subsonic: 81013,
  shipLandingBurn: 81136,
  shipCatch: 81154,
}

export interface TimelineItem {
  t: number
  en: string
  es: string
  key?: string
}

export const TIMELINE: TimelineItem[] = [
  { t: 0, en: 'Liftoff', es: 'Despegue', key: 'liftoff' },
  { t: T.maxQ, en: 'Max Q', es: 'Max Q' },
  { t: T.staging, en: 'Hot-staging', es: 'Separación en caliente' },
  { t: T.boostbackStart, en: 'Super Heavy boostback burn', es: 'Encendido de regreso de Super Heavy' },
  { t: T.boostbackEnd, en: 'Super Heavy coasting back to the tower', es: 'Super Heavy regresa hacia la torre' }, // our label for the gap
  { t: T.boosterLandingBurn, en: 'Super Heavy landing burn', es: 'Encendido de aterrizaje de Super Heavy' },
  { t: T.boosterCatch, en: 'Super Heavy catch at Starbase (attempt)', es: 'Captura de Super Heavy en Starbase (intento)', key: 'booster' },
  { t: T.seco, en: 'Ship engine cutoff', es: 'Apagado de motores de la nave' },
  { t: T.insertionStart, en: 'Orbital insertion burn', es: 'Encendido de inserción orbital', key: 'orbit' },
  { t: T.deployStart, en: 'Deploying 26 Starlink V3', es: 'Despliegue de 26 Starlink V3' },
  { t: T.deployEnd, en: 'Payload deploy complete', es: 'Despliegue completo' },
  { t: 5266, en: 'Early Hawaii return check', es: 'Chequeo temprano de regreso (Hawái)' },
  { t: 26135, en: 'Mid Chile return check', es: 'Chequeo de regreso (Chile)' },
  { t: 74515, en: 'Final Hawaii return check', es: 'Chequeo final de regreso (Hawái)' },
  { t: T.deorbitStart, en: 'Deorbit burn', es: 'Encendido de reentrada', key: 'deorbit' },
  { t: T.entry, en: 'Ship entry', es: 'Reentrada de la nave' },
  { t: T.transonic, en: 'Ship transonic', es: 'Nave transónica' },
  { t: T.shipLandingBurn, en: 'Landing burn and flip', es: 'Encendido de aterrizaje y giro' },
  { t: T.shipCatch, en: 'Ship catch at Starbase (attempt)', es: 'Captura de la nave en Starbase (intento)', key: 'ship' },
]

// ---------- frames ----------

export function gmstRad(jd: number): number {
  const d = jd - 2451545
  const Tc = d / 36525
  const deg = 280.46061837 + 360.98564736629 * d + 0.000387933 * Tc * Tc
  return ((((deg % 360) + 360) % 360) * DEG)
}

export function geodeticToEcef(latDeg: number, lonDeg: number, rKm: number): V3 {
  const la = latDeg * DEG
  const lo = lonDeg * DEG
  return { x: rKm * Math.cos(la) * Math.cos(lo), y: rKm * Math.cos(la) * Math.sin(lo), z: rKm * Math.sin(la) }
}

export function ecefToLatLon(v: V3): { lat: number; lon: number; r: number } {
  const r = Math.hypot(v.x, v.y, v.z)
  return { lat: Math.asin(v.z / r) / DEG, lon: Math.atan2(v.y, v.x) / DEG, r }
}

function rotZ(v: V3, a: number): V3 {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: c * v.x - s * v.y, y: s * v.x + c * v.y, z: v.z }
}

export function ecefToEci(v: V3, jd: number): V3 {
  return rotZ(v, gmstRad(jd))
}
export function eciToEcef(v: V3, jd: number): V3 {
  return rotZ(v, -gmstRad(jd))
}

/**
 * Equatorial (true-of-date, no nutation) -> J2000 ecliptic, the sim's scene frame.
 * Uses mean obliquity of date and general precession in longitude; good to ~0.01°.
 */
export function eciToScene(v: V3, jd: number): V3 {
  const Tc = (jd - 2451545) / 36525
  const eps = (23.439291 - 0.0130042 * Tc) * DEG
  const ce = Math.cos(eps)
  const se = Math.sin(eps)
  const ecl = { x: v.x, y: v.y * ce + v.z * se, z: -v.y * se + v.z * ce }
  const p = ((5028.796195 * Tc + 1.1054348 * Tc * Tc) / 3600) * DEG
  return rotZ(ecl, -p)
}

export function ecefToScene(v: V3, jd: number): V3 {
  return eciToScene(ecefToEci(v, jd), jd)
}

// ---------- vehicle model ----------

const N0 = Math.sqrt(MU / (A_KM * A_KM * A_KM))

export interface Plan {
  iDeg: number
  q: number
  u0: number
  node0: number
  nodeRate: number
  uRate: number
  azDeg: number
  v0Rate: number
}

function makePlan(iDeg: number, q: number): Plan {
  const i = iDeg * DEG
  const phi = PAD2.lat * DEG
  // descending-latitude branch: heading east-southeast over the Gulf, like every Starbase launch so far
  const u0 = Math.PI - Math.asin(Math.min(1, Math.sin(phi) / Math.sin(i)))
  const dAlpha = Math.atan2(Math.cos(i) * Math.sin(u0), Math.cos(u0))
  const site = ecefToEci(geodeticToEcef(PAD2.lat, PAD2.lon, RE_KM), LAUNCH_JD)
  const alpha = Math.atan2(site.y, site.x)
  const node0 = alpha - dAlpha
  const k = 1.5 * J2 * (RE_EQ_KM / A_KM) ** 2
  const nodeRate = -k * N0 * Math.cos(i)
  const uRate = N0 * (1 + 0.5 * k * (4 * Math.cos(i) ** 2 - 1) + 0.5 * k * (3 * Math.cos(i) ** 2 - 1))
  // azimuth of the track at the pad (from north, clockwise)
  const az = Math.asin(Math.min(1, Math.cos(i) / Math.cos(phi)))
  const azDeg = 180 - az / DEG
  // Earth-surface speed along the track at the pad, as an angular rate about Earth's centre
  const v0Rate = OMEGA_E * Math.cos(phi) * Math.sin(azDeg * DEG)
  return { iDeg, q, u0, node0, nodeRate, uRate, azDeg, v0Rate }
}

function smooth(x: number): number {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}

/** Ship altitude (km) vs seconds after liftoff. Shape is ours; event times are SpaceX's. */
export function shipAltKm(t: number): number {
  if (t <= 0) return 0
  // slow first seconds (a heavy stack accelerating off the mount: ~25 m at 8 s, ~12 km at max Q)
  if (t < T.seco) return 190 * Math.sin(((t / T.seco) * Math.PI) / 2) ** 1.25 * (1 - Math.exp(-((t / 70) ** 2)))
  if (t < T.insertionEnd) return 190 + (ALT_KM - 190) * smooth((t - T.seco) / (T.insertionEnd - T.seco))
  if (t < T.deorbitEnd) return ALT_KM
  if (t < T.entry) return ALT_KM - (ALT_KM - ENTRY_KM) * smooth((t - T.deorbitEnd) / (T.entry - T.deorbitEnd))
  if (t < T.transonic) return TRANSONIC_KM + (ENTRY_KM - TRANSONIC_KM) * (1 - (t - T.entry) / (T.transonic - T.entry)) ** 1.3
  const fall = (x: number) => TRANSONIC_KM * (1 - (x - T.transonic) / (T.shipCatch - T.transonic)) ** 1.15
  if (t < T.shipLandingBurn) return fall(t)
  if (t < T.shipCatch) {
    // landing burn: slows from the belly-flop fall to rest on the tower (no hit at full speed)
    const D = T.shipCatch - T.shipLandingBurn
    const v0 = (fall(T.shipLandingBurn + 0.5) - fall(T.shipLandingBurn - 0.5)) * D
    return hermite((t - T.shipLandingBurn) / D, fall(T.shipLandingBurn), v0, 0, 0)
  }
  return 0
}

const ASC_P = 2.5
const ENTRY_KM = 100
const TRANSONIC_KM = 18
/** ~300 m/s ground speed at transonic, as an angular rate about Earth's centre. */
const W_TRANSONIC = 0.3 / RE_KM

function shipPhase(p: Plan, t: number): number {
  const ts = T.seco
  if (t <= 0) return 0
  if (t < ts) {
    const x = t / ts
    return p.v0Rate * t + ((p.uRate - p.v0Rate) * ts * x ** ASC_P) / ASC_P
  }
  const atSeco = p.v0Rate * ts + ((p.uRate - p.v0Rate) * ts) / ASC_P
  if (t < T.entry) return atSeco + p.uRate * (t - ts)
  const atEntry = atSeco + p.uRate * (T.entry - ts)
  // entry -> transonic: rate falls from orbital to ~300 m/s (+ the pad's own Earth-rotation rate)
  const D1 = T.transonic - T.entry
  const w1 = p.v0Rate + W_TRANSONIC
  const tau = Math.min(1, (t - T.entry) / D1)
  const ph1 = w1 * D1 * tau + ((p.uRate - w1) * D1 * (1 - (1 - tau) ** (p.q + 1))) / (p.q + 1)
  if (t < T.transonic) return atEntry + ph1
  // transonic -> catch: linear slow-down to rest on the tower
  const D2 = T.shipCatch - T.transonic
  const x = Math.min(1, (t - T.transonic) / D2)
  return atEntry + ph1 + p.v0Rate * D2 * x + W_TRANSONIC * D2 * (x - (x * x) / 2)
}

function shipEciRaw(p: Plan, t: number): V3 {
  const u = p.u0 + shipPhase(p, t)
  const node = p.node0 + p.nodeRate * Math.max(0, t)
  const i = p.iDeg * DEG
  const r = RE_KM + shipAltKm(t)
  const cu = Math.cos(u)
  const su = Math.sin(u)
  const cO = Math.cos(node)
  const sO = Math.sin(node)
  const ci = Math.cos(i)
  const si = Math.sin(i)
  return { x: r * (cO * cu - sO * su * ci), y: r * (sO * cu + cO * su * ci), z: r * su * si }
}

function jdAt(t: number): number {
  return LAUNCH_JD + t / 86400
}

function angleBetween(a: V3, b: V3): number {
  const d = (a.x * b.x + a.y * b.y + a.z * b.z) / (Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z))
  return Math.acos(Math.max(-1, Math.min(1, d)))
}

/** Landing miss (km on the ground) for a plan, split into along/cross components in ECEF. */
function miss(p: Plan): { km: number; ll: { lat: number; lon: number } } {
  const e = eciToEcef(shipEciRaw(p, T.shipCatch), jdAt(T.shipCatch))
  const ll = ecefToLatLon(e)
  const site = geodeticToEcef(PAD2.lat, PAD2.lon, RE_KM)
  return { km: angleBetween(e, site) * RE_KM, ll }
}

/** Find inclination and entry-deceleration shape so the modelled track ends on Pad 2 at the official catch time. */
export function solvePlan(): { plan: Plan; missKm: number } {
  let best = { iDeg: 27, q: 1, km: Infinity }
  for (let iDeg = 26.05; iDeg <= 40; iDeg += 0.05) {
    for (let q = 0.1; q <= 6; q += 0.05) {
      const m = miss(makePlan(iDeg, q)).km
      if (m < best.km) best = { iDeg, q, km: m }
    }
  }
  // refine
  let step = 0.025
  let { iDeg, q } = best
  for (let k = 0; k < 60; k++) {
    let improved = false
    for (const [di, dq] of [[step, 0], [-step, 0], [0, step], [0, -step], [step, step], [-step, -step], [step, -step], [-step, step]]) {
      const ni = iDeg + di
      const nq = q + dq
      if (ni <= 26.0 || nq <= 0.05) continue
      const m = miss(makePlan(ni, nq)).km
      if (m < best.km) {
        best = { iDeg: ni, q: nq, km: m }
        iDeg = ni
        q = nq
        improved = true
      }
    }
    if (!improved) step /= 2
  }
  return { plan: makePlan(best.iDeg, best.q), missKm: best.km }
}

export function missReport(p: Plan) {
  return miss(p)
}

export interface Model {
  plan: Plan
  missKm: number
  stage: { downKm: number; altKm: number }
  /** Ship position, km, scene (J2000 ecliptic) axes, Earth-centred. */
  ship(t: number): V3
  /** Super Heavy position, km, scene axes, Earth-centred. */
  booster(t: number): V3
  /** Ship sub-point (lat, lon). */
  shipLatLon(t: number): { lat: number; lon: number; altKm: number }
  /** Pad 2 in scene axes at absolute JD. */
  site(jd: number): V3
}

/** Cubic Hermite: value at s in [0,1] from (p0, slope m0) to (p1, slope m1); slopes are per whole span. */
function hermite(s: number, p0: number, m0: number, p1: number, m1: number): number {
  const s2 = s * s
  const s3 = s2 * s
  return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * m1
}

const G_KM = 0.0098 // km/s²
/** Landing burn: starts ~1 km downrange of the tower, ~3.75 km up, falling at ~300 m/s. */
const B_LB_DOWN = 1.0
const B_LB_VDOWN = -0.03
const B_LB_ALT = 3.75
const B_LB_VALT = -0.3

/**
 * Super Heavy after hot-staging, approximate shape (ours), on the official times: keeps the stack's
 * velocity at separation (no jump), coasts ballistically while it flips, the boostback burn
 * (2:26–3:02) reverses its downrange speed, then a drag-shaped arc brings it back over the tower,
 * and the landing burn (6:10) slows it to rest in the chopsticks at 6:35. Position and velocity
 * are continuous everywhere. (downKm, altKm) are measured from the pad along the launch azimuth;
 * vd0/vh0 are the stack's downrange/vertical speed at separation (km/s).
 */
export function boosterAfterStaging(t: number, d0: number, h0: number, vd0 = 1.08, vh0 = 0.56): { downKm: number; altKm: number } {
  if (t <= T.staging) return { downKm: d0, altKm: h0 }
  if (t >= T.boosterCatch) return { downKm: 0, altKm: 0 }
  const tb0 = T.boostbackStart - T.staging // flip, unpowered
  const tb = T.boostbackEnd - T.boostbackStart // boostback burn
  const tc = T.boosterLandingBurn - T.boostbackEnd // coast back
  const tl = T.boosterCatch - T.boosterLandingBurn // landing burn
  // downrange speed after boostback: chosen so the coast is a smooth drag-like slow-down onto the
  // landing-burn point (coast slope 1.5× the average): solves d(boostbackEnd) consistently
  const c = d0 + vd0 * tb0 + (vd0 * tb) / 2
  const k = (1.5 * tb) / (2 * tc)
  const dEnd = (c + k * B_LB_DOWN) / (1 + k)
  const vRet = (1.5 * (B_LB_DOWN - dEnd)) / tc
  const acc = (vRet - vd0) / tb
  const hb = (x: number) => h0 + vh0 * x - 0.5 * G_KM * x * x // ballistic until boostback ends
  const tbe = tb0 + tb
  if (t < T.boostbackEnd) {
    const x = t - T.staging
    const down = x <= tb0 ? d0 + vd0 * x : d0 + vd0 * x + 0.5 * acc * (x - tb0) ** 2
    return { downKm: down, altKm: hb(x) }
  }
  if (t < T.boosterLandingBurn) {
    const s = (t - T.boostbackEnd) / tc
    const vhEnd = vh0 - G_KM * tbe
    return {
      downKm: hermite(s, dEnd, vRet * tc, B_LB_DOWN, B_LB_VDOWN * tc),
      altKm: hermite(s, hb(tbe), vhEnd * tc, B_LB_ALT, B_LB_VALT * tc),
    }
  }
  const s = (t - T.boosterLandingBurn) / tl
  return {
    downKm: hermite(s, B_LB_DOWN, B_LB_VDOWN * tl, 0, 0),
    altKm: hermite(s, B_LB_ALT, B_LB_VALT * tl, 0, 0),
  }
}

export function createModel(): Model {
  const { plan, missKm } = solvePlan()
  const az = plan.azDeg * DEG
  const lat = PAD2.lat * DEG
  const lon = PAD2.lon * DEG
  // local east/north/up at the pad (ECEF)
  const up = geodeticToEcef(PAD2.lat, PAD2.lon, 1)
  const east = { x: -Math.sin(lon), y: Math.cos(lon), z: 0 }
  const north = { x: -Math.sin(lat) * Math.cos(lon), y: -Math.sin(lat) * Math.sin(lon), z: Math.cos(lat) }
  const dir = {
    x: east.x * Math.sin(az) + north.x * Math.cos(az),
    y: east.y * Math.sin(az) + north.y * Math.cos(az),
    z: east.z * Math.sin(az) + north.z * Math.cos(az),
  }
  const padEcef = geodeticToEcef(PAD2.lat, PAD2.lon, RE_KM)

  // Final few minutes: pull exactly onto the pad (residual of the solve, normally < 1 km).
  const endEcef = eciToEcef(shipEciRaw(plan, T.shipCatch), jdAt(T.shipCatch))
  const fix = { x: padEcef.x - endEcef.x, y: padEcef.y - endEcef.y, z: padEcef.z - endEcef.z }

  const stageEcef = eciToEcef(shipEciRaw(plan, T.staging), jdAt(T.staging))
  const stageDown = angleBetween(stageEcef, padEcef) * RE_KM
  const stageAlt = shipAltKm(T.staging)

  // stack speed at separation along the launch azimuth (downrange) and up, from the ascent shape
  const downAt = (t: number) => angleBetween(eciToEcef(shipEciRaw(plan, t), jdAt(t)), padEcef) * RE_KM
  const stageVd = downAt(T.staging + 0.5) - downAt(T.staging - 0.5)
  const stageVh = shipAltKm(T.staging + 0.5) - shipAltKm(T.staging - 0.5)
  function boosterRaw(t: number): V3 {
    const b = boosterAfterStaging(t, stageDown, stageAlt, stageVd, stageVh)
    // great-circle downrange from the pad, then lift
    const ang = b.downKm / RE_KM
    const r = RE_KM + b.altKm
    return {
      x: (up.x * Math.cos(ang) + dir.x * Math.sin(ang)) * r,
      y: (up.y * Math.cos(ang) + dir.y * Math.sin(ang)) * r,
      z: (up.z * Math.cos(ang) + dir.z * Math.sin(ang)) * r,
    }
  }
  const sepRaw = boosterRaw(T.staging + 1e-6)
  const sepOff = { x: stageEcef.x - sepRaw.x, y: stageEcef.y - sepRaw.y, z: stageEcef.z - sepRaw.z }

  function shipEcef(t: number): V3 {
    if (t <= 0) return padEcef
    if (t >= T.shipCatch) return padEcef
    const e = eciToEcef(shipEciRaw(plan, t), jdAt(t))
    if (t > T.transonic) {
      const w = smooth((t - T.transonic) / (T.shipCatch - T.transonic))
      return { x: e.x + fix.x * w, y: e.y + fix.y * w, z: e.z + fix.z * w }
    }
    return e
  }

  return {
    plan,
    missKm,
    stage: { downKm: stageDown, altKm: stageAlt },
    ship(t) {
      return ecefToScene(shipEcef(t), jdAt(t))
    },
    booster(t) {
      if (t <= T.staging) return ecefToScene(shipEcef(Math.max(0, t)), jdAt(t))
      const p = boosterRaw(t)
      // the stack's small cross-track offset from the launch great circle fades out over a minute
      // (zero slope at separation, so neither position nor velocity jumps)
      const w = 1 - smooth((t - T.staging) / 60)
      return ecefToScene({ x: p.x + sepOff.x * w, y: p.y + sepOff.y * w, z: p.z + sepOff.z * w }, jdAt(t))
    },
    shipLatLon(t) {
      const ll = ecefToLatLon(shipEcef(t))
      return { lat: ll.lat, lon: ll.lon, altKm: shipAltKm(t) }
    },
    site(jd) {
      return ecefToScene(padEcef, jd)
    },
  }
}

export function shipEcefTrack(model: Model, t0: number, t1: number, step: number): { lat: number; lon: number }[] {
  const out: { lat: number; lon: number }[] = []
  for (let t = t0; t <= t1; t += step) out.push(model.shipLatLon(t))
  return out
}

// ---------- event viewing helpers (camera phases, burn windows) ----------

/** Mission-time range the event's timer and scrubber cover. */
export const EV_T_MIN = -20
export const EV_T_MAX = T.shipCatch + 30

export type EvCam = 'close' | 'earth'

/**
 * Automatic camera phase for a mission time. Close (chase) camera for the powered and landing
 * moments, wide Earth view for the long coast. `key` changes exactly when the automatic choice does.
 */
export function autoPhase(t: number): { key: string; cam: EvCam } {
  if (t < T.boosterCatch + 25) return { key: 'asc', cam: 'close' }
  if (t < T.insertionStart - 40) return { key: 'coast1', cam: 'earth' }
  if (t < T.insertionEnd + 60) return { key: 'ins', cam: 'close' }
  if (t < T.deorbitStart - 60) return { key: 'coast2', cam: 'earth' }
  if (t < T.deorbitEnd + 60) return { key: 'deorbit', cam: 'close' }
  if (t < T.entry - 120) return { key: 'coast3', cam: 'earth' }
  return { key: 'land', cam: 'close' }
}

/** Watch speed (flight seconds per real second) that goes with each camera. */
export const EV_RATE: Record<EvCam, number> = { close: 10, earth: 60 }

/** Piecewise scrubber mapping: equal visual room for ascent, the coast and the return. */
const SCRUB: [number, number][] = [
  [EV_T_MIN, 0],
  [500, 0.18],
  [2400, 0.3],
  [T.deorbitStart, 0.7],
  [T.entry, 0.8],
  [EV_T_MAX, 1],
]

export function timeToScrub(t: number): number {
  if (t <= SCRUB[0][0]) return 0
  for (let i = 1; i < SCRUB.length; i++) {
    const [t1, f1] = SCRUB[i]
    const [t0, f0] = SCRUB[i - 1]
    if (t <= t1) return f0 + ((t - t0) / (t1 - t0)) * (f1 - f0)
  }
  return 1
}

export function scrubToTime(f: number): number {
  if (f <= 0) return SCRUB[0][0]
  for (let i = 1; i < SCRUB.length; i++) {
    const [t1, f1] = SCRUB[i]
    const [t0, f0] = SCRUB[i - 1]
    if (f <= f1) return t0 + ((f - f0) / (f1 - f0)) * (t1 - t0)
  }
  return EV_T_MAX
}
