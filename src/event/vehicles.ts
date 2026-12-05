/**
 * Procedural Starship (Ship), Super Heavy and Starbase Pad 2 for the temporary Flight 15 event.
 * Shapes follow the public look of the V3 vehicles (Flight 12 onward): Super Heavy with 33 Raptors,
 * an integrated vented hot-staging ring and three grid fins; Ship with 6 Raptors (3 sea-level,
 * 3 vacuum), black heat-shield tiles on the windward side, two forward and two aft flaps.
 * No logos or markings. Units: "stack units", the full stack (~123 m) = 1. Origin of each vehicle is
 * its engine exit plane, +Y is the nose, +Z is the windward (tiled / belly) side.
 * Everything is drawn enlarged in the event's close camera; not to scale.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const LB = 71 / 123
export const LS = 52 / 123
export const R = 0.04 // 9 m diameter is 0.073; a touch fuller so the body reads at 60–150 px
/** Chopstick (catch arm) height above the pad, and launch-mount deck height. */
export const CHOP_Y = 0.627
export const MOUNT_Y = 0.12
/** Height of each vehicle's base when held by the chopsticks. */
export const HANG_BOOSTER = CHOP_Y - (LB - 0.062)
export const HANG_SHIP = CHOP_Y - 0.32

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

/** Stainless rings: faint weld seams every ring plus brushed, slightly mottled steel. */
function steelTex(): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#c9ced4'
    g.fillRect(0, 0, 64, 64)
    for (let i = 0; i < 260; i++) {
      const v = 185 + Math.floor(Math.random() * 50)
      g.fillStyle = `rgba(${v},${v + 3},${v + 6},0.35)`
      g.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 2, 6 + Math.random() * 18)
    }
    g.fillStyle = 'rgba(70,74,80,0.55)'
    g.fillRect(0, 0, 64, 2) // weld seam
    g.fillStyle = 'rgba(255,255,255,0.25)'
    g.fillRect(0, 2, 64, 1)
  })
}

/** Hexagonal heat-shield tiles. */
function tileTex(): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#16181b'
    g.fillRect(0, 0, 128, 128)
    const r = 8
    const w = Math.sqrt(3) * r
    g.strokeStyle = 'rgba(85,90,98,0.55)'
    g.lineWidth = 1
    for (let row = -1; row < 128 / (1.5 * r) + 1; row++) {
      for (let col = -1; col < 128 / w + 1; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0)
        const cy = row * 1.5 * r
        const s = 20 + Math.floor(Math.random() * 14)
        g.fillStyle = `rgb(${s},${s + 1},${s + 3})`
        g.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k + Math.PI / 6
          const x = cx + r * Math.cos(a)
          const y = cy + r * Math.sin(a)
          if (k === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.closePath()
        g.fill()
        g.stroke()
      }
    }
  })
}

/** Grid-fin lattice: alpha cut-out. */
function latticeTex(n: number): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128)
    g.strokeStyle = '#ffffff'
    g.lineWidth = 3
    const s = 128 / n
    for (let i = -n; i <= 2 * n; i++) {
      g.beginPath()
      g.moveTo(i * s, 0)
      g.lineTo(i * s + 128, 128)
      g.stroke()
      g.beginPath()
      g.moveTo(i * s, 128)
      g.lineTo(i * s + 128, 0)
      g.stroke()
    }
    g.lineWidth = 8
    g.strokeRect(0, 0, 128, 128)
  })
}

/** Tower side: X-braced lattice, alpha cut-out. */
function towerTex(): THREE.CanvasTexture {
  return canvasTex(64, 128, (g) => {
    g.clearRect(0, 0, 64, 128)
    g.strokeStyle = '#ffffff'
    g.lineWidth = 3
    for (let y = 0; y < 128; y += 32) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(64, y + 32)
      g.moveTo(64, y)
      g.lineTo(0, y + 32)
      g.stroke()
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(0, y + 1)
      g.lineTo(64, y + 1)
      g.stroke()
      g.lineWidth = 3
    }
    g.lineWidth = 7
    g.beginPath()
    g.moveTo(2, 0)
    g.lineTo(2, 128)
    g.moveTo(62, 0)
    g.lineTo(62, 128)
    g.stroke()
  })
}

