/**
 * Signal City: a procedural, low-poly isometric Cairo built entirely in code (no model files).
 * One shared Lambert material patch draws lit windows from world position, so hundreds of
 * instanced buildings cost a single draw call. Everything here runs only in the browser,
 * lazily, after first paint.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Box3,
  Ray,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { BUILDINGS, BuildingKind, DESERT_X, LOTS, NILE, ROAD, SLAB } from './layout';

export type Tier = 'high' | 'low';
export type Side = 'left' | 'right' | 'bottom' | 'top' | 'none';

export interface CityProject {
  slug: string;
  name: string;
}

export interface CityOptions {
  canvas: HTMLCanvasElement;
  lang: 'en' | 'ar';
  theme: 'dark' | 'light';
  tier: Tier;
  projects: readonly CityProject[];
  heroSign: readonly [string, string];
  /** Play the drop-from-the-sky intro (skipped when a poster was already on screen). */
  intro?: boolean;
  onHover?: (index: number) => void;
}

/* ------------------------------------------------------------------ helpers */

function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (x: number) => {
  const t = MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const damp = (a: number, b: number, lambda: number, dt: number) => MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt));

/** Shared uniforms for every patched material. */
const U = {
  uNight: { value: 1 },
  uRise: { value: 0 },
  uTime: { value: 0 },
};

/**
 * Lambert material with optional procedural windows (CITY_WINDOWS) and the intro
 * "city grows out of the ground" effect for instanced buildings (CITY_RISE).
 */
function cityMat(color: number, opts: { windows?: boolean; rise?: boolean; emissive?: number } = {}): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color, emissive: opts.emissive ?? 0x000000 });
  const defines: Record<string, string> = {};
  if (opts.windows) defines['CITY_WINDOWS'] = '';
  if (opts.rise) defines['CITY_RISE'] = '';
  m.defines = defines;
  m.onBeforeCompile = (s) => {
    s.uniforms['uNight'] = U.uNight;
    s.uniforms['uRise'] = U.uRise;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uRise;
varying vec3 vWPos;
varying vec3 vWNrm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef CITY_RISE
{
  vec2 org = modelMatrix[3].xz;
  #ifdef USE_INSTANCING
  org += instanceMatrix[3].xz;
  #endif
  float k = clamp(uRise * 1.6 - length(org) / 75.0, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  transformed.y *= max(k, 0.002);
}
#endif`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{
  vec4 wp = vec4(transformed, 1.0);
  vec3 n = objectNormal;
  #ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  n = mat3(instanceMatrix) * n;
  #endif
  wp = modelMatrix * wp;
  vWPos = wp.xyz;
  vWNrm = normalize(mat3(modelMatrix) * n);
}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uNight;
varying vec3 vWPos;
varying vec3 vWNrm;
float cityHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef CITY_WINDOWS
{
  float wall = 1.0 - step(0.5, abs(vWNrm.y));
  bool xFace = abs(vWNrm.x) > 0.5;
  vec2 uvw = xFace ? vWPos.zy : vWPos.xy;
  float depth = floor((xFace ? vWPos.x : vWPos.z) * 1.7);
  vec2 cell = uvw * vec2(1.35, 1.15);
  vec2 f = fract(cell);
  vec2 id = floor(cell) + vec2(depth * 7.0, depth * 3.0);
  float win = step(0.24, f.x) * step(f.x, 0.76) * step(0.3, f.y) * step(f.y, 0.78) * step(0.75, vWPos.y);
  float r = cityHash(id);
  float lit = step(0.46, r);
  vec3 wc = mix(vec3(1.0, 0.76, 0.42), vec3(0.55, 0.9, 1.0), step(0.82, fract(r * 7.13)));
  totalEmissiveRadiance += wc * win * wall * lit * uNight * 1.15;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5 + vec3(0.06, 0.1, 0.14), win * wall * (1.0 - uNight) * 0.75);
}
#endif`,
      );
  };
  m.customProgramCacheKey = () => `city-${opts.windows ? 1 : 0}${opts.rise ? 1 : 0}`;
  return m;
}

function glowTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/* ------------------------------------------------------------------ engine */

interface Lot {
  index: number; // project index
  slug: string;
  group: Group;
  pos: Vector3;
  height: number;
  focus: Vector3;
  t: number;
  lift: number;
  box: Box3;
  sign: Sprite;
  signCanvas: HTMLCanvasElement;
  signTex: CanvasTexture;
  accent: number;
  accentDay: number;
  accentMats: (MeshBasicMaterial | LineBasicMaterial)[];
}

interface Themed {
  mat: { color: Color };
  day: Color;
  night: Color;
}

