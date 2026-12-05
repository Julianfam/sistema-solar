# Sistema Solar — Micro Mundos

**Live demo:** https://sistema-solar-two-livid.vercel.app  
**Tiny Worlds hub:** https://simulaciones-hub.vercel.app

Part of Tiny Worlds by Magical Realism.

Educational browser model of the Solar System. Sizes and distances are kilometres. When a view is not one scale, the screen says so.

Spanish is the default. The **EN** button switches the interface.

## Free and Pro (2026-12-01)

Free: Sun, 8 planets, Moon, Pluto, Ceres, Europa, Titan, Halley, both scales, time controls, layers, event replays, share. Pro (one-time, `src/pro.ts`): the deep catalog (full facts + fly-to) and Classroom mode. Test with `?pro=preview` / `?pro=off` or the key `SOLAR-PREVIEW-PRO` (refused on the production host). Launch copy: `LAUNCH_KIT.md`.

```bash
npm test   # types + self-check + Pro unit tests + browser e2e at 390×844 (needs the preview server)
```

## Run

```bash
npm i
npm run dev
```

The dev server listens on port **4731** (`http://127.0.0.1:4731`).

```bash
npm run check   # types + orbital self-check
npm run build   # static site in dist/
```

No accounts, no paid APIs, no network at runtime. Orbital elements for small bodies are a snapshot of the JPL SBDB API checked into `src/data/orbits.ts`.

## Two views

**Escala real / True scale.** One rule: 1 scene unit = 1 AU = 149,597,870.7 km, for radii and for distances. Space looks empty. A dot on screen is a pixel locator, not the body’s size. The sphere appears when it covers a fraction of a pixel, or when you approach it.

**Vista de estudio / Study view.** Heliocentric distance only is drawn as r → r^0.42. Body radii and moon offsets stay in true kilometres, so there is no single scale. A banner stays on screen. The HUD scale bar is hidden in this mode. Camera kilometres are shown only in true scale.

Local framing (a planet and its moons) uses the same kilometres in both modes.

## Time

The clock starts paused on the current UTC Julian date. Play shows `1 s = N real days`. The eight planets use the Standish & Williams (JPL) ecliptic elements for 1800–2050, evaluated on that date. Outside that window the HUD warns that the planet positions are an extrapolation.

Small bodies, dwarf planets, comets, and ʻOumuamua use two-body Keplerian elements from their published epoch. They are not an N-body integration. Comet nuclei ignore non-gravitational A1/A2 terms. Moon mean anomalies are a simple clock from J2000, not tonight’s sky, and their nodes do not precess. Axial tilt is obliquity only, not the IAU pole of the day.

Earth and Pluto are drawn about their barycenters with the Moon and Charon. Other moons orbit the planet centre.

ʻOumuamua is a hyperbola (negative semi-major axis), not a closed orbit and not a member of the asteroid belt.

## What v0.1 draws

**Star.** Sun (IAU nominal radius 695,700 km).

**Planets.** Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. Saturn’s A and B rings are drawn, with the Cassini division; the vertical thickness is exaggerated and the panel says so. Jupiter, Uranus, and Neptune rings are not drawn.

**Dwarf planets (IAU).** Ceres, Pluto, Haumea, Makemake, Eris. Haumea and Makemake radii are marked approximate.

**Dwarf candidates, labeled as candidates.** Gonggong, Quaoar, Orcus. Sedna is an orbit (semi-major axis about 544 AU) without a sphere: a single radius would be a guess.

**Moons.** The famous ones, not every moon.

| Planet | Drawn |
| --- | --- |
| Earth | Moon (mutual barycenter) |
| Mars | Phobos, Deimos |
| Jupiter | Io, Europa, Ganymede, Callisto, Amalthea (Jupiter has 95 known moons; five are drawn) |
| Saturn | Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Hyperion, Iapetus, Phoebe |
| Uranus | Miranda, Ariel, Umbriel, Titania, Oberon |
| Neptune | Triton, Proteus, Nereid (Nereid’s radius is approximate) |
| Pluto | Charon (mutual barycenter) |

Nix, Hydra, Dysnomia, Hiʻiaka, and Vanth are omitted: a sphere would invent a radius. Distant tiny moons stay hidden until you select the planet, hover the moon, or fly into the system.

**Named asteroids.** Pallas, Juno, Vesta, Hygiea, Ida, Eros, Itokawa, Bennu. Ida has no sphere (only two axes are cited). Itokawa and Bennu are metre-scale locators until you approach.

**Centaurs.** Chiron (also 95P). Chariklo, with two narrow rings marked approximate.

**Kuiper / scattered, named.** Arrokoth (2014 MU69) as a locator: it is bilobate, about 36 km long, not a sphere.

**Comets.** 1P/Halley, 2P/Encke, 67P/Churyumov–Gerasimenko, C/1995 O1 (Hale–Bopp). Ellipses are the published orbits. Hale–Bopp has no nucleus radius here. No tails.

**Interstellar.** 1I/ʻOumuamua, open hyperbola, labeled as a visitor.

**Zones (schematic, not catalogs).** Main-belt sample (~2.1–3.3 AU), Jupiter Trojan clouds that follow Jupiter, classical Kuiper sample (~38–48 AU), scattered-disk sample (~50–100 AU), Oort shells at 2,000 and 20,000 AU. Those shells are round illustrative radii, not a measured edge; the outer cloud is estimated near 50,000–100,000 AU and no wall is drawn. Oort shells appear only when the camera is outside them. Kirkwood gaps are not modeled.

## Catalog

Search by name (Spanish or English) or designation. Filters: Todos, Planetas, Enanos (includes candidates), Lunas, Asteroides (includes named Kuiper objects), Centauros, Cometas, Visitantes, Zonas.

In true scale, labels stay off until you select, hover, or zoom until the sphere is actually large. Study view labels the Sun and the planets when the camera is in the inner system.

## The pea

“If Earth were a pea…” uses Earth’s mean diameter 12,742 km, the Sun’s nominal diameter 1,391,400 km, and Neptune’s J2000 semi-major axis 30.070 AU. An 8 mm pea gives a Sun of about 0.87 m and Neptune at about 2.8 km. The line “pea, Sun ~1.4 m, Neptune ~1.5 km” does not match that arithmetic; the panel says so and the slider recomputes it.

The size strip is a separate diagram (1 px = N km). It is not the orbital map.

## Light and pictures

Illumination is normalized so color stays readable. Real sunlight falls as 1/r²; the HUD says the model does not. Textures are procedural canvases, evocative, not NASA maps. The star field is decorative and moves with the camera. It is not a catalog.

## Sources

Planet masses, radii, gravity, rotation, and obliquity follow the NASA planetary fact sheet (Williams, NSSDCA) and the Earth/Mars sheet for the finer Earth and Mars figures. Planet orbits: Standish & Williams, JPL, table valid 1800–2050. Minor-body orbits: JPL Small-Body Database API, full precision, stored in this repo. Moon orbits and radii: NASA satellite fact sheets. Charon: New Horizons–era mass and radius used in the mutual barycenter. Solar radius: IAU 2015 nominal. Solar GM is used only for g = GM/R² on the Sun.

Numbers marked ≈ in the catalog are rough. Missing mass or radius is left blank instead of filled in.

## Out of scope

Spacecraft, live Horizons queries, N-body, comet tails, ring systems other than Saturn and the approximate Chariklo pair, VR, accounts.
