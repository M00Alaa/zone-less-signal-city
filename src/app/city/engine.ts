/**
 * Signal City v2: a cinematic, procedural low-poly Cairo at night (or golden hour by day).
 * Built entirely in code: instanced buildings with shader windows, a painted ground with baked
 * ambient occlusion and street-light pools, volumetric light cones, a Nile with reflections,
 * feluccas, traffic light-trails, and a filmic post stack (bloom, tilt-shift, AgX, grain).
 * Runs only in the browser, lazily, after first paint. Decorative: the page text is the content.
 */
import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  Group,
  HalfFloatType,
  HemisphereLight,
  InstancedMesh,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  ACESFilmicToneMapping,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Raycaster,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  KernelSize,
  NoiseEffect,
  RenderPass,
  Effect,
  FXAAEffect,
  TiltShiftEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { BUILDINGS, BuildingKind, DESERT_X, LOTS, NILE, ROAD } from './layout';
import { U, beamMat, cityMat, css, damp, disposeMaterial, drawNeon, easeInOut, glowTexture, ramp, rng, skyMat, smooth, waterMat } from './fx';
import { box, cairoTowerGeo, carGeo, cyl, feluccaGeo, lampGeo, merge, mosqueGeo, palmGeo, projectBuilding, ProjectBuilding } from './builders';

export type Tier = 'high' | 'low' | 'lite';
export type Side = 'left' | 'right' | 'bottom' | 'top' | 'none';

export interface CityProject {
  slug: string;
  name: string;
  /** Screenshot base path (without the -640.webp suffix), if the project has one. */
  image?: string;
}

export interface CityOptions {
  canvas: HTMLCanvasElement;
  lang: 'en' | 'ar';
  theme: 'dark' | 'light';
  tier: Tier;
  projects: readonly CityProject[];
  heroSign: readonly [string, string];
  /** Play the build-up intro (skipped when a poster was already on screen). */
  intro?: boolean;
  onHover?: (index: number) => void;
  onProgress?: (p: number) => void;
  /** WebGL broke (context lost, repeated errors, or a black frame even without post FX): show the poster. */
  onFail?: () => void;
}

const DEG = Math.PI / 180;

/**
 * Clamps the HDR scene colour before bloom. A single NaN / Inf / negative pixel (possible on some GPU
 * drivers) would otherwise be spread by the bloom mip chain into black blocks that blink on and off.
 */
class SanitizeEffect extends Effect {
  constructor() {
    super(
      'SanitizeEffect',
      `void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  if (!(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b)) c = vec3(0.0);
  outputColor = vec4(min(max(c, vec3(0.0)), vec3(48.0)), 1.0);
}`,
    );
  }
}
const LOW_KINDS: BuildingKind[] = ['stadium', 'cake', 'observatory'];

interface Lot {
  index: number;
  slug: string;
  group: Group;
  pos: Vector3;
  az: number;
  b: ProjectBuilding;
  box: Box3;
  sign: Mesh;
  signMat: MeshBasicMaterial;
  signCanvas: HTMLCanvasElement;
  signTex: CanvasTexture;
  screenMat: MeshBasicMaterial;
  accent: number;
  glow: number;
}

interface Key {
  pos: Vector3;
  tgt: Vector3;
  sx: number;
  sy: number;
}

interface Car {
  t: number;
  speed: number;
  lane: number;
}

/** Live render toggles for the ?debug=1 panel (true = feature on). */
export interface CityDebug {
  bloom: boolean;
  fxaa: boolean;
  shadows: boolean;
  offset: boolean;
  atmos: boolean;
  tilt: boolean;
  pr1: boolean;
  raw: boolean;
}
export const DEBUG_KEYS: (keyof CityDebug)[] = ['bloom', 'fxaa', 'shadows', 'offset', 'atmos', 'tilt', 'pr1', 'raw'];

type GlowSpec = { p: [number, number, number]; c: number; s: number; blink?: number; day?: number };

