/**
 * Procedural BepiColombo spacecraft for the temporary arrival event, real size in metres.
 * Sizes from ESA's arrival media kit: MPO body 2.4 × 2.2 × 1.7 m, 3.7 m wide radiator, one 7.5 m solar wing
 * (8.2 m², so ~1.1 m wide); MOSIF 1.8 m high, 3 m diameter; Mio 1.1 m high, 1.8 m diameter (octagonal).
 * Shapes and colours are stylised (no logos, no markings). The 4 × 15 m wire antennas and 2 × 5 m masts of
 * Mio are left out (stowed while stacked). Origin of each group: its base; +Y is the stack axis (Mio on top);
 * MPO's radiator faces −Z, its solar wing points +X.
 */
import * as THREE from 'three'

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

/** Crinkled multi-layer insulation (light, slightly mottled). */
function mliTex(base: [number, number, number]): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`
    g.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 220; i++) {
      const k = Math.random() * 40 - 20
      g.fillStyle = `rgba(${base[0] + k},${base[1] + k},${base[2] + k},0.35)`
      const x = Math.random() * 128
      const y = Math.random() * 128
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 6 + Math.random() * 16, y + Math.random() * 8 - 4)
      g.lineTo(x + Math.random() * 10, y + 5 + Math.random() * 10)
      g.closePath()
      g.fill()
    }
    g.strokeStyle = 'rgba(40,40,44,0.35)'
    g.lineWidth = 1
    g.strokeRect(0.5, 0.5, 127, 127) // blanket seams
  })
}

/** Solar array: dark cells mixed with silvery strips (the high-temperature arrays mix cells and mirrors). */
function cellsTex(): THREE.CanvasTexture {
  return canvasTex(256, 64, (g) => {
    g.fillStyle = '#141b2e'
    g.fillRect(0, 0, 256, 64)
    for (let x = 0; x < 256; x += 8) {
      for (let y = 0; y < 64; y += 8) {
        const mirror = (x / 8) % 3 === 2
        g.fillStyle = mirror ? '#9aa3ad' : `rgb(${22 + Math.random() * 8},${32 + Math.random() * 8},${62 + Math.random() * 14})`
        g.fillRect(x + 0.5, y + 0.5, 7, 7)
      }
    }
  })
}

/** Optical solar reflector tiles (radiator, Mio's middle band). */
function osrTex(): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#d9dde2'
    g.fillRect(0, 0, 64, 64)
    g.strokeStyle = 'rgba(90,96,104,0.6)'
    for (let i = 0; i <= 64; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke()
      g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke()
    }
  })
}

/** Mio's side: solar cells on the upper and lower bands, reflectors in the middle. */
function mioSideTex(): THREE.CanvasTexture {
  return canvasTex(256, 128, (g) => {
    g.fillStyle = '#18213a'
    g.fillRect(0, 0, 256, 128)
    for (let x = 0; x < 256; x += 6) {
      for (let y = 0; y < 128; y += 6) {
        if (y > 46 && y < 82) continue
        g.fillStyle = `rgb(${24 + Math.random() * 10},${34 + Math.random() * 10},${70 + Math.random() * 16})`
        g.fillRect(x + 0.5, y + 0.5, 5, 5)
      }
    }
    g.fillStyle = '#c9ced6'
    g.fillRect(0, 48, 256, 32)
    g.strokeStyle = 'rgba(80,86,96,0.6)'
    for (let x = 0; x < 256; x += 8) { g.beginPath(); g.moveTo(x, 48); g.lineTo(x, 80); g.stroke() }
  })
}

export function createBepiKit() {
  const disposables: { dispose(): void }[] = []
  const mat = (o: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(o)
    disposables.push(m)
    if (o.map) disposables.push(o.map)
    return m
  }
  const geo = <G extends THREE.BufferGeometry>(g: G) => {
    disposables.push(g)
    return g
  }

  const mliSilver = mat({ map: mliTex([196, 192, 182]), roughness: 0.55, metalness: 0.25 })
  const mliWhite = mat({ map: mliTex([226, 226, 222]), roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide })
  const osr = mat({ map: osrTex(), roughness: 0.3, metalness: 0.35 })
  const cells = mat({ map: cellsTex(), roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide })
  const frame = mat({ color: 0x3a3d42, roughness: 0.6, metalness: 0.4 })
  const dark = mat({ color: 0x1c1d20, roughness: 0.7, metalness: 0.2 })
  const dishM = mat({ color: 0xe9e6dc, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide })
  const mioSide = mat({ map: mioSideTex(), roughness: 0.45, metalness: 0.25 })
  const mioTop = mat({ color: 0xb9bcc2, roughness: 0.5, metalness: 0.3 })

  const box = (w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), m)
    mesh.position.set(x, y, z)
    return mesh
  }

  // ---- MPO ----
  const mpo = new THREE.Group()
  mpo.add(box(2.4, 2.2, 1.7, mliSilver, 0, 1.1, 0))
  // radiator: 3.7 m wide, standing off the −Z face
  mpo.add(box(3.7, 2.5, 0.06, osr, 0, 1.25, -1.15))
  mpo.add(box(3.3, 0.08, 0.3, frame, 0, 0.1, -1.0))
  mpo.add(box(3.3, 0.08, 0.3, frame, 0, 2.4, -1.0))
  // MTM interface ring (MTM left on 3 Sep 2026)
  const ring = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 24, 1, true)), frame)
  ring.position.y = -0.06
  mpo.add(ring)
  // four braking thrusters at the base corners, and their plumes
  const nozzleG = geo(new THREE.CylinderGeometry(0.05, 0.11, 0.22, 12, 1, true))
  const plumeG = geo(new THREE.ConeGeometry(0.2, 1.8, 16, 1, true))
  plumeG.translate(0, -0.9, 0)
  const plumeM = new THREE.MeshBasicMaterial({ color: 0xffd7a8, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  disposables.push(plumeM)
  const plumes: THREE.Mesh[] = []
  for (const [x, z] of [[0.95, 0.65], [-0.95, 0.65], [0.95, -0.65], [-0.95, -0.65]]) {
    const n = new THREE.Mesh(nozzleG, dark)
    n.position.set(x, -0.11, z)
    mpo.add(n)
    const p = new THREE.Mesh(plumeG, plumeM)
    p.position.set(x, -0.22, z)
    p.visible = false
    mpo.add(p)
    plumes.push(p)
  }
  // solar wing: boom from +X, three panels, 7.5 m × 1.1 m
  const boom = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8)), frame)
  boom.rotation.z = Math.PI / 2
  boom.position.set(1.2 + 0.65, 1.3, 0)
  mpo.add(boom)
  const wing = new THREE.Group()
  wing.position.set(2.5, 1.3, 0)
  for (let k = 0; k < 3; k++) {
    const panel = new THREE.Mesh(geo(new THREE.PlaneGeometry(2.46, 1.1)), cells)
    panel.position.set(1.25 + k * 2.5, 0, 0)
    wing.add(panel)
    const back = box(2.46, 1.1, 0.025, frame, 1.25 + k * 2.5, 0, -0.02)
    wing.add(back)
  }
  wing.rotation.x = -0.25 // a slight tilt off the Sun (the arrays are tilted to stay cool)
  mpo.add(wing)
  // high-gain antenna (1.0 m) on a short mast
  const mast = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 8)), frame)
  mast.position.set(-1.2, 1.7, 0.55)
  mast.rotation.z = Math.PI / 2
  mpo.add(mast)
  const dish = new THREE.Mesh(geo(new THREE.SphereGeometry(0.62, 20, 8, 0, Math.PI * 2, 0, 0.9)), dishM)
  dish.position.set(-1.75, 1.7, 0.55)
  dish.rotation.z = Math.PI / 2
  mpo.add(dish)
  // instrument face details on +Z (nadir side in orbit)
  mpo.add(box(0.5, 0.35, 0.12, dark, -0.6, 0.7, 0.9))
  mpo.add(box(0.35, 0.35, 0.1, dark, 0.5, 1.6, 0.9))

  // ---- MOSIF: Mio's sunshield and interface structure (on top of MPO) ----
  const mosif = new THREE.Group()
  const shell = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.42, 1.5, 1.8, 24, 1, true)), mliWhite)
  shell.position.y = 2.2 + 0.9
  mosif.add(shell)
  const lip = new THREE.Mesh(geo(new THREE.TorusGeometry(1.42, 0.04, 6, 32)), frame)
  lip.rotation.x = Math.PI / 2
  lip.position.y = 4.0
  mosif.add(lip)
  const base = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.5, 1.5, 0.08, 24)), frame)
  base.position.y = 2.24
  mosif.add(base)

  // ---- Mio: octagonal drum, 1.8 m across, 1.1 m high ----
  const mio = new THREE.Group()
  const drum = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.9, 0.9, 1.1, 8)), [mioSide, mioTop, mioTop])
  drum.position.y = 2.35 + 0.55
  mio.add(drum)
  const array = box(0.8, 0.06, 0.8, frame, 0, 2.35 + 1.13, 0) // 0.8 m phased-array antenna on top
  mio.add(array)
  const despun = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 12)), dark)
  despun.position.y = 2.35 - 0.12
  mio.add(despun)
  // Mio's own origin sits at the stack base like the others; when free it spins about +Y
  // (fact sheet: 15 rpm, spin axis at 90° to the Sun)

  for (const g of [mpo, mosif, mio]) g.traverse((o) => { o.frustumCulled = false })

  function setBurn(on: boolean, nowMs: number) {
    const f = 1 + 0.08 * Math.sin(nowMs * 0.03) + 0.05 * Math.sin(nowMs * 0.071)
    for (const p of plumes) {
      p.visible = on
      if (on) p.scale.set(1, f, 1)
    }
  }

  function dispose() {
    for (const d of disposables) d.dispose()
  }

  return { mpo, mosif, mio, setBurn, dispose }
}
