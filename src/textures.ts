import * as THREE from 'three'

function hash(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function noise(x: number, y: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash(x0, y0)
  const b = hash(x0 + 1, y0)
  const c = hash(x0, y0 + 1)
  const d = hash(x0 + 1, y0 + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbm(x: number, y: number): number {
  return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15
}

function mix(a: number[], b: number[], t: number): string {
  const u = Math.max(0, Math.min(1, t))
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * u))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

type RGB = [number, number, number]

function paint(kind: string, g: CanvasRenderingContext2D, w: number, h: number) {
  const img = g.createImageData(w, h)
  const put = (x: number, y: number, c: RGB) => {
    const i = (y * w + x) * 4
    img.data[i] = c[0]
    img.data[i + 1] = c[1]
    img.data[i + 2] = c[2]
    img.data[i + 3] = 255
  }
  const lerp = (a: RGB, b: RGB, t: number): RGB => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w
      const v = y / h
      const n = fbm(u * 8, v * 5)
      const n2 = fbm(u * 22 + 4, v * 14)
      let c: RGB = [n * 255, n * 255, n * 255]
      if (kind === 'sun') {
        c = lerp([255, 214, 120], [255, 244, 210], n)
        c = lerp(c, [230, 120, 40], n2 * 0.35)
      } else if (kind === 'mercury') {
        c = lerp([92, 88, 84], [168, 160, 150], n)
        if (n2 > 0.72) c = lerp(c, [48, 46, 44], 0.7)
      } else if (kind === 'venus') {
        c = lerp([214, 186, 120], [236, 214, 160], n * 0.5 + 0.2)
        c = lerp(c, [186, 150, 78], Math.sin(v * 40) * 0.15 + n2 * 0.2)
      } else if (kind === 'earth') {
        const land = n2 > 0.52
        const pole = v < 0.12 || v > 0.88
        c = land ? lerp([36, 110, 62], [70, 130, 70], n) : lerp([18, 64, 130], [36, 110, 170], n)
        if (pole) c = lerp(c, [236, 240, 245], 0.85)
        if (!land && n > 0.62) c = lerp(c, [230, 236, 240], 0.55)
      } else if (kind === 'mars') {
        c = lerp([140, 62, 36], [196, 96, 58], n)
        if (v < 0.14 || v > 0.86) c = lerp(c, [220, 210, 200], 0.55)
      } else if (kind === 'jupiter') {
        const bands = Math.sin(v * 46 + n * 2)
        c = lerp([196, 154, 102], [120, 78, 52], bands * 0.5 + 0.5)
        if (Math.abs(v - 0.58) < 0.03 && n2 > 0.4) c = lerp(c, [168, 70, 48], 0.8)
      } else if (kind === 'saturn') {
        const bands = Math.sin(v * 36 + n)
        c = lerp([230, 206, 150], [186, 156, 96], bands * 0.5 + 0.5)
      } else if (kind === 'uranus') {
        c = lerp([150, 214, 214], [186, 236, 230], n * 0.4)
      } else if (kind === 'neptune') {
        c = lerp([36, 70, 170], [70, 110, 210], n * 0.5)
        c = lerp(c, [220, 230, 240], Math.max(0, n2 - 0.78) * 2)
      } else if (kind === 'luna' || kind === 'charon') {
        c = lerp([120, 120, 124], [186, 186, 190], n)
        if (n2 > 0.7) c = lerp(c, [70, 70, 74], 0.65)
      } else if (kind === 'io') {
        c = lerp([214, 176, 48], [232, 96, 32], n)
        if (n2 > 0.66) c = lerp(c, [40, 36, 32], 0.75)
      } else if (kind === 'europa') {
        c = lerp([220, 216, 200], [236, 232, 220], n * 0.3)
        const crack = Math.abs(Math.sin(u * 30 + v * 8)) < 0.04 || Math.abs(Math.sin(v * 24 - u * 6)) < 0.035
        if (crack) c = [176, 120, 90]
      } else if (kind === 'ganymede') {
        c = lerp([150, 130, 110], [90, 78, 70], n)
        if (v > 0.35 && v < 0.55) c = lerp(c, [180, 170, 160], 0.45)
      } else if (kind === 'callisto') {
        c = lerp([58, 52, 46], [110, 96, 84], n)
      } else if (kind === 'titan') {
        c = lerp([196, 120, 48], [214, 150, 70], n * 0.4)
      } else if (kind === 'enceladus') {
        c = lerp([230, 236, 240], [248, 252, 255], n * 0.3)
        if (v > 0.72 && n2 > 0.55) c = lerp(c, [140, 190, 200], 0.55)
      } else if (kind === 'triton') {
        c = lerp([210, 186, 176], [150, 170, 160], n)
      } else if (kind === 'iapetus') {
        c = u < 0.5 ? lerp([210, 200, 186], [160, 150, 140], n) : lerp([40, 36, 32], [70, 60, 52], n)
      } else if (kind === 'ceres') {
        c = lerp([120, 110, 100], [170, 160, 148], n)
      } else if (kind === 'pluto') {
        c = lerp([196, 164, 140], [150, 110, 90], n)
        if (n2 > 0.75) c = lerp(c, [230, 220, 210], 0.6)
      } else if (kind === 'vesta') {
        c = lerp([150, 140, 130], [90, 86, 80], n)
      } else if (kind === 'comet') {
        c = lerp([40, 38, 36], [90, 86, 80], n2)
      } else if (kind === 'sulfur') {
        c = lerp([160, 90, 40], [90, 50, 36], n)
      } else if (kind === 'ice') {
        c = lerp([186, 196, 204], [230, 236, 240], n)
      } else if (kind === 'dark') {
        c = lerp([42, 40, 38], [78, 74, 70], n)
      } else {
        c = lerp([110, 96, 84], [70, 62, 56], n)
      }
      put(x, y, [Math.max(0, Math.min(255, c[0])), Math.max(0, Math.min(255, c[1])), Math.max(0, Math.min(255, c[2]))])
    }
  }
  g.putImageData(img, 0, 0)
  if (kind === 'sun') {
    g.fillStyle = mix([255, 220, 140], [255, 250, 230], 0.4)
  }
}

const cache = new Map<string, THREE.CanvasTexture>()

export function textureFor(kind: string): THREE.CanvasTexture {
  const hit = cache.get(kind)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = kind === 'sun' || kind === 'jupiter' || kind === 'earth' ? 512 : 256
  canvas.height = canvas.width / 2
  const g = canvas.getContext('2d')
  if (!g) throw new Error('canvas')
  paint(kind, g, canvas.width, canvas.height)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.wrapS = THREE.RepeatWrapping
  cache.set(kind, tex)
  return tex
}

export function markerTexture(color: string): THREE.CanvasTexture {
  const key = `mark:${color}`
  const hit = cache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('canvas')
  g.clearRect(0, 0, 64, 64)
  g.beginPath()
  g.arc(32, 32, 7, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = 'rgba(255,248,236,0.9)'
  g.stroke()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  cache.set(key, tex)
  return tex
}