/** Vented hot-staging ring: steel bands with dark vent slots. */
function ventTex(): THREE.CanvasTexture {
  return canvasTex(128, 32, (g) => {
    g.fillStyle = '#c4c9cf'
    g.fillRect(0, 0, 128, 32)
    g.fillStyle = '#1b1d21'
    for (let x = 2; x < 128; x += 8) g.fillRect(x, 7, 5, 18)
  })
}

/** Small sky/Earth reflection map (day sky above the local horizon, sea and land below). */
function envCube(): THREE.CubeTexture {
  const N = 32
  const faces: HTMLCanvasElement[] = []
  const dirFor = (f: number, u: number, v: number): [number, number, number] => {
    switch (f) {
      case 0: return [1, -v, -u]
      case 1: return [-1, -v, u]
      case 2: return [u, 1, v]
      case 3: return [u, -1, -v]
      case 4: return [u, -v, 1]
      default: return [-u, -v, -1]
    }
  }
  const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, t)))
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas')
    c.width = c.height = N
    const g = c.getContext('2d')!
    const img = g.createImageData(N, N)
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const [x, y, z] = dirFor(f, ((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1)
        const e = y / Math.hypot(x, y, z)
        let col: number[]
        if (e >= 0) col = mix([0.78, 0.86, 0.98], [0.06, 0.1, 0.24], Math.pow(e, 0.45))
        else col = mix([0.55, 0.64, 0.72], [0.1, 0.2, 0.3], Math.pow(-e, 0.35))
        const k = (j * N + i) * 4
        img.data[k] = col[0] * 255
        img.data[k + 1] = col[1] * 255
        img.data[k + 2] = col[2] * 255
        img.data[k + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
    faces.push(c)
  }
  const t = new THREE.CubeTexture(faces)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function gradientTex(stops: [number, string][], radial = false): THREE.CanvasTexture {
  const t = canvasTex(radial ? 128 : 4, 128, (g) => {
    const grad = radial ? g.createRadialGradient(64, 64, 0, 64, 64, 64) : g.createLinearGradient(0, 0, 0, 128)
    for (const [o, col] of stops) grad.addColorStop(o, col)
    g.fillStyle = grad
    g.fillRect(0, 0, radial ? 128 : 4, 128)
  })
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  return t
}

/** Raptor bell, open lathe: throat at top (y = len), exit at y = 0. */
function bellGeo(exitR: number, len: number, seg = 14): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 6; i++) {
    const s = i / 6
    pts.push(new THREE.Vector2(exitR * (0.38 + 0.62 * Math.pow(1 - s, 1.6)), len * s))
  }
  return new THREE.LatheGeometry(pts, seg)
}

export interface Vehicle {
  group: THREE.Group // engine plane at origin, +Y nose, +Z windward
  body: THREE.Group
  plume: THREE.Group
  glow: THREE.Sprite
  len: number
}

/**
 * The sim's sunlight is a point light at the Sun tuned for planets (intensity ~90 at 1 AU), so
 * diffuse colours are scaled down by this factor to land in a normal exposure.
 */
const SUN_K = 1 / 75

