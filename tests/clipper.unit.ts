// vite-node tests/clipper.unit.ts — Europa Clipper flyby model vs JPL Horizons (validation points off the 5-min grid).
import { readFileSync } from 'node:fs'
import { ALT_NASA_RANGE } from './clipper.consts'
import { BEND_DEG, CA, ECC, NASA_CA_MS, RE_KM, SUN_SPEED_AFTER, SUN_SPEED_BEFORE, T0_JD, T0_MS, T_MAX, T_MIN, V_INF, stateAt, sunSpeedAt, cScrubToTime, cTimeToScrub } from '../src/event/clipper'
let fail = 0
const ok = (c: unknown, m: string) => { if (c) console.log('ok  ', m); else { fail++; console.log('FAIL', m) } }
const val = JSON.parse(readFileSync('data-src/validation.json', 'utf8')) as { jd: number; p: number[]; v: number[] }[]
let maxP = 0
let maxV = 0
for (const s of val) {
  const m = stateAt((s.jd - T0_JD) * 86400)
  maxP = Math.max(maxP, Math.hypot(m.p[0] - s.p[0], m.p[1] - s.p[1], m.p[2] - s.p[2]))
  maxV = Math.max(maxV, Math.hypot(m.v[0] - s.v[0], m.v[1] - s.v[1], m.v[2] - s.v[2]))
}
ok(val.length >= 10, `${val.length} off-grid Horizons points`)
ok(maxP < 5, `Hermite position error ≤ 5 km (max ${maxP.toFixed(3)} km)`)
ok(maxV < 2e-3, `Hermite velocity error ≤ 0.002 km/s (max ${maxV.toExponential(2)})`)
ok(Math.abs((T0_MS - NASA_CA_MS) / 1000) < 60, `Horizons closest approach within 1 min of NASA's 20:14 UTC (${new Date(T0_MS).toISOString()})`)
ok(CA.altKm > ALT_NASA_RANGE[0] && CA.altKm < ALT_NASA_RANGE[1], `closest-approach altitude ${CA.altKm.toFixed(0)} km inside NASA's 3,140–3,450 km`)
ok(Math.abs(stateAt(0).p.reduce((a, b) => a + b * b, 0) ** 0.5 - CA.rKm) < 5, 'model distance at T0 matches Horizons minimum')
ok(V_INF > 11.5 && V_INF < 11.65, `v∞ ≈ ${V_INF.toFixed(2)} km/s (published analyses: 11.6)`)
ok(BEND_DEG > 27 && BEND_DEG < 28, `bend angle ${BEND_DEG.toFixed(1)}° (e = ${ECC.toFixed(2)})`)
const gain = SUN_SPEED_AFTER - SUN_SPEED_BEFORE
ok(gain > 3.3 && gain < 3.8, `Sun-relative speed gain ${gain.toFixed(2)} km/s over ±24 h`)
ok(Math.abs(sunSpeedAt(T_MIN) - SUN_SPEED_BEFORE) < 1e-6 && Math.abs(sunSpeedAt(T_MAX - 1e-3) - SUN_SPEED_AFTER) < 1e-2, 'sun-speed interpolation hits the ends')
ok(Math.abs(T_MIN + 86400) < 1000 && Math.abs(T_MAX - 86400) < 1000, `table spans ±24 h`)
import('../src/event/clipperData').then((d) => { ok(Math.abs(d.JD_CA_HORIZONS - T0_JD) < 1e-9 && Math.abs((d.JD_START - d.JD_CA_HORIZONS) * 86400 - T_MIN) < 0.05 && Math.abs(T_MIN + ((d.GEO.length / 6) - 1) * d.STEP_S - T_MAX) < 0.05, 'clipperMeta constants match clipperData'); if (fail) process.exit(1) })
ok(Math.abs(cScrubToTime(cTimeToScrub(1234)) - 1234) < 1e-6, 'scrub mapping round-trips')
ok(RE_KM === 6371, 'Earth radius matches the sim sphere')
console.log(fail ? `${fail} FAILED` : 'clipper.unit: all passed')
if (fail) process.exit(1)
