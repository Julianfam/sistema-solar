# Solar System — Tiny Worlds · Launch kit (Freemium)

Status: **preview only**. Nothing here is posted, published or charged. Production stays as it is until Andra says «publícalo».

## 1. Product split

| Free forever (the viral hook) | Solar System Pro (one-time) |
| --- | --- |
| Sun, 8 planets, Moon, Pluto, Ceres, Europa, Titan, Halley | Full facts + fly-to for the other ~45 objects: dwarf planets and candidates, moons, asteroids, centaurs, comets, ʻOumuamua |
| True scale + study view, all orbit layers, belt, Kuiper, Oort | Classroom mode (clean projection view, one small exit button) |
| Time controls, 1 s = 1 s, Today, ±h/d/y | Pro tag in the catalog and menu disappears |
| Event replays: Starship Flight 15, BepiColombo at Mercury | |
| The pea, Sizes, Sources, Share this view | |

Locked objects are still drawn in the sky (it is the real Solar System); their card shows name, type and one line, plus **See Pro**.

### Gumroad draft (wired in `src/pro.ts`)
- **Checkout URL:** https://magicalrealism.gumroad.com/l/pkxjcx (Buy in the Pro modal opens this link).
- **Draft editor:** https://gumroad.com/products/pkxjcx/edit
- **Product ID** (license verify): `kywGEDlrU92EKDKHxH0Vhw==`
- **Price shown:** US$5.99 (one-time).
- The product is still a **Gumroad draft**. Shoppers cannot complete a purchase until Andra publishes it on Gumroad. The preview key and `?pro=preview` stay available on preview hosts and are refused on the production host (`PROD_HOSTS`).

Gumroad fee (gumroad.com/pricing, checked 1 Dec 2026): 10% + US$0.50 per direct sale; 30% if the buyer comes through Gumroad Discover. No monthly fee. At US$5.99 a direct sale nets about US$4.89 before taxes/payout fees.

Honest limit: the unlock lives in the browser (localStorage). A determined user can fake it. For a US$6 educational tool that is normal; it is not DRM.

### Test Pro in the preview
- `…/?pro=preview` unlocks, `…/?pro=off` locks again.
- Or ☰ Menu → Solar System Pro → key `SOLAR-PREVIEW-PRO` → Unlock.

## 2. Store listing (Gumroad)

**Title:** Solar System Pro — Tiny Worlds

**Short pitch (≤160 chars):** Unlock every moon, dwarf planet, asteroid and comet in a true-scale 3D Solar System, plus a clean Classroom mode for projectors.

**Description:**
Tiny Worlds Solar System is a free 3D model of our Solar System that runs in your browser. Orbits come from NASA/JPL data. In true scale, sizes and distances use one ruler in kilometres, so you can see how empty space really is. A labeled study view compresses distances when you want to see everything at once.

Pro is a one-time unlock that adds:
- Full fact cards and fly-to for about 45 more objects: Enceladus, Triton, Charon, Eris, Haumea, Sedna, Vesta, Bennu, 67P, Hale–Bopp, ʻOumuamua and more.
- Classroom mode: hides every menu and panel for a clean projection on a TV or classroom screen.
- Your support keeps Tiny Worlds free, ad-free and account-free.

No account and no subscription. After paying you get a license key by email; paste it in ☰ Menu → Solar System Pro. The unlock is saved in that browser; enter the key again on another device.

**Price:** US$5.99 (one-time). **Category:** Education / Software.
**Cover:** `public/og.jpg` (1200×630). **Thumbnail:** crop of the Saturn view (`review/desktop_pro.png`).

## 3. Organic posts (drafts — Andra posts them himself)

**X (English):**
> I built a 3D Solar System that runs in your browser. True scale means one ruler for sizes and distances, in kilometres, and space looks as empty as it really is. Play time at 1 s = 1 s or a year per second. Free: [link]

**Reddit — r/InternetIsBeautiful** (title):
> A true-scale 3D Solar System in your browser: real JPL orbits, a 1 s = 1 s clock, and a study view that says when distances are compressed

Body: one paragraph on what it is, link, "free, no account; a one-time Pro adds the deep catalog". Read each subreddit's self-promotion rules first (r/space included) and follow them.

**Show HN:**
> Show HN: A true-scale Solar System in the browser (Three.js, JPL elements, no backend)

Body: stack (Vite + Three.js, static, Keplerian elements from JPL SBDB checked into the repo, Standish & Williams for planets), what is honest about the scale, what is out of scope (no N-body), link. Mention the Pro unlock in one line, no hype.

## 4. 30-second screen recording (vertical 9:16 for phone, then 16:9 desktop)

| s | Shot | On screen |
| --- | --- | --- |
| 0–3 | Home in true scale, Sun label, slow drag | "This is the Solar System at true scale" |
| 3–7 | Tap Study view: planets + belt appear | "Distances compressed — and it says so" |
| 7–11 | Speed slider to ~1 year/s, planets sweep | "A year per second" |
| 11–14 | Tap 1 s = 1 s | "…or real time" |
| 14–19 | Catalog → Saturn → Approach (rings) | "Real kilometres, up close" |
| 19–24 | ☰ → Replay: Starship Flight 15, liftoff | "Event replays, free" |
| 24–28 | ☰ → Classroom mode on a Pro view | "Pro: every moon and comet + Classroom mode" |
| 28–30 | End card = og.jpg + URL | "Free in your browser" |

Record on the phone (390-wide), 60 fps if possible, no music needed; add captions in the edit.

## 5. Launch checklist
- [ ] Andra reviews the preview on his phone (menu, Pro modal, Flight 15, Buy → Gumroad).
- [x] Gumroad draft wired: checkout https://magicalrealism.gumroad.com/l/pkxjcx, editor https://gumroad.com/products/pkxjcx/edit, product id `kywGEDlrU92EKDKHxH0Vhw==`, price US$5.99.
- [ ] Publish the Gumroad draft when ready, then one real test purchase and refund.
- [ ] «publícalo» → production deploy.
- [ ] Posts above, one per day, not all at once.
