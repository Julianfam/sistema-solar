// vite-node tests/pro.unit.ts — Free/Pro gating and license logic (no network).
import { BODIES } from '../src/bodies'
import { CHECKOUT_URL, FREE_IDS, GUMROAD_PRODUCT_ID, PREVIEW_KEY, previewAllowed, verifyKey } from '../src/pro'
let fail = 0
const ok = (c: unknown, m: string) => { if (c) console.log('ok  ', m); else { fail++; console.log('FAIL', m) } }
const ids = new Set(BODIES.map((b) => b.id))
for (const id of FREE_IDS) ok(ids.has(id), `free id exists: ${id}`)
for (const id of ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'moon']) ok(FREE_IDS.has(id), `core free: ${id}`)
const locked = BODIES.filter((b) => !FREE_IDS.has(b.id))
ok(locked.length >= 40, `deep catalog is Pro: ${locked.length} bodies`)
ok(locked.every((b) => b.cat !== 'zone' && b.cat !== 'planet' && b.cat !== 'star'), 'no planet/star/zone is locked')
const r1 = await verifyKey(PREVIEW_KEY); ok(r1.ok && r1.rec.source === 'preview', 'preview key unlocks')
const r1b = await verifyKey(' solar-preview-pro '); ok(r1b.ok, 'preview key is trimmed, case-insensitive')
const r2 = await verifyKey(''); ok(!r2.ok && r2.reason === 'empty', 'empty key rejected')
ok(CHECKOUT_URL === 'https://magicalrealism.gumroad.com/l/pkxjcx', 'checkout URL is the Gumroad draft')
ok(GUMROAD_PRODUCT_ID === 'kywGEDlrU92EKDKHxH0Vhw==', 'Gumroad product id is wired')
const r3 = await verifyKey('ABC-123', undefined, ''); ok(!r3.ok && r3.reason === 'not-configured', 'real key without product id → not-configured')
const mk = (body: unknown, capture?: (u: string, i: RequestInit) => void) => (async (u: string, i: RequestInit) => { capture?.(u, i); return { json: async () => body } }) as unknown as typeof fetch
let sent = ''
const r4 = await verifyKey('GOOD-KEY', mk({ success: true, purchase: { refunded: false } }, (u, i) => { sent = `${u} ${String(i.body)}` }))
ok(r4.ok && r4.rec.source === 'gumroad', 'gumroad success unlocks')
ok(sent.startsWith('https://api.gumroad.com/v2/licenses/verify') && sent.includes('product_id=kywGEDlrU92EKDKHxH0Vhw%3D%3D') && sent.includes('license_key=GOOD-KEY') && sent.includes('increment_uses_count=false'), 'gumroad request uses the wired product id')
const r5 = await verifyKey('BAD', mk({ success: false, message: 'That license does not exist for the provided product.' }), 'prod_123'); ok(!r5.ok && r5.reason === 'invalid', 'gumroad invalid key')
const r6 = await verifyKey('REF', mk({ success: true, purchase: { refunded: true } }), 'prod_123'); ok(!r6.ok && r6.reason === 'refunded', 'refunded purchase rejected')
const r7 = await verifyKey('NET', (async () => { throw new Error('offline') }) as unknown as typeof fetch, 'prod_123'); ok(!r7.ok && r7.reason === 'network', 'network error reported')
ok(!previewAllowed('sistema-solar-two-livid.vercel.app') && previewAllowed('sistema-solar-abc-julianfams-projects.vercel.app'), 'preview key refused on the production host')
console.log(fail ? `${fail} FAILED` : 'pro.unit: all passed')
if (fail) process.exit(1)
