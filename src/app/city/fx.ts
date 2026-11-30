/**
 * Signal City v2: shared shader patches, materials and canvas textures.
 * Everything is procedural: no model or texture files besides the project screenshots.
 */
import {
  AdditiveBlending,
  BackSide,
  CanvasTexture,
  Color,
  DoubleSide,
  Material,
  MathUtils,
  MeshLambertMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
} from 'three';

export const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const smooth = (x: number) => {
  const t = MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - MathUtils.clamp(t, 0, 1), 3);
export const damp = (a: number, b: number, lambda: number, dt: number) => MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt));

/** Shared uniforms for every patched material (one object, so a theme change is a single write). */
export const U = {
  uNight: { value: 1 }, // 0 day .. 1 night
  uLit: { value: 1 }, // share of windows switched on (intro + dusk wave)
  uRise: { value: 1 }, // intro: buildings growing out of the ground
  uTime: { value: 0 },
  uOrigin: { value: [0, 0] as [number, number] }, // where the rise wave starts
};

/** Night -> dusk -> day colour ramp, so the theme switch reads as a sunset/sunrise. */
export function ramp(out: Color, night: number, dusk: number, day: number, p: number): Color {
  const a = new Color(night);
  if (p < 0.5) return out.copy(a).lerp(new Color(dusk), p * 2);
  return out.copy(new Color(dusk)).lerp(new Color(day), (p - 0.5) * 2);
}

export interface CityMatOpts {
  windows?: boolean; // procedural windows on walls
  rise?: boolean; // intro grow-from-ground
  glass?: boolean; // denser, bluer glass curtain wall windows
  emissive?: number;
  roughness?: number;
  metalness?: number;
  vertexColors?: boolean;
}

/**
 * Standard (or Lambert on low tiers) material patched with:
 *  - CITY_WINDOWS: windows laid out in each building's own (scaled) local space, lit at night in a
 *    random wave, warm/cool/TV-blue, with a dark-glass look by day;
 *  - CITY_RISE: the intro where buildings grow out of the ground in a wave;
 *  - baked-feel ambient occlusion at the foot of every wall and a warm street uplight at night.
 */
