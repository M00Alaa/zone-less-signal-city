# zone-less · Signal City (concept 4)

Portfolio concept for **Mohamed Alaa**, Angular Frontend Developer. A cinematic, procedural 3D Cairo at night:
every building is one of his 9 projects, and scrolling drives the camera down the road from one to the next.
The original site lives at <https://github.com/M00Alaa/zone-less>; this repo is a standalone concept.

- **Live:** <https://zone-less-signal-city.vercel.app> (English) · <https://zone-less-signal-city.vercel.app/ar> (Arabic)

## What it does (v2)

- **Cinematic renderer:** physically based materials, a key light that is the moon (rim light behind the city) at
  night and the sun by day, PCF shadows, baked contact AO on the ground, exponential fog that melts into a shader
  sky dome (gradient, city-light haze, sun/moon disc, twinkling stars) and a Nile shader with light-streak
  reflections. Post-processing (pmndrs `postprocessing`): mipmap bloom, ACES filmic tone mapping, tilt-shift
  depth of field, vignette and film grain.
- **Detail:** ~1000 instanced towers with procedural windows (warm / cool / TV-blue, lit floor by floor), street
  lamps, shopfront and lamp light pools painted into an emissive ground map, palms, feluccas with lanterns,
  mosques with minarets, the Cairo Tower with a lattice glow, pyramids with a light show, bridges, and traffic
  with headlight / tail-light trails. Each of the 9 projects is a hero building with its real site screenshot on
  a big screen, neon rims, a sky beam and a neon name sign.
- **Intro:** a loader ("Lighting up the city"), then the camera spirals down while the city rises from the
  ground in a wave from the Signal Tower, windows switch on and the neon name flickers to life.
- **Scroll journey:** Lenis smooth scroll + GSAP ScrollTrigger drive a Catmull-Rom camera path with crane moves
  between stops. Each stop frames its building on the side opposite its HTML card (`setViewOffset`).
- **Explore mode:** drag to orbit, scroll / pinch to zoom, shift-drag or arrows to pan, click a building to fly
  to it, Esc to return to the tour. Hover highlights buildings on desktop.
- **Sound (off by default):** a WebAudio city ambience (low hum, passing traffic, a Hijaz-coloured pad with
  reverb) and a soft ping on each stop.
- **Day / night = light / dark:** switching the theme plays a sunset or sunrise (sky, fog, light, windows).
- **Arabic (`/ar`):** the route and composition are mirrored and the signs switch to Arabic (IBM Plex Sans Arabic).

## How it stays fast

- All text is prerendered HTML (20 static routes, EN + AR, hreflang). The canvas is decorative (`aria-hidden`).
- The 3D is procedural (no model files). Three.js, postprocessing, Lenis and GSAP are one lazy chunk loaded
  through `@defer` after first paint (desktop: idle; phones: first scroll / touch, with a poster until then).
  Reduced motion, Save-Data, or no WebGL keep the poster.
- Three quality tiers (`high` / `low` / `lite`, override with `?tier=`): MSAA, shadows, tilt-shift, car count,
  DPR cap and frame-rate cap scale down; the lite tier skips post-processing. The scene is built in slices with
  async shader compilation, and the render loop pauses when the tab is hidden or the canvas is off-screen.

## Develop

```bash
npm ci
npm start            # dev server
npm run build        # prerendered static site in dist/zone-less/browser
node scripts/make-posters.mjs http://localhost:4377 <path-to-playwright>   # regenerate public/images/city posters
```

Content (projects, experience, skills, copy in both languages) lives in `src/app/data/`. The 3D scene lives in
`src/app/city/` (`engine.ts` builds and renders the scene, `fx.ts` holds shaders and materials, `builders.ts` the\ngeometry, `audio.ts` the ambience, `layout.ts` the lots and road, `city-canvas.ts` maps scroll
and pointer input, and `city-stage.ts` decides when to load).
