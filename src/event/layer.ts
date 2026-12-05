/** Three.js layer for the temporary Starship Flight 15 event. Lives around Earth; true scale (1 unit = 1 AU). */
import * as THREE from 'three'
import { AU_KM, type V3 } from '../kepler'
import { markerTexture } from '../textures'
import {
  LAUNCH_JD,
  RE_KM,
  T,
  ecefToScene,
  geodeticToEcef,
  type EvCam,
  type Model,
} from './flight15'
import { HANG_BOOSTER, HANG_SHIP, LB, LS, MOUNT_Y, TOWER_GAP, createVehicleKit, type Vehicle } from './vehicles'

export type PinKey = 'site' | 'ship' | 'booster' | 'stack' | 'leo'

export interface EventPin {
  key: PinKey
  x: number
  y: number
}

export interface EventFrame {
  t: number
  pins: EventPin[]
  settled: boolean
  /** Point the camera looks at / orbits (world coords). */
  target: THREE.Vector3
  /** Camera up for this frame (world). */
  up: THREE.Vector3
  /** 0 = Earth view, 1 = close camera (smoothed). */
  closeW: number
  /** Vehicle the close camera is on. */
  focus: 'stack' | 'booster' | 'ship'
  /** Camera distance to the followed vehicle (km). */
  focusKm: number
  /** Any engine plume is lit right now. */
  burning: boolean
  /** Earth's radius on screen (px): event tags are hidden when Earth is a dot. */
  earthPx: number
  shipAltKm: number
  shipLat: number
  shipLon: number
}

const K = 1 / AU_KM
const TRACK_STEP = 30 // s

function v3(v: V3, s = K): THREE.Vector3 {
  return new THREE.Vector3(v.x * s, v.y * s, v.z * s)
}

function smooth(x: number): number {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}

/** Equirectangular Earth texture painted from Natural Earth land polygons (real coastlines). */
export function paintEarth(land: number[][], lakes: number[][]): THREE.CanvasTexture {
  const W = 4096
  const H = 2048
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#1b3f66')
  grad.addColorStop(0.5, '#1f4f80')
  grad.addColorStop(1, '#1b3f66')
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  const px = (lon: number) => ((lon / 100 + 180) / 360) * W
  const py = (lat: number) => ((90 - lat / 100) / 180) * H
  const ring = (r: number[]) => {
    g.beginPath()
    for (let i = 0; i < r.length; i += 2) {
      const x = px(r[i])
      const y = py(r[i + 1])
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.closePath()
  }
  for (const r of land) {
    let la = 0
    let lo = 0
    for (let i = 0; i < r.length; i += 2) {
      lo += r[i]
      la += r[i + 1]
    }
    la /= (r.length / 2) * 100
    lo /= (r.length / 2) * 100
    const ice = la < -60 || (la > 62 && lo > -75 && lo < -10)
    g.fillStyle = ice ? '#e6ebf0' : '#5d7a4a'
    ring(r)
    g.fill()
  }
  g.fillStyle = '#1f4f80'
  for (const r of lakes) {
    ring(r)
    g.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function coastLines(land: number[][], rKm: number): THREE.LineSegments {
  const pts: number[] = []
  for (const r of land) {
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length
      const a = geodeticToEcef(r[i + 1] / 100, r[i] / 100, rKm)
      const b = geodeticToEcef(r[j + 1] / 100, r[j] / 100, rKm)
      if (Math.abs(r[i] - r[j]) > 18000) continue // antimeridian seam
      pts.push(a.x * K, a.y * K, a.z * K, b.x * K, b.y * K, b.z * K)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  const line = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color: 0xf6efdc, transparent: true, opacity: 0.85 }),
  )
  line.frustumCulled = false
  return line
}

function dynLine(n: number, color: number, opacity: number): THREE.Line {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  geo.setDrawRange(0, 0)
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }))
  line.frustumCulled = false
  return line
}

function writePts(line: THREE.Line, pts: THREE.Vector3[]) {
  const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute
  const arr = attr.array as Float32Array
  const n = Math.min(pts.length, arr.length / 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = pts[i].x
    arr[i * 3 + 1] = pts[i].y
    arr[i * 3 + 2] = pts[i].z
  }
  attr.needsUpdate = true
  line.geometry.setDrawRange(0, n)
}

function sprite(color: string): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: markerTexture(color), transparent: true, depthWrite: false, depthTest: false }),
  )
  s.renderOrder = 10
  return s
}

/** Direction blend that stays sane for opposite vectors (turns through `via`). */
const QI = new THREE.Quaternion()
/** Unit-vector slerp at constant angular speed (eased start/stop). For near-opposite directions it
 * rotates through `via` (e.g. local up) at the same angular speed, so the turn never snaps. */
function turn(a: THREE.Vector3, b: THREE.Vector3, w: number, via: THREE.Vector3): THREE.Vector3 {
  const u = smooth(w)
  const rot = (x: THREE.Vector3, y: THREE.Vector3, f: number) =>
    x.clone().applyQuaternion(QI.clone().slerp(new THREE.Quaternion().setFromUnitVectors(x, y), f)).normalize()
  if (a.dot(b) < -0.6) {
    const a1 = a.angleTo(via)
    const a2 = via.angleTo(b)
    const k = a1 / Math.max(a1 + a2, 1e-9)
    return u < k ? rot(a, via, u / Math.max(k, 1e-9)) : rot(via, b, (u - k) / Math.max(1 - k, 1e-9))
  }
  return rot(a, b, u)
}

