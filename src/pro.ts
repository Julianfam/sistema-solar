/**
 * Solar System Pro — one-time unlock (Freemium).
 *
 * FREE forever: Sun, the 8 planets, the Moon, a few iconic bodies, both scales, all time controls
 * (1 s = 1 s included), orbit layers, the pea, sizes, and the event replays (Flight 15, BepiColombo).
 * PRO: the deep catalog (every other dwarf planet, moon, asteroid, centaur, comet and the
 * interstellar visitor) with full facts and fly-to, plus Classroom mode (clean projection view).
 *
 * Checkout is external (Gumroad or Paddle). This file never takes card data.
 */

/** Suggested one-time price shown in the modal. Change here. */
export const PRO_PRICE = 'US$5.99'
/**
 * Gumroad checkout (draft product Solar System Pro). Buy opens this URL; no card form is in the app.
 * Draft edit page: https://gumroad.com/products/pkxjcx/edit
 */
export const CHECKOUT_URL = 'https://magicalrealism.gumroad.com/l/pkxjcx'
/**
 * Gumroad product_id (Product page → Content → License key). Real license keys are checked with
 * POST https://api.gumroad.com/v2/licenses/verify (product_id, license_key, increment_uses_count=false).
 */
export const GUMROAD_PRODUCT_ID = 'kywGEDlrU92EKDKHxH0Vhw=='
/** Test key for previews and demos. Remove (set to '') before charging real money if you want. */
export const PREVIEW_KEY = 'SOLAR-PREVIEW-PRO'
export const STORAGE_KEY = 'tw-solar-pro'
/** Hostnames where the preview key and ?pro=preview are refused (the real store). */
export const PROD_HOSTS = ['sistema-solar-two-livid.vercel.app']

export function previewAllowed(host = typeof location !== 'undefined' ? location.hostname : ''): boolean {
  return !!PREVIEW_KEY && !PROD_HOSTS.includes(host)
}

/** Bodies that stay free: the hook. Zones are structure, not catalog depth, so they stay free too. */
export const FREE_IDS = new Set([
  'sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
  'moon', 'pluto', 'ceres', 'europa', 'titan', 'halley',
  'zone-belt', 'zone-trojans', 'zone-kuiper', 'zone-scattered', 'zone-oort',
])

export interface ProRecord { source: 'preview' | 'gumroad'; key: string; at: string }

let cached: ProRecord | null | undefined

export function proRecord(): ProRecord | null {
  if (cached !== undefined) return cached
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const rec = raw ? JSON.parse(raw) as ProRecord : null
    cached = rec && (rec.source === 'preview' || rec.source === 'gumroad') && typeof rec.key === 'string' ? rec : null
  } catch {
    cached = null
  }
  return cached
}

export function isPro(): boolean {
  return !!proRecord()
}

export function isLocked(id: string): boolean {
  return !FREE_IDS.has(id) && !isPro()
}

export function saveUnlock(rec: ProRecord) {
  cached = rec
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rec)) } catch { /* private mode: lasts this visit */ }
}

export function clearUnlock() {
  cached = null
  try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
}

/** ?pro=preview unlocks the preview; ?pro=off clears it (for testing the free side). */
export function applyUrlFlag(search = location.search) {
  const p = new URLSearchParams(search).get('pro')
  if (p === 'preview' && previewAllowed()) saveUnlock({ source: 'preview', key: PREVIEW_KEY, at: new Date().toISOString() })
  if (p === 'off') clearUnlock()
}

export type VerifyResult = { ok: true; rec: ProRecord } | { ok: false; reason: 'empty' | 'invalid' | 'refunded' | 'network' | 'not-configured' }

/** Checks a key. The preview key works offline; real keys go to Gumroad when GUMROAD_PRODUCT_ID is set. */
export async function verifyKey(input: string, fetcher: typeof fetch = fetch, productId: string = GUMROAD_PRODUCT_ID): Promise<VerifyResult> {
  const key = input.trim()
  if (!key) return { ok: false, reason: 'empty' }
  if (previewAllowed() && key.toUpperCase() === PREVIEW_KEY) {
    return { ok: true, rec: { source: 'preview', key: PREVIEW_KEY, at: new Date().toISOString() } }
  }
  if (!productId) return { ok: false, reason: 'not-configured' }
  try {
    const body = new URLSearchParams({ product_id: productId, license_key: key, increment_uses_count: 'false' })
    const res = await fetcher('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body })
    const data = await res.json() as { success?: boolean; purchase?: { refunded?: boolean; chargebacked?: boolean; disputed?: boolean } }
    if (!data.success) return { ok: false, reason: 'invalid' }
    const p = data.purchase || {}
    if (p.refunded || p.chargebacked || p.disputed) return { ok: false, reason: 'refunded' }
    return { ok: true, rec: { source: 'gumroad', key, at: new Date().toISOString() } }
  } catch {
    return { ok: false, reason: 'network' }
  }
}
