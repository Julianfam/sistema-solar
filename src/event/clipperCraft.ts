/**
 * Procedural Europa Clipper, real size in metres (NASA/JPL Horizons object data, revised 1 Dec 2026):
 * bus 3 × 4.7 × 4 m, two solar arrays 14.2 × 4.1 m each, 30.5 m across with the arrays deployed.
 * Shapes, colours and small parts (dish ≈3 m, magnetometer boom, radiators) are stylised and approximate;
 * no logos. Local axes: +Z is the high-gain dish (points at Earth), +X runs along the arrays, +Y completes.
 * `arrays` turns about X so the cells face the Sun.
 */
import * as THREE from 'three'

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Solar-cell wing: dark blue cells in 5 panels with silver frames (one 14.2 × 4.1 m wing). */
function wingTex(): THREE.CanvasTexture {
  return canvasTex(1024, 300, (g) => {
    g.fillStyle = '#0d1426'
    g.fillRect(0, 0, 1024, 300)
    const panels = 5
    const pw = 1024 / panels
    for (let p = 0; p < panels; p++) {
      for (let x = 0; x < pw; x += 17) {
        for (let y = 0; y < 300; y += 17) {
          const k = Math.random() * 10
          g.fillStyle = `rgb(${20 + k},${34 + k},${70 + k * 2})`
          g.fillRect(p * pw + x + 1, y + 1, 15, 15)
        }
      }
      g.strokeStyle = '#b9c0c9'
      g.lineWidth = 5
      g.strokeRect(p * pw + 2.5, 2.5, pw - 5, 295)
    }
  })
}

function mliTex(): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#b98f45'
    g.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 260; i++) {
      const k = Math.random() * 60 - 30
      g.fillStyle = `rgba(${200 + k},${150 + k},${70 + k},0.4)`
      const x = Math.random() * 128
      const y = Math.random() * 128
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 5 + Math.random() * 18, y + Math.random() * 8 - 4)
      g.lineTo(x + Math.random() * 10, y + 4 + Math.random() * 10)
      g.closePath()
      g.fill()
    }
    g.strokeStyle = 'rgba(60,40,10,0.4)'
    g.strokeRect(0.5, 0.5, 127, 127)
  })
}