export function cityMat(color: number, lite: boolean, opts: CityMatOpts = {}): MeshStandardMaterial | MeshLambertMaterial {
  const m: MeshStandardMaterial | MeshLambertMaterial = lite
    ? new MeshLambertMaterial({ color, emissive: opts.emissive ?? 0, vertexColors: !!opts.vertexColors })
    : new MeshStandardMaterial({
        color,
        emissive: opts.emissive ?? 0,
        roughness: opts.roughness ?? 0.86,
        metalness: opts.metalness ?? 0.02,
        vertexColors: !!opts.vertexColors,
      });
  const defines: Record<string, string> = {};
  if (opts.windows) defines['CITY_WINDOWS'] = '';
  if (opts.glass) defines['CITY_GLASS'] = '';
  if (opts.rise) defines['CITY_RISE'] = '';
  m.defines = defines;
  m.onBeforeCompile = (s) => {
    s.uniforms['uNight'] = U.uNight;
    s.uniforms['uLit'] = U.uLit;
    s.uniforms['uRise'] = U.uRise;
    s.uniforms['uTime'] = U.uTime;
    s.uniforms['uOrigin'] = U.uOrigin;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uRise;
uniform vec2 uOrigin;
varying vec3 vLPos;
varying vec3 vLNrm;
varying float vSeed;
varying float vWY;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 citySc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
vec2 cityOrg = modelMatrix[3].xz;
#ifdef USE_INSTANCING
citySc *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
cityOrg += instanceMatrix[3].xz;
#endif
vLPos = transformed * citySc;
vLNrm = objectNormal;
vSeed = fract(sin(dot(cityOrg, vec2(12.9898, 78.233))) * 43758.5453);
#ifdef CITY_RISE
{
  float k = clamp(uRise * 1.7 - length(cityOrg - uOrigin) / 95.0, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  transformed.y *= max(k, 0.002);
}
#endif`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
{
  vec4 cwp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  cwp = instanceMatrix * cwp;
  #endif
  vWY = (modelMatrix * cwp).y;
}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, vec4(0.0), vec4(64.0)) : vec4(0.0, 0.0, 0.0, 1.0);`,
      )
      .replace(
        '#include <common>',
        `#include <common>
uniform float uNight;
uniform float uLit;
uniform float uTime;
varying vec3 vLPos;
varying vec3 vLNrm;
varying float vSeed;
varying float vWY;
float cityHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float cityAO = mix(0.42, 1.0, smoothstep(0.0, 2.6, vWY));
float cityWall = 1.0 - step(0.5, abs(vLNrm.y));
diffuseColor.rgb *= mix(1.0, cityAO, cityWall);
#if defined(CITY_WINDOWS) || defined(CITY_GLASS)
float cityWin = 0.0;
vec3 cityWinCol = vec3(0.0);
{
  bool xFace = abs(vLNrm.x) > 0.5;
  float side = xFace ? sign(vLNrm.x) * 1.0 : sign(vLNrm.z) * 2.0;
  vec2 uvw = xFace ? vLPos.zy : vLPos.xy;
  #ifdef CITY_GLASS
  vec2 cell = uvw * vec2(2.2, 1.5);
  vec2 f = fract(cell);
  float win = step(0.08, f.x) * step(f.x, 0.92) * step(0.14, f.y) * step(f.y, 0.9);
  #else
  vec2 cell = uvw * vec2(1.9, 1.45);
  vec2 f = fract(cell);
  float win = step(0.3, f.x) * step(f.x, 0.72) * step(0.3, f.y) * step(f.y, 0.82);
  #endif
  win *= step(0.95, vLPos.y) * cityWall;
  vec2 id = floor(cell) + vec2(side * 17.0 + vSeed * 91.0, side * 7.0 + vSeed * 53.0);
  float r = cityHash(id);
  float floorR = cityHash(vec2(floor(cell.y), vSeed * 37.0 + side));
  float on = step(r, uLit * (floorR > 0.9 ? 0.85 : (floorR < 0.25 ? 0.08 : 0.34)));
  vec3 warm = vec3(1.0, 0.68, 0.34);
  vec3 cool = vec3(0.72, 0.88, 1.0);
  vec3 tv = vec3(0.35, 0.55, 1.0) * (0.7 + 0.3 * sin(uTime * (6.0 + r * 9.0) + r * 40.0));
  float pick = fract(r * 7.13);
  vec3 wc = pick < 0.72 ? warm : (pick < 0.92 ? cool : tv);
  cityWin = win;
  cityWinCol = wc * on * (0.55 + 0.7 * fract(r * 3.7));
  // By day: dark glass that picks up a little sky towards the top of each pane.
  vec3 glass = mix(vec3(0.05, 0.08, 0.12), vec3(0.32, 0.42, 0.52), f.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(glass, diffuseColor.rgb * 0.22, uNight), win * 0.92);
}
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#if defined(CITY_WINDOWS) || defined(CITY_GLASS)
totalEmissiveRadiance += cityWinCol * cityWin * uNight * 1.9;
#endif
// Warm uplight from the street on the lower floors at night.
totalEmissiveRadiance += vec3(1.0, 0.55, 0.25) * (1.0 - smoothstep(0.0, 4.5, vWY)) * cityWall * uNight * 0.05;`,
      );
    if (!lite) {
      // Night-time windows are also smoother/more reflective than plaster.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
#if defined(CITY_WINDOWS) || defined(CITY_GLASS)
roughnessFactor = mix(roughnessFactor, 0.25, cityWin);
#endif`,
      );
    }
  };
  m.customProgramCacheKey = () => `city3-${lite ? 'l' : 's'}-${opts.windows ? 1 : 0}${opts.glass ? 1 : 0}${opts.rise ? 1 : 0}${opts.vertexColors ? 1 : 0}`;
  return m;
}

