/**
 * BepiColombo arrival at Mercury — temporary event model (Nov 2026 – Apr 2027).
 *
 * OFFICIAL (ESA / JAXA; read 22 Nov 2026):
 *   - ESA "BepiColombo arrival at Mercury timeline" (esa.int, updated Jul 2026) and the ESA arrival media kit:
 *     MTM separation 3 Sep 2026; MPO + Mio (Mio inside its MOSIF sunshield), still stacked, captured into a
 *     polar orbit 21 Nov 2026; MPO releases Mio 9–10 Dec 2026; MPO releases MOSIF and starts descending
 *     16 Dec 2026; MPO in its final orbit 10 Mar 2027; science from 6 Apr 2027. "Dates may change."
 *   - ESA "BepiColombo entering orbit around Mercury" (19 Nov 2026): four MPO thrusters slow the stack as it
 *     approaches Mercury's south pole from the night side; it "will initially enter an elliptical
 *     590 × 11 640 km orbit". (The July media kit had listed a first capture orbit of 674 × 178 000 km;
 *     we draw ESA's newer 19 Nov figure and say so on screen.)
 *   - ESA fact sheet: MPO polar orbit 480 × 1500 km, 2.3 h; Mio polar orbit 590 × 11 640 km, 9.3 h;
 *     Mio spins at 15 rpm with its spin axis at 90° to the Sun; MPO is 3-axis stabilised, nadir pointing.
 *   - Burn start 18:24 UTC, 37 minutes (Space.com 22 Nov 2026 and others, citing ESA).
 *   - Media kit sizes: MPO body 2.4 × 2.2 × 1.7 m, 3.7 m wide radiator, 7.5 m solar wing (8.2 m²);
 *     MOSIF 1.8 m high, 3 m diameter; Mio 1.1 m high, 1.8 m diameter.
 * APPROXIMATE (ours): orbit orientation (periapsis over the south pole, approach from the night side),
 *   the approach arc before the burn, the hour of the 9 Dec and 16 Dec events, the separation drift
 *   speeds, attitudes, and MPO's descent drawn as one smooth change (the real descent is a series of burns).
 */
import { eccentricAnomaly, hyperbolicAnomaly } from '../kepler'

/** Mercury GM (km³/s²), JPL. */
export const MU = 22031.868551
/** Same radius as the Mercury sphere in the sim (km). */
export const RM_KM = 2439.5

const jdOf = (ms: number) => ms / 86_400_000 + 2_440_587.5

/** Mission time zero: start of the orbit-insertion burn, 21 Nov 2026 18:24 UTC. */
export const T0_MS = Date.UTC(2026, 10, 21, 18, 24, 0)
export const T0_JD = jdOf(T0_MS)
const S = (ms: number) => (ms - T0_MS) / 1000

export const T = {
  burnEnd: 37 * 60,
  /** 9–10 Dec 2026 (ESA gives the dates, not the hour: 12:00 UTC on 9 Dec is ours). */
  mioSep: S(Date.UTC(2026, 11, 9, 12, 0, 0)),
  /** 16 Dec 2026 (hour ours). */
  mosif: S(Date.UTC(2026, 11, 16, 12, 0, 0)),
  /** 10 Mar 2027 (hour ours). */
  mpoFinal: S(Date.UTC(2027, 2, 10, 12, 0, 0)),
  /** 6 Apr 2027. */
  science: S(Date.UTC(2027, 3, 6, 12, 0, 0)),
}

/** Event offered in the main UI until science starts (end of 6 Apr 2027 in America/Bogota). */
export const BEPI_EXPIRES_MS = Date.UTC(2027, 3, 7, 5, 0, 0)

/** Orbits as altitudes above the surface (km). */
export const ORBIT_MIO = { periAlt: 590, apoAlt: 11640 }
export const ORBIT_MPO = { periAlt: 480, apoAlt: 1500 }

export function periodS(periAlt: number, apoAlt: number): number {
  const a = RM_KM + (periAlt + apoAlt) / 2
  return 2 * Math.PI * Math.sqrt((a * a * a) / MU)
}

/** Periapsis passage of the captured orbit: middle of the 37-minute burn (ours). */
const TP = T.burnEnd / 2
/** Approach hyperbola eccentricity (ours: ESA has not published the arrival speed). */
const E_APPROACH = 1.05

export interface P2 {
  x: number
  y: number
}