/** Look-at weight: turn toward the vehicle early when moving in, leave it late when moving out. */
function aimW(closeW: number): number {
  return smooth(Math.min(1, closeW * 2.5))
}

export function createFlight15Layer(scene: THREE.Scene, model: Model, land: number[][], lakes: number[][]) {
  const earthTex = paintEarth(land, lakes)
  const root = new THREE.Group() // inertial (scene axes), centred on Earth
  const fixed = new THREE.Group() // Earth-fixed: children in ECEF (AU)
  root.add(fixed)
  scene.add(root)

  fixed.add(coastLines(land, RE_KM + 1))

  // Ground track flown so far (Earth-fixed, on the surface)
  const total = Math.ceil(T.shipCatch / TRACK_STEP) + 2
  const groundEcef: THREE.Vector3[] = []
  const shipEcefPts: THREE.Vector3[] = []
  for (let k = 0; k < total; k++) {
    const t = Math.min(T.shipCatch, k * TRACK_STEP)
    const ll = model.shipLatLon(t)
    groundEcef.push(v3(geodeticToEcef(ll.lat, ll.lon, RE_KM + 2)))
    shipEcefPts.push(v3(geodeticToEcef(ll.lat, ll.lon, RE_KM + ll.altKm)))
  }
  const ground = dynLine(total + 1, 0xe4c48a, 0.55)
  fixed.add(ground)
  // Ascent and final-approach paths at altitude (Earth-fixed so they start/end on the pad)
  const shipFixed = dynLine(800, 0xf7f2e8, 0.95)
  fixed.add(shipFixed)
  const boosterFixed = dynLine(200, 0xe4c48a, 0.95)
  fixed.add(boosterFixed)
  // Orbit in space (inertial): last lap bright, next half-lap faint
  const ringPast = dynLine(200, 0xf7f2e8, 0.8)
  const ringNext = dynLine(120, 0x9dceb6, 0.45)
  root.add(ringPast, ringNext)

  const siteS = sprite('#9dceb6')
  const shipS = sprite('#f7f2e8')
  const boosterS = sprite('#e4c48a')
  root.add(siteS, shipS, boosterS)

  const kit = createVehicleKit()
  const shipV = kit.ship()
  const boosterV = kit.booster()
  // The enlarged models are drawn in a second pass with their own tight near/far planes: in the main
  // pass (near ~km, far ~10^7 AU) their small parts z-fight and they flicker into the ground. Earth
  // hiding them is done by the occlusion tests below. Lights mirror the main scene's sun and sky.
  // Logarithmic depth on AU-sized numbers has no precision left at km scale, so this pass works in km,
  // centred on the camera: vworld scales AU to km and shifts the camera to the origin.
  const vscene = new THREE.Scene()
  const vworld = new THREE.Group()
  const vroot = new THREE.Group()
  vworld.add(vroot)
  vscene.add(vworld)
  const vsun = new THREE.DirectionalLight(0xfff2dd, 90)
  vscene.add(vsun, vsun.target, new THREE.HemisphereLight(0x1a2438, 0x000000, 0.35))
  const vcam = new THREE.PerspectiveCamera()
  vroot.add(shipV.group, boosterV.group)
  // Starbase Pad 2: catch tower with chopsticks and the launch mount, same enlarged scale as the vehicles
  const tower = kit.pad()
  tower.visible = false
  vroot.add(tower)

  // Finer Earth sphere while the event is open: the sim's 48×32 sphere sags ~14 km between
  // vertices, which would leave the pad floating in the close camera.
  const fineGeo = new THREE.SphereGeometry(1, 512, 256)

  const padEcef = geodeticToEcef(25.99677, -97.15799, RE_KM)
  const Q = new THREE.Quaternion()
  const M = new THREE.Matrix4()
  const RX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
  const tmp = new THREE.Vector3()
  const camDir = new THREE.Vector3()
  let camDist = 0
  let started = false
  // close-camera state
  let closeW = 0
  const focusPt = new THREE.Vector3()
  const lastFocus = new THREE.Vector3()
  const offDir = new THREE.Vector3()
  let closeKm = 40
  let closeStarted = false
  const lastTarget = new THREE.Vector3()
  const upNow = new THREE.Vector3()
  let lastT = NaN
  let sizeMul = 1
  const towerDir = new THREE.Vector3() // horizontal, from the vehicle toward the tower
  const rollState = new Map<Vehicle, THREE.Vector3>()
  let focusScale = 0

  function frameQuat(jd: number) {
    const ex = v3(ecefToScene({ x: 1, y: 0, z: 0 }, jd), 1)
    const ey = v3(ecefToScene({ x: 0, y: 1, z: 0 }, jd), 1)
    const ez = v3(ecefToScene({ x: 0, y: 0, z: 1 }, jd), 1)
    M.makeBasis(ex, ey, ez)
    Q.setFromRotationMatrix(M)
    return Q
  }

  /** Earth's north pole in scene axes. */
  function pole(): THREE.Vector3 {
    return v3(ecefToScene({ x: 0, y: 0, z: 1 }, LAUNCH_JD), 1).normalize()
  }

  // Downrange direction at the pad (ECEF, unit), from the modelled ascent.
  const downEcef = (() => {
    const p = v3(model.ship(300), 1).applyQuaternion(frameQuat(LAUNCH_JD + 300 / 86400).clone().invert())
    const pad = v3(padEcef, 1)
    const up = pad.clone().normalize()
    const d = p.sub(pad)
    return d.sub(up.multiplyScalar(d.dot(up))).normalize()
  })()

  /** Earth-relative velocity direction (scene axes at `jd`), km/s magnitude kept. */
  function relVel(fn: (t: number) => V3, t: number, jd: number): THREE.Vector3 {
    const h = 1
    const a = v3(fn(t - h), 1).applyQuaternion(frameQuat(LAUNCH_JD + (t - h) / 86400).clone().invert())
    const b = v3(fn(t + h), 1).applyQuaternion(frameQuat(LAUNCH_JD + (t + h) / 86400).clone().invert())
    return b.sub(a).multiplyScalar(1 / (2 * h)).applyQuaternion(frameQuat(jd).clone())
  }
  function inertVel(fn: (t: number) => V3, t: number): THREE.Vector3 {
    return v3(fn(t + 1), 1).sub(v3(fn(t - 1), 1)).multiplyScalar(0.5)
  }
  function horiz(v: THREE.Vector3, up: THREE.Vector3, fallback: THREE.Vector3): THREE.Vector3 {
    const n = v.length()
    if (!(n > 0)) return fallback.clone()
    const u = v.clone().multiplyScalar(1 / n)
    const h = u.sub(up.clone().multiplyScalar(u.dot(up)))
    return h.lengthSq() > 1e-8 ? h.normalize() : fallback.clone()
  }

  interface Att {
    nose: THREE.Vector3
    burn: number // plume length in stack units, 0 = off
  }

  /** Ship attitude and burn from the official timeline (shapes ours). */
  function shipAtt(t: number, P: THREE.Vector3, jd: number, down: THREE.Vector3): Att {
    const U = P.clone().normalize()
    const ship = (s: number) => model.ship(s)
    if (t <= 0 || t >= T.shipCatch) return { nose: U, burn: 0 }
    if (t < T.seco) {
      const v = relVel(ship, Math.max(t, 2), jd)
      const nose = v.lengthSq() > 1e-8 ? v.normalize() : U
      const alt = P.length() / K - RE_KM
      return { nose: U.clone().lerp(nose, smooth(t / 20)).normalize(), burn: t >= T.staging ? 0.9 + alt / 160 : 0 }
    }
    const pro = inertVel(ship, t).normalize()
    const retro = pro.clone().negate()
    if (t < T.deorbitStart - 60) {
      const burning = t >= T.insertionStart && t < T.insertionEnd
      return { nose: pro, burn: burning ? 0.8 : 0 }
    }
    if (t < T.deorbitStart) return { nose: turn(pro, retro, (t - (T.deorbitStart - 60)) / 50, U), burn: 0 }
    if (t < T.deorbitEnd) return { nose: retro, burn: 0.8 }
    const hv = horiz(relVel(ship, Math.min(t, T.shipLandingBurn - 5), jd), U, down)
    const entryAtt = hv.clone().add(U.clone().multiplyScalar(t > T.subsonic ? 0.08 : 0.3)).normalize()
    if (t < T.deorbitEnd + 240) return { nose: turn(retro, entryAtt, (t - T.deorbitEnd) / 240, U), burn: 0 }
    if (t < T.shipLandingBurn) return { nose: entryAtt, burn: 0 }
    const flip = turn(entryAtt, U, (t - T.shipLandingBurn) / 6, U)
    return { nose: flip, burn: 0.62 }
  }

  /** Super Heavy attitude and burn: flip after separation, boostback with the engines pointing
   * downrange (thrust back toward the pad), then engines-first / grid fins up for the coast and the
   * landing burn, leaning against its sideways motion. Every change is a smooth constant-rate turn. */
  function boosterAtt(t: number, P: THREE.Vector3, jd: number, down: THREE.Vector3, shipA: Att): Att {
    const U = P.clone().normalize()
    if (t <= 0) return { nose: U, burn: 0 }
    if (t < T.staging) {
      const alt = P.length() / K - RE_KM
      return { nose: shipA.nose, burn: t < T.meco ? 0.9 + alt / 70 : 0 }
    }
    if (t >= T.boosterCatch) return { nose: U, burn: 0 }
    const upr = horiz(down, U, down).negate()
    const B = upr.clone().multiplyScalar(0.92).add(U.clone().multiplyScalar(0.38)).normalize()
    const coast = () => {
      const v = relVel((s) => model.booster(s), Math.min(Math.max(t, T.boostbackEnd + 1), T.boosterCatch - 1), jd)
      const vu = v.dot(U)
      const vh = v.clone().sub(U.clone().multiplyScalar(vu))
      const h = vh.length()
      if (!(h > 1e-7)) return U.clone()
      const lean = (0.44 * h) / (v.length() + 0.05) // up to ~25°, fading to 0 at the catch
      return U.clone().multiplyScalar(Math.cos(lean)).sub(vh.multiplyScalar(Math.sin(lean) / h)).normalize()
    }
    const flipEnd = T.boostbackStart + 4
    const burnB = 0.85
    if (t < flipEnd) {
      const sepNose = relVel((s) => model.ship(s), T.staging, jd).normalize()
      return { nose: turn(sepNose, B, (t - T.staging) / (flipEnd - T.staging), U), burn: t >= T.boostbackStart ? burnB : 0 }
    }
    if (t < T.boostbackEnd) return { nose: B, burn: burnB }
    if (t < T.boostbackEnd + 30) return { nose: turn(B, coast(), (t - T.boostbackEnd) / 30, U), burn: 0 }
    return { nose: coast(), burn: t >= T.boosterLandingBurn ? 0.7 : 0 }
  }

  // Matte (Lambert) Earth for the event: the sim's point-light sunlight is tuned for planets seen as
  // small spheres; a specular highlight would wash out the coastlines at this distance.
  const eventMat = new THREE.MeshLambertMaterial({
    map: earthTex,
    color: new THREE.Color().setScalar(0.045),
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: earthTex,
    emissiveIntensity: 0.22,
  })
  let earthMesh: THREE.Mesh | null = null
  let savedMat: THREE.Material | THREE.Material[] | null = null
  let savedGeo: THREE.BufferGeometry | null = null

  function attachEarth(mesh: THREE.Mesh | null) {
    if (!mesh) return
    earthMesh = mesh
    savedMat = mesh.material
    savedGeo = mesh.geometry
    mesh.material = eventMat
    mesh.geometry = fineGeo
  }

  function detachEarth(group: THREE.Group, spin: THREE.Group, obliquityDeg: number) {
    if (earthMesh && savedMat) earthMesh.material = savedMat
    if (earthMesh && savedGeo) earthMesh.geometry = savedGeo
    earthMesh = null
    savedMat = null
    savedGeo = null
    group.rotation.set(0, 0, THREE.MathUtils.degToRad(obliquityDeg))
    spin.rotation.set(0, 0, 0)
  }

  function occluded(p: THREE.Vector3, cam: THREE.Vector3, rAu: number): boolean {
    // segment cam -> p hits the sphere before reaching p?
    const d = tmp.copy(p).sub(cam)
    const a = d.dot(d)
    const b = 2 * cam.dot(d)
    const c = cam.dot(cam) - rAu * rAu
    const disc = b * b - 4 * a * c
    if (disc <= 0) return false
    const s = (-b - Math.sqrt(disc)) / (2 * a)
    return s > 0 && s < 0.999
  }

  interface UpdateArgs {
    jd: number
    dt: number
    camera: THREE.PerspectiveCamera
    earthGroup: THREE.Group
    earthSpin: THREE.Group
    follow: boolean
    cam: EvCam
    phone: boolean
    width: number
    height: number
    /** Sun position, world coords (for day/night on the vehicles' reflections). */
    sun: THREE.Vector3
  }

  function update(a: UpdateArgs): EventFrame {
    const t = (a.jd - LAUNCH_JD) * 86400
    root.position.copy(a.earthGroup.position)
    vroot.position.copy(root.position)
    vsun.position.copy(a.sun).sub(root.position).normalize()
    vsun.intensity = 90 / Math.max(a.sun.distanceToSquared(root.position), 1e-6) // = point light, decay 2
    // Earth orientation from sidereal time: ECEF -> scene
    const q = frameQuat(a.jd).clone()
    fixed.quaternion.copy(q)
    a.earthGroup.rotation.set(0, 0, 0)
    a.earthSpin.quaternion.copy(q).multiply(RX)

    // ground track flown so far
    const kNow = Math.max(0, Math.min(total - 1, Math.floor(Math.max(0, t) / TRACK_STEP)))
    if (t > 0) {
      const pts = groundEcef.slice(0, kNow + 1)
      const ll = model.shipLatLon(Math.min(t, T.shipCatch))
      pts.push(v3(geodeticToEcef(ll.lat, ll.lon, RE_KM + 2)))
      writePts(ground, pts)
    } else ground.geometry.setDrawRange(0, 0)

    // ascent (0..insertion) and final approach (entry..catch) at altitude, Earth-fixed
    const ascEnd = Math.min(t, T.insertionEnd + 600)
    if (t > 0 && t < T.insertionEnd + 1800) {
      const pts: THREE.Vector3[] = []
      for (let k = 0; k * TRACK_STEP < ascEnd && k < 790; k++) pts.push(shipEcefPts[k])
      const ll = model.shipLatLon(ascEnd)
      pts.push(v3(geodeticToEcef(ll.lat, ll.lon, RE_KM + ll.altKm)))
      writePts(shipFixed, pts)
    } else if (t > T.deorbitStart) {
      const pts: THREE.Vector3[] = []
      const k0 = Math.floor(T.deorbitStart / TRACK_STEP)
      for (let k = k0; k * TRACK_STEP < Math.min(t, T.shipCatch) && pts.length < 790; k++) pts.push(shipEcefPts[k])
      const ll = model.shipLatLon(Math.min(t, T.shipCatch))
      pts.push(v3(geodeticToEcef(ll.lat, ll.lon, RE_KM + ll.altKm)))
      writePts(shipFixed, pts)
    } else shipFixed.geometry.setDrawRange(0, 0)

    // booster path (Earth-fixed) during its 6.5 minutes and a little after
    if (t > 0 && t < T.boosterCatch + 900) {
      const pts: THREE.Vector3[] = []
      const end = Math.min(t, T.boosterCatch)
      for (let s = 0; s <= end; s += 3) {
        const jdS = LAUNCH_JD + s / 86400
        const p = v3(model.booster(s))
        // scene at time s -> ECEF via that moment's frame
        p.applyQuaternion(frameQuat(jdS).clone().invert())
        pts.push(p)
      }
      writePts(boosterFixed, pts)
    } else boosterFixed.geometry.setDrawRange(0, 0)

    // orbit in space
    const P = 5400
    const inOrbit = t > T.insertionEnd - 300 && t < T.entry + 200
    ringPast.visible = ringNext.visible = inOrbit
    if (inOrbit) {
      const past: THREE.Vector3[] = []
      const t0 = Math.max(T.seco, t - P)
      for (let s = t0; s <= t; s += (t - t0) / 180 || 1) past.push(v3(model.ship(s)))
      past.push(v3(model.ship(t)))
      writePts(ringPast, past)
      const next: THREE.Vector3[] = []
      const t1 = Math.min(T.entry, t + P * 0.55)
      for (let s = t; s <= t1; s += (t1 - t) / 110 || 1) next.push(v3(model.ship(s)))
      writePts(ringNext, next)
    }

    // vehicles
    const padP = v3(ecefToScene(padEcef, a.jd))
    const shipP = v3(model.ship(Math.min(Math.max(t, 0), T.shipCatch)))
    if (t < 0 || t >= T.shipCatch) shipP.copy(padP)
    const boosterP = v3(model.booster(Math.min(Math.max(t, 0), T.boosterCatch)))
    if (t < 0 || t >= T.boosterCatch) boosterP.copy(padP)
    // Near the pad the vehicles and the tower are drawn ~100× too big (so they read), so a real 1 km
    // height would put the Ship halfway down a 13 km-tall drawn tower, skimming sideways into it. Within
    // ~100 km of the pad, height above the pad (and, much less, sideways distance) is stretched by the
    // same enlargement close in, smoothly capped further out: the vehicles come down from above the
    // drawn tower and settle into it, with continuous motion. Real positions are used for all numbers.
    const stretch = (P: THREE.Vector3) => {
      const sc = focusScale
      if (!(sc > 0)) return
      const d = P.clone().sub(padP)
      const wp = 1 - smooth((d.length() / K - 60) / 60)
      if (wp <= 0) return
      const pu = padP.clone().normalize()
      const v = d.dot(pu)
      const h = d.clone().sub(pu.clone().multiplyScalar(v))
      const hl = h.length()
      // eased (gaussian) so the last few hundred metres of a landing play out over several seconds
      // instead of a sudden drop; the first seconds of liftoff likewise
      const Lv = 1.3 * sc * wp // about the drawn tower height
      const Lh = 0.3 * sc * wp
      const vr = v > 0 ? v + Lv * (1 - Math.exp(-((v / (0.4 * K)) ** 2))) : v
      const hr = hl > 0 ? hl + Lh * (1 - Math.exp(-((hl / (0.5 * K)) ** 2))) : 0
      P.copy(padP).add(pu.multiplyScalar(vr))
      if (hl > 0) P.add(h.multiplyScalar(hr / hl))
    }
    const boosterAltReal = Math.max(0, boosterP.length() / K - RE_KM)
    const shipAltReal = Math.max(0, shipP.length() / K - RE_KM)
    if (t > 0 && t < T.boosterCatch) stretch(boosterP)
    if (t > 0 && t < T.shipCatch) stretch(shipP)
    const siteP = v3(ecefToScene(geodeticToEcef(25.99677, -97.15799, RE_KM + 0.3), a.jd))
    shipS.position.copy(shipP)
    boosterS.position.copy(boosterP)
    siteS.position.copy(siteP)

    const down = v3(ecefToScene({ x: downEcef.x, y: downEcef.y, z: downEcef.z }, a.jd), 1).normalize()
    const sA = shipAtt(t, shipP, a.jd, down)
    const bA = boosterAtt(t, boosterP, a.jd, down, sA)

    // ---- camera ----
    const R = RE_KM * K
    const factor = a.width / a.height < 0.8 ? Math.min(1.9, 0.78 / (a.width / a.height)) : 1
    const siteDir = siteP.clone().normalize()
    const shipDir = shipP.clone().normalize()
    // Earth view: the orbit from ~25° off its plane (south side, so the ship sits in the upper half
    // of the screen, clear of the time bar) so the ring reads as an ellipse, not a line
    const tc = Math.min(Math.max(t, 0), T.shipCatch - 60)
    const normal = v3(model.ship(tc)).cross(v3(model.ship(tc + 60))).normalize()
    // phones: the taller event panel leaves less room above Earth, so tilt less to keep the ship in the free area
    const tilt = a.width < 900 ? 0.24 : 0.44
    const tilted = shipDir.clone().multiplyScalar(Math.cos(tilt)).add(normal.clone().multiplyScalar(-Math.sin(tilt))).normalize()
    let wantDir: THREE.Vector3
    let wantAlt: number // km above the surface
    if (t < 420) {
      wantDir = siteDir
      wantAlt = 3800
    } else if (t < 1200) {
      const w = smooth((t - 420) / 780)
      wantDir = siteDir.clone().lerp(tilted, w).normalize()
      wantAlt = 3800 + (12000 - 3800) * w
    } else if (t < T.entry) {
      wantDir = tilted
      wantAlt = 12000
    } else if (t < T.shipCatch) {
      const w = smooth((t - T.entry) / (T.shipCatch - T.entry))
      wantDir = shipDir.clone().lerp(siteDir, w).normalize()
      wantAlt = 12000 + (3800 - 12000) * smooth((t - T.entry) / (T.transonic - T.entry))
    } else {
      wantDir = siteDir
      wantAlt = 3800
    }
    const wantDist = R + wantAlt * K * factor

    // Close (chase) camera: on the stack, then Super Heavy through its catch, otherwise the Ship.
    const focus: 'stack' | 'booster' | 'ship' = t < T.staging ? 'stack' : t < T.boosterCatch + 25 ? 'booster' : 'ship'
    const fP = focus === 'booster' ? boosterP : shipP
    const fU = fP.clone().normalize()
    // real altitude (not the stretched drawing height) so the camera distance and aim change smoothly
    const fAlt = focus === 'ship' ? shipAltReal : boosterAltReal
    // aim at the middle of the (enlarged) body; on the last ~20 km of a landing, ease the aim
    // toward the pad so the tower is in frame for the catch
    const fNose = focus === 'booster' ? bA.nose : focus === 'ship' ? sA.nose : bA.nose
    const fLen = focus === 'booster' ? LB : focus === 'ship' ? LS : 1
    const aim = fP.clone().add(fNose.clone().multiplyScalar(fLen * 0.5 * focusScale))
    const landing = (focus === 'booster' && t > 300) || (focus === 'ship' && t > T.transonic)
    if (landing) aim.lerp(padP.clone().add(padP.clone().normalize().multiplyScalar(0.6 * focusScale)), 0.45 * smooth(1 - fAlt / 20))
    let heading: THREE.Vector3
    if (focus !== 'ship' || t < T.seco) heading = horiz(down, fU, down)
    else if (t < T.deorbitEnd + 240) heading = horiz(inertVel((s) => model.ship(s), t), fU, down)
    else heading = horiz(relVel((s) => model.ship(s), Math.min(t, T.shipLandingBurn - 10), a.jd), fU, down)
    const side = fU.clone().cross(heading).normalize()
    // mostly side-on, so boostback and the landing burns read across the screen, a bit behind and above
    const wantOff = heading.clone().multiplyScalar(-0.3).add(side.multiplyScalar(0.9)).add(fU.clone().multiplyScalar(0.25)).normalize()
    const phoneK = a.width < 900 ? 1.15 : 1
    const wantKm = Math.min(280, (30 + fAlt * 1.0) * phoneK)
    const jump = Math.abs(t - lastT) > 90 || !isFinite(lastT)
    lastT = t

    const cam = a.camera.position
    let settled = true
    const goalW = a.cam === 'close' ? 1 : 0
    // focus point: carried with the vehicle each frame, eased only across hand-overs
    if (!closeStarted || jump) {
      focusPt.copy(aim)
      offDir.copy(wantOff)
      closeKm = wantKm
      closeStarted = true
    } else {
      focusPt.add(aim.clone().sub(lastFocus))
      const kf = 1 - Math.exp(-a.dt * 4)
      focusPt.lerp(aim, kf)
      const ko = 1 - Math.exp(-a.dt * 1.6)
      offDir.lerp(wantOff, ko).normalize()
      closeKm = Math.exp(Math.log(closeKm) + (Math.log(wantKm) - Math.log(closeKm)) * ko)
    }
    lastFocus.copy(aim)

    if (a.follow) {
      if (!started) {
        camDir.copy(cam).normalize()
        camDist = Math.max(cam.length(), R * 1.002)
        started = true
      }
      const kd = 1 - Math.exp(-a.dt * 2.6)
      const ka = 1 - Math.exp(-a.dt * 3.2)
      camDist = Math.exp(Math.log(camDist) + (Math.log(wantDist) - Math.log(camDist)) * kd)
      camDir.lerp(wantDir, ka).normalize()
      const kw = 1 - Math.exp(-a.dt * 1.8)
      closeW += (goalW - closeW) * kw
      if (Math.abs(goalW - closeW) < 0.002) closeW = goalW
      const ws = smooth(closeW)
      const posC = focusPt.clone().add(offDir.clone().multiplyScalar(closeKm * K))
      const distC = posC.length()
      const dir = camDir.clone().lerp(posC.clone().normalize(), ws).normalize()
      const dist = Math.exp(Math.log(camDist) + (Math.log(distC) - Math.log(camDist)) * ws)
      cam.copy(dir).multiplyScalar(dist).add(root.position)
      const target = focusPt.clone().multiplyScalar(aimW(closeW)).add(root.position)
      upNow.copy(pole()).lerp(fU, ws).normalize()
      a.camera.up.copy(upNow)
      a.camera.lookAt(target)
      lastTarget.copy(target)
      settled = Math.abs(goalW - closeW) < 0.03 &&
        (goalW === 1 ? focusPt.distanceTo(aim) < closeKm * K * 0.2 : Math.abs(Math.log(camDist / wantDist)) < 0.05 && camDir.angleTo(wantDir) < 0.03)
    } else {
      started = false
      // user is steering: keep orbiting the same point, carried along with the vehicle
      const ws = smooth(closeW)
      const target = focusPt.clone().multiplyScalar(aimW(closeW)).add(root.position)
      cam.add(target.clone().sub(lastTarget))
      lastTarget.copy(target)
      upNow.copy(pole()).lerp(fU, ws).normalize()
      a.camera.lookAt(target)
    }

    // ---- vehicles: sizes, attitude, plumes ----
    a.camera.updateMatrixWorld()
    const fov = THREE.MathUtils.degToRad(a.camera.fov)
    const pins: EventPin[] = []
    const camRel = cam.clone().sub(root.position)
    const wppAt = (p: THREE.Vector3) => (2 * Math.tan(fov / 2) * Math.max(p.distanceTo(camRel), 1e-12)) / a.height
    const place = (s: THREE.Sprite, px: number) => {
      s.scale.setScalar(wppAt(s.position) * px)
      const hidden = occluded(s.position, camRel, R * 0.9995)
      s.visible = !hidden
      return !hidden
    }
    const pin = (key: PinKey, p: THREE.Vector3) => {
      const v = p.clone().add(root.position).project(a.camera)
      if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) {
        pins.push({ key, x: (v.x * 0.5 + 0.5) * a.width, y: (-v.y * 0.5 + 0.5) * a.height })
      }
    }
    const ws = smooth(closeW)
    const closePx = Math.max(80, Math.min(230, Math.min(a.height * 0.28, a.width * 0.3)))
    // a lone Super Heavy or Ship is shorter than the stack: enlarge a bit more so it still reads
    const wantMul = focus === 'ship' ? 1.6 : focus === 'booster' ? 1.25 : 1
    sizeMul = jump ? wantMul : sizeMul + (wantMul - sizeMul) * (1 - Math.exp(-a.dt * 1.5))
    // close-camera size only while the camera is actually near the vehicle; zoomed or dragged out,
    // they go back to small markers so nothing reads as a giant structure next to Earth or the Moon
    const dFocusKm = fP.distanceTo(camRel) / K
    const nearW = 1 - smooth((dFocusKm - 700) / 1800)
    const wv = ws * nearW
    const stackPx = (22 + (closePx - 22) * wv) * sizeMul
    const bodyOn = wv > 0.35
    const earthPx = (R / Math.max(camRel.length(), 1e-12)) * (a.height / (2 * Math.tan(fov / 2)))
    const dotView = earthPx < 12 // Earth is a dot: no flares or vehicle markers piled on it
    // lighting: reflection map up = local vertical, dimmed on the night side
    const sunDir = a.sun.clone().sub(root.position).normalize()
    kit.setLight(fU, smooth((fU.dot(sunDir) + 0.12) / 0.3))
    const flicker = 1 + 0.07 * Math.sin(performance.now() * 0.031) + 0.04 * Math.sin(performance.now() * 0.067)
    let burning = false
    const padU = padP.clone().normalize()
    const uprange = horiz(down, padU, down).negate()
    const pose = (v: Vehicle, p: THREE.Vector3, att: Att, scale: number, show: boolean, offset = 0, lift = 0) => {
      if (!show || dotView || occluded(p, camRel, R * 0.9995)) {
        v.group.visible = false
        return
      }
      v.group.visible = true
      // roll: belly (heat shield, +Z) toward the ground, uprange when standing vertical. Carried
      // from the last frame (no sudden half-turn when the nose passes through vertical) and eased
      // toward the wanted side
      const Uv = p.clone().normalize()
      const zRaw = Uv.clone().negate().sub(att.nose.clone().multiplyScalar(-Uv.dot(att.nose)))
      const want = zRaw.add(horiz(uprange, Uv, uprange).multiplyScalar(0.25))
      want.sub(att.nose.clone().multiplyScalar(want.dot(att.nose))).normalize()
      const prev = rollState.get(v)
      const zDir = prev ? prev.clone().sub(att.nose.clone().multiplyScalar(prev.dot(att.nose))) : want.clone()
      if (!prev || jump || zDir.lengthSq() < 1e-6) zDir.copy(want)
      else zDir.normalize().lerp(want, 1 - Math.exp(-a.dt * 2.5)).normalize()
      if (!(zDir.lengthSq() > 0.5)) zDir.copy(want)
      rollState.set(v, zDir.clone())
      const xDir = att.nose.clone().cross(zDir).normalize()
      zDir.copy(xDir).cross(att.nose).normalize()
      M.makeBasis(xDir, att.nose, zDir)
      v.group.quaternion.setFromRotationMatrix(M)
      v.group.position.copy(p).add(att.nose.clone().multiplyScalar(offset * scale)).add(Uv.multiplyScalar(lift * scale))
      v.group.scale.setScalar(scale)
      v.body.visible = bodyOn
      const on = att.burn > 0
      v.plume.visible = on && bodyOn
      v.glow.visible = on
      if (on) {
        burning = true
        v.plume.scale.set(1, att.burn * flicker, 1)
        // in the Earth view the glow alone marks the burn (≈ 30 px flare)
        const g = bodyOn ? 0.32 : 1.4
        v.glow.scale.setScalar(g * flicker)
      }
    }
    const flying = t > 0 && t < T.shipCatch
    const boosterFlying = t > 0 && t < T.boosterCatch
    const stacked = t < T.staging
    const sep = stacked ? 1 : 1 - smooth((t - T.staging) / 25)
    const scaleAt = (p: THREE.Vector3) => wppAt(p) * stackPx
    const scaleShip = scaleAt(shipP)
    focusScale = scaleAt(focus === 'booster' ? boosterP : shipP)
    // on the launch mount before liftoff, hanging from the chopsticks after a catch (fades out over
    // the last ~3 km so the enlarged bodies meet the enlarged tower)
    const near = (p: THREE.Vector3) => smooth(1 - (p.length() / K - RE_KM) / 3)
    const bLift = (t < T.staging ? MOUNT_Y : HANG_BOOSTER) * near(boosterP)
    const sLift = (stacked ? MOUNT_Y : HANG_SHIP) * near(shipP)
    pose(boosterV, boosterP, bA, scaleAt(boosterP), t < T.boosterCatch + 120, 0, bLift)
    pose(shipV, shipP, stacked ? { nose: bA.nose, burn: 0 } : sA, scaleShip, true, LB * sep, stacked ? bLift : sLift)

    // tower beside the pad, chopsticks toward the vehicle
    // the enlarged tower stands beside the vehicle on screen (never between it and the camera):
    // lateral to the view while the camera follows, frozen while the user steers
    const lateral = padU.clone().cross(horiz(camRel.clone().sub(padP), padU, uprange)).normalize()
    if (lateral.dot(uprange) < 0) lateral.negate()
    if (towerDir.lengthSq() < 0.5 || jump) towerDir.copy(lateral)
    else if (a.follow) towerDir.lerp(lateral, 1 - Math.exp(-a.dt * 1.5)).normalize()
    towerDir.sub(padU.clone().multiplyScalar(towerDir.dot(padU))).normalize()
    const towerSide = towerDir
    const towerScale = scaleAt(padP)
    tower.visible = bodyOn && !dotView && padP.distanceTo(camRel) / K < 2500 && !occluded(padP, camRel, R * 0.9995)
    if (tower.visible) {
      M.makeBasis(towerSide, padU, towerSide.clone().cross(padU).normalize())
      tower.quaternion.setFromRotationMatrix(M)
      tower.position.copy(padP).add(towerSide.clone().multiplyScalar(TOWER_GAP * towerScale))
      tower.scale.setScalar(towerScale)
    }

    const siteVis = place(siteS, 9) && !dotView
    if (dotView) siteS.visible = false
    shipS.visible = flying && !bodyOn && !dotView && place(shipS, 12)
    boosterS.visible = boosterFlying && !bodyOn && !dotView && place(boosterS, 10)
    const shipSeen = flying && (shipS.visible || shipV.group.visible)
    const boosterSeen = boosterFlying && (boosterS.visible || boosterV.group.visible)
    const mid = (p: THREE.Vector3, att: Att, len: number, sc: number) => (bodyOn ? p.clone().add(att.nose.clone().multiplyScalar(len * sc * 0.5)) : p)
    if (siteVis && !(bodyOn && focusPt.distanceTo(siteP) < closeKm * K * 0.15 && (t < 0 || t > T.shipCatch - 30 || (t > T.boosterCatch - 30 && t < T.boosterCatch + 25)))) pin('site', siteP)
    const apart = shipP.distanceTo(boosterP) / wppAt(shipP)
    if (shipSeen) {
      if (boosterFlying && (stacked || apart < (bodyOn ? stackPx * 0.6 : 14))) pin('stack', mid(boosterP, bA, 1, scaleAt(boosterP)))
      else pin('ship', mid(shipP, sA, LS, scaleShip))
    } else if (bodyOn && t <= 0) pin('stack', mid(boosterP, bA, 1, scaleAt(boosterP)))
    if (boosterSeen && !stacked && apart >= (bodyOn ? stackPx * 0.6 : 14)) pin('booster', mid(boosterP, bA, LB, scaleAt(boosterP)))
    if (inOrbit && t > T.insertionEnd && !bodyOn) {
      for (const dt of [-1350, 900, -2400, 1500]) {
        const lp = v3(model.ship(Math.min(T.entry, Math.max(T.seco, t + dt))))
        if (!occluded(lp, camRel, R)) {
          pin('leo', lp)
          break
        }
      }
    }
    const ll = model.shipLatLon(Math.min(Math.max(t, 0), T.shipCatch))
    return {
      t,
      pins,
      settled,
      target: lastTarget.clone(),
      up: upNow.clone(),
      closeW,
      focus,
      focusKm: focusPt.distanceTo(camRel) / K,
      burning,
      earthPx,
      shipAltKm: ll.altKm,
      shipLat: ll.lat,
      shipLon: ll.lon,
    }
  }

  const camW = new THREE.Vector3()
  /** Second pass: the enlarged vehicles and Pad 2 over the main render, depth cleared, tight planes. */
  function renderOverlay(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    camera.getWorldPosition(camW)
    let minD = Infinity
    let maxD = 0
    for (const g of [shipV.group, boosterV.group, tower]) {
      if (!g.visible) continue
      const d = g.position.clone().add(vroot.position).distanceTo(camW)
      const sz = g.scale.x * 3
      minD = Math.min(minD, Math.max(d - sz, d * 0.05))
      maxD = Math.max(maxD, d + sz)
    }
    if (!(maxD > 0)) return
    vworld.scale.setScalar(AU_KM)
    vworld.position.copy(camW).multiplyScalar(-AU_KM)
    vcam.copy(camera)
    vcam.position.set(0, 0, 0)
    vcam.near = Math.max(minD * 0.5 * AU_KM, 1e-6)
    vcam.far = maxD * 2 * AU_KM
    vcam.updateProjectionMatrix()
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(vscene, vcam)
    renderer.autoClear = auto
  }

  function dispose(group: THREE.Group, spin: THREE.Group, obliquityDeg: number) {
    detachEarth(group, spin, obliquityDeg)
    scene.remove(root)
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
    })
    fineGeo.dispose()
    earthTex.dispose()
    eventMat.dispose()
    kit.dispose()
  }

  return {
    root,
    update,
    renderOverlay,
    attachEarth,
    dispose,
    pole,
    resetFollow: () => {
      started = false
      closeStarted = false
      lastT = NaN
    },
    /** Start in the close camera immediately (no ease from the solar-system view). */
    snapClose: (w: number) => {
      closeW = w
    },
  }
}

export type Flight15Layer = ReturnType<typeof createFlight15Layer>
