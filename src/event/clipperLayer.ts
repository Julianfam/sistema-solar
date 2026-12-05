/**
 * Three.js layer for the Europa Clipper Earth-flyby event. Lives around Earth (scene axes, 1 unit = 1 AU).
 * The spacecraft is drawn at real size (metres) in a second pass with its own near/far planes, centred on
 * the camera, so the chase camera can sit a few tens of metres away.
 * One continuous trajectory: the full JPL Horizons heliocentric mission (clipperOrbit.ts), dense through the
 * Earth flyby and origin-shifted onto the live craft so perigee stays exact at every zoom.
 */
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { AU_KM } from '../kepler'
import { markerTexture } from '../textures'
import { coastLines, paintEarth } from './layer'
import { ecefToScene } from './flight15'
import { createClipperKit } from './clipperCraft'
import { HELIO_JD0, HELIO_JD1, JD_MARS_FLYBY, helioAt, helioMissionLine } from './clipperOrbit'
import {
  RE_KM,
  SUN_SPEED_BEFORE,
  T0_JD,
  planeFrame,
  stateAt,
  sunSpeedAt,
  type ClipperCam,
} from './clipper'

export type ClipperPinKey = 'clipper' | 'ca' | 'mars' | 'launch' | 'jupiter'
export interface ClipperPin {
  key: ClipperPinKey
  x: number
  y: number
}
export interface ClipperFrame {
  t: number
  pins: ClipperPin[]
  settled: boolean
  target: THREE.Vector3
  up: THREE.Vector3
  /** Camera distance to the spacecraft (m). */
  camM: number
  altKm: number
  distKm: number
  speedKms: number
  sunKms: number
  boostKms: number
  /** True when the camera is far enough from Earth that planet orbits are useful context. */
  wide: boolean
  /** Deep-link intro zoom just reached its wide framing this frame. */
  introFinished: boolean
}

const K = 1 / AU_KM

function sprite(color: string): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTexture(color), transparent: true, depthWrite: false, depthTest: false }))
  s.renderOrder = 10
  return s
}
const v3 = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2])