export function createVehicleKit() {
  const textures: THREE.Texture[] = []
  const keep = <T extends THREE.Texture>(t: T) => (textures.push(t), t)
  const env = keep(envCube())
  const steelMap = keep(steelTex())
  const tiles = keep(tileTex())
  const lattice = keep(latticeTex(9))
  const towerMap = keep(towerTex())
  const vent = keep(ventTex())
  const mats: THREE.Material[] = []
  const std = (o: THREE.MeshStandardMaterialParameters, envI: number) => {
    const m = new THREE.MeshStandardMaterial({ envMap: env, ...o })
    m.userData.envBase = envI
    m.envMapIntensity = envI
    mats.push(m)
    return m
  }
  const grey = (v: number) => new THREE.Color().setScalar(v * SUN_K)
  const steelFor = (rings: number) => {
    const map = steelMap.clone()
    map.needsUpdate = true
    map.repeat.set(3, rings)
    textures.push(map)
    return std({ color: grey(1), map, metalness: 0.85, roughness: 0.34, emissive: new THREE.Color('#9aa3ad'), emissiveIntensity: 0.05, emissiveMap: map }, 0.85 / SUN_K)
  }
  const shipSteel = steelFor(20)
  const boosterSteel = steelFor(33)
  const plainSteel = std({ color: grey(0.85), metalness: 0.8, roughness: 0.4, emissive: new THREE.Color('#8a929b'), emissiveIntensity: 0.05 }, 0.7 / SUN_K)
  const darkMetal = std({ color: grey(0.32), metalness: 0.75, roughness: 0.5, emissive: new THREE.Color('#3a3e44'), emissiveIntensity: 0.08 }, 0.5 / SUN_K)
  const bellMat = std({ color: grey(0.28), metalness: 0.9, roughness: 0.38, side: THREE.DoubleSide, emissive: new THREE.Color('#40342c'), emissiveIntensity: 0.1 }, 0.6 / SUN_K)
  const tileMap = tiles.clone()
  tileMap.needsUpdate = true
  tileMap.repeat.set(9, 26)
  textures.push(tileMap)
  const tileMat = std({ color: grey(1), map: tileMap, metalness: 0.05, roughness: 0.85, emissive: new THREE.Color('#202226'), emissiveIntensity: 0.25 }, 0.08 / SUN_K)
  const tileBack = std({ color: grey(0.9), map: steelMap, metalness: 0.85, roughness: 0.36, side: THREE.BackSide, emissive: new THREE.Color('#8a929b'), emissiveIntensity: 0.05 }, 0.8 / SUN_K)
  const tileFront = std({ color: grey(1), map: tiles, metalness: 0.05, roughness: 0.85, side: THREE.FrontSide, emissive: new THREE.Color('#202226'), emissiveIntensity: 0.25 }, 0.08 / SUN_K)
  const gridMat = std({ color: grey(0.45), alphaMap: lattice, alphaTest: 0.5, metalness: 0.8, roughness: 0.45, side: THREE.DoubleSide, emissive: new THREE.Color('#4a4f56'), emissiveIntensity: 0.08 }, 0.6 / SUN_K)
  const ventMap = vent.clone()
  ventMap.needsUpdate = true
  ventMap.repeat.set(5, 1)
  textures.push(ventMap)
  const ventMat = std({ color: grey(1), map: ventMap, metalness: 0.8, roughness: 0.4, emissive: new THREE.Color('#8a929b'), emissiveIntensity: 0.05, emissiveMap: ventMap }, 0.75 / SUN_K)
  const towerMat = std({ color: grey(0.3), alphaMap: towerMap, alphaTest: 0.5, metalness: 0.6, roughness: 0.6, side: THREE.DoubleSide, emissive: new THREE.Color('#50555c'), emissiveIntensity: 0.08 }, 0.22 / SUN_K)
  const towerSolid = std({ color: grey(0.28), metalness: 0.6, roughness: 0.6, emissive: new THREE.Color('#50555c'), emissiveIntensity: 0.08 }, 0.22 / SUN_K)
  const concrete = std({ color: grey(0.32), metalness: 0, roughness: 0.95, emissive: new THREE.Color('#5a5a58'), emissiveIntensity: 0.15 }, 0.05 / SUN_K)

  // plume materials (additive, unlit)
  const flameTex = keep(gradientTex([[0, 'rgba(255,246,220,1)'], [0.18, 'rgba(255,200,120,0.95)'], [0.55, 'rgba(255,130,50,0.55)'], [1, 'rgba(255,90,30,0)']]))
  const coreTex = keep(gradientTex([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,236,200,0.85)'], [1, 'rgba(255,200,140,0)']]))
  const glowTex = keep(gradientTex([[0, 'rgba(255,255,245,1)'], [0.25, 'rgba(255,220,150,0.8)'], [0.6, 'rgba(255,140,60,0.25)'], [1, 'rgba(255,120,40,0)']], true))
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }
  const flame = new THREE.MeshBasicMaterial({ map: flameTex, ...add })
  const core = new THREE.MeshBasicMaterial({ map: coreTex, ...add })
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })
  mats.push(flame, core, glowMat)

  const geos: THREE.BufferGeometry[] = []
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, order = 20) => {
    geos.push(geo)
    const m = new THREE.Mesh(geo, mat)
    m.renderOrder = order
    m.frustumCulled = false
    parent.add(m)
    return m
  }

  function plumeFor(group: THREE.Group, baseR: number) {
    const plume = new THREE.Group()
    const outer = mesh(plume, new THREE.CylinderGeometry(baseR, baseR * 2.6, 1, 28, 1, true), flame, 21)
    outer.position.y = -0.5
    const inner = mesh(plume, new THREE.CylinderGeometry(baseR * 0.8, baseR * 1.3, 0.55, 22, 1, true), core, 21)
    inner.position.y = -0.275
    group.add(plume)
    const glow = new THREE.Sprite(glowMat)
    glow.renderOrder = 22
    glow.position.y = -0.004
    group.add(glow)
    return { plume, glow }
  }

  function ship(): Vehicle {
    const group = new THREE.Group()
    const body = new THREE.Group()
    group.add(body)
    // engines: 3 Raptor Vacuum (outer, big bells) and 3 sea-level (centre)
    const bells: THREE.BufferGeometry[] = []
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI / 6
      bells.push(bellGeo(0.0093, 0.03).translate(Math.sin(a) * 0.026, 0, Math.cos(a) * 0.026))
      const b = a + Math.PI / 3
      bells.push(bellGeo(0.0053, 0.017).translate(Math.sin(b) * 0.0105, 0.013, Math.cos(b) * 0.0105))
    }
    mesh(body, mergeGeometries(bells)!, bellMat)
    mesh(body, new THREE.CylinderGeometry(R * 0.97, R * 0.97, 0.004, 28).translate(0, 0.029, 0), darkMetal) // thrust dome
    mesh(body, new THREE.CylinderGeometry(R * 0.99, R * 0.99, 0.014, 32, 1, true).translate(0, 0.035, 0), plainSteel) // aft skirt
    const bodyTop = 0.335
    mesh(body, new THREE.CylinderGeometry(R, R, bodyTop - 0.042, 40, 1, true).translate(0, (bodyTop + 0.042) / 2, 0), shipSteel)
    // ogive nose
    const nose: THREE.Vector2[] = []
    const H = LS - bodyTop
    for (let i = 0; i <= 14; i++) {
      const s = i / 14
      nose.push(new THREE.Vector2(Math.max(0.0008, R * Math.pow(Math.cos((s * Math.PI) / 2), 0.62)), bodyTop + H * s))
    }
    mesh(body, new THREE.LatheGeometry(nose, 40), shipSteel)
    // heat shield on the windward (+Z) side: slightly more than half the circumference
    const arc = Math.PI * 1.08
    mesh(body, new THREE.CylinderGeometry(R * 1.006, R * 1.006, bodyTop - 0.046, 40, 1, true, -arc / 2, arc).translate(0, (bodyTop + 0.046) / 2, 0), tileMat)
    const noseT = nose.slice(0, 13).map((p) => new THREE.Vector2(p.x * 1.006 + 0.0003, p.y))
    mesh(body, new THREE.LatheGeometry(noseT, 40, -arc / 2, arc), tileMat)
    // chines along the tile line, between the flaps
    for (const sx of [-1, 1]) mesh(body, new THREE.BoxGeometry(0.006, 0.2, 0.004).translate(sx * (R + 0.002), 0.235, 0), plainSteel)
    // flaps: tiled windward face, steel leeward face
    const flap = (pts: [number, number][], y0: number, xRoot: number, sx: number, tilt: number) => {
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(sx * x, y)))
      const g = new THREE.Group()
      mesh(g, new THREE.ShapeGeometry(shape).translate(0, 0, 0.0012), tileFront)
      mesh(g, new THREE.ShapeGeometry(shape).translate(0, 0, -0.0012), tileBack)
      g.position.set(sx * xRoot, y0, -0.004)
      g.rotation.y = -sx * tilt
      body.add(g)
    }
    for (const sx of [-1, 1]) {
      flap([[0, 0], [0, 0.088], [0.036, 0.064], [0.038, 0.004]], 0.044, R - 0.002, sx, 0.2) // aft
      flap([[0, 0], [0, 0.062], [0.022, 0.046], [0.026, 0.008]], 0.322, R * 0.8, sx, 0.35) // forward
    }
    const { plume, glow } = plumeFor(group, 0.03)
    group.visible = false
    return { group, body, plume, glow, len: LS }
  }

  function booster(): Vehicle {
    const group = new THREE.Group()
    const body = new THREE.Group()
    group.add(body)
    // 33 Raptors: 3 centre, 10 inner ring, 20 outer ring
    const bells: THREE.BufferGeometry[] = []
    const ring = (n: number, r: number, off: number) => {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + off
        bells.push(bellGeo(0.0051, 0.016, 10).translate(Math.sin(a) * r, 0, Math.cos(a) * r))
      }
    }
    ring(3, 0.0075, 0)
    ring(10, 0.019, 0.2)
    ring(20, 0.0325, 0)
    mesh(body, mergeGeometries(bells)!, bellMat)
    mesh(body, new THREE.CylinderGeometry(R * 0.98, R * 0.98, 0.003, 32).translate(0, 0.0165, 0), darkMetal) // engine plate
    mesh(body, new THREE.CylinderGeometry(R, R * 1.01, 0.03, 40, 1, true).translate(0, 0.025, 0), plainSteel) // engine skirt
    const top = LB - 0.044
    mesh(body, new THREE.CylinderGeometry(R, R, top - 0.04, 40, 1, true).translate(0, (top + 0.04) / 2, 0), boosterSteel)
    // integrated, vented hot-staging ring and its top deck
    mesh(body, new THREE.CylinderGeometry(R, R, LB - top, 40, 1, true).translate(0, (top + LB) / 2, 0), ventMat)
    mesh(body, new THREE.CylinderGeometry(R * 0.995, R * 0.995, 0.003, 32).translate(0, LB - 0.0015, 0), darkMetal)
    // raceway on the leeward side
    mesh(body, new THREE.BoxGeometry(0.008, top - 0.07, 0.005).translate(0, (top + 0.05) / 2, -(R + 0.002)), plainSteel)
    // three grid fins (V3), lowered below the hot-stage ring; lattice faces up and down
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI / 2
      const fin = new THREE.Group()
      const span = 0.05
      const chord = 0.042
      const depth = 0.011
      mesh(fin, new THREE.PlaneGeometry(span, chord).rotateX(-Math.PI / 2).translate(R + 0.004 + span / 2, depth / 2, 0), gridMat)
      mesh(fin, new THREE.PlaneGeometry(span, chord).rotateX(-Math.PI / 2).translate(R + 0.004 + span / 2, -depth / 2, 0), gridMat)
      // frame: outer rim and side rails
      mesh(fin, new THREE.BoxGeometry(0.003, depth, chord).translate(R + 0.004 + span, 0, 0), darkMetal)
      for (const sz of [-1, 1]) mesh(fin, new THREE.BoxGeometry(span, depth, 0.003).translate(R + 0.004 + span / 2, 0, sz * chord / 2), darkMetal)
      mesh(fin, new THREE.BoxGeometry(0.012, depth * 1.4, chord * 0.55).translate(R + 0.002, 0, 0), darkMetal) // actuator housing
      fin.position.y = top - 0.03
      fin.rotation.y = a
      body.add(fin)
    }
    const { plume, glow } = plumeFor(group, 0.04)
    group.visible = false
    return { group, body, plume, glow, len: LB }
  }

  /** Pad 2: catch tower with chopsticks, launch mount over the pad centre. Tower origin at its base; the vehicle axis is at x = -TOWER_GAP. */
  function pad(): THREE.Group {
    const g = new THREE.Group()
    const W = 0.1
    const Ht = 1.12
    const gap = TOWER_GAP
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) mesh(g, new THREE.BoxGeometry(0.008, Ht, 0.008).translate((sx * W) / 2, Ht / 2, (sz * W) / 2), towerSolid, 10)
    for (let k = 0; k < 4; k++) {
      const p = new THREE.PlaneGeometry(W, Ht)
      const m = mesh(g, p, towerMat, 10)
      m.rotation.y = (k * Math.PI) / 2
      m.position.set(Math.sin((k * Math.PI) / 2) * (W / 2), Ht / 2, Math.cos((k * Math.PI) / 2) * (W / 2))
    }
    // flat top and lightning rod
    mesh(g, new THREE.BoxGeometry(W * 1.08, 0.012, W * 1.08).translate(0, Ht, 0), towerSolid, 10)
    mesh(g, new THREE.CylinderGeometry(0.002, 0.003, 0.07, 6).translate(0, Ht + 0.04, 0), towerSolid, 10)
    // chopsticks: carriage on the tower face, two arms reaching past the vehicle axis
    mesh(g, new THREE.BoxGeometry(0.03, 0.05, W * 1.2).translate(-W / 2 - 0.012, CHOP_Y, 0), towerSolid, 10)
    for (const sz of [-1, 1]) {
      const z = sz * (R + 0.013)
      mesh(g, new THREE.BoxGeometry(gap + 0.07, 0.022, 0.016).translate(-W / 2 - (gap + 0.07) / 2 + 0.02, CHOP_Y, z), towerSolid, 10)
    }
    // launch mount: ring deck on six legs, centred on the vehicle axis
    const mount = new THREE.Group()
    mesh(mount, new THREE.CylinderGeometry(R * 1.55, R * 1.55, 0.016, 32, 1, true).translate(0, MOUNT_Y - 0.008, 0), towerSolid, 10)
    mesh(mount, new THREE.RingGeometry(R * 1.02, R * 1.55, 32).rotateX(-Math.PI / 2).translate(0, MOUNT_Y, 0), towerSolid, 10)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      mesh(mount, new THREE.BoxGeometry(0.012, MOUNT_Y, 0.012).translate(Math.sin(a) * R * 1.4, MOUNT_Y / 2, Math.cos(a) * R * 1.4), towerSolid, 10)
    }
    mount.position.x = -gap
    g.add(mount)
    // pad deck
    mesh(g, new THREE.BoxGeometry(gap + 0.24, 0.006, 0.26).translate(-gap / 2, 0.003, 0), concrete, 9)
    return g
  }

  const tmpQ = new THREE.Quaternion()
  const Y = new THREE.Vector3(0, 1, 0)
  /** Point the reflection map's "up" along the local vertical and dim it at night. */
  function setLight(up: THREE.Vector3, day: number) {
    tmpQ.setFromUnitVectors(up, Y)
    for (const m of mats) {
      const s = m as THREE.MeshStandardMaterial
      if (!s.isMeshStandardMaterial) continue
      s.envMapRotation.setFromQuaternion(tmpQ)
      s.envMapIntensity = (s.userData.envBase as number) * (0.12 + 0.88 * day)
    }
  }

  function dispose() {
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
    for (const t of textures) t.dispose()
  }

  return { ship, booster, pad, setLight, dispose }
}

export const TOWER_GAP = 0.17