/** Instanced soft glow points (lamps, lanterns, aviation lights) with optional blinking. */
function glowPoints(tex: Texture, pts: GlowSpec[]): Points {
  const n = pts.length;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const blink = new Float32Array(n);
  const day = new Float32Array(n);
  const c = new Color();
  pts.forEach((q, i) => {
    pos.set(q.p, i * 3);
    c.set(q.c);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = q.s;
    blink[i] = q.blink ?? 0;
    day[i] = q.day ?? 0.12;
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aColor', new BufferAttribute(col, 3));
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  g.setAttribute('aBlink', new BufferAttribute(blink, 1));
  g.setAttribute('aDay', new BufferAttribute(day, 1));
  const m = new ShaderMaterial({
    uniforms: { uMap: { value: tex }, uNight: U.uNight, uTime: U.uTime, uScale: { value: 400 }, uGain: { value: 1 } },
    vertexShader: `
attribute vec3 aColor; attribute float aSize; attribute float aBlink; attribute float aDay;
uniform float uNight; uniform float uTime; uniform float uScale;
varying vec3 vC; varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float b = aBlink > 0.0 ? step(0.55, fract(uTime * 0.6 + aBlink)) : 1.0;
  vA = b * mix(aDay, 1.0, uNight);
  vC = aColor;
  // Points at/behind the camera plane gave an infinite or negative size. ANGLE (Chrome, Edge AND Firefox on
  // Windows) emulates points as quads, so one such point became a huge screen-aligned square of NaN/black
  // covering a whole side of the canvas for a frame. Cull them and cap the size.
  float dz = -mv.z;
  if (dz < 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vC = vec3(0.0); return; }
  gl_PointSize = clamp(aSize * uScale / dz, 0.0, 96.0);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform sampler2D uMap; uniform float uGain;
varying vec3 vC; varying float vA;
void main(){
  float t = texture2D(uMap, gl_PointCoord).r;
  gl_FragColor = vec4(vC * t * vA * uGain, 1.0);
  gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, vec4(0.0), vec4(64.0)) : vec4(0.0, 0.0, 0.0, gl_FragColor.a == gl_FragColor.a ? gl_FragColor.a : 0.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 6;
  return p;
}

/** Additive light-trail quads for traffic (long-exposure look). */
function trailMat(color: number, opacity: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uOpacity: { value: opacity }, uNight: U.uNight },
    vertexShader: `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
uniform vec3 uColor; uniform float uOpacity; uniform float uNight; varying vec2 vUv;
void main(){
  float a = pow(vUv.x, 2.2) * (1.0 - pow(abs(vUv.y - 0.5) * 2.0, 2.0)) * uOpacity * uNight;
  gl_FragColor = vec4(uColor * a, a);
  gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, vec4(0.0), vec4(64.0)) : vec4(0.0, 0.0, 0.0, gl_FragColor.a == gl_FragColor.a ? gl_FragColor.a : 0.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });
}

export class CityEngine {
  private readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(30, 1, 1.5, 1800);
  private composer?: EffectComposer;
  private bloom?: BloomEffect;
  private tilt?: TiltShiftEffect;
  private readonly hemi = new HemisphereLight(0xffffff, 0x444444, 1);
  private readonly key = new DirectionalLight(0xffffff, 1);
  private readonly fog = new FogExp2(0x120f2a, 0.0062);
  private readonly sky = skyMat();
  private readonly water = waterMat();
  private readonly curve: CatmullRomCurve3;
  private readonly roadSamples: Vector2[] = [];
  private readonly lots: Lot[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly glowTex: Texture;
  private readonly beams: { mat: ShaderMaterial; night: number; day: number }[] = [];
  private readonly glowSets: Points[] = [];
  private readonly lit = new Set<MeshBasicMaterial>();
  private readonly litInfo = new Map<Material, { c: Color; night: number; day: number }>();
  private readonly occupied: { x: number; z: number; r: number }[] = [];
  private readonly footprints: { x: number; z: number; w: number; d: number; rot: number }[] = [];
  private readonly lampSpots: [number, number][] = [];
  private readonly shopSpots: [number, number, number][] = [];
  private readonly parks: [number, number, number][] = [];
  private readonly mosqueSpots: [number, number][] = [];
  private groundMat!: MeshStandardMaterial | MeshLambertMaterial;
  private farGround!: Mesh;
  private roadLen = 1;
  private tanks?: InstancedMesh;
  private acs?: InstancedMesh;
  private antennas?: InstancedMesh;
  private cars!: { body: InstancedMesh; head: InstancedMesh; tail: InstancedMesh; trailR: InstancedMesh; trailW: InstancedMesh; data: Car[] };
  private boats!: { mesh: InstancedMesh; lights: Points; data: { x: number; z: number; v: number; ph: number }[] };
  private activeBeam!: Mesh;
  private activeBeamMat!: ShaderMaterial;
  private activeRing!: Mesh;
  private activeRingMat!: MeshBasicMaterial;
  private searchlights: Mesh[] = [];
  private showBeams: Mesh[] = [];
  private heroSignMat?: MeshBasicMaterial;
  private heroCanvas!: HTMLCanvasElement;
  private heroTex!: CanvasTexture;
  private cairoMat!: MeshStandardMaterial | MeshLambertMaterial;
  private pyramidMat!: MeshStandardMaterial | MeshLambertMaterial;
  private readonly towerPos = new Vector3(10, 0, -16);
  private readonly keyDir = new Vector3(60, 80, 40);

  private dayP: number;
  private dayTarget: number;
  private theme: 'dark' | 'light';
  private readonly lang: 'en' | 'ar';
  private readonly azBase: number;
  private readonly tier: Tier;
  private readonly lite: boolean;
  private readonly opts: CityOptions;

  u = -1;
  uTarget = -1;
  intro = 0;
  private realDt = 0;
  private errors = 0;
  private failed = false;
  private frames = 0;
  private healthDone = false;
  private postDropped = false;
  private readonly bornAt = performance.now();
  /** How far the camera still has to travel (screenshot tooling waits for this). */
  settle = 1;
  private simTime = 0;
  private readonly playIntro: boolean;
  private sides: Side[] = [];
  private heroSide: Side = 'none';
  private keys: Key[] = [];
  private keysDirty = true;
  private readonly camPos = new Vector3();
  private readonly camTgt = new Vector3();
  private camSX = 0;
  private camSY = 0;
  private firstCam = true;
  private readonly pointer = new Vector2();
  private readonly pointerS = new Vector2();
  private hover = -1;
  private active = -1;
  private width = 1;
  private height = 1;
  private running = false;
  private raf = 0;
  private last = 0;
  private readonly frameBudget: number;
  private explore = false;
  dbg: CityDebug = { bloom: true, fxaa: true, shadows: true, offset: true, atmos: true, tilt: true, pr1: false, raw: false };
  fps = 0;
  private fpsN = 0;
  private fpsT = 0;
  private dprCap = 1.5;
  private hasShadowTier = false;
  private sized = false;
  private readonly orbit = { az: 0, el: 0.5, dist: 80, tgt: new Vector3() };

  private readonly raycaster = new Raycaster();
  private readonly dummy = new Object3D();
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();
  private readonly ndc = new Vector2();

  /** Debug switches from ?fx= (noshadow, nomsaa, notilt, nobloom). */
  private readonly fx: string;

  constructor(opts: CityOptions) {
    this.opts = opts;
    this.tier = opts.tier;
    this.lite = opts.tier === 'lite';
    this.lang = opts.lang;
    this.theme = opts.theme;
    this.azBase = (opts.lang === 'ar' ? -30 : 30) * DEG;
    this.dayP = this.dayTarget = opts.theme === 'light' ? 1 : 0;
    this.frameBudget = opts.tier === 'lite' ? 1000 / 31 : 0;
    this.playIntro = opts.intro !== false;
    this.fx = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('fx') ?? '' : '';

    this.renderer = new WebGLRenderer({ canvas: opts.canvas, antialias: this.lite, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'default', stencil: false });
    this.dprCap = opts.tier === 'high' ? 1.5 : 1.25;
    this.renderer.setClearColor(0x05060f, 1);
    if (typeof location !== 'undefined') {
      const q = new URLSearchParams(location.search);
      const off = (q.get('off') ?? '').split(',');
      for (const k of DEBUG_KEYS) if (off.includes(k)) this.dbg[k] = k === 'pr1' || k === 'raw' ? true : false;
      if (this.fx.includes('noshadow')) this.dbg.shadows = false;
      if (this.fx.includes('notilt')) this.dbg.tilt = false;
      if (this.fx.includes('noaa')) this.dbg.fxaa = false;
    }
    this.renderer.setPixelRatio(this.dbg.pr1 ? 1 : Math.min(window.devicePixelRatio || 1, this.dprCap));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = this.lite ? ACESFilmicToneMapping : NoToneMapping;
    this.hasShadowTier = opts.tier === 'high';
    if (this.hasShadowTier) {
      this.renderer.shadowMap.enabled = this.dbg.shadows;
      this.renderer.shadowMap.type = PCFShadowMap;
    }
    opts.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.fail();
    });
    this.glowTex = glowTexture();
    this.disposables.push(this.glowTex);
    this.curve = new CatmullRomCurve3(ROAD.map(([x, z]) => new Vector3(x, 0, z)), false, 'catmullrom', 0.5);
    for (let i = 0; i <= 400; i++) {
      const p = this.curve.getPointAt(i / 400);
      this.roadSamples.push(new Vector2(p.x, p.z));
    }
    this.scene.fog = this.fog;
    this.scene.add(this.hemi, this.key, this.key.target);
    if (this.hasShadowTier) {
      this.key.castShadow = this.dbg.shadows;
      this.key.shadow.mapSize.set(2048, 2048);
      this.key.shadow.bias = -0.0006;
      this.key.shadow.normalBias = 0.03;
      const sc = this.key.shadow.camera;
      sc.left = -80;
      sc.right = 80;
      sc.top = 60;
      sc.bottom = -60;
      sc.near = 10;
      sc.far = 400;
    }
    U.uRise.value = this.playIntro ? 0 : 1;
    U.uLit.value = this.playIntro ? 0 : 1;
    this.intro = this.playIntro ? 0 : 1;
  }

  /** Builds the city in slices, yielding between them so the page stays responsive. */
  async init(): Promise<void> {
    const r = rng(20261130);
    const steps: (() => void)[] = [
      () => this.buildSky(),
      () => this.planLots(),
      () => this.planLandmarks(),
      () => this.buildFiller(r),
      () => this.buildGround(r),
      () => this.buildRoad(),
      () => this.buildProjects(),
      () => this.buildLandmarks(),
      () => this.buildNile(r),
      () => this.buildStreetLife(r),
      () => this.buildCars(r),
      () => this.buildHighlight(),
      () => this.buildPost(),
    ];
    for (let i = 0; i < steps.length; i++) {
      steps[i]();
      this.opts.onProgress?.((i + 1) / (steps.length + 1));
      await new Promise((res) => setTimeout(res, 0));
    }
    this.applyTheme(this.dayP);
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* compiles on first render instead */
    }
    this.opts.onProgress?.(1);
    this.loadScreens();
  }

  /* ---------------------------------------------------------------- public API */

  setProgress(u: number): void {
    this.uTarget = u;
  }

  setLayout(sides: Side[], heroSide: Side): void {
    this.sides = sides;
    this.heroSide = heroSide;
    this.keysDirty = true;
  }

  setActive(i: number): void {
    this.active = i;
  }

  setTheme(theme: 'dark' | 'light'): void {
    if (theme === this.theme) return;
    this.theme = theme;
    this.dayTarget = theme === 'light' ? 1 : 0;
  }

  setPointer(x: number, y: number): void {
    this.pointer.set(x, y);
  }

  /** Free-look mode: the scroll tour hands the camera to drag / zoom / pan. */
  setExplore(on: boolean): void {
    if (on === this.explore) return;
    this.explore = on;
    if (on) {
      this.orbit.tgt.copy(this.camTgt);
      const d = this.tmp.copy(this.camPos).sub(this.camTgt);
      this.orbit.dist = d.length();
      this.orbit.az = Math.atan2(d.x, d.z);
      this.orbit.el = Math.asin(MathUtils.clamp(d.y / this.orbit.dist, -1, 1));
    }
  }

  orbitBy(dx: number, dy: number): void {
    this.orbit.az -= dx * 0.005;
    this.orbit.el = MathUtils.clamp(this.orbit.el + dy * 0.004, 0.1, 1.35);
  }

  zoomBy(delta: number): void {
    this.orbit.dist = MathUtils.clamp(this.orbit.dist * Math.exp(delta * 0.0012), 14, 260);
  }

  panBy(dx: number, dz: number): void {
    const s = this.orbit.dist / 400;
    const ca = Math.cos(this.orbit.az);
    const sa = Math.sin(this.orbit.az);
    this.orbit.tgt.x = MathUtils.clamp(this.orbit.tgt.x + (-dx * ca + dz * sa) * s, -90, 90);
    this.orbit.tgt.z = MathUtils.clamp(this.orbit.tgt.z + (dx * sa + dz * ca) * s, -70, 40);
  }

  focusLot(i: number): void {
    const lot = this.lots.find((l) => l.index === i);
    if (!lot) return;
    this.orbit.tgt.set(lot.pos.x, lot.b.focusY, lot.pos.z);
    this.orbit.dist = Math.max(28, lot.b.height * 1.6 + 16);
  }

  pick(ndcX: number, ndcY: number): number {
    this.raycaster.setFromCamera(this.ndc.set(ndcX, ndcY), this.camera);
    let best = -1;
    let bestD = Infinity;
    for (const lot of this.lots) {
      const hit = this.raycaster.ray.intersectBox(lot.box, this.tmp2);
      if (hit) {
        const d = hit.distanceTo(this.raycaster.ray.origin);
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

  private beamMeshes: Object3D[] = [];

  renderInfo(): string {
    const gl = this.renderer.getContext();
    return `${gl.drawingBufferWidth}x${gl.drawingBufferHeight} @${this.renderer.getPixelRatio()}${this.postDropped ? ' (post dropped)' : ''}`;
  }

  /** Applies ?debug=1 panel toggles live. */
  setDebug(next: Partial<CityDebug>): void {
    const prev = { ...this.dbg };
    Object.assign(this.dbg, next);
    const d = this.dbg;
    if (prev.bloom !== d.bloom || prev.fxaa !== d.fxaa || prev.tilt !== d.tilt) {
      if (this.composer && !this.postDropped) {
        this.composer.dispose();
        this.composer = undefined;
        this.tilt = undefined;
        this.buildPost();
      }
    }
    let recompile = false;
    if (prev.shadows !== d.shadows && this.hasShadowTier) {
      this.renderer.shadowMap.enabled = d.shadows;
      this.key.castShadow = d.shadows;
      recompile = true;
    }
    if (prev.atmos !== d.atmos) {
      this.scene.fog = d.atmos ? this.fog : null;
      recompile = true;
      if (!d.atmos) {
        const mats = new Set(this.beams.map((b) => b.mat as Material));
        this.beamMeshes = [];
        this.scene.traverse((o) => {
          const m = (o as Mesh).material as Material | undefined;
          if (m && mats.has(m)) this.beamMeshes.push(o);
        });
      } else {
        for (const m of this.beamMeshes) m.visible = true;
        for (const g of this.glowSets) g.visible = true;
        this.beamMeshes = [];
      }
    }
    if (prev.raw !== d.raw) this.renderer.toneMapping = d.raw || this.lite || this.postDropped ? ACESFilmicToneMapping : NoToneMapping;
    if (recompile)
      this.scene.traverse((o) => {
        const m = (o as Mesh).material as Material | Material[] | undefined;
        if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
        else if (m) m.needsUpdate = true;
      });
    if (prev.pr1 !== d.pr1) {
      this.renderer.setPixelRatio(d.pr1 ? 1 : Math.min(window.devicePixelRatio || 1, this.dprCap));
      this.sized = false;
      this.resize(this.width, this.height);
    }
  }

  resize(w: number, h: number): void {
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    // Resizing clears the drawing buffer: only do it when the integer size really changed, and redraw
    // in the same task (ResizeObserver runs after rAF, before paint) so a cleared buffer is never shown.
    if (w === this.width && h === this.height && this.sized) return;
    this.sized = true;
    this.width = w;
    this.height = h;
    this.renderer.setSize(this.width, this.height, false);
    this.composer?.setSize(this.width, this.height, false);
    const aspect = this.width / this.height;
    this.camera.fov = aspect < 0.8 ? 44 : aspect < 1.2 ? 38 : 30;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    const scale = (this.height * pr) / (2 * Math.tan((this.camera.fov * DEG) / 2));
    for (const g of this.glowSets) (g.material as ShaderMaterial).uniforms['uScale'].value = scale;
    this.keysDirty = true;
    if (this.frames > 0 && !this.failed) {
      try {
        this.frame(0, performance.now() / 1000);
      } catch {
        /* the next loop frame reports errors */
      }
    }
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
      this.realDt = MathUtils.clamp(elapsed / 1000, 0, 0.25);
      if (this.playIntro && this.intro < 1 && performance.now() - this.bornAt > 9000) this.intro = 0.999;
      try {
        this.frame(Math.min(Math.max(elapsed, 0) / 1000, 0.05), now / 1000);
        this.errors = 0;
      } catch (e) {
        console.error('[city] frame failed', e);
        if (++this.errors > 2) this.fail();
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private fail(): void {
    if (this.failed) return;
    this.failed = true;
    this.stop();
    this.opts.onFail?.();
  }

  /**
   * Some GPU / browser combos (seen on Firefox, Safari and some desktop drivers) return garbage from
   * multisampled half-float buffers, which the bloom mip chain spreads into a black frame. Sample the
   * finished frame a couple of times; if it is black, drop post-processing, and if it is still black,
   * give up and let the poster show.
   */
  private checkHealth(): void {
    const gl = this.renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    let max = 0;
    this.renderer.setRenderTarget(null);
    for (let i = 1; i < 6; i++)
      for (let j = 1; j < 6; j++) {
        gl.readPixels(Math.floor((w * i) / 6), Math.floor((h * j) / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        max = Math.max(max, px[0], px[1], px[2]);
      }
    if (this.healthDone) return;
    if (max > 6) {
      this.healthDone = true; // decided once: never re-check or toggle later
      return;
    }
    if (this.composer) {
      console.warn('[city] black frame with post-processing; falling back to direct rendering');
      this.composer.dispose();
      this.composer = undefined;
      this.postDropped = true;
      this.renderer.toneMapping = ACESFilmicToneMapping;
    } else {
      this.healthDone = true;
      console.warn('[city] black frame; showing the poster');
      this.fail();
    }
  }

  renderOnce(): void {
    this.frame(0.001, performance.now() / 1000);
  }

  /** Advances the simulation by a fixed step and renders (offline capture / tests). */
  step(dt: number): void {
    this.simTime += dt;
    this.realDt = dt;
    this.frame(dt, 1000 + this.simTime);
  }

  dispose(): void {
    this.stop();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as Material | Material[] | undefined;
      if (mat && !Array.isArray(mat)) (mat as MeshBasicMaterial).map?.dispose?.();
      disposeMaterial(mat);
    });
    for (const d of this.disposables) d.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ---------------------------------------------------------------- planning */

  private distRoad(x: number, z: number): number {
    let best = Infinity;
    for (const s of this.roadSamples) {
      const d = (s.x - x) ** 2 + (s.y - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  private nearestU(x: number, z: number): number {
    let best = 0;
    let bd = Infinity;
    this.roadSamples.forEach((s, i) => {
      const d = (s.x - x) ** 2 + (s.y - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best / 400;
  }

  private isFree(x: number, z: number, r: number): boolean {
    for (const o of this.occupied) if (Math.hypot(o.x - x, o.z - z) < o.r + r) return false;
    return true;
  }

  private freeSpot(x: number, z: number, r: number, roadClear = 6): [number, number] {
    for (let k = 0; k < 240; k++) {
      const a = k * 2.39996;
      const d = Math.sqrt(k) * 2.2;
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      const inNile = pz > NILE.z0 - r - 2 && pz < NILE.z1 + r + 1;
      if (!inNile && this.isFree(px, pz, r) && this.distRoad(px, pz) > r + roadClear) return [px, pz];
    }
    return [x, z];
  }

  private planLots(): void {
    const n = this.opts.projects.length;
    const p = new Vector3();
    const t = new Vector3();
    this.opts.projects.forEach((proj, i) => {
      const lotIdx = this.lang === 'ar' ? n - 1 - i : i;
      const def = BUILDINGS[proj.slug] ?? BUILDINGS['vult'];
      const low = LOW_KINDS.includes(def.kind);
      const tt = LOTS[Math.min(lotIdx, LOTS.length - 1)].t;
      this.curve.getPointAt(tt, p);
      this.curve.getTangentAt(tt, t);
      const off = low ? 9.4 : -9.8;
      const pos = new Vector3(p.x - t.z * off, 0, p.z + t.x * off);
      const az = this.azBase + (lotIdx % 2 ? 0.14 : -0.1) * (this.lang === 'ar' ? -1 : 1);
      const b = projectBuilding(def.kind, { accent: def.accent, body: def.body }, this.lite);
      this.occupied.push({ x: pos.x, z: pos.z, r: b.footprint * 0.75 + 1.5 });
      this.footprints.push({ x: pos.x, z: pos.z, w: b.footprint, d: b.footprint * 0.85, rot: az });
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 1024;
      signCanvas.height = 256;
      const signTex = new CanvasTexture(signCanvas);
      signTex.colorSpace = SRGBColorSpace;
      signTex.anisotropy = 4;
      const signMat = new MeshBasicMaterial({ map: signTex, transparent: true, depthWrite: false, toneMapped: false });
      const sign = new Mesh(new PlaneGeometry(8.6, 2.15), signMat);
      sign.renderOrder = 8;
      this.disposables.push(signTex);
      this.lots.push({
        index: i,
        slug: proj.slug,
        group: b.group,
        pos,
        az,
        b,
        box: new Box3(),
        sign,
        signMat,
        signCanvas,
        signTex,
        screenMat: new MeshBasicMaterial({ color: 0xffffff }),
        accent: def.accent,
        glow: 0,
      });
    });
  }

  private planLandmarks(): void {
    const [tx, tz] = this.freeSpot(9, -15, 6, 4);
    this.towerPos.set(tx, 0, tz);
    this.occupied.push({ x: tx, z: tz, r: 7 });
    this.footprints.push({ x: tx, z: tz, w: 9.5, d: 8.5, rot: this.azBase });
    for (const [mx, mz] of [[-47, -13], [31, -16], [-30, 17], [8, 22]] as const) {
      const [x, z] = this.freeSpot(mx, mz, 6, 3);
      this.occupied.push({ x, z, r: 6.5 });
      this.footprints.push({ x, z, w: 9, d: 9, rot: 0 });
      this.mosqueSpots.push([x, z]);
    }
  }

  /* ---------------------------------------------------------------- building */

  private buildSky(): void {
    const m = new Mesh(new SphereGeometry(900, 32, 16), this.sky);
    m.frustumCulled = false;
    m.renderOrder = -10;
    this.scene.add(m);
  }

  private addGlow(pts: GlowSpec[]): Points | undefined {
    if (!pts.length) return undefined;
    const p = glowPoints(this.glowTex, pts);
    this.glowSets.push(p);
    this.scene.add(p);
    return p;
  }

  private litMat(color: number, night: number, day: number, opts: { transparent?: boolean; opacity?: number } = {}): MeshBasicMaterial {
    const m = new MeshBasicMaterial({ color, toneMapped: false, transparent: !!opts.transparent, opacity: opts.opacity ?? 1, depthWrite: !opts.transparent });
    this.litInfo.set(m, { c: new Color(color), night, day });
    this.lit.add(m);
    return m;
  }

  /** Filler city: one instanced draw call for ~1000+ buildings on a street grid. */
  private buildFiller(r: () => number): void {
    const pitch = 12;
    const parcels: { x: number; z: number; w: number; d: number; h: number; rot: number }[] = [];
    const clusters: [number, number, number][] = [
      [-28, -12, 26],
      [24, -12, 24],
      [-10, -50, 22],
      [-62, 14, 14],
    ];
    const lowTier = this.tier !== 'high';
    for (let bx = -150; bx <= 44; bx += pitch) {
      for (let bz = -150; bz <= 62; bz += pitch) {
        for (const [ox, oz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]] as const) {
          const x = bx + ox + (r() - 0.5) * 0.6;
          const z = bz + oz + (r() - 0.5) * 0.6;
          if (z > NILE.z0 - 4.5 && z < NILE.z1 + 3.8) continue;
          const far = Math.hypot(x * 0.8, z + 6);
          if (far > 175) continue;
          if (lowTier && far > 95 && r() < 0.45) continue;
          if (this.tier === 'lite' && r() < 0.25) continue;
          if (x > DESERT_X - 6 + (r() - 0.5) * 6) continue;
          if (this.distRoad(x, z) < 6.4) continue;
          if (!this.isFree(x, z, 2.4)) continue;
          if (r() < 0.07) {
            this.parks.push([x, z, 2.2]);
            continue;
          }
          let h = 2.5 + r() * 6.5;
          for (const [cx, cz, top] of clusters) {
            const d = Math.hypot(x - cx, z - cz);
            if (d < 26) h = Math.max(h, MathUtils.lerp(top, 6, d / 26) * (0.55 + r() * 0.6));
          }
          if (z > 30) h *= 0.75;
          // Keep every stop's line of sight clear.
          for (const lot of this.lots) {
            const dx = Math.sin(lot.az);
            const dz = Math.cos(lot.az);
            const vx = x - lot.pos.x;
            const vz = z - lot.pos.z;
            const along = vx * dx + vz * dz;
            const perp = Math.abs(vx * dz - vz * dx);
            if (along > 0 && along < 80 && perp < lot.b.footprint * 0.7 + 5) {
              h = Math.min(h, Math.max(1.6, lot.b.focusY * 0.3 + along * Math.tan(24 * DEG) * 0.8));
            }
          }
          {
            const dx = Math.sin(this.azBase);
            const dz = Math.cos(this.azBase);
            const vx = x - this.towerPos.x;
            const vz = z - this.towerPos.z;
            const along = vx * dx + vz * dz;
            if (along > 0 && along < 60 && Math.abs(vx * dz - vz * dx) < 7) h = Math.min(h, 3 + along * 0.3);
          }
          const w = 3.4 + r() * 1.2;
          const d = 3.4 + r() * 1.2;
          parcels.push({ x, z, w, d, h, rot: r() < 0.15 ? (r() - 0.5) * 0.3 : 0 });
          this.footprints.push({ x, z, w, d, rot: 0 });
          if (r() < 0.4) this.shopSpots.push([x, z, r()]);
        }
      }
    }
    const palette = [0xd8c3a0, 0xcf9f78, 0xd9b07a, 0xd2aaa0, 0xe6dac4, 0xb4ada2, 0xa86a52, 0xc8b89c, 0xe2c9a6, 0x9c8f80];
    const mat = cityMat(0xffffff, this.lite, { windows: true, rise: true });
    const mesh = new InstancedMesh(box(1, 1, 1), mat, parcels.length);
    mesh.frustumCulled = false;
    const c = new Color();
    parcels.forEach((q, i) => {
      this.dummy.position.set(q.x, 0, q.z);
      this.dummy.rotation.set(0, q.rot, 0);
      this.dummy.scale.set(q.w, q.h, q.d);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      c.set(palette[Math.floor(r() * palette.length)]);
      c.multiplyScalar(0.85 + r() * 0.25);
      mesh.setColorAt(i, c);
    });
    mesh.castShadow = this.tier === 'high';
    mesh.receiveShadow = this.tier === 'high';
    this.scene.add(mesh);

    // Rooftop clutter: water tanks, AC boxes, antennas with aviation lights.
    const tanks: { x: number; y: number; z: number; s: number }[] = [];
    const acs: { x: number; y: number; z: number; s: number }[] = [];
    const blinks: GlowSpec[] = [];
    const antennas: { x: number; y: number; z: number; h: number }[] = [];
    for (const q of parcels) {
      const roll = r();
      if (q.h < 15 && roll < 0.5) tanks.push({ x: q.x + (r() - 0.5) * q.w * 0.5, y: q.h, z: q.z + (r() - 0.5) * q.d * 0.5, s: 0.7 + r() * 0.4 });
      if (roll > 0.35 && roll < 0.8) acs.push({ x: q.x + (r() - 0.5) * q.w * 0.5, y: q.h, z: q.z + (r() - 0.5) * q.d * 0.5, s: 0.6 + r() * 0.5 });
      if (q.h > 14 && r() < 0.6) {
        const ah = 2 + r() * 3;
        antennas.push({ x: q.x, y: q.h, z: q.z, h: ah });
        blinks.push({ p: [q.x, q.h + ah + 0.1, q.z], c: 0xff2a2a, s: 0.6, blink: r(), day: 0.5 });
      }
    }
    const inst = (g: BufferGeometry, m: Material, list: { x: number; y: number; z: number; s: number }[]) => {
      const im = new InstancedMesh(g, m, Math.max(1, list.length));
      im.count = list.length;
      im.frustumCulled = false;
      list.forEach((q, i) => {
        this.dummy.position.set(q.x, q.y, q.z);
        this.dummy.rotation.set(0, q.s * 7, 0);
        this.dummy.scale.setScalar(q.s);
        this.dummy.updateMatrix();
        im.setMatrixAt(i, this.dummy.matrix);
      });
      im.castShadow = this.tier === 'high';
      im.visible = !this.playIntro;
      this.scene.add(im);
      return im;
    };
    this.tanks = inst(merge([cyl(0.42, 0.42, 0.9, 8, 0, 0.35), box(0.7, 0.35, 0.7)]), cityMat(0xd9d4cb, this.lite), tanks);
    this.acs = inst(box(0.9, 0.55, 0.6), cityMat(0x8f949c, this.lite), acs);
    const am = new InstancedMesh(cyl(0.04, 0.06, 1, 5), cityMat(0x30333a, this.lite), Math.max(1, antennas.length));
    am.count = antennas.length;
    am.frustumCulled = false;
    antennas.forEach((a, i) => {
      this.dummy.position.set(a.x, a.y, a.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, a.h, 1);
      this.dummy.updateMatrix();
      am.setMatrixAt(i, this.dummy.matrix);
    });
    am.visible = !this.playIntro;
    this.antennas = am;
    this.scene.add(am);
    this.addGlow(blinks);
  }

  /**
   * Ground: one big plane with a painted albedo (streets, sidewalks, parks, desert, baked AO
   * under every building) and a painted night light map (street-light pools, shop fronts, neon spill).
   */
  private buildGround(r: () => number): void {
    const X0 = -170;
    const Z0 = -170;
    const W = 340;
    const D = 250;
    const k = this.tier === 'high' ? 6 : 4;
    const cw = W * k;
    const ch = D * k;
    const px = (x: number) => (x - X0) * k;
    const pz = (z: number) => (z - Z0) * k;
    const alb = document.createElement('canvas');
    alb.width = cw;
    alb.height = ch;
    const g = alb.getContext('2d')!;
    g.fillStyle = '#34343a';
    g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#7d766b';
    for (let bx = -150; bx <= 44; bx += 12) for (let bz = -150; bz <= 62; bz += 12) g.fillRect(px(bx - 5), pz(bz - 5), 10 * k, 10 * k);
    g.fillStyle = '#6f685e';
    for (let bx = -150; bx <= 44; bx += 12) for (let bz = -150; bz <= 62; bz += 12) g.fillRect(px(bx - 4.6), pz(bz - 4.6), 9.2 * k, 9.2 * k);
    g.fillStyle = 'rgba(230,225,210,0.35)';
    for (let bx = -144; bx <= 44; bx += 12) for (let z = -170; z < 80; z += 3) g.fillRect(px(bx) - k * 0.06, pz(z), k * 0.12, k * 1.4);
    for (let bz = -144; bz <= 62; bz += 12) for (let x = -170; x < 50; x += 3) g.fillRect(px(x), pz(bz) - k * 0.06, k * 1.4, k * 0.12);
    for (const [x, z, rr] of this.parks) {
      g.fillStyle = '#4d6a3b';
      g.fillRect(px(x - rr), pz(z - rr), rr * 2 * k, rr * 2 * k);
    }
    // Desert with soft dunes.
    const grd = g.createLinearGradient(px(DESERT_X - 8), 0, px(DESERT_X + 6), 0);
    grd.addColorStop(0, 'rgba(214,183,134,0)');
    grd.addColorStop(1, 'rgba(214,183,134,1)');
    g.fillStyle = grd;
    g.fillRect(px(DESERT_X - 8), 0, cw - px(DESERT_X - 8), pz(NILE.z0 - 3));
    g.fillRect(px(DESERT_X - 8), pz(NILE.z1 + 3), cw - px(DESERT_X - 8), ch - pz(NILE.z1 + 3));
    for (let i = 0; i < 260; i++) {
      const x = DESERT_X + r() * 130;
      const z = -160 + r() * 230;
      if (z > NILE.z0 - 4 && z < NILE.z1 + 4) continue;
      g.fillStyle = r() < 0.5 ? 'rgba(240,210,160,0.25)' : 'rgba(170,130,85,0.18)';
      g.beginPath();
      g.ellipse(px(x), pz(z), (4 + r() * 10) * k, (1 + r() * 2.5) * k, r() * 0.6 - 0.3, 0, Math.PI * 2);
      g.fill();
    }
    // Corniche promenades on both banks, the riverbed under the water.
    g.fillStyle = '#9d9483';
    g.fillRect(0, pz(NILE.z1), cw, 3.6 * k);
    g.fillRect(0, pz(NILE.z0 - 3.6), cw, 3.6 * k);
    g.fillStyle = '#0b1a24';
    g.fillRect(0, pz(NILE.z0), cw, (NILE.z1 - NILE.z0) * k);
    // Baked ambient occlusion: blurred dark footprints under every building, multiplied in.
    const ao = document.createElement('canvas');
    ao.width = cw;
    ao.height = ch;
    const a = ao.getContext('2d')!;
    a.fillStyle = '#fff';
    a.fillRect(0, 0, cw, ch);
    a.fillStyle = '#5a5a5a';
    for (const f of this.footprints) {
      a.save();
      a.translate(px(f.x), pz(f.z));
      a.rotate(-f.rot);
      a.fillRect((-f.w / 2 - 0.7) * k, (-f.d / 2 - 0.7) * k, (f.w + 1.4) * k, (f.d + 1.4) * k);
      a.restore();
    }
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.filter = `blur(${Math.round(k * 0.9)}px)`;
    g.drawImage(ao, 0, 0);
    g.restore();
    const albTex = new CanvasTexture(alb);
    albTex.colorSpace = SRGBColorSpace;
    albTex.anisotropy = 8;

    // Night light map.
    const lk = k / 2;
    const em = document.createElement('canvas');
    em.width = W * lk;
    em.height = D * lk;
    const e = em.getContext('2d')!;
    e.fillStyle = '#000';
    e.fillRect(0, 0, em.width, em.height);
    e.globalCompositeOperation = 'lighter';
    const pool = (x: number, z: number, rad: number, rgb: string, alpha: number) => {
      const cx = (x - X0) * lk;
      const cz = (z - Z0) * lk;
      const gg = e.createRadialGradient(cx, cz, 0, cx, cz, rad * lk);
      gg.addColorStop(0, `rgba(${rgb},${alpha})`);
      gg.addColorStop(1, `rgba(${rgb},0)`);
      e.fillStyle = gg;
      e.fillRect(cx - rad * lk, cz - rad * lk, rad * 2 * lk, rad * 2 * lk);
    };
    const p = new Vector3();
    const t = new Vector3();
    for (let u = 0.004; u < 1; u += 0.0125) {
      this.curve.getPointAt(u, p);
      this.curve.getTangentAt(u, t);
      for (const side of [1, -1]) {
        const x = p.x - t.z * 4.4 * side;
        const z = p.z + t.x * 4.4 * side;
        if (Math.abs(z - (NILE.z0 + NILE.z1) / 2) < 7) continue;
        this.lampSpots.push([x, z]);
        pool(x + t.z * 1.4 * side, z - t.x * 1.4 * side, 5, '255,170,90', 0.75);
      }
    }
    for (const [x, z, s] of this.shopSpots) pool(x + (s - 0.5) * 4, z + 2.6, 2.6 + s * 2, s < 0.8 ? '255,150,70' : '120,200,255', 0.45);
    for (let bx = -144; bx <= 44; bx += 12) for (let bz = -144; bz <= 62; bz += 24) if (r() < 0.6) pool(bx, bz + r() * 12, 3.2, '255,180,110', 0.4);
    for (let x = -165; x < 165; x += 7) {
      pool(x, NILE.z1 + 1.6, 3.6, '255,190,120', 0.6);
      pool(x + 3.5, NILE.z0 - 1.6, 3.6, '255,190,120', 0.5);
    }
    for (const lot of this.lots) {
      const rgb = new Color(lot.accent).toArray().map((v) => Math.round(v * 255)).join(',');
      pool(lot.pos.x, lot.pos.z, lot.b.footprint * 1.1, rgb, 0.5);
    }
    const emTex = new CanvasTexture(em);
    emTex.colorSpace = SRGBColorSpace;

    const geo = new PlaneGeometry(W, D);
    geo.rotateX(-Math.PI / 2);
    geo.translate(X0 + W / 2, 0, Z0 + D / 2);
    this.groundMat = this.lite
      ? new MeshLambertMaterial({ map: albTex, emissiveMap: emTex, emissive: 0xffffff })
      : new MeshStandardMaterial({ map: albTex, emissiveMap: emTex, emissive: 0xffffff, roughness: 0.95, metalness: 0 });
    const ground = new Mesh(geo, this.groundMat);
    ground.receiveShadow = this.tier === 'high';
    this.scene.add(ground);
    // Far ground to the horizon (fog hides the seam).
    const farMat = this.lite ? new MeshLambertMaterial({ color: 0x2a2a30 }) : new MeshStandardMaterial({ color: 0x2a2a30, roughness: 1 });
    this.farGround = new Mesh(new PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2).translate(0, -0.9, 0), farMat);
    this.scene.add(this.farGround);
  }

  private buildRoad(): void {
    const segs = 420;
    const width = 7;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const curb: number[] = [];
    const p = new Vector3();
    const t = new Vector3();
    let len = 0;
    const prev = new Vector3();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      this.curve.getPointAt(u, p);
      this.curve.getTangentAt(u, t);
      if (i) len += prev.distanceTo(p);
      prev.copy(p);
      const nx = -t.z;
      const nz = t.x;
      pos.push(p.x + (nx * width) / 2, 0.04, p.z + (nz * width) / 2, p.x - (nx * width) / 2, 0.04, p.z - (nz * width) / 2);
      uv.push(0, len / 8, 1, len / 8);
      for (const s of [1, -1]) {
        const o = width / 2 + 0.55;
        curb.push(p.x + nx * (o + 0.6) * s, 0.16, p.z + nz * (o + 0.6) * s, p.x + nx * (o - 0.6) * s, 0.16, p.z + nz * (o - 0.6) * s);
      }
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#26262b';
    x.fillRect(0, 0, 128, 256);
    const rr = rng(7);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(${rr() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
      x.fillRect(rr() * 128, rr() * 256, 2, 2);
    }
    x.fillStyle = '#d9d4c4';
    x.fillRect(5, 0, 3, 256);
    x.fillRect(120, 0, 3, 256);
    x.fillStyle = '#e8c35a';
    x.fillRect(61, 0, 2, 256);
    x.fillRect(65, 0, 2, 256);
    x.fillStyle = '#d9d4c4';
    x.fillRect(32, 0, 2, 120);
    x.fillRect(94, 0, 2, 120);
    const tex = new CanvasTexture(c);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    const m = this.lite ? new MeshLambertMaterial({ map: tex }) : new MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.05 });
    const road = new Mesh(g, m);
    road.receiveShadow = this.tier === 'high';
    this.scene.add(road);
    const cg = new BufferGeometry();
    cg.setAttribute('position', new BufferAttribute(new Float32Array(curb), 3));
    const cidx: number[] = [];
    for (let i = 0; i < segs; i++) {
      for (let s = 0; s < 2; s++) {
        const a = i * 4 + s * 2;
        const b = a + 4;
        cidx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    cg.setIndex(cidx);
    cg.computeVertexNormals();
    const cm = this.lite ? new MeshLambertMaterial({ color: 0x8b8578, side: DoubleSide }) : new MeshStandardMaterial({ color: 0x8b8578, roughness: 0.9, side: DoubleSide });
    const cmesh = new Mesh(cg, cm);
    cmesh.receiveShadow = this.tier === 'high';
    this.scene.add(cmesh);
    this.roadLen = len;
  }

  private buildProjects(): void {
    const glows: GlowSpec[] = [];
    const up = new Vector3(0, 1, 0);
    for (const lot of this.lots) {
      const { group, b } = lot;
      group.position.copy(lot.pos);
      group.rotation.y = lot.az;
      for (const m of b.accentMats) {
        this.litInfo.set(m, { c: new Color(lot.accent), night: 1.9, day: 1.0 });
      }
      for (const bm of b.beams) this.beams.push(bm);
      // Giant screen with the project's real screenshot (loaded after init).
      const s = b.screen;
      const sw = s.w;
      const sh = sw * 0.5625;
      const holder = new Group();
      holder.position.set(s.x, s.y, s.z);
      holder.rotation.y = s.ry ?? 0;
      const frame = new Mesh(box(sw + 0.36, sh + 0.36, 0.22, 0, -0.18, -0.13), cityMat(0x1a1c22, this.lite, { roughness: 0.5 }));
      frame.castShadow = this.tier === 'high';
      holder.add(frame);
      const edge = this.litMat(lot.accent, 1.6, 0.9);
      holder.add(new Mesh(merge([box(sw + 0.44, 0.07, 0.05, 0, sh + 0.16, 0), box(sw + 0.44, 0.07, 0.05, 0, -0.23, 0)]), edge));
      lot.screenMat.map = this.placeholderScreen(lot);
      holder.add(new Mesh(new PlaneGeometry(sw, sh).translate(0, sh / 2, 0.005), lot.screenMat));
      const kind = BUILDINGS[lot.slug]?.kind;
      if (s.y > 0.6 && (kind === 'stadium' || kind === 'cake' || kind === 'observatory')) {
        holder.add(new Mesh(merge([box(0.22, s.y, 0.22, -sw * 0.3, -s.y, -0.2), box(0.22, s.y, 0.22, sw * 0.3, -s.y, -0.2)]), cityMat(0x30333a, this.lite)));
      }
      group.add(holder);
      for (const [x, y, z] of b.extraLights) {
        const v = new Vector3(x, y, z).applyAxisAngle(up, lot.az).add(lot.pos);
        const high = y > 12;
        glows.push({ p: [v.x, v.y, v.z], c: high ? 0xff3030 : 0xffb050, s: high ? 0.7 : 1.0, blink: high ? 0.5 + lot.index * 0.07 : 0, day: 0.4 });
      }
      this.scene.add(group);
      lot.sign.position.set(lot.pos.x, b.signY + 0.6, lot.pos.z);
      lot.sign.rotation.y = lot.az;
      this.scene.add(lot.sign);
      this.drawSign(lot);
      group.updateMatrixWorld(true);
      lot.box.setFromObject(group).expandByScalar(0.5);
    }
    this.addGlow(glows);
  }

  private placeholderScreen(lot: Lot): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 288;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 512, 288);
    grd.addColorStop(0, '#0b0f1e');
    grd.addColorStop(1, css(lot.accent) + '55');
    const name = this.opts.projects[lot.index].name;
    drawNeon(c, name, lot.accent, { lang: this.lang });
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 288);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }

  private loadScreens(): void {
    const loader = new TextureLoader();
    const size = this.tier === 'high' ? 1280 : 640;
    for (const lot of this.lots) {
      const img = this.opts.projects[lot.index].image;
      if (!img) continue;
      loader.load(`${img}-${size}.webp`, (tex) => {
        tex.colorSpace = SRGBColorSpace;
        tex.anisotropy = 8;
        const old = lot.screenMat.map;
        lot.screenMat.map = tex;
        lot.screenMat.needsUpdate = true;
        old?.dispose();
        this.disposables.push(tex);
      });
    }
  }

  private drawSign(lot: Lot): void {
    const name = this.opts.projects[lot.index].name;
    const n = String(this.lots.length).padStart(2, '0');
    drawNeon(lot.signCanvas, name, lot.accent, { lang: this.lang, panel: true, day: this.dayTarget > 0.5, sub: `${String(lot.index + 1).padStart(2, '0')} / ${n}` });
    lot.signTex.needsUpdate = true;
  }

  private buildLandmarks(): void {
    const glows: GlowSpec[] = [];
    const up = new Vector3(0, 1, 0);
    const shadows = this.tier === 'high';
    // --- Signal Tower (hero): setback glass shaft, lit crown, antenna, searchlights, the neon name.
    const T = this.towerPos;
    const tg = new Group();
    tg.position.copy(T);
    tg.rotation.y = this.azBase;
    const tb = cityMat(0x2e3446, this.lite, { glass: true, roughness: 0.3, metalness: 0.4 });
    const stone = cityMat(0xcfc6b6, this.lite, { windows: true });
    const parts: [BufferGeometry, Material][] = [
      [box(9.5, 5, 8.5), stone],
      [box(6.4, 22, 6.4, 0, 5), tb],
      [box(5.2, 8, 5.2, 0, 27), tb],
      [box(3.6, 3, 3.6, 0, 35), tb],
      [cyl(0.1, 0.22, 7, 6, 0, 38), cityMat(0x30333a, this.lite)],
    ];
    for (const [g, m] of parts) {
      const mesh = new Mesh(g, m);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      tg.add(mesh);
    }
    const crown = this.litMat(0x5ff4ff, 2.2, 1.0);
    const bars = (w: number, y: number, t: number) => [box(w, t, t, 0, y, w / 2), box(w, t, t, 0, y, -w / 2), box(t, t, w, w / 2, y, 0), box(t, t, w, -w / 2, y, 0)];
    tg.add(new Mesh(merge([...bars(6.6, 27, 0.18), ...bars(5.4, 35, 0.16), ...bars(3.8, 38, 0.14)]), crown));
    glows.push({ p: [T.x, 45.2, T.z], c: 0xff2a2a, s: 1.1, blink: 0.3, day: 0.6 });
    this.heroCanvas = document.createElement('canvas');
    this.heroCanvas.width = 1024;
    this.heroCanvas.height = 512;
    this.heroTex = new CanvasTexture(this.heroCanvas);
    this.heroTex.colorSpace = SRGBColorSpace;
    this.heroTex.anisotropy = 4;
    this.disposables.push(this.heroTex);
    this.heroSignMat = new MeshBasicMaterial({ map: this.heroTex, transparent: true, depthWrite: false, toneMapped: false });
    const hs = new Mesh(new PlaneGeometry(12, 6), this.heroSignMat);
    hs.position.set(0, 17.5, 3.35);
    hs.renderOrder = 8;
    tg.add(hs);
    this.scene.add(tg);
    this.drawHeroSign();
    for (const col of [0x5ff4ff, 0xe290ff]) {
      const cone = new ConeGeometry(3.4, 140, 24, 1, true);
      cone.translate(0, -70, 0);
      cone.rotateX(Math.PI);
      const bm = beamMat(col, 0.2);
      this.beams.push({ mat: bm, night: 0.2, day: 0 });
      const m = new Mesh(cone, bm);
      m.position.set(T.x, 38, T.z);
      m.renderOrder = 5;
      m.frustumCulled = false;
      this.searchlights.push(m);
      this.scene.add(m);
    }

    // --- Cairo Tower on Gezira island.
    const cx = -18;
    const cz = (NILE.z0 + NILE.z1) / 2;
    const isl = new Mesh(new CylinderGeometry(1, 1.15, 0.6, 32).scale(13, 1, 3.2).translate(cx, 0.05, cz), cityMat(0x4d6a3b, this.lite));
    isl.receiveShadow = true;
    this.scene.add(isl);
    const ct = cairoTowerGeo();
    const lat = document.createElement('canvas');
    lat.width = 128;
    lat.height = 512;
    const lg = lat.getContext('2d')!;
    lg.fillStyle = '#000';
    lg.fillRect(0, 0, 128, 512);
    lg.strokeStyle = '#fff';
    lg.lineWidth = 3;
    for (let i = -16; i < 40; i++) {
      lg.beginPath();
      lg.moveTo(i * 16, 0);
      lg.lineTo(i * 16 + 256, 512);
      lg.moveTo(i * 16, 0);
      lg.lineTo(i * 16 - 256, 512);
      lg.stroke();
    }
    const latTex = new CanvasTexture(lat);
    latTex.wrapS = latTex.wrapT = RepeatWrapping;
    latTex.repeat.set(3, 2);
    this.disposables.push(latTex);
    this.cairoMat = this.lite
      ? new MeshLambertMaterial({ color: 0xcdbfa8, emissive: 0xff7a3a, emissiveMap: latTex })
      : new MeshStandardMaterial({ color: 0xb9ab94, emissive: 0xff7a3a, emissiveMap: latTex, roughness: 0.8 });
    const shaft = new Mesh(ct.shaft.translate(cx, 0.3, cz), this.cairoMat);
    shaft.castShadow = shadows;
    const deck = new Mesh(ct.deck.translate(cx, 0.3, cz), cityMat(0xd8cdb8, this.lite));
    deck.castShadow = shadows;
    this.scene.add(shaft, deck);
    this.scene.add(new Mesh(new TorusGeometry(2.12, 0.1, 6, 24).rotateX(Math.PI / 2).translate(cx, 27.7, cz), this.litMat(0x5ff4ff, 2.4, 0.8)));
    glows.push({ p: [cx, 35, cz], c: 0xff2a2a, s: 1.0, blink: 0.7, day: 0.6 });

    // --- Mosques with lit minaret balconies (green, as across Cairo at night).
    const mosqueStone = cityMat(0xe2d3b5, this.lite);
    const ringMat = this.litMat(0x5cff9a, 2.4, 0.7);
    this.mosqueSpots.forEach(([x, z], i) => {
      const mg = mosqueGeo(i % 2 ? 1 : 2);
      const rot = (i * 1.3) % (Math.PI * 2);
      const body = new Mesh(mg.body, mosqueStone);
      body.position.set(x, 0, z);
      body.rotation.y = rot;
      body.castShadow = shadows;
      body.receiveShadow = true;
      const rings = new Mesh(mg.rings, ringMat);
      rings.position.copy(body.position);
      rings.rotation.y = rot;
      this.scene.add(body, rings);
      for (const [tx, ty, tz] of mg.tips) {
        const v = new Vector3(tx, ty, tz).applyAxisAngle(up, rot);
        glows.push({ p: [x + v.x, ty, z + v.z], c: 0x6dffa8, s: 0.8, day: 0.1 });
      }
    });

    // --- Pyramids in the desert, with a night light show.
    this.pyramidMat = cityMat(0xd9b37a, this.lite, { roughness: 0.95 });
    for (const [x, z, s] of [[70, -12, 16], [86, 4, 12.5], [76, 20, 7]] as const) {
      const pg = new ConeGeometry(s * 0.72, s, 4, 1);
      pg.rotateY(Math.PI / 4);
      pg.translate(x, s / 2, z);
      const pm = new Mesh(pg, this.pyramidMat);
      pm.castShadow = shadows;
      pm.receiveShadow = true;
      this.scene.add(pm);
    }
    [0x5ff4ff, 0xe290ff, 0xffc36b].forEach((col, i) => {
      const cone = new ConeGeometry(4, 34, 20, 1, true);
      cone.translate(0, -17, 0);
      cone.rotateX(Math.PI);
      const bm = beamMat(col, 0.28);
      this.beams.push({ mat: bm, night: 0.28, day: 0 });
      const m = new Mesh(cone, bm);
      m.position.set(64 + i * 9, 0.2, 2 + i * 4);
      m.renderOrder = 5;
      this.showBeams.push(m);
      this.scene.add(m);
    });
    this.addGlow(glows);
  }

  private drawHeroSign(): void {
    const c = this.heroCanvas;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    const [en, ar] = this.opts.heroSign;
    const main = this.lang === 'ar' ? ar : en;
    const alt = this.lang === 'ar' ? en : ar;
    const top = document.createElement('canvas');
    top.width = 1024;
    top.height = 300;
    drawNeon(top, main, 0x5ff4ff, { lang: this.lang });
    const bot = document.createElement('canvas');
    bot.width = 1024;
    bot.height = 210;
    drawNeon(bot, alt, 0xe290ff, { lang: this.lang === 'ar' ? 'en' : 'ar' });
    g.drawImage(top, 0, 0);
    g.drawImage(bot, 0, 290);
    this.heroTex.needsUpdate = true;
  }

  private buildNile(r: () => number): void {
    const g = new PlaneGeometry(1600, NILE.z1 - NILE.z0 + 0.4, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.06, (NILE.z0 + NILE.z1) / 2);
    this.scene.add(new Mesh(g, this.water));
    const glows: GlowSpec[] = [];
    const deckMat = cityMat(0x7d7569, this.lite);
    for (const bx of [-50, 26]) {
      const parts = [box(5, 0.7, NILE.z1 - NILE.z0 + 8, bx, 1.3, (NILE.z0 + NILE.z1) / 2), box(5.4, 0.5, 0.25, bx, 2, NILE.z0 - 4), box(5.4, 0.5, 0.25, bx, 2, NILE.z1 + 4)];
      for (let z = NILE.z0 + 1.5; z < NILE.z1; z += 3.4) parts.push(box(0.9, 1.4, 1.2, bx, 0, z));
      const bridge = new Mesh(merge(parts), deckMat);
      bridge.castShadow = this.tier === 'high';
      bridge.receiveShadow = true;
      this.scene.add(bridge);
      for (let z = NILE.z0 - 3; z <= NILE.z1 + 3; z += 2.6) for (const s of [-2.4, 2.4]) glows.push({ p: [bx + s, 3, z], c: 0xffc78a, s: 0.5, day: 0.05 });
    }
    for (let x = -160; x < 160; x += 7) {
      glows.push({ p: [x, 3.2, NILE.z1 + 1.6], c: 0xffc78a, s: 0.5, day: 0.05 });
      glows.push({ p: [x + 3.5, 3.2, NILE.z0 - 1.6], c: 0xffc78a, s: 0.5, day: 0.05 });
    }
    this.addGlow(glows);
    // Feluccas drifting on the Nile.
    const n = this.tier === 'high' ? 12 : 7;
    const fm = cityMat(0xffffff, this.lite, { vertexColors: true });
    fm.side = DoubleSide;
    const boats = new InstancedMesh(feluccaGeo(), fm, n);
    boats.castShadow = this.tier === 'high';
    boats.frustumCulled = false;
    const data = Array.from({ length: n }, (_, i) => ({ x: -120 + (i / n) * 240 + r() * 10, z: NILE.z0 + 2 + r() * (NILE.z1 - NILE.z0 - 4), v: (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), ph: r() * 10 }));
    this.scene.add(boats);
    const lights = glowPoints(this.glowTex, data.map(() => ({ p: [0, 0, 0] as [number, number, number], c: 0xffb35c, s: 0.6, day: 0 })));
    this.glowSets.push(lights);
    this.scene.add(lights);
    this.boats = { mesh: boats, lights, data };
  }

  private buildStreetLife(r: () => number): void {
    const n = this.lampSpots.length;
    const poles = new InstancedMesh(lampGeo(), cityMat(0x2c2f36, this.lite), n);
    poles.frustumCulled = false;
    const glows: GlowSpec[] = [];
    const t = new Vector3();
    const p = new Vector3();
    this.lampSpots.forEach(([x, z], i) => {
      const u = this.nearestU(x, z);
      this.curve.getPointAt(u, p);
      // Arm points towards the road.
      const ang = Math.atan2(-(p.z - z), p.x - x);
      this.dummy.position.set(x, 0, z);
      this.dummy.rotation.set(0, ang, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      poles.setMatrixAt(i, this.dummy.matrix);
      glows.push({ p: [x + Math.cos(ang) * 0.8, 3.3, z - Math.sin(ang) * 0.8], c: 0xffc27a, s: 0.55, day: 0.04 });
    });
    poles.castShadow = this.tier === 'high';
    this.scene.add(poles);
    this.addGlow(glows);
    // Palms: along the road, the corniche, parks and Gezira.
    const spots: [number, number, number][] = [];
    for (let u = 0.01; u < 0.99; u += 0.0125) {
      this.curve.getPointAt(u + 0.006, p);
      this.curve.getTangentAt(u + 0.006, t);
      for (const side of [1, -1]) {
        const x = p.x - t.z * 5.6 * side;
        const z = p.z + t.x * 5.6 * side;
        if (Math.abs(z - (NILE.z0 + NILE.z1) / 2) < 8 || !this.isFree(x, z, 0.6)) continue;
        if (r() < 0.75) spots.push([x, z, 0.85 + r() * 0.4]);
      }
    }
    for (let x = -150; x < 150; x += 5 + r() * 4) {
      spots.push([x, NILE.z1 + 2.8, 0.9 + r() * 0.5]);
      if (r() < 0.6) spots.push([x + 2, NILE.z0 - 2.8, 0.9 + r() * 0.5]);
    }
    for (const [x, z] of this.parks) for (let k = 0; k < 3; k++) spots.push([x + (r() - 0.5) * 3.4, z + (r() - 0.5) * 3.4, 0.7 + r() * 0.4]);
    for (let k = 0; k < 14; k++) spots.push([-18 + (r() - 0.5) * 22, (NILE.z0 + NILE.z1) / 2 + (r() - 0.5) * 4, 0.7 + r() * 0.3]);
    const palms = new InstancedMesh(palmGeo(), cityMat(0xffffff, this.lite, { vertexColors: true }), spots.length);
    palms.frustumCulled = false;
    spots.forEach(([x, z, s], i) => {
      this.dummy.position.set(x, 0, z);
      this.dummy.rotation.set(0, r() * Math.PI * 2, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      palms.setMatrixAt(i, this.dummy.matrix);
    });
    palms.castShadow = this.tier === 'high';
    this.scene.add(palms);
  }

  private buildCars(r: () => number): void {
    const n = this.tier === 'high' ? 60 : this.tier === 'low' ? 34 : 22;
    const lanes = [1.0, 2.6, -1.0, -2.6];
    const data: Car[] = Array.from({ length: n }, () => {
      const lane = lanes[Math.floor(r() * 4)];
      return { t: r(), speed: (5 + r() * 4) * (lane > 0 ? 1 : -1), lane };
    });
    const body = new InstancedMesh(carGeo(), cityMat(0xffffff, this.lite, { vertexColors: true, roughness: 0.4, metalness: 0.3 }), n);
    const cols = [0xf2f2f2, 0xf2f2f2, 0x1d1f24, 0xb8bcc4, 0x9b2a2a, 0x2a4b8a, 0xe8c547, 0xf2f2f2];
    const c = new Color();
    for (let i = 0; i < n; i++) body.setColorAt(i, c.set(cols[Math.floor(r() * cols.length)]));
    body.castShadow = this.tier === 'high';
    const head = new InstancedMesh(merge([box(0.08, 0.14, 0.18, 0.86, 0.3, 0.26), box(0.08, 0.14, 0.18, 0.86, 0.3, -0.26)]), this.litMat(0xfff3d6, 4, 1.2), n);
    const tail = new InstancedMesh(merge([box(0.08, 0.12, 0.2, -0.86, 0.32, 0.26), box(0.08, 0.12, 0.2, -0.86, 0.32, -0.26)]), this.litMat(0xff2a2a, 3.2, 0.9), n);
    const tg = new PlaneGeometry(1, 1);
    tg.rotateX(-Math.PI / 2);
    const trailR = new InstancedMesh(tg, trailMat(0xff3a2a, 0.9), n);
    const trailW = new InstancedMesh(tg.clone(), trailMat(0xffe7b8, 0.45), n);
    for (const m of [body, head, tail, trailR, trailW]) m.frustumCulled = false;
    trailR.renderOrder = trailW.renderOrder = 4;
    this.scene.add(body, head, tail, trailR, trailW);
    this.cars = { body, head, tail, trailR, trailW, data };
  }

  private buildHighlight(): void {
    const cone = new ConeGeometry(2.4, 120, 24, 1, true);
    cone.translate(0, -60, 0);
    cone.rotateX(Math.PI);
    this.activeBeamMat = beamMat(0x5ff4ff, 0.3);
    this.activeBeam = new Mesh(cone, this.activeBeamMat);
    this.activeBeam.renderOrder = 5;
    this.activeBeam.visible = false;
    this.activeBeam.frustumCulled = false;
    this.scene.add(this.activeBeam);
    this.activeRingMat = new MeshBasicMaterial({ color: 0x5ff4ff, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false });
    this.activeRing = new Mesh(new TorusGeometry(1, 0.03, 6, 64).rotateX(Math.PI / 2), this.activeRingMat);
    this.activeRing.visible = false;
    this.scene.add(this.activeRing);
  }

  private buildPost(): void {
    if (this.lite) return;
    const high = this.tier === 'high';
    const composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: this.fx.includes('msaa') ? 4 : 0 });
    composer.addPass(new RenderPass(this.scene, this.camera));
    composer.addPass(new EffectPass(this.camera, new SanitizeEffect()));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.25, intensity: 1.0, radius: 0.68, levels: high ? 7 : 5 });
    if (high && this.dbg.tilt) {
      this.tilt = new TiltShiftEffect({ focusArea: 0.72, feather: 0.3, offset: 0.02, kernelSize: KernelSize.SMALL, resolutionScale: 0.5 });
      composer.addPass(new EffectPass(this.camera, this.tilt));
    }
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.58 });
    const noise = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SCREEN });
    noise.blendMode.opacity.value = 0.045;
    // SanitizeEffect last again: no NaN/Inf/negative ever reaches FXAA or the screen, and alpha is forced to 1.
    const fin = this.dbg.bloom ? [this.bloom, tone, vignette, noise, new SanitizeEffect()] : [tone, vignette, noise, new SanitizeEffect()];
    composer.addPass(new EffectPass(this.camera, ...fin));
    if (high && this.dbg.fxaa) composer.addPass(new EffectPass(this.camera, new FXAAEffect()));
    composer.setSize(this.width, this.height, false);
    this.composer = composer;
  }

  /* ---------------------------------------------------------------- per frame */

  private frame(dt: number, time: number): void {
    U.uTime.value = time;
    if (this.intro < 1) {
      this.intro = MathUtils.clamp(this.intro + Math.max(dt, this.realDt) / 3.8, 0, 1);
      U.uRise.value = smooth(this.intro * 1.35);
      U.uOrigin.value = [this.towerPos.x, this.towerPos.z];
      this.lots.forEach((lot, i) => {
        const k = smooth((this.intro - 0.3 - i * 0.035) * 2.4);
        lot.group.scale.y = Math.max(0.001, k);
        lot.sign.visible = k > 0.98;
      });
      const late = this.intro > 0.82;
      if (this.tanks) this.tanks.visible = late;
      if (this.acs) this.acs.visible = late;
      if (this.antennas) this.antennas.visible = late;
    }
    const litIntro = this.playIntro ? smooth((this.intro - 0.45) * 2.2) : 1;
    if (Math.abs(this.dayP - this.dayTarget) > 0.0005) {
      const was = this.dayP > 0.5;
      this.dayP = damp(this.dayP, this.dayTarget, 1.5, dt);
      if (Math.abs(this.dayP - this.dayTarget) < 0.002) this.dayP = this.dayTarget;
      this.applyTheme(this.dayP);
      if (was !== this.dayP > 0.5) for (const lot of this.lots) this.drawSign(lot);
    }
    // Windows switch on one by one as the sun goes down.
    U.uLit.value = litIntro * MathUtils.clamp(1.25 - this.dayP * 1.6, 0, 1);

    // Scroll -> path progress: frame-rate independent exponential smoothing, plus a speed cap so a burst of
    // wheel input glides through the city instead of jumping (max 2 stations per second).
    {
      const next = damp(this.u, this.uTarget, 2.4, dt);
      const cap = (this.intro < 1 || this.explore ? 50 : 2) * Math.max(dt, 1 / 240);
      this.u += MathUtils.clamp(next - this.u, -cap, cap);
    }
    this.pointerS.x = damp(this.pointerS.x, this.pointer.x, 2.5, dt);
    this.pointerS.y = damp(this.pointerS.y, this.pointer.y, 2.5, dt);
    this.updateCamera(dt, time);
    this.updateLots(dt, time);
    this.updateCars(dt);
    this.updateFx(dt, time);
    if (!this.dbg.atmos) {
      for (const m of this.searchlights) m.visible = false;
      for (const m of this.showBeams) m.visible = false;
      for (const g of this.glowSets) g.visible = false;
      for (const m of this.beamMeshes) m.visible = false;
      this.activeBeam.visible = false;
    }
    if (this.composer && !this.dbg.raw) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    this.frames++;
    this.fpsN++;
    const nowMs = performance.now();
    if (nowMs - this.fpsT > 500) {
      this.fps = Math.round((this.fpsN * 1000) / (nowMs - this.fpsT));
      this.fpsN = 0;
      this.fpsT = nowMs;
    }
    if (this.frames === 40 || (this.frames === 80 && this.postDropped)) this.checkHealth();
  }

  private dir(az: number, el: number, dist: number): Vector3 {
    return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist);
  }

  private computeKeys(): void {
    const aspect = this.width / this.height;
    const portrait = aspect < 0.8;
    const n = this.lots.length;
    const keys: Key[] = [];
    let hsx = 0;
    let hsy = 0;
    if (this.heroSide === 'left') hsx = 0.2;
    else if (this.heroSide === 'right') hsx = -0.2;
    else if (this.heroSide === 'top') hsy = -0.26;
    const T = this.towerPos;
    const heroTgt = portrait ? new Vector3(T.x, 19, T.z) : new Vector3(T.x - 18 * Math.sign(this.azBase), 21, T.z);
    const heroDist = portrait ? 125 : aspect < 1.2 ? 175 : 165;
    keys.push({ tgt: heroTgt, pos: heroTgt.clone().add(this.dir(this.azBase + 0.05 * Math.sign(this.azBase), (portrait ? 13 : 9.5) * DEG, heroDist)), sx: hsx, sy: hsy });
    for (let i = 0; i < n; i++) {
      const lot = this.lots.find((l) => l.index === i)!;
      const side = this.sides[i];
      const sx = side === 'left' ? 0.21 : side === 'right' ? -0.21 : 0;
      const sy = side === 'bottom' ? 0.21 : 0;
      const tgt = new Vector3(lot.pos.x, lot.b.focusY, lot.pos.z);
      const dist = MathUtils.clamp(lot.b.height * 1.55 + 30, 40, 70) * (portrait ? 1.5 : aspect < 1.2 ? 1.22 : 1);
      const el = (lot.b.height > 15 ? 25 : 30) * DEG;
      keys.push({ tgt, pos: tgt.clone().add(this.dir(lot.az, el, dist)), sx, sy });
    }
    const endTgt = new Vector3(0, 4, -8);
    keys.push({ tgt: endTgt, pos: endTgt.clone().add(this.dir(this.azBase - 0.15 * Math.sign(this.azBase), 34 * DEG, portrait ? 215 : 165)), sx: 0, sy: portrait ? 0.06 : 0 });
    this.keys = keys;
    this.keysDirty = false;
  }

  private cr(out: Vector3, p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number): Vector3 {
    const t2 = t * t;
    const t3 = t2 * t;
    const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    return out.set(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z));
  }

  private updateCamera(dt: number, time: number): void {
    if (this.keysDirty) this.computeKeys();
    const K = this.keys;
    const last = K.length - 1;
    const s = MathUtils.clamp(this.u + 1, 0, last);
    const i = Math.min(Math.floor(s), last - 1);
    const a = s - i;
    const e = easeInOut(a);
    const k = (j: number) => K[MathUtils.clamp(j, 0, last)];
    const pos = this.cr(new Vector3(), k(i - 1).pos, k(i).pos, k(i + 1).pos, k(i + 2).pos, e);
    const tgt = this.cr(new Vector3(), k(i - 1).tgt, k(i).tgt, k(i + 1).tgt, k(i + 2).tgt, e);
    let sx = MathUtils.lerp(k(i).sx, k(i + 1).sx, e);
    let sy = MathUtils.lerp(k(i).sy, k(i + 1).sy, e);
    // Between two stops the camera rises and pulls back: a crane move, not a slide.
    if (i >= 1 && i < last - 1) {
      const sw = Math.sin(Math.PI * a);
      pos.add(this.tmp.copy(pos).sub(tgt).multiplyScalar(0.22 * sw));
      pos.y += 6 * sw;
    }
    // Finale: a slow drift around the city.
    if (s > last - 1) {
      const w = smooth((s - (last - 1)) * 1.2);
      const d = this.tmp.copy(pos).sub(tgt);
      d.applyAxisAngle(new Vector3(0, 1, 0), Math.sin(time * 0.05) * 0.22 * w);
      pos.copy(tgt).add(d);
    }
    // Intro: start high above and spiral down into the hero view.
    if (this.intro < 1) {
      const ip = easeInOut(this.intro);
      const ipos = tgt.clone().add(this.dir(this.azBase + 0.9 * Math.sign(this.azBase), 68 * DEG, 260));
      pos.lerpVectors(ipos, pos, ip);
    }
    if (this.explore) {
      tgt.copy(this.orbit.tgt);
      pos.copy(this.orbit.tgt).add(this.dir(this.orbit.az, this.orbit.el, this.orbit.dist));
      sx = 0;
      sy = 0;
    } else {
      const d = pos.distanceTo(tgt);
      const right = this.tmp.set(Math.cos(this.azBase), 0, -Math.sin(this.azBase));
      pos.addScaledVector(right, this.pointerS.x * d * 0.03);
      pos.y += this.pointerS.y * d * 0.02;
    }
    if (this.firstCam) {
      this.camPos.copy(pos);
      this.camTgt.copy(tgt);
      this.camSX = sx;
      this.camSY = sy;
      this.firstCam = false;
    } else {
      const l = 3.6;
      const px = this.camPos.x;
      const py = this.camPos.y;
      const pz = this.camPos.z;
      this.camPos.x = damp(this.camPos.x, pos.x, l, dt);
      this.camPos.y = damp(this.camPos.y, pos.y, l, dt);
      this.camPos.z = damp(this.camPos.z, pos.z, l, dt);
      // clamp camera speed (world units / s) outside the intro and explore mode
      if (this.intro >= 1 && !this.explore) {
        const mx = 45 * Math.max(dt, 1 / 240);
        const dx = this.camPos.x - px;
        const dy = this.camPos.y - py;
        const dz = this.camPos.z - pz;
        const dl = Math.hypot(dx, dy, dz);
        if (dl > mx) {
          const k = mx / dl;
          this.camPos.set(px + dx * k, py + dy * k, pz + dz * k);
        }
      }
      this.camTgt.x = damp(this.camTgt.x, tgt.x, l, dt);
      this.camTgt.y = damp(this.camTgt.y, tgt.y, l, dt);
      this.camTgt.z = damp(this.camTgt.z, tgt.z, l, dt);
      this.camSX = damp(this.camSX, sx, 3, dt);
      this.camSY = damp(this.camSY, sy, 3, dt);
    }
    this.settle = this.camPos.distanceTo(pos) + Math.abs(this.u - this.uTarget) * 10 + Math.abs(this.camSX - sx) * 50;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTgt);
    if (this.dbg.offset && (Math.abs(this.camSX) > 0.001 || Math.abs(this.camSY) > 0.001)) {
      this.camera.setViewOffset(this.width, this.height, -this.camSX * this.width, this.camSY * this.height, this.width, this.height);
    } else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    if (this.tilt) {
      const dist = this.camPos.distanceTo(this.camTgt);
      this.tilt.focusArea = this.explore ? 0.95 : MathUtils.clamp(0.55 + dist / 400, 0.62, 0.9);
      this.tilt.offset = -this.camSY * 0.9;
    }
    if (this.key.castShadow) {
      const snap = 8; // move the shadow frustum in whole 8-unit steps so shadow texels never crawl
      const tx = Math.round(this.camTgt.x / snap) * snap;
      const tz = Math.round(this.camTgt.z / snap) * snap;
      if (tx !== this.key.target.position.x || tz !== this.key.target.position.z) {
        this.key.target.position.set(tx, 0, tz);
        this.key.position.copy(this.key.target.position).add(this.keyDir);
      }
    }
  }

  private updateLots(dt: number, time: number): void {
    const night = 1 - this.dayP;
    for (const lot of this.lots) {
      const target = lot.index === this.active ? 1 : lot.index === this.hover ? 0.7 : 0;
      lot.glow = damp(lot.glow, target, 5, dt);
      const gain = MathUtils.lerp(1.0, 1.9, night) + lot.glow * MathUtils.lerp(0.4, 1.6, night);
      for (const m of lot.b.accentMats) m.color.setHex(lot.accent).multiplyScalar(gain);
      lot.signMat.color.setScalar(MathUtils.lerp(1, 1.45, night) + lot.glow * 0.5 * night);
      lot.sign.scale.setScalar(1 + lot.glow * 0.08);
      lot.sign.position.y = lot.b.signY + 0.6 + lot.glow * 0.5 + Math.sin(time * 1.6 + lot.index) * 0.08;
      lot.screenMat.color.setScalar(MathUtils.lerp(1.0, 1.08, night) + lot.glow * 0.12);
    }
    const act = this.lots.find((l) => l.index === this.active);
    this.activeBeam.visible = !!act && night > 0.05;
    this.activeRing.visible = !!act;
    if (act) {
      this.activeBeam.position.set(act.pos.x, act.b.height + 0.4, act.pos.z);
      this.activeBeamMat.uniforms['uColor'].value.setHex(act.accent);
      this.activeBeamMat.uniforms['uOpacity'].value = 0.3 * night * act.glow;
      const rr = act.b.footprint * 0.95 + Math.sin(time * 2.2) * 0.25;
      this.activeRing.position.set(act.pos.x, 0.22, act.pos.z);
      this.activeRing.scale.set(rr, 1, rr);
      this.activeRingMat.color.setHex(act.accent).multiplyScalar(MathUtils.lerp(0.9, 2.2, night));
      this.activeRingMat.opacity = 0.85 * act.glow;
    }
  }

  private updateCars(dt: number): void {
    const { body, head, tail, trailR, trailW, data } = this.cars;
    const p = this.tmp;
    const t = this.tmp2;
    data.forEach((c, i) => {
      c.t = (c.t + (c.speed * dt) / this.roadLen + 1) % 1;
      this.curve.getPointAt(c.t, p);
      this.curve.getTangentAt(c.t, t);
      const x = p.x - t.z * c.lane;
      const z = p.z + t.x * c.lane;
      const yaw = Math.atan2(-t.z, t.x) + (c.speed < 0 ? Math.PI : 0);
      this.dummy.position.set(x, 0.12, z);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      body.setMatrixAt(i, this.dummy.matrix);
      head.setMatrixAt(i, this.dummy.matrix);
      tail.setMatrixAt(i, this.dummy.matrix);
      const fx = Math.cos(yaw);
      const fz = -Math.sin(yaw);
      const L = 4.2;
      this.dummy.position.set(x - fx * (0.85 + L / 2), 0.09, z - fz * (0.85 + L / 2));
      this.dummy.rotation.set(0, yaw + Math.PI, 0);
      this.dummy.scale.set(L, 1, 0.75);
      this.dummy.updateMatrix();
      trailR.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(x + fx * 2.25, 0.08, z + fz * 2.25);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(2.8, 1, 1.4);
      this.dummy.updateMatrix();
      trailW.setMatrixAt(i, this.dummy.matrix);
    });
    for (const m of [body, head, tail, trailR, trailW]) m.instanceMatrix.needsUpdate = true;
  }

  private updateFx(dt: number, time: number): void {
    const night = 1 - this.dayP;
    this.searchlights.forEach((m, i) => {
      const a = time * 0.35 + i * Math.PI;
      m.rotation.set(0.42 * Math.cos(a), 0, 0.42 * Math.sin(a) * (i ? 1 : -1));
      m.visible = night > 0.02 && this.intro > 0.85;
    });
    this.showBeams.forEach((m, i) => {
      m.rotation.set(0.25 * Math.sin(time * 0.4 + i), 0, 0.5 + 0.3 * Math.sin(time * 0.3 + i * 2));
      m.visible = night > 0.02;
    });
    const hue = (time * 0.04) % 1;
    this.pyramidMat.emissive.setHSL(hue, 0.8, 0.5).multiplyScalar(0.12 * night);
    this.cairoMat.emissive.setHSL((hue + 0.5) % 1, 0.7, 0.5).multiplyScalar(0.55 * night);
    const { mesh, lights, data } = this.boats;
    const lp = lights.geometry.getAttribute('position') as BufferAttribute;
    data.forEach((b, i) => {
      b.x += b.v * dt;
      if (b.x > 150) b.x = -150;
      if (b.x < -150) b.x = 150;
      const bob = Math.sin(time * 1.2 + b.ph) * 0.06;
      this.dummy.position.set(b.x, 0.1 + bob, b.z);
      this.dummy.rotation.set(Math.sin(time + b.ph) * 0.04, b.v > 0 ? 0 : Math.PI, Math.sin(time * 0.8 + b.ph) * 0.03);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      lp.setXYZ(i, b.x + (b.v > 0 ? -1.3 : 1.3), 0.9 + bob, b.z);
    });
    mesh.instanceMatrix.needsUpdate = true;
    lp.needsUpdate = true;
    if (this.heroSignMat) {
      let on = 1;
      if (this.intro < 0.78) on = 0;
      else if (this.intro < 0.97) on = Math.sin(time * 47) > 0.1 ? 1 : 0.12;
      this.heroSignMat.opacity = on;
      this.heroSignMat.color.setScalar(MathUtils.lerp(1, 1.7, night));
    }
  }

  /** Night (0) -> dusk -> day (1): the theme switch plays as a sunset / sunrise. */
  private applyTheme(p: number): void {
    const e = smooth(p);
    const night = 1 - e;
    U.uNight.value = night;
    const su = this.sky.uniforms;
    ramp(su['uTop'].value, 0x050a24, 0x2b2c63, 0x3f7fdc, e);
    ramp(su['uHorizon'].value, 0x24144c, 0xff8a5c, 0xa8c0da, e);
    ramp(su['uHaze'].value, 0x7a2a6e, 0xff5a3a, 0x4a3820, e);
    su['uStars'].value = MathUtils.clamp(1 - e * 1.8, 0, 1);
    // Fog = the sky right at the horizon, so the city melts into the glow without a seam.
    this.fog.color.copy(su['uHaze'].value).multiplyScalar(0.9).add(su['uHorizon'].value);
    this.fog.density = MathUtils.lerp(0.0064, 0.0021, e);
    const az = (MathUtils.lerp(196, 55, e) * Math.sign(this.azBase || 1)) * DEG + this.azBase;
    const el = (e < 0.5 ? MathUtils.lerp(5, 1.5, e * 2) : MathUtils.lerp(1.5, 34, (e - 0.5) * 2)) * DEG;
    this.keyDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(140);
    this.key.position.copy(this.key.target.position).add(this.keyDir);
    su['uSunDir'].value = [this.keyDir.x, this.keyDir.y, this.keyDir.z];
    ramp(su['uSunCol'].value, 0xdfe8ff, 0xff7a3a, 0xffe2b0, e);
    const lam = this.lite ? 0.85 : 1;
    ramp(this.key.color, 0x9ab0ff, 0xff9a5a, 0xffdcae, e);
    this.key.intensity = MathUtils.lerp(1.1, 2.7, e) * lam * (e > 0.3 && e < 0.7 ? 0.8 : 1);
    ramp(this.hemi.color, 0x3b4c9a, 0x9a6aa0, 0xcfe0ff, e);
    ramp(this.hemi.groundColor, 0x5a3418, 0x6a3a30, 0xb59a78, e);
    this.hemi.intensity = MathUtils.lerp(0.8, 1.15, e) * lam;
    const wu = this.water.uniforms;
    ramp(wu['uDeep'].value, 0x040c18, 0x2a2440, 0x2c6f86, e);
    ramp(wu['uShallow'].value, 0x0a2232, 0x5a3a4a, 0x4a9aa8, e);
    ramp(wu['uSky'].value, 0x120e2c, 0xff8a5c, 0x8fc0e8, e);
    wu['fogColor'].value.copy(this.fog.color);
    wu['fogDensity'].value = this.fog.density;
    if (this.groundMat) this.groundMat.emissiveIntensity = night * 1.5;
    if (this.farGround) ramp((this.farGround.material as MeshStandardMaterial).color, 0x2a2a30, 0x6a5a50, 0xc9ab80, e);
    for (const m of this.lit) {
      const info = this.litInfo.get(m)!;
      m.color.copy(info.c).multiplyScalar(MathUtils.lerp(info.day, info.night, night));
    }
    for (const b of this.beams) b.mat.uniforms['uOpacity'].value = MathUtils.lerp(b.day, b.night, night);
    for (const g of this.glowSets) (g.material as ShaderMaterial).uniforms['uGain'].value = this.lite ? 1.3 : 1;
    if (this.bloom) this.bloom.intensity = MathUtils.lerp(0.3, 1.0, night);
  }
}
