import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { BODIES, bodyById, childMoons } from './bodies'
import { ORBITS, type FixedOrbit } from './data/orbits'
import {
  AU_KM,
  STANDISH,
  STANDISH_JD_MAX,
  STANDISH_JD_MIN,
  V0,
  add,
  aphelionAu,
  compressR,
  compressV,
  fixedAt,
  len,
  moonRelativeAu,
  perihelionAu,
  positionClassical,
  sampleMoonRelative,
  sampleOrbit,
  scale,
  standishAt,
  sub,
  type Classical,
  type V3,
} from './kepler'
import type { AppState } from './state'
import type { Body } from './types'
import { markerTexture, textureFor } from './textures'
import { createModel, type Model } from './event/flight15'
import type { EventFrame, Flight15Layer } from './event/layer'
import type { BepiFrame, BepiLayer } from './event/bepiLayer'
import type { ClipperFrame, ClipperLayer } from './event/clipperLayer'

export interface Facts {
  helioAu: number
  lightAu: number
  parentKm: number | null
  a: number | null
  e: number | null
  iDeg: number | null
  peri: number | null
  apo: number | null
  periodDays: number | null
  hyperbolic: boolean
  /** 'au' for heliocentric elements, 'km' for a moon's orbit about its planet. */
  unit: 'au' | 'km' | 'none'
}

export interface LabelPin {
  id: string
  x: number
  y: number
  primary: boolean
}

export interface Snapshot {
  facts: Facts | null
  cameraTrueAu: number | null
  auPerPx: number | null
  standishOutside: boolean
  lookId: string
  selectedId: string
  labels: LabelPin[]
  event: EventFrame | null
  /** BepiColombo event frame (null unless that event is open). */
  bepi: BepiFrame | null
  /** Europa Clipper flyby frame (null unless that event is open). */
  clipper: ClipperFrame | null
}

const CAT_COLOR: Record<string, number> = {
  star: 0xffe1b0,
  planet: 0xe4c48a,
  dwarf: 0xd7b0c4,
  candidate: 0xc9a4d4,
  moon: 0xa9c4d4,
  asteroid: 0xc4b39a,
  centaur: 0xd4a574,
  comet: 0x9dcfb8,
  kbo: 0xb7c4e0,
  visitor: 0xf2f2f2,
}

interface Entry {
  body: Body
  group: THREE.Group
  spin: THREE.Group
  mesh: THREE.Mesh | null
  marker: THREE.Sprite
  pick: THREE.Mesh
  orbit: THREE.Line | null
  moonOrbit: THREE.Line | null
}

interface Dot {
  a: number
  i: number
  M0: number
  n: number
}

interface Trojan {
  lead: number
  dAng: number
  dR: number
  z: number
}

const GAUSS = 0.01720209895

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function orbitRecord(id: string): FixedOrbit {
  const o = (ORBITS as Record<string, FixedOrbit>)[id]
  if (!o) throw new Error(`missing orbit ${id}`)
  return o
}

function classicalOf(body: Body, jd: number): Classical | null {
  if (body.standish) {
    const row = STANDISH[body.id]
    if (!row) return null
    return standishAt(row, jd)
  }
  if (body.orbitId) return fixedAt(orbitRecord(body.orbitId), jd)
  return null
}

function materialFor(kind: string): THREE.Material {
  const map = textureFor(kind)
  if (kind === 'sun') return new THREE.MeshBasicMaterial({ map })
  return new THREE.MeshStandardMaterial({
    map,
    roughness: kind === 'europa' || kind === 'enceladus' ? 0.32 : 0.8,
    metalness: 0.03,
    emissive: new THREE.Color('#fff'),
    emissiveMap: map,
    emissiveIntensity: 0.4,
  })
}

function writeLine(line: THREE.Line, pts: V3[], origin: V3) {
  const geo = line.geometry
  const need = pts.length * 3
  let attr = geo.getAttribute('position') as THREE.BufferAttribute
  if (!attr || attr.array.length !== need) {
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(need), 3))
    attr = geo.getAttribute('position') as THREE.BufferAttribute
  }
  const arr = attr.array as Float32Array
  for (let i = 0; i < pts.length; i++) {
    arr[i * 3] = pts[i].x - origin.x
    arr[i * 3 + 1] = pts[i].y - origin.y
    arr[i * 3 + 2] = pts[i].z - origin.z
  }
  attr.needsUpdate = true
  geo.setDrawRange(0, pts.length)
}

function ringMesh(innerKm: number, outerKm: number, color: number, opacity: number) {
  const geo = new THREE.RingGeometry(innerKm / AU_KM, outerKm / AU_KM, 128)
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity,
    depthWrite: false,
  })
  return new THREE.Mesh(geo, mat)
}

function makeDots(count: number, seed: number, a0: number, a1: number, iMax: number): Dot[] {
  const r = rng(seed)
  const dots: Dot[] = []
  for (let i = 0; i < count; i++) {
    const a = a0 + (a1 - a0) * r()
    dots.push({
      a,
      i: (r() * 2 - 1) * iMax,
      M0: r() * Math.PI * 2,
      n: GAUSS / (a * Math.sqrt(a)),
    })
  }
  return dots
}