/** Position in the orbital plane (km): x toward periapsis, y along the motion at periapsis. */
function ellipse(periAlt: number, apoAlt: number, M: number): P2 {
  const rp = RM_KM + periAlt
  const ra = RM_KM + apoAlt
  const a = (rp + ra) / 2
  const e = (ra - rp) / (ra + rp)
  const Mw = ((((M + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
  const E = eccentricAnomaly(Mw, e)
  return { x: a * (Math.cos(E) - e), y: a * Math.sqrt(1 - e * e) * Math.sin(E) }
}

function meanMotion(periAlt: number, apoAlt: number): number {
  return (2 * Math.PI) / periodS(periAlt, apoAlt)
}

function hyperbola(periAlt: number, e: number, dt: number): P2 {
  const rp = RM_KM + periAlt
  const a = rp / (e - 1)
  const n = Math.sqrt(MU / (a * a * a))
  const H = hyperbolicAnomaly(n * dt, e)
  return { x: a * (e - Math.cosh(H)), y: a * Math.sqrt(e * e - 1) * Math.sinh(H) }
}

function smooth(x: number): number {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}

const N_MIO = meanMotion(ORBIT_MIO.periAlt, ORBIT_MIO.apoAlt)

/** The stack (and later Mio) on the captured 590 × 11 640 km orbit, with the approach arc before the burn. */
export function stackP(t: number): P2 {
  const ell = ellipse(ORBIT_MIO.periAlt, ORBIT_MIO.apoAlt, N_MIO * (t - TP))
  if (t >= T.burnEnd) return ell
  const hyp = hyperbola(ORBIT_MIO.periAlt, E_APPROACH, t - TP)
  const w = smooth(t / T.burnEnd)
  return { x: hyp.x + (ell.x - hyp.x) * w, y: hyp.y + (ell.y - hyp.y) * w }
}

/** MPO's orbit size during the descent: one smooth change from Mio's orbit to its own (ours). */
export function mpoOrbitAt(t: number): { periAlt: number; apoAlt: number } {
  if (t <= T.mosif) return { ...ORBIT_MIO }
  if (t >= T.mpoFinal) return { ...ORBIT_MPO }
  const w = smooth((t - T.mosif) / (T.mpoFinal - T.mosif))
  const lerpLog = (a: number, b: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * w)
  return { periAlt: lerpLog(ORBIT_MIO.periAlt, ORBIT_MPO.periAlt), apoAlt: lerpLog(ORBIT_MIO.apoAlt, ORBIT_MPO.apoAlt) }
}

// Mean anomaly along the descent, integrated once (10-minute steps).
const DESC_STEP = 600
const descM: number[] = (() => {
  const out: number[] = []
  let M = N_MIO * (T.mosif - TP)
  for (let t = T.mosif; t <= T.mpoFinal + DESC_STEP; t += DESC_STEP) {
    out.push(M)
    const o = mpoOrbitAt(t + DESC_STEP / 2)
    M += meanMotion(o.periAlt, o.apoAlt) * DESC_STEP
  }
  return out
})()
const N_MPO = meanMotion(ORBIT_MPO.periAlt, ORBIT_MPO.apoAlt)

export function mpoP(t: number): P2 {
  if (t <= T.mosif) return stackP(t)
  let M: number
  if (t >= T.mpoFinal) {
    const k = Math.floor((T.mpoFinal - T.mosif) / DESC_STEP)
    const tk = T.mosif + k * DESC_STEP
    M = descM[k] + N_MPO * (t - tk)
  } else {
    const k = Math.floor((t - T.mosif) / DESC_STEP)
    const tk = T.mosif + k * DESC_STEP
    const o = mpoOrbitAt(t)
    M = descM[k] + meanMotion(o.periAlt, o.apoAlt) * (t - tk)
  }
  const o = mpoOrbitAt(t)
  return ellipse(o.periAlt, o.apoAlt, M)
}

/** Points around a whole orbit (km, orbital plane). */
export function orbitPts(periAlt: number, apoAlt: number, n: number): P2[] {
  const out: P2[] = []
  for (let i = 0; i <= n; i++) out.push(ellipse(periAlt, apoAlt, (i / n) * Math.PI * 2))
  return out
}

/** The approach arc (hyperbola) from `t0` to the burn start. */
export function approachPts(t0: number, n: number): P2[] {
  const out: P2[] = []
  for (let i = 0; i <= n; i++) out.push(stackP(t0 + ((0 - t0) * i) / n))
  return out
}

export interface TimelineItem {
  t: number
  en: string
  es: string
}

export const TIMELINE: TimelineItem[] = [
  { t: -Infinity, en: 'Approaching Mercury’s south pole from the night side', es: 'Llegando al polo sur de Mercurio por el lado nocturno' },
  { t: 0, en: 'Orbit insertion: four MPO thrusters brake for 37 min', es: 'Inserción orbital: cuatro propulsores del MPO frenan 37 min' },
  { t: T.burnEnd, en: 'Captured: MPO + Mio orbit Mercury together (590 × 11,640 km)', es: 'Capturada: MPO + Mio orbitan Mercurio juntas (590 × 11.640 km)' },
  { t: T.mioSep, en: 'MPO releases Mio onto her final orbit (9–10 Dec)', es: 'El MPO suelta a Mio en su órbita final (9–10 dic)' },
  { t: T.mioSep + 3 * 3600, en: 'Two spacecraft around Mercury: a first', es: 'Dos naves alrededor de Mercurio: primera vez' },
  { t: T.mosif, en: 'MPO drops Mio’s sunshield (MOSIF) and starts descending', es: 'El MPO suelta el parasol de Mio (MOSIF) y empieza a bajar' },
  { t: T.mosif + 6 * 3600, en: 'MPO lowers its orbit with many burns (drawn as one smooth change)', es: 'El MPO baja su órbita con muchos encendidos (dibujado como un cambio suave)' },
  { t: T.mpoFinal, en: 'MPO in its final orbit: 480 × 1,500 km, ~2.3 h', es: 'MPO en su órbita final: 480 × 1.500 km, ~2,3 h' },
  { t: T.science, en: 'Science phase begins', es: 'Empieza la fase científica' },
]

/** Mission-time range of the event timer and scrubber. */
export const BEV_T_MIN = -30 * 60
export const BEV_T_MAX = T.science + 86400

export type BepiCam = 'close' | 'mercury'

/** Automatic camera for a mission time: close on the burn and the two separations, wide otherwise. */
export function bepiPhase(t: number): { key: string; cam: BepiCam } {
  if (t < T.burnEnd + 20 * 60) return { key: 'arrive', cam: 'close' }
  if (t < T.mioSep - 30 * 60) return { key: 'orbit', cam: 'mercury' }
  if (t < T.mioSep + 90 * 60) return { key: 'mio', cam: 'close' }
  if (t < T.mosif - 30 * 60) return { key: 'two', cam: 'mercury' }
  if (t < T.mosif + 90 * 60) return { key: 'mosif', cam: 'close' }
  if (t < T.mpoFinal) return { key: 'descent', cam: 'mercury' }
  return { key: 'final', cam: 'mercury' }
}

/** Watch speed (mission seconds per real second) for each automatic phase. */
export function bepiRate(key: string): number {
  if (key === 'arrive' || key === 'mio' || key === 'mosif') return 60
  if (key === 'descent' || key === 'final') return 6 * 3600
  return 30 * 60
}

/** Piecewise scrubber mapping: room for the burn and both separations, the long coasts squeezed. */
const SCRUB: [number, number][] = [
  [BEV_T_MIN, 0],
  [T.burnEnd + 3600, 0.16],
  [T.mioSep - 3600, 0.36],
  [T.mioSep + 3 * 3600, 0.48],
  [T.mosif - 3600, 0.56],
  [T.mosif + 3 * 3600, 0.66],
  [T.mpoFinal, 0.92],
  [BEV_T_MAX, 1],
]

export function bTimeToScrub(t: number): number {
  if (t <= SCRUB[0][0]) return 0
  for (let i = 1; i < SCRUB.length; i++) {
    const [t1, f1] = SCRUB[i]
    const [t0, f0] = SCRUB[i - 1]
    if (t <= t1) return f0 + ((t - t0) / (t1 - t0)) * (f1 - f0)
  }
  return 1
}

export function bScrubToTime(f: number): number {
  if (f <= 0) return SCRUB[0][0]
  for (let i = 1; i < SCRUB.length; i++) {
    const [t1, f1] = SCRUB[i]
    const [t0, f0] = SCRUB[i - 1]
    if (f <= f1) return t0 + ((f - f0) / (f1 - f0)) * (t1 - t0)
  }
  return BEV_T_MAX
}

/** Mercury's north pole, IAU WGCCRE 2015 (α0 = 281.0103°, δ0 = 61.4155°, J2000), in J2000 ecliptic axes. */
export function mercuryPole(): { x: number; y: number; z: number } {
  const D = Math.PI / 180
  const a = 281.0103 * D
  const d = 61.4155 * D
  const eq = { x: Math.cos(d) * Math.cos(a), y: Math.cos(d) * Math.sin(a), z: Math.sin(d) }
  const eps = 23.4392911 * D
  return { x: eq.x, y: eq.y * Math.cos(eps) + eq.z * Math.sin(eps), z: -eq.y * Math.sin(eps) + eq.z * Math.cos(eps) }
}