/** Soft additive "volumetric" light cone. Geometry: open cone with v = 0 at the source. */
export function beamMat(color: number, opacity = 0.5): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uOpacity: { value: opacity }, uTime: U.uTime },
    vertexShader: `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  float fres = pow(abs(dot(vN, vV)), 1.6);
  float along = pow(vUv.y, 1.7) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
  float dust = 0.85 + 0.15 * sin(vUv.y * 40.0 - uTime * 1.5 + vUv.x * 12.0);
  float a = fres * along * dust * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
  gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, vec4(0.0), vec4(64.0)) : vec4(0.0, 0.0, 0.0, gl_FragColor.a == gl_FragColor.a ? gl_FragColor.a : 0.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false,
  });
}

/** Gradient sky dome with stars, sun/moon glow and a city-light haze at the horizon. */
export function skyMat(): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new Color(0x04060f) },
      uHorizon: { value: new Color(0x1a1438) },
      uHaze: { value: new Color(0x5a2a5a) },
      uSunDir: { value: [0, 0.3, -1] as [number, number, number] },
      uSunCol: { value: new Color(0xffffff) },
      uStars: { value: 1 },
      uTime: U.uTime,
    },
    vertexShader: `
varying vec3 vDir;
void main(){ vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`,
    fragmentShader: `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uHaze; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uStars; uniform float uTime;
varying vec3 vDir;
float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.22, y));
  col += uHaze * pow(1.0 - y, 18.0) * 0.9;
  float above = smoothstep(0.0, 0.12, d.y);
  vec3 sd = normalize(uSunDir);
  float sdot = max(dot(d, sd), 0.0);
  col += uSunCol * (smoothstep(0.99972, 0.99982, sdot) * 6.0 + pow(sdot, 2500.0) * 0.5 + pow(sdot, 120.0) * 0.05 + pow(sdot, 8.0) * 0.03) * above;
  if (uStars > 0.01) {
    vec3 g = floor(d * 340.0);
    float s = h(g);
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + s * 3.0) + s * 50.0);
    col += vec3(0.85, 0.9, 1.0) * step(0.9965, s) * tw * uStars * smoothstep(0.0, 0.1, y) * 1.6;
  }
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, vec4(0.0), vec4(64.0)) : vec4(0.0, 0.0, 0.0, gl_FragColor.a == gl_FragColor.a ? gl_FragColor.a : 0.0);
}`,
  });
}

/** Nile: dark water with drifting reflection streaks of the city lights, moon/sun glitter. */
export function waterMat(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: false,
    fog: true,
    uniforms: {
      uDeep: { value: new Color(0x061a2a) },
      uShallow: { value: new Color(0x0d3a4f) },
      uSky: { value: new Color(0x1a1438) },
      uNight: U.uNight,
      uTime: U.uTime,
      fogColor: { value: new Color() },
      fogDensity: { value: 0.006 },
    },
    vertexShader: `
