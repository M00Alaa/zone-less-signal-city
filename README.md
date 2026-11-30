# zone-less · Signal City (concept 4)

Portfolio concept for **Mohamed Alaa**, Angular Frontend Developer. A small low-poly isometric Cairo at night:
every building is one of his 9 projects, and scrolling drives the camera down the road from one to the next.
The original site lives at <https://github.com/M00Alaa/zone-less>; this repo is a standalone concept.

- **Live:** <https://zone-less-signal-city.vercel.app> (English) · <https://zone-less-signal-city.vercel.app/ar> (Arabic)

## What it does

- **Hero:** the camera drops from the sky while the city grows out of the ground. His name is a neon sign in
  both scripts (HTML `h1` + a rooftop sign in the 3D scene).
- **The road:** one stop per project (`.c-stop`). A scroll-mapped camera path (GSAP ScrollTrigger + a
  Catmull-Rom curve) dwells at each building and frames it on the side opposite the text card. Hovering a
  building raises it, clicking drives to its stop, and a HUD city map jumps between stops.
- **Day / night = light / dark theme:** toggling the theme sets or raises the sun in real time (light colour,
  elevation and shadows), windows and street lamps switch on at night, and the pyramids get a sound-and-light show.
- **Arabic (`/ar`):** the path runs the other way (right to left), and the signs switch to Arabic
  (IBM Plex Sans Arabic).
- Landmarks are built in code: the Nile with Zamalek island and the Cairo Tower, a mosque with minarets, the
  pyramids, palms, rooftop water tanks, and cars with headlights.

## How it stays fast

- All text is prerendered HTML (20 static routes, EN + AR, hreflang). The canvas is decorative (`aria-hidden`).
- The 3D is **procedural** (no model files). Hundreds of buildings are one `InstancedMesh`, and one patched
  Lambert material draws the lit windows from world position.
- Three.js + GSAP are one lazy chunk loaded through `@defer (when …)`. Desktop loads it when the browser is
  idle after load or on first interaction. Phones load it on first scroll or touch and show a poster of the same
  scene until then. Visitors with reduced motion, Save-Data or no WebGL keep the poster.
- DPR is capped (1.5 desktop, 1.25 low tier), the low tier has no shadows, fewer buildings and a 30 fps cap,
  and the render loop pauses when the tab is hidden.

## Develop

```bash
npm ci
npm start            # dev server
npm run build        # prerendered static site in dist/zone-less/browser
node scripts/make-posters.mjs http://localhost:4377 <path-to-playwright>   # regenerate public/images/city posters
```

Content (projects, experience, skills, copy in both languages) lives in `src/app/data/`. The 3D scene lives in
`src/app/city/` (`engine.ts` builds the scene, `layout.ts` holds the lots and road, `city-canvas.ts` maps scroll
and pointer input, and `city-stage.ts` decides when to load).
