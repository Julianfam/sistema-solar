/**
 * Three.js layer for the temporary BepiColombo-at-Mercury event. Lives around Mercury; the main scene is
 * true scale (1 unit = 1 AU). The spacecraft are drawn at their real size (metres) in a second pass with
 * their own near/far planes, centred on the camera, so the close camera can sit a few tens of metres away.
 */
import * as THREE from 'three'
import { AU_KM, STANDISH, positionClassical, standishAt } from '../kepler'
import { markerTexture } from '../textures'
import {
  ORBIT_MIO,
  ORBIT_MPO,
  RM_KM,
  T,
  T0_JD,
  approachPts,
  mercuryPole,
  mpoOrbitAt,
  mpoP,
  orbitPts,
  stackP,
  type BepiCam,
  type P2,
} from './bepi'
import { createBepiKit } from './bepiCraft'

export type BepiPinKey = 'stack' | 'mio' | 'mpo' | 'mosif' | 'orbitMio' | 'orbitMpo'

export interface BepiPin {
  key: BepiPinKey
  x: number
  y: number
}

export interface BepiFrame {
  t: number
  pins: BepiPin[]
  settled: boolean
  target: THREE.Vector3
  up: THREE.Vector3
  closeW: number
  /** Mercury's radius on screen (px). */
  mercuryPx: number
  /** Followed craft: altitude (km) and speed relative to Mercury (km/s). */
  altKm: number
  speedKms: number
  focus: 'stack' | 'mio' | 'mpo'
  /** MPO's current orbit (altitudes, km). */
  mpoPeri: number
  mpoApo: number
  /** Close-camera distance to the followed craft (m), for the honesty line. */
  camM: number
  burning: boolean
}

const K = 1 / AU_KM

