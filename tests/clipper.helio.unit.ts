// vite-node tests/clipper.helio.unit.ts — Clipper's heliocentric orbit (JPL Horizons, Sun-centred) vs off-grid Horizons points,
// and its join with the geocentric flyby table at closest approach.
import { readFileSync } from 'node:fs'
import { AU_KM } from '../src/kepler'
import { HELIO_COUNT, HELIO_JD0, HELIO_JD1, JD_MARS_FLYBY, helioAt, helioMissionLine, helioPolyline } from '../src/event/clipperOrbit'
import { T0_JD, sunSpeedAt } from '../src/event/clipper'
let fail = 0
const ok = (c: unknown, m: string) => { if (c) console.log('ok  ', m); else { fail++; console.log('FAIL', m) } }
const val = JSON.parse(readFileSync('data-src/validation_helio.json', 'utf8')) as { jd: number; p: number[]; v: number[] }[]
let maxP = 0
let maxV = 0
for (const s of val) {
  const m = helioAt(s.jd)
  maxP = Math.max(maxP, Math.hypot(m.p[0] - s.p[0], m.p[1] - s.p[1], m.p[2] - s.p[2]))
  maxV = Math.max(maxV, Math.hypot(m.v[0] - s.v[0], m.v[1] - s.v[1], m.v[2] - s.v[2]))
}
ok(val.length >= 40, `${val.length} off-grid Horizons points (incl. Mars/Earth flyby windows)`)
ok(maxP < 150, `Hermite position error ≤ 150 km over 5.5 years (max ${maxP.toFixed(1)} km)`)
ok(maxV < 1e-2, `Hermite velocity error ≤ 0.01 km/s (max ${maxV.toExponential(2)})`)
const iso = (jd: number) => new Date((jd - 2440587.5) * 86400000).toISOString().slice(0, 10)
ok(iso(HELIO_JD0) === '2024-10-15' && iso(HELIO_JD1) === '2030-04-08', `range ${iso(HELIO_JD0)} → ${iso(HELIO_JD1)} (${HELIO_COUNT} Horizons rows)`)
ok(iso(JD_MARS_FLYBY) === '2025-03-01', `Mars flyby date ${iso(JD_MARS_FLYBY)}`)
// join with the Earth-centred table: the heliocentric speed at closest approach equals the table's Sun-relative speed
const v = helioAt(T0_JD).v
const sp = Math.hypot(v[0], v[1], v[2])
ok(Math.abs(sp - sunSpeedAt(0)) < 0.01, `heliocentric speed at closest approach ${sp.toFixed(3)} km/s = flyby table's ${sunSpeedAt(0).toFixed(3)} km/s`)
const r0 = Math.hypot(...helioAt(T0_JD).p) / AU_KM
ok(r0 > 0.97 && r0 < 1.03, `at closest approach Clipper is ${r0.toFixed(3)} AU from the Sun (Earth's distance)`)
// no corners: turning angle between consecutive polyline segments stays small everywhere
const { au } = helioPolyline(0.25)
let maxTurn = 0
for (let i = 1; i + 1 < au.length / 3; i++) {
  const a = [au[i * 3] - au[i * 3 - 3], au[i * 3 + 1] - au[i * 3 - 2], au[i * 3 + 2] - au[i * 3 - 1]]
  const b = [au[i * 3 + 3] - au[i * 3], au[i * 3 + 4] - au[i * 3 + 1], au[i * 3 + 5] - au[i * 3 + 2]]
  const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b))
  maxTurn = Math.max(maxTurn, Math.acos(Math.min(1, c)))
}
ok((maxTurn * 180) / Math.PI < 3, `polyline has no corners (max turn ${((maxTurn * 180) / Math.PI).toFixed(2)}°)`)
const end = Math.hypot(...helioAt(HELIO_JD1).p) / AU_KM
ok(end > 4.8 && end < 5.6, `Jupiter arrival leg ends ${end.toFixed(2)} AU from the Sun`)
const mission = helioMissionLine()
ok(Math.abs(mission.jd[0] - HELIO_JD0) < 1e-8 && Math.abs(mission.jd[mission.jd.length - 1] - HELIO_JD1) < 1e-8, `mission line covers the Horizons range (${mission.jd.length} samples)`)
ok(mission.jd.some((j) => Math.abs(j - T0_JD) < 1e-8), 'mission line includes the exact closest-approach epoch')
let maxStepNear = 0
for (let i = 1; i < mission.jd.length; i++) if (Math.abs(mission.jd[i] - T0_JD) < 2 / 24) maxStepNear = Math.max(maxStepNear, (mission.jd[i] - mission.jd[i - 1]) * 86400)
ok(maxStepNear > 0 && maxStepNear <= 21, `Earth flyby is sampled at ≤ 20 s (max ${maxStepNear.toFixed(1)} s)`)
console.log(fail ? `${fail} FAILED` : 'clipper.helio: all passed')
if (fail) process.exit(1)