export function createWorld(canvas: HTMLCanvasElement, state: AppState) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.setClearColor(0x07080c, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(46, 1, 1e-8, 1e7)
  // Far enough that the inner planets and the belt are locators, not a blank close-up of the Sun.
  // Study mode uses the same compressed distance as the mode switch (40^0.42).
  const openDist = state.mode === 'study' ? 40 ** 0.42 : 12
  const openDir = Math.hypot(0.32, 0.5, 0.8)
  camera.position.set((0.32 / openDir) * openDist, (0.5 / openDir) * openDist, (0.8 / openDir) * openDist)
  scene.add(camera)

  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 0, 0)
  controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.rotateSpeed = 0.65
  controls.zoomSpeed = 1.15
  controls.minDistance = 1e-10
  controls.maxDistance = 5e6

  const hemi = new THREE.HemisphereLight(0x1a2438, 0x000000, 0.35)
  scene.add(hemi)
  const sunLight = new THREE.PointLight(0xfff2dd, 90, 0, 2)
  scene.add(sunLight)

  const sphere = new THREE.SphereGeometry(1, 48, 32)
  const pickGeo = new THREE.SphereGeometry(1, 10, 8)
  const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })

  const entries = new Map<string, Entry>()
  const pickables: THREE.Object3D[] = []

  for (const body of BODIES) {
    if (body.cat === 'zone') continue
    const group = new THREE.Group()
    const spin = new THREE.Group()
    group.add(spin)
    if (body.obliquityDeg) group.rotation.z = THREE.MathUtils.degToRad(body.obliquityDeg)
    let mesh: THREE.Mesh | null = null
    if (body.radiusKm && body.radiusKm > 0) {
      mesh = new THREE.Mesh(sphere, materialFor(body.texture))
      mesh.scale.setScalar(body.radiusKm / AU_KM)
      spin.add(mesh)
    }
    const rings: THREE.Mesh[] = []
    if (body.rings) {
      const color = body.id === 'saturn' ? 0xd9c39a : 0xc8d0d4
      const opacity = body.id === 'saturn' ? 0.72 : 0.55
      rings.push(ringMesh(body.rings.innerKm, body.rings.outerKm, color, opacity))
      if (body.rings.inner2Km && body.rings.outer2Km) {
        rings.push(ringMesh(body.rings.inner2Km, body.rings.outer2Km, color, opacity * 0.9))
      }
      for (const ring of rings) group.add(ring)
    }
    const marker = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: markerTexture(cssColor(CAT_COLOR[body.cat] ?? 0xffffff)),
        transparent: true,
        depthWrite: false,
      }),
    )
    group.add(marker)
    const pick = new THREE.Mesh(pickGeo, pickMat)
    pick.userData.id = body.id
    group.add(pick)
    pickables.push(pick)
    let orbit: THREE.Line | null = null
    if (body.standish || body.orbitId) {
      const mat = new THREE.LineBasicMaterial({
        color: CAT_COLOR[body.cat] ?? 0xffffff,
        transparent: true,
        opacity: 0.4,
      })
      orbit = new THREE.Line(new THREE.BufferGeometry(), mat)
      orbit.frustumCulled = false
      scene.add(orbit)
    }
    let moonOrbit: THREE.Line | null = null
    if (body.moon) {
      const mat = new THREE.LineBasicMaterial({
        color: 0xa9c4d4,
        transparent: true,
        opacity: 0.55,
      })
      moonOrbit = new THREE.Line(new THREE.BufferGeometry(), mat)
      moonOrbit.frustumCulled = false
      scene.add(moonOrbit)
    }
    scene.add(group)
    entries.set(body.id, { body, group, spin, mesh, marker, pick, orbit, moonOrbit })
  }

  const stars = makeStars(4200)
  camera.add(stars)

  const beltDots = makeDots(2000, 11, 2.15, 3.3, 8)
  const kuiperDots = makeDots(1500, 22, 38, 48, 12)
  const scatteredDots = makeDots(450, 33, 50, 100, 20)
  const beltPts = makePointCloud(beltDots.length, 0xb7a48a, 1.5)
  const kuiperPts = makePointCloud(kuiperDots.length, 0x9eb0c8, 1.45)
  const scatPts = makePointCloud(scatteredDots.length, 0x8d7f9e, 1.45)
  scene.add(beltPts, kuiperPts, scatPts)

  const trojans: Trojan[] = []
  const tr = rng(44)
  for (let i = 0; i < 640; i++) {
    trojans.push({
      lead: i < 320 ? 1 : -1,
      dAng: (tr() * 2 - 1) * 0.28,
      dR: (tr() * 2 - 1) * 0.35,
      z: (tr() * 2 - 1) * 0.25,
    })
  }
  const trojanPts = makePointCloud(trojans.length, 0xd4b483, 1.55)
  scene.add(trojanPts)

  const shellGeo = new THREE.SphereGeometry(1, 64, 32)
  const shellMat = (opacity: number) =>
    new THREE.MeshBasicMaterial({
      color: 0xb7c6d6,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  const shellIn = new THREE.Mesh(shellGeo, shellMat(0.055))
  const shellOut = new THREE.Mesh(shellGeo, shellMat(0.035))
  scene.add(shellIn, shellOut)

  const ecliptic = new THREE.Group()
  const eRadii = [1, 5, 10, 30, 50]
  const eLines: { line: THREE.Line; au: number }[] = []
  for (const au of eRadii) {
    const line = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xcbb992, transparent: true, opacity: 0.22 }),
    )
    line.frustumCulled = false
    ecliptic.add(line)
    eLines.push({ line, au })
  }
  scene.add(ecliptic)

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const tmp = new THREE.Vector3()
  const tmp2 = new THREE.Vector3()
  let goal: number | null = null
  const moonSamples = new Map<string, V3[]>()

  const bodyAu = new Map<string, V3>()
  const baryAu = new Map<string, V3>()

  const takeCamera = () => {
    goal = null
    if (state.event) state.eventFollow = false
    clipper?.cancelIntroZoom()
  }
  canvas.addEventListener('pointerdown', takeCamera)
  canvas.addEventListener('touchstart', takeCamera, { passive: true })
  canvas.addEventListener('wheel', takeCamera, { passive: true })

  // ---- temporary event: Starship Flight 15 (lazy: data and layer load only when opened) ----
  let f15: Flight15Layer | null = null
  let f15Model: Model | null = null
  let f15Loading: Promise<void> | null = null
  const defaultUp = new THREE.Vector3(0, 1, 0)
  const eventTarget = new THREE.Vector3()

  function setUp(up: THREE.Vector3) {
    camera.up.copy(up)
    const c = controls as unknown as { _quat: THREE.Quaternion; _quatInverse: THREE.Quaternion }
    c._quat.setFromUnitVectors(camera.up, new THREE.Vector3(0, 1, 0))
    c._quatInverse.copy(c._quat).invert()
  }

  async function enterEvent(): Promise<void> {
    if (!f15Loading) {
      f15Loading = (async () => {
        const [{ createFlight15Layer }, { LAND, LAKES }] = await Promise.all([
          import('./event/layer'),
          import('./event/land'),
        ])
        f15Model = createModel()
        f15 = createFlight15Layer(scene, f15Model, LAND, LAKES)
        console.info('[flight15] modelled inclination', f15Model.plan.iDeg.toFixed(2), 'deg; catch miss', f15Model.missKm.toFixed(4), 'km')
      })()
    }
    await f15Loading
    const earth = entries.get('earth')!
    f15!.root.visible = true
    f15!.attachEarth(earth.mesh)
    f15!.resetFollow()
    eventTarget.set(0, 0, 0)
    setUp(f15!.pole())
    goal = null
  }

  // ---- temporary event: BepiColombo at Mercury (lazy, like Flight 15) ----
  let bepi: BepiLayer | null = null
  let bepiLoading: Promise<void> | null = null

  async function enterBepi(): Promise<void> {
    if (!bepiLoading) {
      bepiLoading = (async () => {
        const { createBepiLayer } = await import('./event/bepiLayer')
        bepi = createBepiLayer(scene)
      })()
    }
    await bepiLoading
    bepi!.root.visible = true
    bepi!.attachMesh(entries.get('mercury')!.mesh)
    bepi!.resetFollow()
    eventTarget.set(0, 0, 0)
    setUp(bepi!.pole())
    goal = null
  }

  function exitBepi() {
    if (!bepi) return
    const merc = entries.get('mercury')!
    bepi.dispose(merc.group, merc.body.obliquityDeg ?? 0)
    bepi = null
    bepiLoading = null
    eventTarget.set(0, 0, 0)
    controls.target.set(0, 0, 0)
    setUp(defaultUp)
    // back to the sim's opening viewing direction (the event looked along Mercury's polar orbit)
    camera.position.set(0.32, 0.5, 0.8).normalize().multiplyScalar(Math.max(camera.position.length(), 1e-6))
    camera.clearViewOffset()
    camera.lookAt(0, 0, 0)
  }

  // ---- temporary event: Europa Clipper Earth flyby (3 Dec 2026), lazy ----
  let clipper: ClipperLayer | null = null
  let clipperLoading: Promise<void> | null = null
  /** Camera far enough from Earth to show the whole Sun-centred mission (planet orbits come back for context). */
  let clipperWide = false

  async function enterClipper(opts?: { intro?: boolean }): Promise<void> {
    if (!clipperLoading) {
      clipperLoading = (async () => {
        const [{ createClipperLayer }, { LAND, LAKES }] = await Promise.all([import('./event/clipperLayer'), import('./event/land')])
        clipper = createClipperLayer(scene, LAND, LAKES)
      })()
    }
    await clipperLoading
    const earth = entries.get('earth')!
    clipper!.root.visible = true
    clipper!.attachEarth(earth.mesh)
    clipper!.resetFollow()
    eventTarget.set(0, 0, 0)
    setUp(clipper!.pole())
    goal = null
    if (opts?.intro) clipper!.startIntroZoom()
  }

  function cancelClipperIntro() {
    clipper?.cancelIntroZoom()
  }

  function exitClipper() {
    if (!clipper) return
    clipper.cancelIntroZoom()
    const earth = entries.get('earth')!
    clipper.dispose(earth.group, earth.spin, earth.body.obliquityDeg ?? 0)
    clipper = null
    clipperLoading = null
    eventTarget.set(0, 0, 0)
    controls.target.set(0, 0, 0)
    setUp(defaultUp)
    camera.position.set(0.32, 0.5, 0.8).normalize().multiplyScalar(Math.max(camera.position.length(), 1e-6))
    camera.clearViewOffset()
    camera.lookAt(0, 0, 0)
  }

  function exitEvent() {
    if (clipper) exitClipper()
    if (bepi) exitBepi()
    if (!f15) return
    const earth = entries.get('earth')!
    f15.dispose(earth.group, earth.spin, earth.body.obliquityDeg ?? 0)
    f15 = null
    f15Loading = null
    eventTarget.set(0, 0, 0)
    controls.target.set(0, 0, 0)
    setUp(defaultUp)
    camera.clearViewOffset()
    camera.lookAt(0, 0, 0)
  }

  function disp(v: V3): V3 {
    return state.mode === 'true' ? v : compressV(v)
  }

  function displayOf(id: string): V3 {
    if (id === 'sun') return V0
    const b = bodyById(id)
    const au = bodyAu.get(id) ?? V0
    if (b.moon && b.parent) {
      const parent = displayOf(b.parent)
      const rel = sub(au, bodyAu.get(b.parent) ?? V0)
      return add(parent, rel)
    }
    return disp(au)
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    camera.aspect = w / Math.max(1, h)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }

  /** Multiply the camera's distance from its target (f < 1 zooms in). Cancels any approach animation. */
  function zoom(f: number) {
    goal = null
    if (state.event) state.eventFollow = false
    clipper?.cancelIntroZoom()
    const t = controls.target
    const d = camera.position.clone().sub(t)
    const len = Math.min(Math.max(d.length() * f, 1e-10), 5e6)
    camera.position.copy(t).add(d.setLength(len))
  }

  function frameDistance(distance: number) {
    goal = Math.max(distance, 1e-10)
  }

  function approach(id: string) {
    state.lookId = id
    frameDistance(framing(id))
  }

  /** Comfortable frame that shows a body's whole heliocentric orbit (or a moon's orbit around its parent). */
  function orbitReach(id: string): number {
    const b = bodyById(id)
    if (b.cat === 'zone' && b.frameAu) return state.mode === 'true' ? b.frameAu : compressR(b.frameAu)
    if (b.id === 'sun') return state.mode === 'true' ? 12 : compressR(40)
    if (b.moon && b.parent) {
      const a = (b.moon.aKm / AU_KM) * 2.6
      const parent = framing(b.parent)
      return Math.max(a, parent * 0.85)
    }
    const el = classicalOf(b, state.jd)
    if (!el) return state.mode === 'true' ? 0.22 : compressR(8)
    const apo = aphelionAu(el)
    const reach = apo == null ? 90 : Math.max(apo * 1.35, 0.5)
    return state.mode === 'true' ? reach : compressR(Math.min(reach, 1200))
  }

  /**
   * Gentle focus on select: stay sun-centred (the orbit stays visible in the solar system) and only
   * ease the camera if the current view is too close to show the orbit. A wide view is left alone.
   */
  function focusBody(id: string) {
    const b = bodyById(id)
    const need = orbitReach(id)
    const fromBody = state.lookId !== 'sun' && !(b.moon && state.lookId === b.parent)
    state.lookId = 'sun'
    const cur = camera.position.length()
    if (fromBody || cur < need * 0.92) frameDistance(need)
  }

  /**
   * Toggle camera tracking of a body, keeping the current distance (even from far away).
   * On: the scene recentres on the body so it stays in frame as it moves.
   * Off: back to a static Sun-centred view; ease out only if the current distance is too tight to show the orbit.
   */
  function followOrbit(id: string) {
    const b = bodyById(id)
    if (b.id === 'sun' || b.cat === 'zone') return
    if (state.lookId === id) {
      const need = orbitReach(id)
      state.lookId = 'sun'
      if (camera.position.length() < need * 0.92) frameDistance(need)
      return
    }
    goal = null
    state.lookId = id
  }

  function showOrbit(id: string) {
    const b = bodyById(id)
    if (b.moon && b.parent) {
      state.lookId = b.parent
      frameDistance(framing(b.parent))
      return
    }
    if (b.cat === 'zone' && b.frameAu) {
      state.lookId = 'sun'
      frameDistance(state.mode === 'true' ? b.frameAu : compressR(b.frameAu))
      return
    }
    state.lookId = 'sun'
    const el = classicalOf(b, state.jd)
    if (!el) {
      frameDistance(state.mode === 'true' ? 0.22 : compressR(8))
      return
    }
    const apo = aphelionAu(el)
    const reach = apo == null ? 90 : Math.max(apo * 1.28, 0.5)
    frameDistance(state.mode === 'true' ? reach : compressR(Math.min(reach, 1200)))
  }

  function framing(id: string): number {
    const b = bodyById(id)
    if (b.cat === 'zone' && b.frameAu) {
      return state.mode === 'true' ? b.frameAu : compressR(b.frameAu)
    }
    if (b.id === 'sun') return 0.2
    let au = b.radiusKm ? Math.max((b.radiusKm / AU_KM) * 7, 1e-9) : 0.45
    for (const m of childMoons(id)) {
      if (m.moon) au = Math.max(au, (m.moon.aKm / AU_KM) * 2.7)
    }
    return au
  }

  function pick(clientX: number, clientY: number): string | null {
    const rect = canvas.getBoundingClientRect()
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const hits = raycaster.intersectObjects(pickables, false)
    for (const hit of hits) {
      const id = hit.object.userData.id as string | undefined
      if (id && hit.object.visible) return id
    }
    return null
  }

  function update(dt: number): Snapshot {
    if (state.event && (f15 || bepi || clipper)) controls.target.copy(eventTarget)
    else controls.target.set(0, 0, 0)
    controls.update()
    if (goal != null) {
      const cur = Math.max(camera.position.length(), 1e-12)
      const t = 1 - Math.exp(-dt * 2.4)
      const next = Math.exp(Math.log(cur) + (Math.log(goal) - Math.log(cur)) * t)
      if (Math.abs(Math.log(next / goal)) < 0.015) {
        camera.position.setLength(goal)
        goal = null
      } else {
        camera.position.setLength(next)
      }
      camera.lookAt(0, 0, 0)
    }

    const jd = state.jd
    baryAu.clear()
    bodyAu.clear()
    baryAu.set('sun', V0)
    bodyAu.set('sun', V0)
    for (const b of BODIES) {
      const el = classicalOf(b, jd)
      if (!el) continue
      const p = positionClassical(el)
      baryAu.set(b.id, p)
      bodyAu.set(b.id, p)
    }
    const moons = BODIES.filter((b) => b.moon && b.parent)
    for (const pass of [true, false]) {
      for (const b of moons) {
        if (Boolean(b.moon?.mutual) !== pass) continue
        const parent = bodyById(b.parent!)
        const origin = baryAu.get(parent.id) ?? bodyAu.get(parent.id) ?? V0
        const rel = moonRelativeAu(
          {
            aKm: b.moon!.aKm,
            e: b.moon!.e,
            iDeg: b.moon!.iDeg,
            periodDays: b.moon!.periodDays,
            M0Deg: 0,
            epochJd: 2451545,
          },
          parent.obliquityDeg ?? 0,
          jd,
        )
        if (b.moon?.mutual && parent.massKg && b.massKg) {
          const tot = parent.massKg + b.massKg
          bodyAu.set(b.id, add(origin, scale(rel, parent.massKg / tot)))
          bodyAu.set(parent.id, add(origin, scale(rel, -b.massKg / tot)))
        } else {
          const center = bodyAu.get(parent.id) ?? origin
          bodyAu.set(b.id, add(center, rel))
        }
      }
    }

    const look = displayOf(state.lookId)
    const height = renderer.domElement.clientHeight || 1
    const fov = THREE.MathUtils.degToRad(camera.fov)

    for (const entry of entries.values()) {
      const d = displayOf(entry.body.id)
      entry.group.position.set(d.x - look.x, d.y - look.y, d.z - look.z)
      if (entry.body.rotHours) {
        entry.spin.rotation.y = ((jd * 24) / entry.body.rotHours) * Math.PI * 2
      }
      if (entry.orbit) {
        const el = classicalOf(entry.body, jd)
        const show =
          !!el &&
          (!state.event || (state.event === 'clipper' && clipperWide)) &&
          (state.showOrbits || entry.body.id === state.selectedId) &&
          (entry.body.cat !== 'moon')
        entry.orbit.visible = show
        if (show && el) {
          const pts = sampleOrbit(el, entry.body.cat === 'visitor' ? 120 : 500).map((p) => disp(p))
          writeLine(entry.orbit, pts, look)
          const mat = entry.orbit.material as THREE.LineBasicMaterial
          const on = entry.body.id === state.selectedId
          mat.opacity = on ? 0.95 : entry.body.cat === 'comet' || entry.body.cat === 'visitor' ? 0.55 : 0.28
          if (state.event) mat.opacity *= 0.5 // context only: Clipper's own orbit is the subject
        }
      }
      if (entry.moonOrbit && entry.body.moon && entry.body.parent) {
        const parent = bodyById(entry.body.parent)
        const near = nearParent(entry.body.parent, 8)
        const show = state.selectedId === entry.body.id || state.selectedId === entry.body.parent || near
        entry.moonOrbit.visible = show && state.showOrbits && !state.event
        if (entry.moonOrbit.visible) {
          let samples = moonSamples.get(entry.body.id)
          if (!samples) {
            samples = sampleMoonRelative(
              {
                aKm: entry.body.moon.aKm,
                e: entry.body.moon.e,
                iDeg: entry.body.moon.iDeg,
                periodDays: entry.body.moon.periodDays,
                M0Deg: 0,
                epochJd: 2451545,
              },
              parent.obliquityDeg ?? 0,
            )
            moonSamples.set(entry.body.id, samples)
          }
          const parentDisp = displayOf(entry.body.parent)
          const pts = samples.map((rel) => add(parentDisp, rel))
          writeLine(entry.moonOrbit, pts, look)
        }
      }
    }

    let eventFrame: EventFrame | null = null
    if (state.event && f15) {
      const earth = entries.get('earth')!
      if (state.eventFollow) goal = null
      const w0 = renderer.domElement.clientWidth || 1
      camera.setViewOffset(w0, height, -state.eventShift.x, -state.eventShift.y, w0, height)
      eventFrame = f15.update({
        jd,
        dt,
        camera,
        earthGroup: earth.group,
        earthSpin: earth.spin,
        follow: state.eventFollow,
        cam: state.eventCam === 'overview' || state.eventCam === 'helio' ? 'earth' : state.eventCam,
        sun: entries.get('sun')!.group.position,
        phone: (renderer.domElement.clientWidth || 1) < 900,
        width: renderer.domElement.clientWidth || 1,
        height,
      })
      eventTarget.copy(eventFrame.target)
      setUp(eventFrame.up)
    }
    let bepiFrame: BepiFrame | null = null
    if (state.event === 'bepi' && bepi) {
      const merc = entries.get('mercury')!
      if (state.eventFollow) goal = null
      const w0 = renderer.domElement.clientWidth || 1
      camera.setViewOffset(w0, height, -state.eventShift.x, -state.eventShift.y, w0, height)
      bepiFrame = bepi.update({
        jd,
        dt,
        camera,
        mercuryGroup: merc.group,
        follow: state.eventFollow,
        cam: state.eventCam === 'close' ? 'close' : 'mercury',
        sun: entries.get('sun')!.group.position,
        width: w0,
        height,
        free: state.eventFree,
      })
      eventTarget.copy(bepiFrame.target)
      setUp(bepiFrame.up)
    }

    let clipperFrame: ClipperFrame | null = null
    if (state.event === 'clipper' && clipper) {
      const earth = entries.get('earth')!
      if (state.eventFollow) goal = null
      const w0 = renderer.domElement.clientWidth || 1
      camera.setViewOffset(w0, height, -state.eventShift.x, -state.eventShift.y, w0, height)
      clipperFrame = clipper.update({
        jd,
        dt,
        camera,
        earthGroup: earth.group,
        earthSpin: earth.spin,
        follow: state.eventFollow,
        cam: state.eventCam === 'close' ? 'follow' : state.eventCam === 'earth' ? 'earth' : state.eventCam === 'helio' ? 'helio' : 'overview',
        sun: entries.get('sun')!.group.position,
        width: w0,
        height,
        free: state.eventFree,
      })
      clipperWide = clipperFrame.wide
      eventTarget.copy(clipperFrame.target)
      setUp(clipperFrame.up)
      if (clipperFrame.introFinished) {
        // Land on the official Solar-orbit preset so the full Launch→Jupiter path stays framed.
        state.eventCam = 'helio'
        state.eventFollow = true
      }
    }

    const labels: LabelPin[] = []
    for (const entry of entries.values()) {
      entry.group.updateWorldMatrix(true, true)
      entry.group.getWorldPosition(tmp)
      const radiusAu = entry.body.radiusKm ? entry.body.radiusKm / AU_KM : 0
      const dist = Math.max(tmp.distanceTo(camera.position), 1e-12)
      const worldH = 2 * Math.tan(fov / 2) * dist
      const px = radiusAu > 0 ? (2 * radiusAu * height) / worldH : 0
      const worldPerPx = worldH / height
      const selected = entry.body.id === state.selectedId
      const hover = entry.body.id === state.hoverId
      const showMesh = !!entry.mesh && (px > 0.65 || selected)
      if (entry.mesh) entry.mesh.visible = showMesh
      for (const ring of entry.group.children) {
        if (ring instanceof THREE.Mesh && ring.geometry instanceof THREE.RingGeometry) {
          ring.visible = showMesh
        }
      }
      const showMarker = wantsMarker(entry.body, px, nearParent(entry.body.parent ?? entry.body.id, 6), hover, selected)
      entry.marker.visible = showMarker
      if (showMarker) entry.marker.scale.setScalar(Math.max(worldPerPx * 11, 1e-12))
      const pickR = Math.max(radiusAu * 2, worldPerPx * 14)
      entry.pick.scale.setScalar(Math.max(pickR, 1e-12))
      entry.pick.visible = showMarker || showMesh || selected
      // Flight 15: Earth's own label is hidden up close (the event tags name the places); a body
      // behind the event Earth must not have its label drawn on top of Earth's disc
      const evBody = state.event === 'bepi' ? 'mercury' : 'earth'
      const eventHide = !!state.event && ((entry.body.id === evBody && px > 40) || (entry.body.id !== evBody && behindBody(evBody, tmp)))
      if (!eventHide && wantsLabel(entry.body, px, selected, hover, camera.position.length())) {
        tmp2.copy(tmp).project(camera)
        camera.getWorldDirection(tmp)
        const inFront = tmp2.z < 1
        if (inFront && tmp2.x > -1.2 && tmp2.x < 1.2 && tmp2.y > -1.2 && tmp2.y < 1.2) {
          labels.push({
            id: entry.body.id,
            x: (tmp2.x * 0.5 + 0.5) * (renderer.domElement.clientWidth || 1),
            y: (-tmp2.y * 0.5 + 0.5) * height,
            primary: selected || hover,
          })
        }
      }
    }

    placeCloud(beltPts, beltDots, jd, look, state.showBelt)
    placeCloud(kuiperPts, kuiperDots, jd, look, state.showKuiper)
    placeCloud(scatPts, scatteredDots, jd, look, state.showKuiper)
    placeTrojans(look)
    trojanPts.visible = state.showBelt

    const sunScene = entries.get('sun')!.group.position
    sunLight.position.copy(sunScene)
    for (const shell of [shellIn, shellOut]) {
      const au = shell === shellIn ? 2000 : 20000
      const radius = state.mode === 'true' ? au : compressR(au)
      shell.scale.setScalar(radius)
      shell.position.copy(sunScene)
      const camToSun = camera.position.distanceTo(sunScene)
      shell.visible = state.showOort && camToSun > radius * 1.04
    }

    ecliptic.visible = state.showEcliptic && !state.event
    if (ecliptic.visible) {
      for (const item of eLines) {
        const radius = state.mode === 'true' ? item.au : compressR(item.au)
        const pts: V3[] = []
        const steps = 96
        for (let i = 0; i <= steps; i++) {
          const th = (i / steps) * Math.PI * 2
          pts.push({ x: radius * Math.cos(th), y: radius * Math.sin(th), z: 0 })
        }
        writeLine(item.line, pts, look)
      }
    }

    const camDist = Math.max(camera.position.length(), 1e-8)
    let near = camDist * 0.0008
    // close event camera: the vehicle can be ~30 km away while Earth's centre is 6,400 km away
    if (state.event && f15) near = Math.min(near, camera.position.distanceTo(eventTarget) * 0.05)
    if (state.event === 'bepi' && bepi) near = Math.min(near, Math.max(camera.position.distanceTo(eventTarget) * 0.05, 1e-12))
    if (state.event === 'clipper' && clipper) near = Math.min(near, Math.max(camera.position.distanceTo(eventTarget) * 0.05, 1e-12))
    camera.near = Math.max(near, 1e-12)
    camera.far = 1e7
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    if (state.event && f15) f15.renderOverlay(renderer, camera)
    if (state.event === 'bepi' && bepi) bepi.renderOverlay(renderer, camera)
    if (state.event === 'clipper' && clipper) clipper.renderOverlay(renderer, camera)

    const selected = bodyById(state.selectedId)
    const facts = factsFor(selected)
    const trueMode = state.mode === 'true'
    const worldH0 = 2 * Math.tan(fov / 2) * camDist
    return {
      facts,
      cameraTrueAu: trueMode ? camDist : null,
      auPerPx: trueMode ? worldH0 / height : null,
      standishOutside: jd < STANDISH_JD_MIN || jd > STANDISH_JD_MAX,
      lookId: state.lookId,
      selectedId: state.selectedId,
      labels,
      event: eventFrame,
      bepi: bepiFrame,
      clipper: clipperFrame,
    }
  }

  /** Is world point p hidden behind a body's sphere (Earth for Flight 15, Mercury for BepiColombo)? */
  function behindBody(id: string, p: THREE.Vector3): boolean {
    const earth = entries.get(id)!
    const c = earth.group.position
    const r = (earth.body.radiusKm ?? 6371) / AU_KM
    const o = camera.position.clone().sub(c)
    const d = p.clone().sub(camera.position)
    const a = d.dot(d)
    const b = 2 * o.dot(d)
    const cc = o.dot(o) - r * r
    const disc = b * b - 4 * a * cc
    if (disc <= 0 || a === 0) return false
    const s = (-b - Math.sqrt(disc)) / (2 * a)
    return s > 0 && s < 1
  }

  const nearTmp = new THREE.Vector3()
  function nearParent(parentId: string, factor: number): boolean {
    const entry = entries.get(parentId)
    if (!entry) return false
    // own scratch vector: the label loop keeps the body's position in tmp while calling this, and
    // overwriting it put moon labels on their planet (the "Moon" tag drawn on the event Earth)
    entry.group.getWorldPosition(nearTmp)
    const dist = nearTmp.distanceTo(camera.position)
    let reach = entry.body.radiusKm ? (entry.body.radiusKm / AU_KM) * 40 : 0.2
    for (const m of childMoons(parentId)) {
      if (m.moon) reach = Math.max(reach, (m.moon.aKm / AU_KM) * factor)
    }
    return dist < reach
  }

  function wantsMarker(body: Body, px: number, near: boolean, hover: boolean, selected: boolean): boolean {
    if (px > 18 && body.radiusKm) return false
    if (selected || hover) return true
    if (body.cat === 'planet' || body.cat === 'dwarf' || body.cat === 'candidate' || body.cat === 'star') return true
    if (body.cat === 'comet' || body.cat === 'visitor') return true
    if (body.cat === 'moon') return body.parent === state.selectedId || near
    if (body.cat === 'asteroid' || body.cat === 'kbo' || body.cat === 'centaur') return true
    return false
  }

  function wantsLabel(body: Body, px: number, selected: boolean, hover: boolean, camDist: number): boolean {
    if (selected || hover) return true
    if (px > 12 && body.radiusKm) return true
    const studyCap = state.mode === 'study' ? compressR(90) : 40
    if (state.mode === 'study' && camDist < studyCap && (body.cat === 'planet' || body.cat === 'star')) return true
    return false
  }

  function factsFor(body: Body): Facts | null {
    if (body.cat === 'zone') return null
    const au = bodyAu.get(body.id) ?? V0
    const helioAu = len(au)
    if (body.moon && body.parent) {
      const parentAu = bodyAu.get(body.parent) ?? V0
      const relKm = len(sub(au, parentAu)) * AU_KM
      const m = body.moon
      return {
        helioAu,
        lightAu: helioAu,
        parentKm: relKm,
        a: m.aKm,
        e: m.e,
        iDeg: m.iDeg,
        peri: m.aKm * (1 - m.e),
        apo: m.aKm * (1 + m.e),
        periodDays: m.periodDays,
        hyperbolic: false,
        unit: 'km',
      }
    }
    const el = classicalOf(body, state.jd)
    if (!el) {
      return {
        helioAu,
        lightAu: helioAu,
        parentKm: null,
        a: null,
        e: null,
        iDeg: null,
        peri: null,
        apo: null,
        periodDays: null,
        hyperbolic: false,
        unit: 'none',
      }
    }
    return {
      helioAu,
      lightAu: helioAu,
      parentKm: null,
      a: el.a,
      e: el.e,
      iDeg: el.iDeg,
      peri: perihelionAu(el),
      apo: aphelionAu(el),
      periodDays: el.periodDays,
      hyperbolic: el.hyperbolic,
      unit: 'au',
    }
  }

  function placeCloud(points: THREE.Points, dots: Dot[], jd: number, origin: V3, visible: boolean) {
    points.visible = visible
    if (!visible) return
    const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const days = jd - 2451545
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i]
      const th = d.M0 + d.n * days
      const ci = Math.cos(d.i * (Math.PI / 180))
      const si = Math.sin(d.i * (Math.PI / 180))
      const au = { x: d.a * Math.cos(th), y: d.a * Math.sin(th) * ci, z: d.a * Math.sin(th) * si }
      const p = disp(au)
      arr[i * 3] = p.x - origin.x
      arr[i * 3 + 1] = p.y - origin.y
      arr[i * 3 + 2] = p.z - origin.z
    }
    attr.needsUpdate = true
  }

  function placeTrojans(origin: V3) {
    const j = bodyAu.get('jupiter')
    if (!j) return
    const ang = Math.atan2(j.y, j.x)
    const rj = Math.hypot(j.x, j.y) || 5.2
    const attr = trojanPts.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    for (let i = 0; i < trojans.length; i++) {
      const t = trojans[i]
      const th = ang + t.lead * (Math.PI / 3) + t.dAng
      const r = rj + t.dR
      const au = { x: r * Math.cos(th), y: r * Math.sin(th), z: t.z }
      const p = disp(au)
      arr[i * 3] = p.x - origin.x
      arr[i * 3 + 1] = p.y - origin.y
      arr[i * 3 + 2] = p.z - origin.z
    }
    attr.needsUpdate = true
  }

  resize()

  return { update, pick, resize, zoom, approach, focusBody, followOrbit, showOrbit, frameDistance, framing, enterEvent, exitEvent, enterBepi, enterClipper, cancelClipperIntro }
}

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`
}

function makeStars(n: number): THREE.Points {
  const r = rng(7)
  const pos = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const u = r()
    const v = r()
    const th = 2 * Math.PI * u
    const ph = Math.acos(2 * v - 1)
    const rad = 80
    pos[i * 3] = rad * Math.sin(ph) * Math.cos(th)
    pos[i * 3 + 1] = rad * Math.cos(ph)
    pos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th)
    const m = 0.35 + Math.pow(r(), 3) * 0.65
    const warm = r()
    col[i * 3] = m * (0.85 + warm * 0.15)
    col[i * 3 + 1] = m * (0.88 + warm * 0.05)
    col[i * 3 + 2] = m
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const mat = new THREE.PointsMaterial({
    size: 1.15,
    sizeAttenuation: false,
    vertexColors: true,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.9,
  })
  const pts = new THREE.Points(geo, mat)
  pts.renderOrder = -1
  pts.frustumCulled = false
  return pts
}

function makePointCloud(n: number, color: number, size: number): THREE.Points {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  const mat = new THREE.PointsMaterial({
    color,
    size,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  return pts
}