export function createClipperLayer(scene: THREE.Scene, land: number[][], lakes: number[][]) {
  const earthTex = paintEarth(land, lakes)
  const root = new THREE.Group() // scene axes, centred on Earth, AU
  const fixed = new THREE.Group() // Earth-fixed
  root.add(fixed)
  scene.add(root)
  fixed.add(coastLines(land, RE_KM + 1))

  // ---- one continuous mission orbit (JPL Horizons, Sun-centred). Never a second Earth-only line. ----
  // Vertices are stored relative to closest approach; hroot is translated so the live craft sits on the curve
  // (Earth + Horizons geocentric state), which keeps Float32 precision high near perigee.
  const hp = helioMissionLine()
  const hn = hp.jd.length
  const hc = helioAt(T0_JD).p.map((x) => x / AU_KM)
  const hIdx = Math.max(0, hp.jd.findIndex((j) => j >= T0_JD))
  const hroot = new THREE.Group()
  scene.add(hroot)
  const hMats: LineMaterial[] = []
  const hLine = (a: number, b: number, color: number, opacity: number, px: number) => {
    const n = Math.max(2, b - a + 1)
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const k = Math.min(a + i, hn - 1)
      arr[i * 3] = hp.au[k * 3] - hc[0]
      arr[i * 3 + 1] = hp.au[k * 3 + 1] - hc[1]
      arr[i * 3 + 2] = hp.au[k * 3 + 2] - hc[2]
    }
    const geo = new LineGeometry()
    geo.setPositions(arr)
    const mat = new LineMaterial({ color, linewidth: px, transparent: true, opacity, depthTest: false, depthWrite: false })
    hMats.push(mat)
    const line = new Line2(geo, mat)
    line.frustumCulled = false
    line.renderOrder = 8
    return line
  }
  // Cream = launch → Mars → Earth (already flown); green = Earth → Jupiter. One thin path, joined at closest approach.
  // 1.2 px — fine enough that the craft and its pin stay readable against the line.
  const hPast = hLine(0, hIdx, 0xf7f2e8, 0.72, 1.2)
  const hFuture = hLine(hIdx, hn - 1, 0x9dceb6, 0.88, 1.3)
  hroot.add(hPast, hFuture)
  const hMarkers: { key: ClipperPinKey; s: THREE.Sprite; jd: number; local: THREE.Vector3 }[] = (
    [
      ['launch', HELIO_JD0, '#f7f2e8'],
      ['mars', JD_MARS_FLYBY, '#e8a27c'],
      ['jupiter', HELIO_JD1, '#9dceb6'],
    ] as [ClipperPinKey, number, string][]
  ).map(([key, jd, color]) => {
    const s = sprite(color)
    hroot.add(s)
    const p = helioAt(jd).p
    return { key, s, jd, local: new THREE.Vector3(p[0] / AU_KM - hc[0], p[1] / AU_KM - hc[1], p[2] / AU_KM - hc[2]) }
  })
  // bounding box (Sun at the origin) → framing for the 'helio' camera
  let bx0 = 0
  let bx1 = 0
  let by0 = 0
  let by1 = 0
  for (let i = 0; i < hp.au.length; i += 3) {
    bx0 = Math.min(bx0, hp.au[i])
    bx1 = Math.max(bx1, hp.au[i])
    by0 = Math.min(by0, hp.au[i + 1])
    by1 = Math.max(by1, hp.au[i + 1])
  }
  const hCenter = new THREE.Vector3((bx0 + bx1) / 2, (by0 + by1) / 2, 0) // Sun-relative, AU
  const hExt = Math.max(bx1 - bx0, by1 - by0) / 2 + 0.3
  const sCraft = sprite('#f7f2e8')
  const sCa = sprite('#e4c48a')
  root.add(sCraft)
  hroot.add(sCa)

  // ---- spacecraft in its own pass ----
  const kit = createClipperKit()
  const vscene = new THREE.Scene()
  const vsun = new THREE.DirectionalLight(0xfff2dd, 3.2)
  const vearth = new THREE.DirectionalLight(0x8fb4e8, 0.9) // Earthshine: soft blue fill from the planet
  const vfill = new THREE.HemisphereLight(0x9aa6c0, 0x2a2c34, 0.85)
  vscene.add(vsun, vsun.target, vearth, vearth.target, vfill, kit.group)
  const vcam = new THREE.PerspectiveCamera()

  // ---- Earth: matte, fine sphere (same look as Flight 15) ----
  const fineGeo = new THREE.SphereGeometry(1, 384, 192)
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
  const M = new THREE.Matrix4()
  const Q = new THREE.Quaternion()
  const RX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
  function frameQuat(jd: number) {
    const e = (x: number, y: number, z: number) => {
      const r = ecefToScene({ x, y, z }, jd)
      return new THREE.Vector3(r.x, r.y, r.z)
    }
    M.makeBasis(e(1, 0, 0), e(0, 1, 0), e(0, 0, 1))
    return Q.setFromRotationMatrix(M)
  }

  // ---- geometry of the pass ----
  const fr = planeFrame()
  const N = v3(fr.n) // orbit-plane normal
  const PERI = v3(fr.peri)
  const QDIR = N.clone().cross(PERI).normalize() // direction of travel at perigee

  // ---- deep-link intro zoom (`?event=europa-clipper`) ----
  // Hold the mid Earth + Clipper flyby, then ease out to the official Solar-orbit
  // (helio) framing: Launch Oct 2024 → Mars → Earth → Jupiter arrival Apr 2030,
  // with the belt and Trojans in view (~15–18 AU once the event panel is on screen).
  const INTRO_HOLD_S = 0.5
  const INTRO_ZOOM_S = 6.5
  let introOn = false
  let introT = 0
  const prefersReducedMotion = () => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch {
      return false
    }
  }
  function startIntroZoom() {
    introOn = true
    introT = 0
    started = false
    lastT = NaN
  }
  function cancelIntroZoom(): boolean {
    const was = introOn
    introOn = false
    return was
  }

  // ---- camera state (km, Earth-relative, inertial) ----
  let started = false
  let lastT = NaN
  const C = new THREE.Vector3()
  const lastAim = new THREE.Vector3()
  const D = new THREE.Vector3(0, 0, 1)
  let dKm = 1
  const U = new THREE.Vector3(0, 0, 1)
  const lastTarget = new THREE.Vector3()
  const camKm = new THREE.Vector3()
  let settledT = 0

  function occluded(pKm: THREE.Vector3, camRel: THREE.Vector3): boolean {
    const d = pKm.clone().sub(camRel)
    const a = d.dot(d)
    const b = 2 * camRel.dot(d)
    const c = camRel.dot(camRel) - (RE_KM * 0.999) ** 2
    const disc = b * b - 4 * a * c
    if (disc <= 0 || a === 0) return false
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
    cam: ClipperCam
    sun: THREE.Vector3
    width: number
    height: number
    free: { w: number; h: number }
  }

  function update(a: UpdateArgs): ClipperFrame {
    const t = (a.jd - T0_JD) * 86400
    root.position.copy(a.earthGroup.position)
    const q = frameQuat(a.jd).clone()
    fixed.quaternion.copy(q)
    a.earthGroup.rotation.set(0, 0, 0)
    a.earthSpin.quaternion.copy(q).multiply(RX)
    const sunAu = a.sun.distanceTo(root.position)
    const sun = a.sun.clone().sub(root.position).normalize()
    eventMat.color.setScalar(0.045 * sunAu * sunAu)

    const st = stateAt(t)
    const P = v3(st.p)
    const V = v3(st.v)
    const dist = P.length()
    const r = P.clone().normalize()
    const vh = V.clone().normalize()
    // ---- spacecraft attitude (illustrative): arrays face the Sun, dish (+Z) leads along the track ----
    const zb = vh.clone().addScaledVector(sun, -vh.dot(sun)).normalize()
    const xb = zb.clone().cross(sun)
    if (xb.lengthSq() < 1e-8) xb.set(1, 0, 0).cross(zb)
    xb.normalize()
    const yb = zb.clone().cross(xb)
    M.makeBasis(xb, yb, zb)
    const qCraft = new THREE.Quaternion().setFromRotationMatrix(M)
    kit.setArrayAngle(Math.atan2(sun.dot(zb), sun.dot(yb)))

    // ---- camera wants ----
    const aspect = a.width / a.height
    const tanH = Math.tan(THREE.MathUtils.degToRad(a.camera.fov) / 2)
    const phone = a.width < 900
    const wFree = Math.max(aspect * a.free.w, 0.25)
    const jump = !isFinite(lastT) || Math.abs(t - lastT) > 900 * Math.max(1, Math.abs(a.dt) * 60)
    lastT = t

    // Earth view: mid flyby (Earth + Clipper + the glowing path). Also the deep-link intro start.
    const earthBase = Math.max(52000, (RE_KM * 3.3) / (tanH * Math.min(wFree, 1.5)))
    const earthKm = Math.max(earthBase, (dist * 1.12) / (tanH * Math.min(wFree, 1.5)) * 0.5 + 8000)
    const earthAim = P.clone().multiplyScalar(0.45).addScaledVector(PERI, RE_KM * 0.5)
    const earthD = N.clone().multiplyScalar(0.9).addScaledVector(QDIR, -0.32).addScaledVector(PERI, -0.1).normalize()
    const earthU = PERI.clone()
    // Trajectory (Earth-centred mid pullback) and Solar-orbit / helio (full mission).
    const trajAim = new THREE.Vector3(0, 0, 0)
    const trajD = new THREE.Vector3(0.05, -0.38, 0.92).normalize()
    const trajU = new THREE.Vector3(0, 1, 0)
    const trajScale = tanH * Math.min(wFree, a.free.h, 1.1)
    const helioAim = a.sun.clone().sub(root.position).add(hCenter).multiplyScalar(AU_KM)
    const helioD = new THREE.Vector3(0.0, -0.42, 0.91).normalize()
    const helioU = new THREE.Vector3(0, 1, 0)
    const helioKm = (hExt * 1.2 * AU_KM) / (tanH * Math.min(wFree, a.free.h, 1))

    let aim = new THREE.Vector3()
    let wantD = new THREE.Vector3()
    let wantKm = 1
    const wantU = new THREE.Vector3()
    if (a.cam === 'follow') {
      // ahead-and-beside, a little above: dish toward the camera, whole 30.5 m span in frame, Earth's limb below
      const side = vh.clone().cross(r).normalize()
      // on the Sun's side so the solar cells face the lens; ahead of the craft so the dish shows
      wantD.copy(vh).multiplyScalar(0.4).addScaledVector(sun, 0.8).addScaledVector(r, 0.3).addScaledVector(side, 0.12).normalize()
      const fitM = (21 / (tanH * Math.min(wFree, 1.8))) * 1.0
      wantKm = Math.max(phone ? 85 : 75, fitM) / 1000
      aim = P.clone().addScaledVector(r, -wantKm * 0.1) // craft sits in the upper part of frame, Earth's limb below
      wantU.copy(r)
    } else if (a.cam === 'earth') {
      // fixed in space: Earth below, the craft sweeps across the top, the bend of the path in view
      aim.copy(earthAim)
      wantD.copy(earthD)
      wantKm = earthKm
      wantU.copy(earthU)
    } else if (a.cam === 'helio') {
      // the whole mission around the Sun, seen from above the ecliptic
      aim.copy(helioAim)
      wantD.copy(helioD)
      wantKm = helioKm
      wantU.copy(helioU)
    } else {
      // Trajectory: the flyby as a bend in the real Sun-centred orbit, pulled back far enough
      // that the path clearly continues inward (from Mars) and outward (to Jupiter). Never a floating ±24 h V.
      const ext = 0.8 * AU_KM
      aim.copy(trajAim)
      wantD.copy(trajD)
      wantKm = (ext * 1.2) / trajScale
      wantU.copy(trajU)
    }

    // Deep-link intro: hold the Earth flyby, then ease out to the full-mission (helio) framing.
    let introFinished = false
    let introDriving = false
    if (introOn && !a.follow) {
      introOn = false
    } else if (introOn) {
      if (prefersReducedMotion()) introT = INTRO_HOLD_S + INTRO_ZOOM_S
      const u = introT <= INTRO_HOLD_S ? 0 : Math.min(1, (introT - INTRO_HOLD_S) / INTRO_ZOOM_S)
      const ez = 1 - (1 - u) ** 3 // ease-out cubic, in log-distance
      const es = Math.sin((u * Math.PI) / 2) // ease-out sine, orientation
      wantKm = Math.exp(Math.log(earthKm) + (Math.log(Math.max(helioKm, earthKm * 1.01)) - Math.log(earthKm)) * ez)
      aim.copy(earthAim).lerp(helioAim, es)
      wantD.copy(earthD).lerp(helioD, es).normalize()
      wantU.copy(earthU).lerp(helioU, es).normalize()
      introDriving = true
      introT += a.dt
      if (u >= 1) {
        introOn = false
        introFinished = true
      }
    }

    if (introDriving) {
      C.copy(aim)
      D.copy(wantD)
      dKm = wantKm
      U.copy(wantU)
      started = true
    } else if (!started || jump) {
      C.copy(aim)
      D.copy(wantD)
      dKm = wantKm
      U.copy(wantU)
    } else {
      C.add(aim.clone().sub(lastAim))
      const kc = 1 - Math.exp(-a.dt * 2.4)
      C.lerp(aim, kc)
      const ko = 1 - Math.exp(-a.dt * 1.7)
      D.lerp(wantD, ko).normalize()
      dKm = Math.exp(Math.log(dKm) + (Math.log(wantKm) - Math.log(dKm)) * (1 - Math.exp(-a.dt * 1.9)))
      U.lerp(wantU, ko).normalize()
    }
    lastAim.copy(aim)

    const cam = a.camera.position
    let settled = true
    if (a.follow) {
      started = true
      camKm.copy(C).addScaledVector(D, dKm)
      cam.copy(camKm).multiplyScalar(K).add(root.position)
      const target = C.clone().multiplyScalar(K).add(root.position)
      a.camera.up.copy(U)
      a.camera.lookAt(target)
      lastTarget.copy(target)
      settled = !introOn && !introDriving && Math.abs(Math.log(dKm / wantKm)) < 0.08 && D.distanceTo(wantD) < 0.05
      settledT = settled ? settledT + a.dt : 0
    } else {
      started = false
      const target = C.clone().multiplyScalar(K).add(root.position)
      cam.add(target.clone().sub(lastTarget))
      lastTarget.copy(target)
      a.camera.lookAt(target)
    }
    a.camera.updateMatrixWorld()
    camKm.copy(cam).sub(root.position).multiplyScalar(AU_KM)

    // ---- the one mission orbit, translated so the live craft sits on the curve ----
    const Hn = helioAt(a.jd).p
    const hx = Hn[0] * K
    const hy = Hn[1] * K
    const hz = Hn[2] * K
    const camAu = a.camera.position.distanceTo(root.position)
    hroot.position
      .copy(root.position)
      .addScaledVector(P, K)
      .sub(new THREE.Vector3(hx - hc[0], hy - hc[1], hz - hc[2]))
    for (const m of hMats) m.resolution.set(a.width, a.height)

    // ---- markers, model, pins ----
    const fov = THREE.MathUtils.degToRad(a.camera.fov)
    const wppKm = (p: THREE.Vector3) => (2 * Math.tan(fov / 2) * Math.max(p.distanceTo(camKm), 1e-9)) / a.height
    const pins: ClipperPin[] = []
    const pin = (key: ClipperPinKey, pKm: THREE.Vector3) => {
      const s = pKm.clone().multiplyScalar(K).add(root.position).project(a.camera)
      if (s.z < 1 && Math.abs(s.x) < 1.1 && Math.abs(s.y) < 1.1) pins.push({ key, x: (s.x * 0.5 + 0.5) * a.width, y: (-s.y * 0.5 + 0.5) * a.height })
    }
    const camToCraft = P.distanceTo(camKm)
    const closeOn = camToCraft < 0.6 // km
    const modelOn = camToCraft < 6
    const hideEarth = occluded(P, camKm)
    sCraft.visible = !modelOn && !hideEarth
    if (sCraft.visible) {
      sCraft.position.copy(P).multiplyScalar(K)
      sCraft.scale.setScalar(wppKm(P) * 12 * K)
    }
    const showPath = camToCraft > 1.2
    hPast.visible = hFuture.visible = showPath
    const hWorld = new THREE.Vector3()
    const place = (spr: THREE.Sprite, local: THREE.Vector3, scale: number) => {
      spr.position.copy(local)
      hWorld.copy(local).add(hroot.position)
      spr.scale.setScalar(((2 * Math.tan(fov / 2) * Math.max(hWorld.distanceTo(a.camera.position), 1e-9)) / a.height) * scale)
      return hWorld
    }
    // Closest-approach pin sits on the T0 vertex of the same mission line
    const caLocal = new THREE.Vector3(0, 0, 0)
    sCa.visible = showPath && !closeOn && t < 1800 && camKm.length() < 250_000
    if (sCa.visible) {
      const w = place(sCa, caLocal, 9)
      const caKm = w.clone().sub(root.position).multiplyScalar(AU_KM)
      if (occluded(caKm, camKm)) sCa.visible = false
      else pin('ca', caKm)
    }
    for (const m of hMarkers) {
      m.s.visible = showPath && camAu > 0.008
      if (!m.s.visible) continue
      const w = place(m.s, m.local, 8)
      const sc = w.clone().project(a.camera)
      if (sc.z < 1 && Math.abs(sc.x) < 1.1 && Math.abs(sc.y) < 1.1) pins.push({ key: m.key, x: (sc.x * 0.5 + 0.5) * a.width, y: (-sc.y * 0.5 + 0.5) * a.height })
    }
    kit.group.visible = modelOn
    if (modelOn) {
      kit.group.position.copy(P).sub(camKm).multiplyScalar(1000)
      kit.group.quaternion.copy(qCraft)
    }
    vsun.position.copy(sun)
    vsun.target.position.set(0, 0, 0)
    vearth.position.copy(r).negate() // Earthshine arrives from the Earth side
    vearth.target.position.set(0, 0, 0)
    if (!closeOn) {
      if (sCraft.visible) pin('clipper', P)
    } else if (modelOn) pin('clipper', P.clone().addScaledVector(xb, 0.0155).addScaledVector(yb, 0.002))

    return {
      t,
      pins,
      settled: settled && settledT > 0.4,
      target: lastTarget.clone(),
      up: U.clone(),
      camM: camToCraft * 1000,
      altKm: dist - RE_KM,
      distKm: dist,
      speedKms: V.length(),
      sunKms: sunSpeedAt(t),
      boostKms: sunSpeedAt(t) - SUN_SPEED_BEFORE,
      wide: camAu > 0.03,
      introFinished,
    }
  }

  const camW = new THREE.Vector3()
  function renderOverlay(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (!kit.group.visible) return
    camera.getWorldPosition(camW)
    const d = kit.group.position.length()
    vcam.copy(camera)
    vcam.position.set(0, 0, 0)
    vcam.near = Math.max((d - 25) * 0.5, 0.05)
    vcam.far = (d + 40) * 2
    vcam.updateProjectionMatrix()
    vcam.updateMatrixWorld()
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(vscene, vcam)
    renderer.autoClear = auto
  }

  function dispose(group: THREE.Group, spin: THREE.Group, obliquityDeg: number) {
    detachEarth(group, spin, obliquityDeg)
    scene.remove(root)
    scene.remove(hroot)
    hMats.forEach((m) => m.dispose())
    hroot.traverse((o) => {
      const m = o as THREE.Line
      if (m.geometry) m.geometry.dispose()
    })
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
    dispose,
    attachEarth,
    pole: () => v3(Object.values(ecefToScene({ x: 0, y: 0, z: 1 }, T0_JD)) as number[]).normalize(),
    resetFollow: () => {
      started = false
      lastT = NaN
    },
    startIntroZoom,
    cancelIntroZoom,
  }
}

export type ClipperLayer = ReturnType<typeof createClipperLayer>