varying vec3 vW; varying float vFogDepth;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vFogDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform float uNight; uniform float uTime;
uniform vec3 fogColor; uniform float fogDensity;
varying vec3 vW; varying float vFogDepth;
float hh(float x){ return fract(sin(x * 91.17) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hh(i.x + i.y*57.0), b = hh(i.x+1.0 + i.y*57.0), c = hh(i.x + (i.y+1.0)*57.0), d = hh(i.x+1.0 + (i.y+1.0)*57.0);
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
void main(){
  vec2 p = vW.xz;
  float waves = n2(p * vec2(0.35, 1.6) + vec2(uTime * 0.25, uTime * 0.1)) * 0.6 + n2(p * vec2(0.9, 3.5) - vec2(uTime * 0.4, 0.0)) * 0.4;
  float bank = smoothstep(0.0, 4.0, min(abs(vW.z + 33.0), abs(vW.z + 23.0)));
  vec3 col = mix(uShallow, uDeep, bank);
  col = mix(col, uSky, 0.35 + 0.15 * waves);
  // Reflections of the far bank's lights: vertical streaks broken up by the ripples.
  float col1 = hh(floor(p.x * 1.3));
  float streak = step(0.72, col1) * smoothstep(0.35, 1.0, waves) * (0.6 + 0.4 * sin(uTime * 2.0 + col1 * 30.0));
  vec3 lightCol = mix(vec3(1.0, 0.62, 0.3), vec3(0.6, 0.85, 1.0), step(0.9, fract(col1 * 9.1)));
  col += lightCol * streak * uNight * 1.4;
  // Day glitter.
  col += vec3(1.0, 0.92, 0.78) * pow(waves, 10.0) * (1.0 - uNight) * 2.2;
  float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  gl_FragColor = vec4(mix(col, fogColor, fogF), 1.0);
  gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, vec4(0.0), vec4(64.0)) : vec4(0.0, 0.0, 0.0, gl_FragColor.a == gl_FragColor.a ? gl_FragColor.a : 0.0);
}`,
  });
}

/** Tiny instanced blinking lights (aviation lights on masts, lanterns). */
export function glowTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.1, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.32, 'rgba(255,255,255,0.12)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Neon sign canvas: glass-tube text with a coloured halo, on a dark backing panel. */
export function drawNeon(
  canvas: HTMLCanvasElement,
  text: string,
  accent: number,
  opts: { lang: 'en' | 'ar'; sub?: string; panel?: boolean; day?: boolean },
): void {
  const g = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);
  const ar = opts.lang === 'ar' || /[\u0600-\u06FF]/.test(text);
  const family = ar ? '"IBM Plex Sans Arabic", system-ui, sans-serif' : '"Space Grotesk", system-ui, sans-serif';
  let size = H * (opts.sub ? 0.42 : 0.5);
  g.font = `700 ${size}px ${family}`;
  while (g.measureText(text).width > W * 0.84 && size > 12) {
    size -= 4;
    g.font = `700 ${size}px ${family}`;
  }
  const tw = g.measureText(text).width;
  const ac = css(accent);
  if (opts.panel) {
    const pw = Math.min(W - 8, tw + H * 0.55);
    const x = (W - pw) / 2;
    g.fillStyle = opts.day ? 'rgba(14,18,30,0.86)' : 'rgba(6,8,18,0.78)';
    g.beginPath();
    g.roundRect(x, H * 0.08, pw, H * 0.84, H * 0.16);
    g.fill();
    g.lineWidth = Math.max(3, H * 0.025);
    g.strokeStyle = ac;
    g.shadowColor = ac;
    g.shadowBlur = H * 0.12;
    g.stroke();
    g.shadowBlur = 0;
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = ar ? 'rtl' : 'ltr';
  const cy = opts.sub ? H * 0.42 : H * 0.53;
  // Halo, then a hot white core: reads as a lit glass tube.
  g.fillStyle = ac;
  g.shadowColor = ac;
  for (const b of [H * 0.22, H * 0.1]) {
    g.shadowBlur = b;
    g.fillText(text, W / 2, cy);
  }
  g.shadowBlur = H * 0.03;
  g.shadowColor = '#ffffff';
  g.fillStyle = '#fbfdff';
  g.globalAlpha = 0.92;
  g.fillText(text, W / 2, cy);
  g.globalAlpha = 1;
  if (opts.sub) {
    g.shadowBlur = H * 0.06;
    g.shadowColor = ac;
    g.fillStyle = ac;
    g.font = `600 ${H * 0.17}px "JetBrains Mono", ui-monospace, monospace`;
    g.direction = 'ltr';
    g.fillText(opts.sub, W / 2, H * 0.78);
  }
  g.shadowBlur = 0;
}

export function disposeMaterial(m: Material | Material[] | undefined): void {
  if (Array.isArray(m)) m.forEach((x) => x.dispose());
  else m?.dispose();
}