function smooth(x: number): number {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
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

export function createBepiLayer(scene: THREE.Scene) {
  const root = new THREE.Group() // scene axes, centred on Mercury, AU
  scene.add(root)

  // ---- orbital frame (scene axes): periapsis over the south pole, approach from the night side (ours) ----
  const pv = mercuryPole()
  const N = new THREE.Vector3(pv.x, pv.y, pv.z).normalize()
  const merc0 = positionClassical(standishAt(STANDISH.mercury, T0_JD))
  const sun0 = new THREE.Vector3(-merc0.x, -merc0.y, -merc0.z).normalize()
  const P = N.clone().negate()
  const Qd = sun0.clone().sub(N.clone().multiplyScalar(sun0.dot(N))).normalize()
  const H = P.clone().cross(Qd).normalize()
  /** Orbital-plane point (km) -> scene vector (km). */
  const to3 = (p: P2, out = new THREE.Vector3()) => out.copy(P).multiplyScalar(p.x).addScaledVector(Qd, p.y)

  // ---- orbit lines (AU, relative to Mercury) ----
  const kmPts = (pts: P2[]) => pts.map((p) => to3(p).multiplyScalar(K))
  const lineMio = dynLine(361, 0x9dceb6, 0.75)
  writePts(lineMio, kmPts(orbitPts(ORBIT_MIO.periAlt, ORBIT_MIO.apoAlt, 360)))
  const lineMpoFinal = dynLine(181, 0xe4c48a, 0.4)
  writePts(lineMpoFinal, kmPts(orbitPts(ORBIT_MPO.periAlt, ORBIT_MPO.apoAlt, 180)))
  const lineMpoNow = dynLine(241, 0xe4c48a, 0.85)
  const lineApproach = dynLine(121, 0xf7f2e8, 0.5)
  writePts(lineApproach, kmPts(approachPts(-4 * 3600, 120)))
  root.add(lineMio, lineMpoFinal, lineMpoNow, lineApproach)

  const sStack = sprite('#f7f2e8')
  const sMio = sprite('#9dceb6')
  const sMpo = sprite('#e4c48a')
  const sMosif = sprite('#e8e6df')
  root.add(sStack, sMio, sMpo, sMosif)

  // ---- spacecraft, real size (metres), drawn in their own pass ----
  const kit = createBepiKit()
  const vscene = new THREE.Scene()
  const vsun = new THREE.DirectionalLight(0xfff2dd, 3.0)
  // fill so the craft still reads on Mercury's night side (Mercury-shine and starlight are far weaker)
  const vfill = new THREE.HemisphereLight(0xb8ae9e, 0x3a3c44, 1.9)
  vscene.add(vsun, vsun.target, vfill)
  vscene.add(kit.mpo, kit.mosif, kit.mio)
  const vcam = new THREE.PerspectiveCamera()

  // ---- attitude helpers ----
  const tmpA = new THREE.Vector3()
  const tmpB = new THREE.Vector3()
  const M4 = new THREE.Matrix4()
  const posKm = (fn: (t: number) => P2, t: number, out = new THREE.Vector3()) => to3(fn(t), out)
  const velKm = (fn: (t: number) => P2, t: number) => {
    const a = posKm(fn, t - 5, tmpA.clone())
    const b = posKm(fn, t + 5, tmpB.clone())
    return b.sub(a).multiplyScalar(0.1)
  }
  /** Basis quaternion from a wanted +Y and a preferred +Z (made orthogonal). */
  const basisQ = (y: THREE.Vector3, zPref: THREE.Vector3) => {
    const Y = y.clone().normalize()
    let Z = zPref.clone().sub(Y.clone().multiplyScalar(zPref.dot(Y)))
    if (Z.lengthSq() < 1e-8) Z = new THREE.Vector3(1, 0, 0).cross(Y)
    Z.normalize()
    const X = Y.clone().cross(Z).normalize()
    M4.makeBasis(X, Y, Z)
    return new THREE.Quaternion().setFromRotationMatrix(M4)
  }
  /** Cruise attitude (ours): stack axis at 90° to the Sun, the solar wing's face toward the Sun. */
  const cruiseQ = (sun: THREE.Vector3) => basisQ(N.clone().sub(sun.clone().multiplyScalar(N.dot(sun))), sun)
  /** Stack attitude: retrograde (thrusters forward) around the burn, cruise otherwise. */
  const stackQ = (t: number, sun: THREE.Vector3) => {
    const retro = basisQ(velKm(stackP, Math.min(Math.max(t, -1800), T.burnEnd)).negate(), sun)
    const cruise = cruiseQ(sun)
    if (t < T.burnEnd + 300) return retro
    return retro.slerp(cruise, smooth((t - T.burnEnd - 300) / 900))
  }

  // ---- Mercury orientation while the event is open (real pole) ----
  const YAX = new THREE.Vector3(0, 1, 0)
  function attachMercury(group: THREE.Group) {
    group.quaternion.setFromUnitVectors(YAX, N)
  }
  function detachMercury(group: THREE.Group, obliquityDeg: number) {
    group.rotation.set(0, 0, THREE.MathUtils.degToRad(obliquityDeg))
    if (mercMesh && savedMat) mercMesh.material = savedMat
    mercMesh = null
    savedMat = null
  }
  // Matte Mercury while the event is open: the sim's sunlight is tuned for planets seen as dots and
  // washes a close Mercury out to white. Brightness is scaled by Mercury's distance from the Sun.
  const mercMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.035 })
  let mercMesh: THREE.Mesh | null = null
  let savedMat: THREE.Material | THREE.Material[] | null = null
  function attachMesh(mesh: THREE.Mesh | null) {
    if (!mesh) return
    mercMesh = mesh
    savedMat = mesh.material
    const old = Array.isArray(savedMat) ? savedMat[0] : savedMat
    const map = (old as THREE.MeshStandardMaterial).map ?? null
    mercMat.map = map
    mercMat.emissiveMap = map
    mercMat.needsUpdate = true
    mesh.material = mercMat
  }

  // ---- camera state ----
  let closeW = 1
  let started = false
  let lastT = NaN
  const focusPt = new THREE.Vector3() // km, Mercury-relative
  const lastFocus = new THREE.Vector3()
  const offDir = new THREE.Vector3()
  let closeM = 24
  const camDirM = new THREE.Vector3()
  let camDistM = 0 // km
  const lastTarget = new THREE.Vector3()
  const upNow = new THREE.Vector3()
  const camKm = new THREE.Vector3()

  function occluded(pKm: THREE.Vector3, camRelKm: THREE.Vector3, rKm: number): boolean {
    const d = tmpA.copy(pKm).sub(camRelKm)
    const a = d.dot(d)
    const b = 2 * camRelKm.dot(d)
    const c = camRelKm.dot(camRelKm) - rKm * rKm
    const disc = b * b - 4 * a * c
    if (disc <= 0 || a === 0) return false
    const s = (-b - Math.sqrt(disc)) / (2 * a)
    return s > 0 && s < 0.999
  }

  interface UpdateArgs {
    jd: number
    dt: number
    camera: THREE.PerspectiveCamera
    mercuryGroup: THREE.Group
    follow: boolean
    cam: BepiCam
    sun: THREE.Vector3
    width: number
    height: number
    free: { w: number; h: number }
  }

  const mioAxisSep = new THREE.Vector3()
  const mosifAxis = new THREE.Vector3()
  let axesFor = NaN

  function update(a: UpdateArgs): BepiFrame {
    const t = (a.jd - T0_JD) * 86400
    root.position.copy(a.mercuryGroup.position)
    attachMercury(a.mercuryGroup)
    const sunAu = a.sun.distanceTo(root.position)
    const sun = a.sun.clone().sub(root.position).normalize()
    mercMat.color.setScalar(0.05 * sunAu * sunAu)
    // separation directions, fixed per opening (from the attitude at that moment)
    if (axesFor !== 1) {
      mioAxisSep.set(0, 1, 0).applyQuaternion(cruiseQ(sun))
      mosifAxis.copy(mioAxisSep)
      axesFor = 1
    }

    // positions (km, Mercury-relative)
    const stack = posKm(stackP, t)
    const mpo = posKm(mpoP, t)
    const mio = stack.clone()
    const mioSep = t > T.mioSep
    if (mioSep) mio.addScaledVector(mioAxisSep, Math.min(0.06 * (t - T.mioSep), 2000) / 1000)
    const mosifOff = t > T.mosif ? Math.min(0.05 * (t - T.mosif), 1500) / 1000 : 0
    const mosif = mpo.clone().addScaledVector(mosifAxis, mosifOff)

    // attitudes
    const qStack = stackQ(t, sun)
    const qCruise = cruiseQ(sun)
    let qMpo = qStack
    if (t > T.mosif) {
      const nadir = basisQ(N.clone().sub(mpo.clone().normalize().multiplyScalar(N.dot(mpo.clone().normalize()))), mpo.clone().normalize().negate())
      qMpo = qCruise.clone().slerp(nadir, smooth((t - T.mosif - 1800) / 1800))
    } else if (mioSep) qMpo = qCruise
    const spin = mioSep ? ((performance.now() / 1000) * (15 / 60)) * Math.PI * 2 : 0 // 15 rpm (fact sheet), shown in real time
    const qMio = (mioSep ? qCruise.clone() : qStack.clone()).multiply(new THREE.Quaternion().setFromAxisAngle(YAX, spin))

    // focus and phase
    const focus: BepiFrame['focus'] = t < T.mioSep ? 'stack' : t < T.mosif - 1800 ? 'mio' : 'mpo'
    const fPos = focus === 'stack' ? stack : focus === 'mio' ? mio : mpo
    const fFn = focus === 'mpo' ? mpoP : stackP
    const v = velKm(fFn, t)
    const r = fPos.clone().normalize()

    // ---- lines ----
    const captured = t >= T.burnEnd
    ;(lineMio.material as THREE.LineBasicMaterial).opacity = captured ? 0.75 : 0.28
    lineApproach.visible = t < T.burnEnd + 3 * 3600
    const descending = t > T.mosif
    lineMpoNow.visible = descending && t < T.mpoFinal
    if (lineMpoNow.visible) {
      const o = mpoOrbitAt(t)
      writePts(lineMpoNow, kmPts(orbitPts(o.periAlt, o.apoAlt, 240)))
    }
    ;(lineMpoFinal.material as THREE.LineBasicMaterial).opacity = t >= T.mpoFinal ? 0.9 : 0.32

    // ---- camera ----
    const phone = a.width < 900
    const aspect = a.width / a.height
    const tanH = Math.tan(THREE.MathUtils.degToRad(a.camera.fov) / 2)
    // Mercury view: whole 590 × 11 640 km orbit, seen ~25° off its plane from the Sun's side, north up
    const rpM = RM_KM + ORBIT_MIO.periAlt
    const raM = RM_KM + ORBIT_MIO.apoAlt
    const aM = (rpM + raM) / 2
    const bM = Math.sqrt(rpM * raM)
    const halfV = aM * 1.1
    const halfW = bM * 1.15
    const distWant = Math.max(halfV / (tanH * a.free.h), halfW / (tanH * Math.max(aspect * a.free.w, 0.25))) * 1.06
    const centerWant = N.clone().multiplyScalar(((raM - rpM) / 2) * 0.92)
    const dirWant = H.clone().multiplyScalar(Math.cos(0.45)).addScaledVector(Qd, Math.sin(0.45)).normalize()

    // close camera on the followed craft (metres)
    // side-on to the stack axis (so MPO, MOSIF/Mio and the wing all read), from above (Mercury behind)
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(focus === 'mio' ? qCruise : focus === 'mpo' ? qMpo : qStack)
    let side = axis.clone().cross(r)
    if (side.lengthSq() < 1e-6) side = v.clone().cross(r)
    side.normalize()
    if (side.dot(sun) < 0) side.negate()
    const wantOff = r.clone().multiplyScalar(0.8).addScaledVector(side, 0.75)
    wantOff.addScaledVector(axis, -0.6 * wantOff.dot(axis)).normalize()
    const sepM = focus === 'mio' ? mio.distanceTo(mpo) * 1000 : focus === 'mpo' && t < T.mosif + 4 * 3600 ? mosif.distanceTo(mpo) * 1000 : 0
    // the two craft drift apart across the screen: back off so both stay in the free part of the view
    const wantM = Math.min(4000, (phone ? 30 : 21) + (sepM * 0.5 * 1.35) / (tanH * Math.min(Math.max(aspect * a.free.w, 0.3), 1.6)))
    // aim: middle of the craft (stack ~4 m tall, wing out to ~10 m), or between the two craft
    const aimKm = fPos.clone()
    const bodyMid = new THREE.Vector3(2.6, 1.9, 0).applyQuaternion(focus === 'mio' ? qMio : focus === 'mpo' ? qMpo : qStack)
    aimKm.addScaledVector(bodyMid, 0.001)
    if (focus === 'mio') aimKm.lerp(mpo, 0.5)
    if (focus === 'mpo' && t < T.mosif + 4 * 3600 && t > T.mosif) aimKm.lerp(mosif, 0.5)

    const jump = !isFinite(lastT) || Math.abs(t - lastT) > 600 * Math.max(1, Math.abs(a.dt) * 60)
    lastT = t
    if (jump || !started) {
      focusPt.copy(aimKm)
      offDir.copy(wantOff)
      closeM = wantM
    } else {
      focusPt.add(aimKm.clone().sub(lastFocus))
      focusPt.lerp(aimKm, 1 - Math.exp(-a.dt * 4))
      const ko = 1 - Math.exp(-a.dt * 1.6)
      offDir.lerp(wantOff, ko).normalize()
      closeM = Math.exp(Math.log(closeM) + (Math.log(wantM) - Math.log(closeM)) * ko)
    }
    lastFocus.copy(aimKm)

    // during the separations the two craft drift apart along the stack axis: keep that axis across the
    // screen (wide free area on desktop and phones) instead of up and down
    const sepView = focus === 'mio' || (focus === 'mpo' && t > T.mosif - 1800 && t < T.mosif + 4 * 3600)
    const upClose = r.clone()
    if (sepView) {
      const u = axis.clone().cross(offDir)
      if (u.lengthSq() > 1e-6) {
        u.normalize()
        if (u.dot(r) < 0) u.negate()
        upClose.copy(u)
      }
    }
    const cam = a.camera.position
    const goalW = a.cam === 'close' ? 1 : 0
    let settled = true
    if (a.follow) {
      if (!started) {
        camDirM.copy(dirWant)
        camDistM = distWant
        started = true
      }
      const kd = 1 - Math.exp(-a.dt * 2.6)
      camDistM = Math.exp(Math.log(camDistM) + (Math.log(distWant) - Math.log(camDistM)) * kd)
      camDirM.lerp(dirWant, kd).normalize()
      closeW += (goalW - closeW) * (1 - Math.exp(-a.dt * 1.6))
      if (Math.abs(goalW - closeW) < 0.002) closeW = goalW
      const ws = smooth(closeW)
      const posM = centerWant.clone().addScaledVector(camDirM, camDistM) // km
      const posC = focusPt.clone().addScaledVector(offDir, closeM / 1000)
      // log-distance blend around the craft: a smooth zoom from the wide view to a few tens of metres
      const fromV = posM.clone().sub(focusPt)
      const toV = posC.clone().sub(focusPt)
      const dir = fromV.clone().normalize().lerp(toV.clone().normalize(), ws).normalize()
      const dist = Math.exp(Math.log(fromV.length()) + (Math.log(toV.length()) - Math.log(fromV.length())) * ws)
      camKm.copy(focusPt).addScaledVector(dir, dist)
      const aw = smooth(Math.min(1, closeW * 2.5))
      const targetKm = centerWant.clone().lerp(focusPt, aw)
      cam.copy(camKm).multiplyScalar(K).add(root.position)
      const target = targetKm.multiplyScalar(K).add(root.position)
      upNow.copy(N).lerp(upClose, ws).normalize()
      a.camera.up.copy(upNow)
      a.camera.lookAt(target)
      lastTarget.copy(target)
      settled = Math.abs(goalW - closeW) < 0.03
    } else {
      started = false
      const ws = smooth(closeW)
      const targetKm = centerWant.clone().lerp(focusPt, smooth(Math.min(1, closeW * 2.5)))
      const target = targetKm.multiplyScalar(K).add(root.position)
      cam.add(target.clone().sub(lastTarget))
      lastTarget.copy(target)
      upNow.copy(N).lerp(upClose, ws).normalize()
      a.camera.lookAt(target)
    }
    a.camera.updateMatrixWorld()
    camKm.copy(cam).sub(root.position).multiplyScalar(AU_KM)

    // ---- markers, models, pins ----
    const fov = THREE.MathUtils.degToRad(a.camera.fov)
    const wppKm = (pKm: THREE.Vector3) => (2 * Math.tan(fov / 2) * Math.max(pKm.distanceTo(camKm), 1e-9)) / a.height
    const mercuryPx = (RM_KM / Math.max(camKm.length(), 1e-9)) * (a.height / (2 * Math.tan(fov / 2)))
    const pins: BepiPin[] = []
    const pin = (key: BepiPinKey, pKm: THREE.Vector3) => {
      const s = pKm.clone().multiplyScalar(K).add(root.position).project(a.camera)
      if (s.z < 1 && Math.abs(s.x) < 1.1 && Math.abs(s.y) < 1.1) pins.push({ key, x: (s.x * 0.5 + 0.5) * a.width, y: (-s.y * 0.5 + 0.5) * a.height })
    }
    const near = (pKm: THREE.Vector3) => pKm.distanceTo(camKm) < 6 // km: models only up close
    const visible = (pKm: THREE.Vector3) => !occluded(pKm, camKm, RM_KM * 0.999)
    // a real-size craft only a few pixels big (e.g. drifting apart after a separation) also gets its dot
    const tinyPx = (pKm: THREE.Vector3) => 0.004 / wppKm(pKm) < 10
    const placeSprite = (s: THREE.Sprite, pKm: THREE.Vector3, px: number, show: boolean) => {
      s.visible = show && (!near(pKm) || tinyPx(pKm)) && visible(pKm)
      if (s.visible) {
        s.position.copy(pKm).multiplyScalar(K)
        s.scale.setScalar(wppKm(pKm) * px * K)
      }
      return s.visible
    }
    const stacked = t < T.mioSep
    const showStackS = placeSprite(sStack, stack, 12, stacked)
    const showMioS = placeSprite(sMio, mio, 10, !stacked)
    const showMpoS = placeSprite(sMpo, mpo, 10, !stacked)
    placeSprite(sMosif, mosif, 8, t > T.mosif && t < T.mosif + 6 * 3600 && near(mosif))
    const closeOn = near(fPos)
    if (showStackS) pin('stack', stack)
    if (showMioS && !near(mio)) pin('mio', mio)
    if (showMpoS && !near(mpo)) pin('mpo', mpo)

    // models (metres, camera at the origin)
    const place = (g: THREE.Object3D, pKm: THREE.Vector3, q: THREE.Quaternion, show: boolean) => {
      g.visible = show && near(pKm)
      if (g.visible) {
        g.position.copy(pKm).sub(camKm).multiplyScalar(1000)
        g.quaternion.copy(q)
      }
    }
    place(kit.mpo, mpo, qMpo, true)
    const mosifShown = t < T.mosif + 6 * 3600
    place(kit.mosif, mosif, t > T.mosif ? qCruise : qMpo, mosifShown)
    place(kit.mio, mio, qMio, true)
    const burning = t >= 0 && t < T.burnEnd
    kit.setBurn(burning, performance.now())
    vsun.position.copy(sun)
    vsun.target.position.set(0, 0, 0)

    if (closeOn) {
      // part tags on the real-size models
      const tagAt = (key: BepiPinKey, g: THREE.Object3D, local: THREE.Vector3) => {
        if (!g.visible) return
        const w = local.clone().applyQuaternion(g.quaternion).multiplyScalar(0.001).add(g.position.clone().multiplyScalar(0.001)).add(camKm)
        pin(key, w)
      }
      tagAt('mpo', kit.mpo, new THREE.Vector3(1.2, 0.4, 0.9))
      if (kit.mio.visible) tagAt('mio', kit.mio, new THREE.Vector3(0, 1.0, 0))
      if (kit.mosif.visible && t < T.mosif + 6 * 3600) tagAt('mosif', kit.mosif, new THREE.Vector3(-1.5, 0.9, 0))
      if (stacked) {
        // the stack: MPO below, MOSIF with Mio inside on top
      }
    } else if (a.cam === 'mercury' || closeW < 0.5) {
      // orbit labels near apoapsis (Mio) and on MPO's target orbit
      const apo = to3({ x: -raM, y: 0 })
      if (visible(apo)) pin('orbitMio', apo)
      if (t > T.mosif + 86400) {
        const o = mpoOrbitAt(t)
        const apo2 = to3({ x: -(RM_KM + o.apoAlt), y: 0 })
        if (visible(apo2)) pin('orbitMpo', apo2)
      }
    }

    const fAlt = fPos.length() - RM_KM
    const o = mpoOrbitAt(t)
    return {
      t,
      pins,
      settled,
      target: lastTarget.clone(),
      up: upNow.clone(),
      closeW,
      mercuryPx,
      altKm: fAlt,
      speedKms: v.length(),
      focus,
      mpoPeri: o.periAlt,
      mpoApo: o.apoAlt,
      camM: fPos.distanceTo(camKm) * 1000,
      burning,
    }
  }

  const camW = new THREE.Vector3()
  /** Second pass: the real-size spacecraft over the main render, depth cleared, tight planes. */
  function renderOverlay(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (!kit.mpo.visible && !kit.mio.visible && !kit.mosif.visible) return
    camera.getWorldPosition(camW)
    let maxD = 0
    let minD = Infinity
    for (const g of [kit.mpo, kit.mio, kit.mosif]) {
      if (!g.visible) continue
      const d = g.position.length()
      maxD = Math.max(maxD, d + 12)
      minD = Math.min(minD, Math.max(d - 12, 0.05))
    }
    vcam.copy(camera)
    vcam.position.set(0, 0, 0)
    vcam.near = Math.max(minD * 0.5, 0.05)
    vcam.far = Math.max(maxD * 2, vcam.near * 10)
    vcam.updateProjectionMatrix()
    vcam.updateMatrixWorld()
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(vscene, vcam)
    renderer.autoClear = auto
  }

  function dispose(group: THREE.Group, obliquityDeg: number) {
    detachMercury(group, obliquityDeg)
    scene.remove(root)
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
    })
    kit.dispose()
    mercMat.dispose()
  }

  return {
    root,
    update,
    renderOverlay,
    dispose,
    attachMesh,
    pole: () => N.clone(),
    resetFollow: () => {
      started = false
      lastT = NaN
    },
    snapClose: (w: number) => {
      closeW = w
    },
  }
}

export type BepiLayer = ReturnType<typeof createBepiLayer>