export class CityEngine {
  private readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 600);
  private readonly hemi = new HemisphereLight(0xffffff, 0x444444, 1);
  private readonly sun = new DirectionalLight(0xffffff, 1);
  private readonly moon = new DirectionalLight(0x9db4ff, 0.6);
  private readonly fog = new Fog(0x161a3e, 100, 300);
  private readonly curve: CatmullRomCurve3;
  private readonly roadLen: number;
  private readonly themed: Themed[] = [];
  private readonly lots: Lot[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly glowTex: Texture;
  private readonly glowMats: { mat: PointsMaterial | MeshBasicMaterial | SpriteMaterial; size?: number; night: number; day: number }[] = [];
  private cars!: { mesh: InstancedMesh; cabin: InstancedMesh; lights: Points; data: { t: number; speed: number; lane: number }[] };
  private beam!: Mesh;
  private ring!: Mesh;
  private heroSign!: Sprite;
  private pyramidMat!: MeshLambertMaterial;
  private water!: MeshLambertMaterial;
  private sparkles!: Points;

  private dayP: number; // 0 night, 1 day
  private dayTarget: number;
  private theme: 'dark' | 'light';
  private lang: 'en' | 'ar';
  private readonly tier: Tier;
  private readonly opts: CityOptions;

  // camera state
  private u = -1;
  private uTarget = -1;
  private sides: Side[] = [];
  private heroSide: Side = 'none';
  private intro = 0; // 0..1 drop-from-the-sky intro
  private introStart = -1;
  private pointer = new Vector2(0, 0);
  private pointerS = new Vector2(0, 0);
  private hover = -1;
  private active = -1;
  private width = 1;
  private height = 1;
  private viewH = 26;
  private running = false;
  private raf = 0;
  private last = 0;
  private frameBudget: number;
  private first = true;
  private camTarget = new Vector3();
  private camZoom = 1;
  private camSX = 0;
  private camSY = 0;
  private readonly ray = new Ray();
  private readonly tmpV = new Vector3();
  private readonly tmpV2 = new Vector3();
  private readonly dummy = new Object3D();

  constructor(opts: CityOptions) {
    this.opts = opts;
    this.tier = opts.tier;
    this.lang = opts.lang;
    this.theme = opts.theme;
    this.dayP = this.dayTarget = opts.theme === 'light' ? 1 : 0;
    this.frameBudget = opts.tier === 'low' ? 1000 / 32 : 0;

    this.renderer = new WebGLRenderer({
      canvas: opts.canvas,
      antialias: opts.tier === 'high',
      alpha: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.tier === 'high' ? 1.5 : 1.25));
    if (opts.tier === 'high') {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = PCFShadowMap;
    }

    this.glowTex = glowTexture();
    this.disposables.push(this.glowTex);
    this.curve = new CatmullRomCurve3(ROAD.map(([x, z]) => new Vector3(x, 0, z)), false, 'catmullrom', 0.5);
    this.roadLen = this.curve.getLength();

    this.scene.fog = this.fog;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.moon, this.moon.target);
    if (opts.tier === 'high') {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.bias = -0.0008;
      this.sun.shadow.normalBias = 0.02;
      const sc = this.sun.shadow.camera;
      sc.left = -46;
      sc.right = 46;
      sc.top = 46;
      sc.bottom = -46;
      sc.near = 1;
      sc.far = 260;
    }

    U.uRise.value = 0;
    if (opts.intro === false) {
      this.intro = 1;
      U.uRise.value = 1;
    }
  }

  /**
   * Builds the city in small slices, yielding to the main thread between them so scrolling stays
   * responsive while it loads, then pre-compiles shaders in parallel where the GPU driver allows it.
   */
  async init(): Promise<void> {
    const r = rng(20251130);
    const occupied: { x: number; z: number; r: number }[] = [];
    const steps = [
      () => this.buildBase(r),
      () => this.road(),
      () => this.projects(occupied),
      () => this.landmarks(occupied),
      () => this.filler(r, occupied),
      () => this.trees(r, occupied),
      () => this.carsBuild(r),
      () => this.highlight(),
    ];
    for (const step of steps) {
      step();
      await new Promise((res) => setTimeout(res, 0));
    }
    this.applyTheme(this.dayP);
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* falls back to compiling on first render */
    }
  }

  /* ---------------------------------------------------------------- public API */

  /** Scroll position mapped to the camera path: -1 = hero overview, 0..n-1 = stops, n = finale overview. */
  setProgress(u: number): void {
    this.uTarget = u;
  }

  /** Where the text card sits for each stop, so the camera frames the building on the free side. */
  setLayout(sides: Side[], heroSide: Side): void {
    this.sides = sides;
    this.heroSide = heroSide;
  }

  setActive(i: number): void {
    this.active = i;
  }

  setTheme(theme: 'dark' | 'light'): void {
    if (theme === this.theme) return;
    this.theme = theme;
    this.dayTarget = theme === 'light' ? 1 : 0;
    for (const lot of this.lots) this.drawSign(lot);
    this.drawHeroSign();
  }

  setPointer(x: number, y: number): void {
    this.pointer.set(x, y);
  }

  /** Returns the project index under the pointer (desktop hover), or -1. */
  pick(ndcX: number, ndcY: number): number {
    this.tmpV.set(ndcX, ndcY, -1).unproject(this.camera);
    this.camera.getWorldDirection(this.tmpV2);
    this.ray.set(this.tmpV, this.tmpV2);
    let best = -1;
    let bestD = Infinity;
    for (const lot of this.lots) {
      const hit = this.ray.intersectBox(lot.box, this.tmpV2.clone());
      if (hit) {
        const d = hit.distanceTo(this.tmpV);
        if (d < bestD) {
          bestD = d;
          best = lot.index;
        }
      }
    }
    if (best !== this.hover) {
      this.hover = best;
      this.opts.onHover?.(best);
    }
    return best;
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.renderer.setSize(this.width, this.height, false);
    const aspect = this.width / this.height;
    // Keep roughly the same world width on portrait screens.
    this.viewH = Math.max(26, 21 / aspect);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const elapsed = now - this.last;
      if (this.frameBudget && elapsed < this.frameBudget) return;
      this.last = now;
      this.frame(Math.min(elapsed / 1000, 0.05), now / 1000);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Renders one frame synchronously (used to settle the first frame before fading in). */
  renderOnce(): void {
    this.frame(0.016, performance.now() / 1000);
  }

  dispose(): void {
    this.stop();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as Material | Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose?.();
    });
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ---------------------------------------------------------------- frame */

  private frame(dt: number, time: number): void {
    U.uTime.value = time;
    if (this.introStart < 0) this.introStart = performance.now();

    // Intro: the camera drops from the sky while the city grows.
    if (this.intro < 1) {
      this.intro = MathUtils.clamp((performance.now() - this.introStart) / 2600, 0, 1);
      U.uRise.value = smooth(this.intro * 1.15);
      this.lots.forEach((lot, i) => {
        const k = smooth((this.intro - 0.25 - i * 0.03) * 2.2);
        lot.group.scale.y = Math.max(0.001, k);
      });
      if (this.tanks) this.tanks.visible = this.intro > 0.9;
    }

    // Day / night transition = the sun setting or rising.
    if (Math.abs(this.dayP - this.dayTarget) > 0.0005) {
      this.dayP = damp(this.dayP, this.dayTarget, 2.2, dt);
      if (Math.abs(this.dayP - this.dayTarget) < 0.002) this.dayP = this.dayTarget;
      this.applyTheme(this.dayP);
    }

    this.u = damp(this.u, this.uTarget, 3.2, dt);
    this.pointerS.x = damp(this.pointerS.x, this.pointer.x, 3, dt);
    this.pointerS.y = damp(this.pointerS.y, this.pointer.y, 3, dt);
    this.updateCamera(dt);
    this.updateLots(dt, time);
    this.updateCars(dt);
    this.updateFx(time);
    this.renderer.render(this.scene, this.camera);
  }

  private overview(): { target: Vector3; zoom: number; sx: number; sy: number } {
    const aspect = this.width / this.height;
    const portrait = aspect < 1;
    const worldW = this.viewH * aspect;
    const zoom = portrait ? worldW / 64 : worldW / 112;
    let sx = 0;
    let sy = 0;
    if (this.heroSide === 'left') sx = 0.21;
    else if (this.heroSide === 'right') sx = -0.21;
    else if (this.heroSide === 'bottom') sy = 0.2;
    else if (this.heroSide === 'top') sy = -0.2;
    return { target: new Vector3(portrait ? (this.lang === 'ar' ? 14 : -14) : 0, 0, -3), zoom, sx, sy };
  }

  private sideOffset(side: Side | undefined): [number, number] {
    switch (side) {
      case 'left':
        return [0.22, -0.02];
      case 'right':
        return [-0.22, -0.02];
      case 'bottom':
        return [0, 0.15];
      default:
        return [0, 0];
    }
  }

  private lotByStop(k: number): Lot {
    return this.lots[MathUtils.clamp(k, 0, this.lots.length - 1)];
  }

  private updateCamera(dt: number): void {
    const n = this.lots.length;
    const u = this.u;
    const portrait = this.width < this.height;
    const stopZoom = portrait ? 1.2 : 1.25;
    const transitZoom = portrait ? 1.05 : 0.95;
    let target: Vector3;
    let zoom: number;
    let sx: number;
    let sy: number;

    const ov = this.overview();
    if (u <= 0) {
      const a = easeInOut(MathUtils.clamp(u + 1, 0, 1));
      const s0 = this.lotByStop(0);
      const [ox, oy] = this.sideOffset(this.sides[0]);
      target = ov.target.clone().lerp(s0.focus, a);
      zoom = MathUtils.lerp(ov.zoom, stopZoom, a);
      sx = MathUtils.lerp(ov.sx, ox, a);
      sy = MathUtils.lerp(ov.sy, oy, a);
    } else if (u >= n - 1) {
      const a = easeInOut(MathUtils.clamp(u - (n - 1), 0, 1));
      const sl = this.lotByStop(n - 1);
      const [ox, oy] = this.sideOffset(this.sides[n - 1]);
      const end = new Vector3(0, 0, -3);
      target = sl.focus.clone().lerp(end, a);
      zoom = MathUtils.lerp(stopZoom, ov.zoom * 1.05, a);
      sx = MathUtils.lerp(ox, 0, a);
      sy = MathUtils.lerp(oy, portrait ? 0.08 : 0, a);
    } else {
      const k = Math.floor(u);
      const a = u - k;
      const e = easeInOut(a);
      const A = this.lotByStop(k);
      const B = this.lotByStop(k + 1);
      const road = this.curve.getPointAt(MathUtils.lerp(A.t, B.t, e));
      const w = 1 - Math.sin(Math.PI * a);
      const focus = A.focus.clone().lerp(B.focus, e);
      target = road.lerp(focus, 0.35 + 0.65 * w);
      zoom = MathUtils.lerp(transitZoom, stopZoom, w);
      const [ax, ay] = this.sideOffset(this.sides[k]);
      const [bx, by] = this.sideOffset(this.sides[k + 1]);
      sx = MathUtils.lerp(ax, bx, e);
      sy = MathUtils.lerp(ay, by, e);
    }

    // Intro: drop from the sky.
    const ip = 1 - Math.pow(1 - this.intro, 3);
    zoom *= MathUtils.lerp(0.45, 1, ip);

    const lambda = 6;
    this.camTarget.x = damp(this.camTarget.x, target.x, lambda, dt);
    this.camTarget.y = damp(this.camTarget.y, target.y, lambda, dt);
    this.camTarget.z = damp(this.camTarget.z, target.z, lambda, dt);
    this.camZoom = damp(this.camZoom, zoom, lambda, dt);
    this.camSX = damp(this.camSX, sx, lambda, dt);
    this.camSY = damp(this.camSY, sy, lambda, dt);
    if (this.first) {
      this.first = false;
      this.camTarget.copy(target);
      this.camZoom = zoom;
      this.camSX = sx;
      this.camSY = sy;
    }

    const az = MathUtils.degToRad(MathUtils.lerp(62, 28, ip) + this.pointerS.x * 3);
    const el = MathUtils.degToRad(MathUtils.lerp(68, 33, ip) - this.pointerS.y * 2);
    const D = 160;
    this.camera.position.set(
      this.camTarget.x + Math.sin(az) * Math.cos(el) * D,
      this.camTarget.y + Math.sin(el) * D,
      this.camTarget.z + Math.cos(az) * Math.cos(el) * D,
    );
    this.camera.lookAt(this.camTarget);

    const aspect = this.width / this.height;
    const H = this.viewH / this.camZoom;
    const W = H * aspect;
    this.camera.left = -(0.5 + this.camSX) * W;
    this.camera.right = (0.5 - this.camSX) * W;
    this.camera.bottom = -(0.5 + this.camSY) * H;
    this.camera.top = (0.5 - this.camSY) * H;
    this.camera.updateProjectionMatrix();

    // Fog hugs the visible depth range; the sun's shadow box follows the camera target.
    this.fog.near = D + 6;
    this.fog.far = D + 6 + 120 / Math.max(this.camZoom, 0.3);
    if (this.tier === 'high') {
      const r = MathUtils.clamp(30 / this.camZoom, 30, 80);
      const sc = this.sun.shadow.camera;
      sc.left = -r;
      sc.right = r;
      sc.top = r;
      sc.bottom = -r;
      sc.updateProjectionMatrix();
    }
    this.sun.target.position.copy(this.camTarget);
    this.moon.target.position.copy(this.camTarget);
    this.positionSun();

    // Pixel size of glow points follows the zoom (ortho cameras ignore size attenuation).
    const pxPerUnit = (this.height * this.renderer.getPixelRatio()) / H;
    for (const g of this.glowMats) {
      if (g.size && (g.mat as PointsMaterial).isPointsMaterial) (g.mat as PointsMaterial).size = g.size * pxPerUnit;
    }
  }

  private positionSun(): void {
    const p = this.dayP;
    // Elevation sweeps from below the horizon (night) to high noon (day): a real sunset on toggle.
    const elev = MathUtils.degToRad(MathUtils.lerp(-12, 52, p));
    const az = MathUtils.degToRad(MathUtils.lerp(-35, 40, p));
    const R = 120;
    this.sun.position.set(
      this.camTarget.x + Math.sin(az) * Math.cos(elev) * R,
      this.camTarget.y + Math.sin(elev) * R,
      this.camTarget.z + Math.cos(az) * Math.cos(elev) * R,
    );
    this.moon.position.set(this.camTarget.x - 60, this.camTarget.y + 90, this.camTarget.z - 30);
  }

  private updateLots(dt: number, time: number): void {
    for (const lot of this.lots) {
      const isHover = lot.index === this.hover;
      const isActive = lot.index === this.active;
      lot.lift = damp(lot.lift, isHover ? 1.1 : isActive ? 0.35 : 0, 8, dt);
      lot.group.position.y = lot.lift;
      const sm = lot.sign.material as SpriteMaterial;
      sm.opacity = damp(sm.opacity, isActive || isHover ? 1 : this.active < 0 ? 0.9 : 0.55, 6, dt);
      lot.sign.position.y = lot.height + 2.2 + lot.lift + Math.sin(time * 1.6 + lot.index) * 0.12;
    }
    const lot = this.active >= 0 ? this.lots.find((l) => l.index === this.active) : undefined;
    const bm = this.beam.material as MeshBasicMaterial;
    const rm = this.ring.material as MeshBasicMaterial;
    const show = lot ? 1 : 0;
    bm.opacity = damp(bm.opacity, show * MathUtils.lerp(0.5, 0.0, this.dayP), 5, dt);
    rm.opacity = damp(rm.opacity, show * (0.55 + Math.sin(time * 3) * 0.2), 5, dt);
    if (lot) {
      this.beam.position.set(lot.pos.x, 0, lot.pos.z);
      this.ring.position.set(lot.pos.x, 0.06, lot.pos.z);
      const s = 1 + ((time * 0.8) % 1) * 0.6;
      this.ring.scale.set(s, s, s);
      bm.color.setHex(this.dayP > 0.5 ? lot.accentDay : lot.accent);
      rm.color.copy(bm.color);
    }
  }

  private updateCars(dt: number): void {
    const { mesh, cabin, lights, data } = this.cars;
    const pos = lights.geometry.getAttribute('position') as BufferAttribute;
    const p = new Vector3();
    const tan = new Vector3();
    for (let i = 0; i < data.length; i++) {
      const c = data[i];
      c.t = (c.t + (c.speed * dt) / this.roadLen + 1) % 1;
      this.curve.getPointAt(c.t, p);
      this.curve.getTangentAt(c.t, tan);
      const dir = c.lane > 0 ? 1 : -1;
      const nx = -tan.z;
      const nz = tan.x;
      const x = p.x + nx * c.lane;
      const z = p.z + nz * c.lane;
      const ang = Math.atan2(-tan.z * dir, tan.x * dir);
      this.dummy.position.set(x, 0.32, z);
      this.dummy.rotation.set(0, ang, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.y = 0.62;
      this.dummy.scale.set(0.55, 1, 0.9);
      this.dummy.updateMatrix();
      cabin.setMatrixAt(i, this.dummy.matrix);
      const fx = Math.cos(ang) * 0.55;
      const fz = -Math.sin(ang) * 0.55;
      pos.setXYZ(i * 2, x + fx, 0.36, z + fz);
      pos.setXYZ(i * 2 + 1, x - fx, 0.4, z - fz);
    }
    mesh.instanceMatrix.needsUpdate = true;
    cabin.instanceMatrix.needsUpdate = true;
    pos.needsUpdate = true;
  }

  private updateFx(time: number): void {
    // Sound & light show on the pyramids at night.
    const night = 1 - this.dayP;
    const h = (time * 0.05) % 1;
    this.pyramidMat.emissive.setHSL(h, 0.65, 0.09 * night);
    (this.sparkles.material as PointsMaterial).opacity = night * (0.55 + 0.3 * Math.sin(time * 2.1));
    // Neon sign flicker on during the intro.
    const hs = this.heroSign.material as SpriteMaterial;
    const flick = this.intro < 0.55 ? 0.08 : this.intro < 0.85 ? (Math.sin(time * 47) + Math.sin(time * 13) > 0.3 ? 1 : 0.2) : 1;
    hs.opacity = flick;
  }

  /* ---------------------------------------------------------------- theme */

  private reg<T extends { color: Color }>(mat: T, day: number, night: number): T {
    this.themed.push({ mat, day: new Color(day), night: new Color(night) });
    return mat;
  }

  private applyTheme(p: number): void {
    const night = 1 - p;
    U.uNight.value = smooth(night * 1.2 - 0.1);
    const lerp = (a: number, b: number) => new Color(a).lerp(new Color(b), p);
    this.hemi.color.copy(lerp(0x31407a, 0xfff0dc));
    this.hemi.groundColor.copy(lerp(0x0a0c16, 0xb59872));
    this.hemi.intensity = MathUtils.lerp(0.95, 1.15, p);
    // Sun turns orange as it nears the horizon.
    const sunCol = new Color(0xff7a3d).lerp(new Color(0xfff1d8), smooth((p - 0.15) / 0.6));
    this.sun.color.copy(sunCol);
    this.sun.intensity = 2.5 * smooth(p * 1.4);
    this.moon.intensity = 0.75 * night;
    this.fog.color.copy(lerp(0x141938, 0xf2dcc0));
    for (const t of this.themed) t.mat.color.copy(t.night).lerp(t.day, p);
    for (const g of this.glowMats) g.mat.opacity = MathUtils.lerp(g.night, g.day, p);
    for (const lot of this.lots) {
      const c = new Color(lot.accent).lerp(new Color(lot.accentDay), p);
      for (const m of lot.accentMats) m.color.copy(c);
    }
    if (this.water) this.water.emissive.setRGB(0.02 * night, 0.05 * night, 0.12 * night);
    this.positionSun();
  }

  /* ---------------------------------------------------------------- build */

  private buildBase(r: () => number): void {
    const s = this.scene;

    // Diorama slab with earth layers.
    const slabTop = this.reg(cityMat(0xd8c6a2), 0xd8c6a2, 0x1a1f33);
    const slabSide = this.reg(cityMat(0xb08a5e), 0xb08a5e, 0x121528);
    const slab = new Mesh(new BoxGeometry(SLAB.w, 6, SLAB.d), [slabSide, slabSide, slabTop, slabSide, slabSide, slabSide]);
    slab.position.y = -3;
    slab.receiveShadow = true;
    s.add(slab);
    const under = new Mesh(new BoxGeometry(SLAB.w - 4, 3, SLAB.d - 4), this.reg(cityMat(0x8a6a48), 0x8a6a48, 0x0c0e1c));
    under.position.y = -7;
    s.add(under);

    // Desert at the far end, with the pyramids.
    const desert = new Mesh(new PlaneGeometry(SLAB.w / 2 - DESERT_X, SLAB.d), this.reg(cityMat(0xedc98c), 0xedc98c, 0x2c2a48));
    desert.rotation.x = -Math.PI / 2;
    desert.position.set((DESERT_X + SLAB.w / 2) / 2, 0.02, 0);
    desert.receiveShadow = true;
    s.add(desert);
    this.pyramidMat = this.reg(cityMat(0xe2b874), 0xe2b874, 0x3a3656);
    const pyr: [number, number, number][] = [
      [57, -13, 9],
      [62, -2, 6.5],
      [52, -22, 5],
    ];
    for (const [x, z, h] of pyr) {
      const m = new Mesh(new ConeGeometry(h * 0.95, h, 4, 1), this.pyramidMat);
      m.rotation.y = Math.PI / 4;
      m.position.set(x, h / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
    }

    // The Nile with Zamalek island and the Cairo Tower.
    this.water = this.reg(cityMat(0x3b8cc4), 0x3b8cc4, 0x0b1a3c);
    const nile = new Mesh(new PlaneGeometry(SLAB.w, NILE.z1 - NILE.z0), this.water);
    nile.rotation.x = -Math.PI / 2;
    nile.position.set(0, 0.03, (NILE.z0 + NILE.z1) / 2);
    s.add(nile);
    const bankMat = this.reg(cityMat(0x9fbf6a), 0x9fbf6a, 0x1c2d2e);
    const island = new Mesh(new CylinderGeometry(1, 1, 0.3, 24), bankMat);
    island.scale.set(9, 1, 2.6);
    island.position.set(-30, 0.1, (NILE.z0 + NILE.z1) / 2);
    island.receiveShadow = true;
    s.add(island);
    this.cairoTower(-30, (NILE.z0 + NILE.z1) / 2);
    // Water sparkles (night).
    {
      const n = 160;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = (r() - 0.5) * SLAB.w;
        arr[i * 3 + 1] = 0.1;
        arr[i * 3 + 2] = MathUtils.lerp(NILE.z0 + 0.6, NILE.z1 - 0.6, r());
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(arr, 3));
      const m = new PointsMaterial({ color: 0xbfe9ff, map: this.glowTex, transparent: true, depthWrite: false, blending: AdditiveBlending });
      this.glowMats.push({ mat: m, size: 0.35, night: 0.8, day: 0 });
      this.sparkles = new Points(g, m);
      s.add(this.sparkles);
    }

  }

  private road(): void {
    const s = this.scene;
    const N = 320;
    const ribbon = (width: number, y: number) => {
      const pos: number[] = [];
      const idx: number[] = [];
      const p = new Vector3();
      const t = new Vector3();
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        this.curve.getPointAt(u, p);
        this.curve.getTangentAt(u, t);
        const nx = -t.z * width * 0.5;
        const nz = t.x * width * 0.5;
        pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
        if (i < N) {
          const a = i * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const walk = new Mesh(ribbon(6.4, 0.05), this.reg(cityMat(0xc9b796), 0xc9b796, 0x2a3046));
    walk.receiveShadow = true;
    s.add(walk);
    const curb = new Mesh(ribbon(4.6, 0.075), this.reg(new MeshBasicMaterial({ color: 0xe8e2d0 }), 0xe9e3d3, 0x4a64b0));
    s.add(curb);
    const asphalt = new Mesh(ribbon(4.2, 0.09), this.reg(cityMat(0x5d616c), 0x5d616c, 0x161a28));
    asphalt.receiveShadow = true;
    s.add(asphalt);

    // Lane dashes.
    const dashes = Math.floor(this.roadLen / 2.2);
    const dashMat = this.reg(new MeshBasicMaterial({ color: 0xfff3c4 }), 0xf6f1e4, 0xffd27a);
    const dm = new InstancedMesh(new BoxGeometry(1, 0.02, 0.12), dashMat, dashes);
    const p = new Vector3();
    const t = new Vector3();
    for (let i = 0; i < dashes; i++) {
      const u = (i + 0.5) / dashes;
      this.curve.getPointAt(u, p);
      this.curve.getTangentAt(u, t);
      this.dummy.position.set(p.x, 0.11, p.z);
      this.dummy.rotation.set(0, Math.atan2(-t.z, t.x), 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      dm.setMatrixAt(i, this.dummy.matrix);
    }
    s.add(dm);

    // Street lamps: poles, glowing heads and light pools on the asphalt.
    const lamps = Math.floor(this.roadLen / 5.5);
    const count = lamps * 2;
    const poles = new InstancedMesh(new CylinderGeometry(0.05, 0.07, 1.8, 5), this.reg(cityMat(0x6c7180), 0x6c7180, 0x3a4058), count);
    const heads = new Float32Array(count * 3);
    const pools = new InstancedMesh(
      new PlaneGeometry(3.2, 3.2),
      new MeshBasicMaterial({ color: 0xffc77a, map: this.glowTex, transparent: true, depthWrite: false, blending: AdditiveBlending }),
      count,
    );
    this.glowMats.push({ mat: pools.material as MeshBasicMaterial, night: 0.55, day: 0 });
    let k = 0;
    for (let i = 0; i < lamps; i++) {
      const u = (i + 0.25) / lamps;
      this.curve.getPointAt(u, p);
      this.curve.getTangentAt(u, t);
      for (const side of [1, -1]) {
        const x = p.x - t.z * 2.75 * side;
        const z = p.z + t.x * 2.75 * side;
        this.dummy.position.set(x, 0.9, z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        poles.setMatrixAt(k, this.dummy.matrix);
        heads.set([x, 1.85, z], k * 3);
        this.dummy.position.set(x - t.z * -0.9 * side, 0.12, z + t.x * -0.9 * side);
        this.dummy.rotation.set(-Math.PI / 2, 0, 0);
        this.dummy.updateMatrix();
        pools.setMatrixAt(k, this.dummy.matrix);
        k++;
      }
    }
    s.add(poles, pools);
    const hg = new BufferGeometry();
    hg.setAttribute('position', new BufferAttribute(heads, 3));
    const hm = new PointsMaterial({ color: 0xffd9a0, map: this.glowTex, transparent: true, depthWrite: false, blending: AdditiveBlending });
    this.glowMats.push({ mat: hm, size: 1.1, night: 1, day: 0.0 });
    s.add(new Points(hg, hm));
  }

  /** Project buildings: one lot per project. Arabic walks the road the other way, so lots are reversed. */
  private projects(occupied: { x: number; z: number; r: number }[]): void {
    const n = this.opts.projects.length;
    const p = new Vector3();
    const t = new Vector3();
    this.opts.projects.forEach((proj, i) => {
      const lotIdx = this.lang === 'ar' ? n - 1 - i : i;
      const def = BUILDINGS[proj.slug] ?? BUILDINGS['vult'];
      // Low buildings stand in front of the road, towers behind it, so nothing hides a stop.
      const low = def.kind === 'stadium' || def.kind === 'cake' || def.kind === 'observatory';
      const lotDef = { t: LOTS[Math.min(lotIdx, LOTS.length - 1)].t, side: low ? 1 : -1 };
      this.curve.getPointAt(lotDef.t, p);
      this.curve.getTangentAt(lotDef.t, t);
      const off = lotDef.side * (low ? 6.8 : 7.4);
      const pos = new Vector3(p.x - t.z * off, 0, p.z + t.x * off);
      const accentMats: (MeshBasicMaterial | LineBasicMaterial)[] = [];
      const { group, height } = this.makeBuilding(def.kind, def, accentMats);
      group.position.copy(pos);
      // Face the road.
      group.rotation.y = Math.atan2(-t.z, t.x) + (lotDef.side > 0 ? Math.PI : 0);
      this.scene.add(group);
      occupied.push({ x: pos.x, z: pos.z, r: 6.2 });

      const signCanvas = document.createElement('canvas');
      signCanvas.width = 1024;
      signCanvas.height = 256;
      const signTex = new CanvasTexture(signCanvas);
      signTex.colorSpace = SRGBColorSpace;
      signTex.anisotropy = 4;
      const sign = new Sprite(new SpriteMaterial({ map: signTex, transparent: true, depthWrite: false, opacity: 0.9 }));
      sign.scale.set(8.4, 2.1, 1);
      sign.position.set(pos.x, height + 2.2, pos.z);
      sign.renderOrder = 10;
      this.scene.add(sign);
      this.disposables.push(signTex);

      const box = new Box3().setFromObject(group).expandByScalar(0.6);
      const lot: Lot = {
        index: i,
        slug: proj.slug,
        group,
        pos,
        height,
        focus: new Vector3(pos.x, Math.min(height * 0.45, 5), pos.z),
        t: lotDef.t,
        lift: 0,
        box,
        sign,
        signCanvas,
        signTex,
        accent: def.accent,
        accentDay: def.accentDay,
        accentMats,
      };
      this.lots.push(lot);
      this.drawSign(lot);
    });
  }

  private drawSign(lot: Lot): void {
    const c = lot.signCanvas;
    const g = c.getContext('2d')!;
    const day = this.theme === 'light';
    const name = this.opts.projects[lot.index].name;
    const num = String(lot.index + 1).padStart(2, '0');
    g.clearRect(0, 0, c.width, c.height);
    const ar = this.lang === 'ar';
    const font = ar ? '"IBM Plex Sans Arabic", system-ui, sans-serif' : '"Space Grotesk", system-ui, sans-serif';
    let size = 104;
    g.font = `700 ${size}px ${font}`;
    const maxW = 800;
    while (g.measureText(name).width > maxW && size > 40) {
      size -= 4;
      g.font = `700 ${size}px ${font}`;
    }
    const tw = g.measureText(name).width;
    const pad = 46;
    const numW = 120;
    const w = Math.min(c.width - 16, tw + pad * 2 + numW);
    const x0 = (c.width - w) / 2;
    const y0 = 34;
    const h = 188;
    const accent = hex(day ? lot.accentDay : lot.accent);
    g.save();
    g.beginPath();
    g.roundRect(x0, y0, w, h, 34);
    if (day) {
      g.fillStyle = 'rgba(255,255,255,0.96)';
      g.shadowColor = 'rgba(40,30,10,0.25)';
      g.shadowBlur = 18;
      g.shadowOffsetY = 6;
      g.fill();
      g.shadowColor = 'transparent';
      g.lineWidth = 8;
      g.strokeStyle = accent;
      g.stroke();
    } else {
      g.fillStyle = 'rgba(6,10,24,0.72)';
      g.fill();
      g.shadowColor = accent;
      g.shadowBlur = 28;
      g.lineWidth = 7;
      g.strokeStyle = accent;
      g.stroke();
      g.stroke();
    }
    g.restore();
    // number chip
    const numX = ar ? x0 + w - pad - numW + 30 : x0 + pad - 6;
    g.font = `600 52px "JetBrains Mono", ui-monospace, monospace`;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = accent;
    g.fillText(num, numX, y0 + h / 2 + 4);
    // name
    g.font = `700 ${size}px ${font}`;
    g.textAlign = ar ? 'right' : 'left';
    g.direction = ar ? 'rtl' : 'ltr';
    const nx = ar ? x0 + w - pad - numW : x0 + pad + numW - 6;
    if (day) {
      g.fillStyle = '#121a2e';
      g.fillText(name, nx, y0 + h / 2 + (ar ? 10 : 6));
    } else {
      g.shadowColor = accent;
      g.shadowBlur = 30;
      g.fillStyle = '#ffffff';
      g.fillText(name, nx, y0 + h / 2 + (ar ? 10 : 6));
      g.shadowBlur = 12;
      g.fillText(name, nx, y0 + h / 2 + (ar ? 10 : 6));
    }
    lot.signTex.needsUpdate = true;
  }

  private heroCanvas?: HTMLCanvasElement;
  private heroTex?: CanvasTexture;

  private drawHeroSign(): void {
    if (!this.heroCanvas) {
      this.heroCanvas = document.createElement('canvas');
      this.heroCanvas.width = 1024;
      this.heroCanvas.height = 512;
      this.heroTex = new CanvasTexture(this.heroCanvas);
      this.heroTex.colorSpace = SRGBColorSpace;
      this.disposables.push(this.heroTex);
    }
    const c = this.heroCanvas;
    const g = c.getContext('2d')!;
    const day = this.theme === 'light';
    g.clearRect(0, 0, c.width, c.height);
    const [en, ar] = this.opts.heroSign;
    const cyan = day ? '#00808c' : '#5ff4ff';
    const mag = day ? '#9b35c9' : '#e290ff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.save();
    g.beginPath();
    g.roundRect(40, 40, 944, 432, 40);
    g.fillStyle = day ? 'rgba(255,255,255,0.94)' : 'rgba(6,10,24,0.65)';
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = cyan;
    if (!day) {
      g.shadowColor = cyan;
      g.shadowBlur = 30;
    }
    g.stroke();
    g.restore();
    const line = (text: string, y: number, font: string, color: string) => {
      g.font = font;
      if (day) {
        g.fillStyle = color;
        g.fillText(text, 512, y);
        return;
      }
      g.shadowColor = color;
      g.shadowBlur = 34;
      g.fillStyle = '#ffffff';
      g.fillText(text, 512, y);
      g.shadowBlur = 10;
      g.fillText(text, 512, y);
      g.shadowBlur = 0;
    };
    line(en.toUpperCase(), 190, '700 118px "Space Grotesk", system-ui, sans-serif', day ? '#121a2e' : cyan);
    line(ar, 345, '700 128px "IBM Plex Sans Arabic", system-ui, sans-serif', day ? mag : mag);
    this.heroTex!.needsUpdate = true;
  }

  private makeBuilding(
    kind: BuildingKind,
    def: { body: number; bodyNight: number; accent: number; accentDay: number },
    accentMats: (MeshBasicMaterial | LineBasicMaterial)[],
  ): { group: Group; height: number } {
    const g = new Group();
    const body = this.reg(cityMat(def.body, { windows: true }), def.body, def.bodyNight);
    const plain = this.reg(cityMat(def.body), def.body, def.bodyNight);
    const neon = () => {
      const m = new MeshBasicMaterial({ color: def.accent });
      accentMats.push(m);
      return m;
    };
    const edgeMat = new LineBasicMaterial({ color: def.accent, transparent: true, opacity: 0.9 });
    accentMats.push(edgeMat);
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Material = body, edges = true) => {
      const geo = new BoxGeometry(w, h, d);
      const m = new Mesh(geo, mat);
      m.position.set(x, y + h / 2, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      if (edges) {
        const e = new LineSegments(new EdgesGeometry(geo), edgeMat);
        e.position.copy(m.position);
        g.add(e);
      }
      return m;
    };
    const strip = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new Mesh(new BoxGeometry(w, h, d), neon());
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const plaza = new Mesh(new CylinderGeometry(4.6, 4.8, 0.18, 6), this.reg(cityMat(0xe9dcc2), 0xe9dcc2, 0x232a40));
    plaza.position.y = 0.09;
    plaza.receiveShadow = true;
    g.add(plaza);
    let height = 6;

    switch (kind) {
      case 'stepped': {
        box(5, 6, 5, 0, 0, 0);
        box(3.8, 5, 3.8, 0, 6, 0);
        box(2.6, 4, 2.6, 0, 11, 0);
        const ant = new Mesh(new CylinderGeometry(0.06, 0.1, 3, 5), neon());
        ant.position.set(0, 16.5, 0);
        g.add(ant);
        strip(5.05, 0.18, 5.05, 0, 6, 0);
        strip(3.85, 0.18, 3.85, 0, 11, 0);
        height = 18;
        break;
      }
      case 'twist': {
        const levels = 11;
        for (let i = 0; i < levels; i++) {
          const m = box(3.8, 1.25, 3.8, 0, i * 1.3, 0, body, false);
          m.rotation.y = i * 0.12;
          const sl = strip(3.9, 0.08, 3.9, 0, i * 1.3 + 1.27, 0);
          sl.rotation.y = i * 0.12;
        }
        height = levels * 1.3;
        break;
      }
      case 'office': {
        box(7, 7.5, 4.2, 0, 0, 0);
        for (let i = 1; i < 5; i++) strip(7.06, 0.1, 4.26, 0, i * 1.5, 0);
        box(2.4, 1.2, 2, 1.8, 7.5, 0.4, plain);
        height = 9;
        break;
      }
      case 'stadium': {
        const pitch = new Mesh(new BoxGeometry(5.6, 0.12, 3.6), this.reg(cityMat(0x5fae4e), 0x5fae4e, 0x1e4a34));
        pitch.position.y = 0.25;
        g.add(pitch);
        const ring = new Mesh(new TorusGeometry(4, 0.9, 6, 24), plain);
        ring.scale.set(1, 0.72, 1.6);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.9;
        ring.castShadow = true;
        g.add(ring);
        const rim = new Mesh(new TorusGeometry(4.1, 0.08, 4, 32), neon());
        rim.rotation.x = Math.PI / 2;
        rim.scale.set(1, 0.72, 1);
        rim.position.y = 1.55;
        g.add(rim);
        for (const [x, z] of [
          [-4, -2.6],
          [4, -2.6],
          [-4, 2.6],
          [4, 2.6],
        ]) {
          const pole = new Mesh(new CylinderGeometry(0.07, 0.09, 4.2, 5), plain);
          pole.position.set(x, 2.1, z);
          g.add(pole);
          strip(0.9, 0.35, 0.2, x, 4.3, z);
        }
        // Floodlights wash the pitch at night.
        const wash = new Mesh(
          new PlaneGeometry(7.5, 5.5),
          new MeshBasicMaterial({ color: 0xd8f6ff, map: this.glowTex, transparent: true, depthWrite: false, blending: AdditiveBlending }),
        );
        wash.rotation.x = -Math.PI / 2;
        wash.position.y = 0.34;
        this.glowMats.push({ mat: wash.material as MeshBasicMaterial, night: 0.75, day: 0 });
        g.add(wash);
        const fg = new BufferGeometry();
        fg.setAttribute('position', new BufferAttribute(new Float32Array([-4, 4.5, -2.6, 4, 4.5, -2.6, -4, 4.5, 2.6, 4, 4.5, 2.6]), 3));
        const fm = new PointsMaterial({ color: 0xe8fbff, map: this.glowTex, transparent: true, depthWrite: false, blending: AdditiveBlending });
        this.glowMats.push({ mat: fm, size: 2.2, night: 1, day: 0 });
        g.add(new Points(fg, fm));
        height = 4.5;
        break;
      }
      case 'dome-tower': {
        const c = new Mesh(new CylinderGeometry(2, 2.2, 9, 12), body);
        c.position.y = 4.5;
        c.castShadow = c.receiveShadow = true;
        g.add(c);
        const dome = new Mesh(new SphereGeometry(2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), plain);
        dome.position.y = 9;
        g.add(dome);
        const band = new Mesh(new CylinderGeometry(2.04, 2.04, 0.2, 12), neon());
        band.position.y = 9;
        g.add(band);
        const band2 = new Mesh(new CylinderGeometry(2.14, 2.14, 0.16, 12), neon());
        band2.position.y = 4.5;
        g.add(band2);
        height = 11;
        break;
      }
      case 'cake': {
        const tiers: [number, number][] = [
          [3.2, 2],
          [2.4, 1.7],
          [1.6, 1.5],
        ];
        let y = 0;
        for (const [r, h] of tiers) {
          const m = new Mesh(new CylinderGeometry(r, r, h, 16), plain);
          m.position.y = y + h / 2;
          m.castShadow = m.receiveShadow = true;
          g.add(m);
          const icing = new Mesh(new CylinderGeometry(r + 0.06, r + 0.06, 0.22, 16), neon());
          icing.position.y = y + h;
          g.add(icing);
          y += h;
        }
        const candle = new Mesh(new CylinderGeometry(0.12, 0.12, 0.9, 6), plain);
        candle.position.y = y + 0.45;
        g.add(candle);
        const flame = new Mesh(new SphereGeometry(0.2, 6, 4), new MeshBasicMaterial({ color: 0xffc35c }));
        flame.position.y = y + 1.05;
        g.add(flame);
        height = y + 1.3;
        break;
      }
      case 'observatory': {
        const c = new Mesh(new CylinderGeometry(2.6, 2.8, 2.6, 14), body);
        c.position.y = 1.3;
        c.castShadow = c.receiveShadow = true;
        g.add(c);
        const dome = new Mesh(new SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), plain);
        dome.position.y = 2.6;
        dome.castShadow = true;
        g.add(dome);
        const slit = strip(0.5, 0.1, 5.3, 0, 4.2, 0);
        slit.rotation.x = 0.55;
        const scope = new Mesh(new CylinderGeometry(0.25, 0.35, 3, 8), neon());
        scope.position.set(0, 4.6, 1.1);
        scope.rotation.x = 0.8;
        g.add(scope);
        height = 5.5;
        break;
      }
      case 'billboard': {
        box(2.6, 10, 2.6, 0, 0, 0);
        const screen = new Mesh(new BoxGeometry(5.2, 3, 0.3), neon());
        screen.position.set(0, 9, 1.5);
        g.add(screen);
        const inner = new Mesh(new PlaneGeometry(4.7, 2.5), this.reg(cityMat(0x1a1f33), 0x1a1f33, 0x0b0f1d));
        inner.position.set(0, 9, 1.66);
        g.add(inner);
        height = 11;
        break;
      }
      case 'campus': {
        box(3.2, 9, 3.2, -2.3, 0, 0);
        box(3.2, 7, 3.2, 2.3, 0, 0);
        box(1.6, 0.8, 1.4, 0, 5.2, 0, plain);
        strip(1.62, 0.1, 1.42, 0, 6, 0);
        box(9, 0.5, 4.4, 0, 0, 0, plain, false);
        height = 10;
        break;
      }
    }
    return { group: g, height };
  }

  private landmarks(occupied: { x: number; z: number; r: number }[]): void {
    const s = this.scene;
    // The "Signal Tower" carrying the hero neon sign (both scripts).
    const [towerX, tz] = this.freeSpot(this.lang === 'ar' ? 6 : -6, -17.5, 4, occupied);
    const body = this.reg(cityMat(0xe3dccd, { windows: true }), 0xe3dccd, 0x232b45);
    const t1 = new Mesh(new BoxGeometry(5, 14, 5), body);
    t1.position.set(towerX, 7, tz);
    t1.castShadow = t1.receiveShadow = true;
    s.add(t1);
    const t2 = new Mesh(new BoxGeometry(3.4, 4, 3.4), body);
    t2.position.set(towerX, 16, tz);
    t2.castShadow = true;
    s.add(t2);
    occupied.push({ x: towerX, z: tz, r: 5 });
    this.drawHeroSign();
    this.heroSign = new Sprite(new SpriteMaterial({ map: this.heroTex!, transparent: true, depthWrite: false }));
    this.heroSign.scale.set(16, 8, 1);
    this.heroSign.position.set(towerX, 23.5, tz);
    this.heroSign.renderOrder = 11;
    s.add(this.heroSign);

    // A mosque with two minarets: domes are the Cairo skyline.
    const [mx, mz] = this.freeSpot(this.lang === 'ar' ? -20 : 20, -16, 5, occupied);
    const stone = this.reg(cityMat(0xeadbbd), 0xeadbbd, 0x2a2c46);
    const hall = new Mesh(new BoxGeometry(6, 2.6, 6), stone);
    hall.position.set(mx, 1.3, mz);
    hall.castShadow = hall.receiveShadow = true;
    const dome = new Mesh(new SphereGeometry(2.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.reg(cityMat(0x7fb7a4), 0x7fb7a4, 0x2c4a58));
    dome.position.set(mx, 2.6, mz);
    dome.castShadow = true;
    s.add(hall, dome);
    for (const dx of [-3.3, 3.3]) {
      const mn = new Mesh(new CylinderGeometry(0.35, 0.45, 8, 8), stone);
      mn.position.set(mx + dx, 4, mz - 2.6);
      mn.castShadow = true;
      const top = new Mesh(new ConeGeometry(0.45, 1.3, 8), stone);
      top.position.set(mx + dx, 8.65, mz - 2.6);
      const balc = new Mesh(new CylinderGeometry(0.62, 0.62, 0.16, 8), new MeshBasicMaterial({ color: 0x7dffb2 }));
      balc.position.set(mx + dx, 6.3, mz - 2.6);
      s.add(mn, top, balc);
    }
    occupied.push({ x: mx, z: mz, r: 5.5 });
  }

  /** Slides a landmark along X until it clears project lots and the road. */
  private freeSpot(x: number, z: number, r: number, occupied: { x: number; z: number; r: number }[]): [number, number] {
    for (let i = 0; i < 40; i++) {
      const cx = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5;
      const clear = !occupied.some((o) => (o.x - cx) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) && !this.nearRoad(cx, z, r + 3.4);
      if (clear) return [cx, z];
    }
    return [x, z];
  }

  private cairoTower(x: number, z: number): void {
    const s = this.scene;
    const lattice = this.reg(cityMat(0xd9a77a), 0xd9a77a, 0x40355a);
    const shaft = new Mesh(new CylinderGeometry(0.55, 1.05, 13, 12), lattice);
    shaft.position.set(x, 6.6, z);
    shaft.castShadow = true;
    const pod = new Mesh(new CylinderGeometry(1.25, 0.8, 1.6, 12), lattice);
    pod.position.set(x, 13.8, z);
    const lotus = new Mesh(new CylinderGeometry(1.5, 1.1, 0.5, 12), lattice);
    lotus.position.set(x, 14.8, z);
    const glow = new Mesh(new CylinderGeometry(1.27, 1.27, 0.35, 12), new MeshBasicMaterial({ color: 0x5ff4ff }));
    glow.position.set(x, 13.6, z);
    const ant = new Mesh(new CylinderGeometry(0.05, 0.08, 3.2, 5), lattice);
    ant.position.set(x, 16.6, z);
    const tip = new Mesh(new SphereGeometry(0.16, 6, 4), new MeshBasicMaterial({ color: 0xff5a5a }));
    tip.position.set(x, 18.2, z);
    s.add(shaft, pod, lotus, glow, ant, tip);
  }

  private nearRoad(x: number, z: number, d: number): boolean {
    // Coarse distance check against sampled road points.
    const pts = this.roadPts ?? (this.roadPts = this.curve.getSpacedPoints(220));
    const d2 = d * d;
    for (const p of pts) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < d2) return true;
    }
    return false;
  }
  private roadPts?: Vector3[];

  private filler(r: () => number, occupied: { x: number; z: number; r: number }[]): void {
    const cell = 3.3;
    const spots: { x: number; z: number; w: number; d: number; h: number }[] = [];
    const halfW = SLAB.w / 2 - 2.5;
    const zMin = NILE.z1 + 2.5;
    const zMax = SLAB.d / 2 - 2.5;
    for (let x = -halfW; x <= DESERT_X - 3; x += cell) {
      for (let z = zMin; z <= zMax; z += cell) {
        const jx = x + (r() - 0.5) * 0.6;
        const jz = z + (r() - 0.5) * 0.6;
        if (r() < 0.24) continue;
        if (this.nearRoad(jx, jz, 4.9)) continue;
        if (occupied.some((o) => (o.x - jx) ** 2 + (o.z - jz) ** 2 < o.r * o.r)) continue;
        // Keep the camera's line of sight to every stop clear: low blocks in front of a lot.
        const shadowed = this.lots.some((l) => jz > l.pos.z && Math.abs(jx - l.pos.x - (jz - l.pos.z) * 0.53) < 8 && jz - l.pos.z < 22);
        // Taller downtown in the middle, low along the edges.
        const center = 1 - Math.min(1, Math.abs(jx) / 70);
        const back = jz < 0 ? 1.25 : 0.8;
        let h = (1.4 + r() * r() * 9 * center + r() * 2) * back;
        if (shadowed) h = Math.min(h, 1.6 + r() * 1.2);
        spots.push({ x: jx, z: jz, w: 2 + r() * 0.9, d: 2 + r() * 0.9, h });
      }
    }
    const count = this.tier === 'low' ? Math.floor(spots.length * 0.7) : spots.length;
    const geo = new BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = cityMat(0xffffff, { windows: true, rise: true });
    this.reg(mat, 0xffffff, 0x58648f);
    const mesh = new InstancedMesh(geo, mat, count);
    mesh.castShadow = mesh.receiveShadow = this.tier === 'high';
    const palette = [0xe8d9bd, 0xd9c09a, 0xcfa98a, 0xe9e4da, 0xc8b8a4, 0xdcc7a8, 0xb9a48c, 0xe2cfb5];
    const col = new Color();
    const tanks: Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const sp = spots[i];
      this.dummy.position.set(sp.x, 0, sp.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(sp.w, sp.h, sp.d);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, col.setHex(palette[Math.floor(r() * palette.length)]));
      if (r() < 0.45) tanks.push(new Vector3(sp.x + (r() - 0.5) * sp.w * 0.5, sp.h, sp.z + (r() - 0.5) * sp.d * 0.5));
    }
    this.scene.add(mesh);
    // Rooftop water tanks: very Cairo. They pop in once the intro has grown the buildings.
    const tg = new CylinderGeometry(0.3, 0.3, 0.6, 6);
    tg.translate(0, 0.3, 0);
    this.tanks = new InstancedMesh(tg, this.reg(cityMat(0x9aa0aa), 0x9aa0aa, 0x3a4058), tanks.length);
    tanks.forEach((p, i) => {
      this.dummy.position.copy(p);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.tanks!.setMatrixAt(i, this.dummy.matrix);
    });
    this.tanks.visible = false;
    this.scene.add(this.tanks);
  }
  private tanks?: InstancedMesh;

  private trees(r: () => number, occupied: { x: number; z: number; r: number }[]): void {
    const spots: Vector3[] = [];
    // Palms along the Nile bank and the corniche.
    for (let x = -SLAB.w / 2 + 3; x < DESERT_X; x += 3.4 + r() * 2) spots.push(new Vector3(x, 0, NILE.z1 + 1.1));
    // Along the road.
    const p = new Vector3();
    const t = new Vector3();
    for (let i = 0; i < 70; i++) {
      const u = r();
      this.curve.getPointAt(u, p);
      this.curve.getTangentAt(u, t);
      const side = r() < 0.5 ? 1 : -1;
      const x = p.x - t.z * 4.1 * side;
      const z = p.z + t.x * 4.1 * side;
      if (occupied.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r - 1) ** 2)) continue;
      spots.push(new Vector3(x, 0, z));
    }
    // Island palms.
    for (let i = 0; i < 6; i++) spots.push(new Vector3(-36 + i * 2.2 + (i > 2 ? 3 : 0), 0.2, (NILE.z0 + NILE.z1) / 2 + (r() - 0.5) * 2));
    const trunk = new InstancedMesh(new CylinderGeometry(0.08, 0.13, 1.8, 5), this.reg(cityMat(0x8a6a48), 0x8a6a48, 0x3a3048), spots.length);
    const crownGeo = new ConeGeometry(0.95, 0.7, 6);
    const crown = new InstancedMesh(crownGeo, this.reg(cityMat(0x4f9a52), 0x4f9a52, 0x1c4a3c), spots.length);
    crown.castShadow = trunk.castShadow = this.tier === 'high';
    spots.forEach((sp, i) => {
      const h = 1.6 + r() * 0.8;
      this.dummy.position.set(sp.x, sp.y + h / 2, sp.z);
      this.dummy.rotation.set((r() - 0.5) * 0.15, 0, (r() - 0.5) * 0.15);
      this.dummy.scale.set(1, h / 1.8, 1);
      this.dummy.updateMatrix();
      trunk.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(sp.x, sp.y + h + 0.1, sp.z);
      this.dummy.rotation.set(Math.PI, r() * 3, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      crown.setMatrixAt(i, this.dummy.matrix);
    });
    this.scene.add(trunk, crown);
  }

  private carsBuild(r: () => number): void {
    const n = this.tier === 'low' ? 10 : 18;
    const body = new InstancedMesh(new BoxGeometry(1.05, 0.42, 0.56), cityMat(0xffffff), n);
    const cabin = new InstancedMesh(new BoxGeometry(1, 0.32, 0.56), this.reg(cityMat(0xdfe6ef), 0xdfe6ef, 0x6a7896), n);
    const colors = [0xf2c94c, 0xffffff, 0xe85d5d, 0x4a90e2, 0x2d2d36, 0xf2f2f2, 0xf2c94c];
    const col = new Color();
    const data: { t: number; speed: number; lane: number }[] = [];
    for (let i = 0; i < n; i++) {
      body.setColorAt(i, col.setHex(colors[i % colors.length]));
      data.push({ t: r(), speed: 3.5 + r() * 3, lane: i % 2 ? 0.95 : -0.95 });
    }
    // Lane > 0 drives forward along the curve, lane < 0 drives back.
    data.forEach((d) => {
      if (d.lane < 0) d.speed = -d.speed;
    });
    body.castShadow = this.tier === 'high';
    const lights = new Float32Array(n * 2 * 3);
    const lc = new Float32Array(n * 2 * 3);
    for (let i = 0; i < n; i++) {
      lc.set([1, 0.93, 0.75], i * 6);
      lc.set([1, 0.2, 0.25], i * 6 + 3);
    }
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(lights, 3));
    lg.setAttribute('color', new BufferAttribute(lc, 3));
    const lm = new PointsMaterial({ vertexColors: true, map: this.glowTex, transparent: true, depthWrite: false, blending: AdditiveBlending });
    this.glowMats.push({ mat: lm, size: 0.7, night: 1, day: 0.0 });
    const pts = new Points(lg, lm);
    pts.frustumCulled = false;
    body.frustumCulled = cabin.frustumCulled = false;
    this.scene.add(body, cabin, pts);
    this.cars = { mesh: body, cabin, lights: pts, data };
  }

  private highlight(): void {
    const g = new CylinderGeometry(1.1, 2.4, 60, 16, 1, true);
    g.translate(0, 30, 0);
    // Fade the beam towards the sky with vertex alpha baked into colour.
    const pos = g.getAttribute('position') as BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - pos.getY(i) / 60;
      cols.set([k, k, k], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(cols, 3));
    this.beam = new Mesh(
      g,
      new MeshBasicMaterial({ color: 0x5ff4ff, vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    );
    this.beam.renderOrder = 5;
    this.ring = new Mesh(
      new TorusGeometry(5, 0.09, 4, 48),
      new MeshBasicMaterial({ color: 0x5ff4ff, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.scene.add(this.beam, this.ring);
  }
}