export function createClipperKit() {
  const disposables: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d)
    return d
  }
  const gold = keep(new THREE.MeshStandardMaterial({ map: keep(mliTex()), metalness: 0.55, roughness: 0.5 }))
  const white = keep(new THREE.MeshStandardMaterial({ color: 0xeceff2, metalness: 0.2, roughness: 0.5, side: THREE.DoubleSide }))
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.45 }))
  const silver = keep(new THREE.MeshStandardMaterial({ color: 0xc4cad2, metalness: 0.85, roughness: 0.3 }))
  const wing = keep(wingTex())
  const cells = keep(new THREE.MeshStandardMaterial({ map: wing, emissive: new THREE.Color('#ffffff'), emissiveMap: wing, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.4, side: THREE.DoubleSide }))
  const back = keep(new THREE.MeshStandardMaterial({ color: 0xcfd3d8, emissive: new THREE.Color('#3a4150'), metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide }))
  const geo = <T extends THREE.BufferGeometry>(g: T): T => keep(g)
  const box = (x: number, y: number, z: number, m: THREE.Material, px = 0, py = 0, pz = 0) => {
    const o = new THREE.Mesh(geo(new THREE.BoxGeometry(x, y, z)), m)
    o.position.set(px, py, pz)
    return o
  }

  const group = new THREE.Group() // origin: bus centre
  const arrays = new THREE.Group() // turns about X to face the Sun
  group.add(arrays)

  // ---- bus: gold-blanketed vault 3 × 4 × 4.7 m (X × Y × Z) ----
  group.add(box(3, 4, 4.7, gold))
  group.add(box(3.1, 0.12, 4.8, silver, 0, 2.02, 0)) // top and bottom deck rims
  group.add(box(3.1, 0.12, 4.8, silver, 0, -2.02, 0))
  group.add(box(2.6, 0.5, 1.4, dark, 0, 2.3, -1.2)) // electronics boxes on the deck
  group.add(box(1.2, 0.6, 1.2, dark, 0, -2.35, 0.8))

  // ---- arrays: two 14.2 × 4.1 m wings, roots at |x| = 1.05 m so the span is 2 × (1.05 + 14.2) = 30.5 m ----
  for (const s of [1, -1]) {
    const face = new THREE.Mesh(geo(new THREE.PlaneGeometry(14.2, 4.1)), cells)
    face.rotation.x = -Math.PI / 2
    face.position.set(s * (1.05 + 7.1), 0, 0)
    arrays.add(face)
    const rear = new THREE.Mesh(geo(new THREE.PlaneGeometry(14.2, 4.1)), back)
    rear.rotation.x = Math.PI / 2
    rear.position.set(s * (1.05 + 7.1), -0.03, 0)
    arrays.add(rear)
    // yoke tube along the wing axis
    const tube = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.07, 0.07, 14.2, 10)), silver)
    tube.rotation.z = Math.PI / 2
    tube.position.set(s * (1.05 + 7.1), 0.05, 0)
    arrays.add(tube)
  }

  // ---- high-gain dish: ≈3 m across, concave side toward +Z (Earth), on a short mast ----
  const dishR = 1.5
  const dishGeo = geo(new THREE.SphereGeometry(5, 48, 12, 0, Math.PI * 2, 0, Math.asin(dishR / 5)))
  const dish = new THREE.Mesh(dishGeo, white)
  dish.rotation.x = Math.PI / 2 // cap faces +Z; viewed from inside it is concave
  dish.position.set(0, 0.9, 2.35 + 0.3 + 5 * (1 - Math.cos(Math.asin(dishR / 5))) * 0 - 0.0)
  dish.position.z = 2.35 + 0.35 - 5 + 5 * Math.cos(Math.asin(dishR / 5)) + 0.0
  // the cap's apex sits at z = 5 from the sphere centre: shift so the rim is at z ≈ 3.3 m and the apex nearer the bus
  dish.position.z = 3.3 - 5 * Math.cos(Math.asin(dishR / 5))
  group.add(dish)
  const mast = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.12, 0.16, 1.6, 10)), silver)
  mast.rotation.x = Math.PI / 2
  mast.position.set(0, 0.9, 2.35 + 0.5)
  group.add(mast)
  const feed = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.05, 0.1, 0.5, 10)), dark)
  feed.rotation.x = Math.PI / 2
  feed.position.set(0, 0.9, 3.3 + 0.55)
  group.add(feed)
  for (const a of [0, 2.09, 4.19]) {
    const strut = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6)), silver)
    strut.position.set(Math.cos(a) * 0.62, 0.9 + Math.sin(a) * 0.62, 3.3 + 0.35)
    strut.rotation.set(Math.sin(a) * 0.4, -Math.cos(a) * 0.4, 0)
    strut.rotation.x += Math.PI / 2
    group.add(strut)
  }

  // ---- magnetometer boom: slim truss out of the −Z end with three sensors (illustrative length) ----
  const boomLen = 8.5
  const boom = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.05, 0.05, boomLen, 8)), silver)
  boom.rotation.x = Math.PI / 2
  boom.position.set(-1.3, -1.3, -2.35 - boomLen / 2)
  group.add(boom)
  for (const d of [0.4, 4.2, boomLen - 0.2]) {
    group.add(box(0.28, 0.28, 0.4, dark, -1.3, -1.3, -2.35 - d))
  }

  // ---- radiator panels and thruster pods (small) ----
  group.add(box(0.06, 3.2, 4.0, white, 1.53, 0, 0))
  group.add(box(0.06, 3.2, 4.0, white, -1.53, 0, 0))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) group.add(box(0.35, 0.35, 0.35, dark, sx * 1.65, -1.6, sz * 2.0))
  }

  group.traverse((o) => { o.frustumCulled = false })

  /** Array tilt (rad) that faces the cells to the Sun: the angle in the bus Y–Z plane of the Sun direction. */
  function setArrayAngle(rad: number) {
    arrays.rotation.x = rad
  }
  function dispose() {
    for (const d of disposables) d.dispose()
  }
  return { group, arrays, setArrayAngle, dispose }
}
