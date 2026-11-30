/**
 * Signal City layout data shared by the 3D engine (no Three.js imports here, so it is cheap to load).
 * World units: X runs along the city (left -> right on screen), Z points towards the camera.
 */
export type BuildingKind =
  | 'stepped' | 'twist' | 'office' | 'stadium' | 'dome-tower' | 'cake' | 'observatory' | 'billboard' | 'campus';

/** One visual identity per project (by slug). Shapes are playful hints at what each product is. */
export const BUILDINGS: Record<string, { kind: BuildingKind; accent: number; accentDay: number; body: number; bodyNight: number }> = {
  vult: { kind: 'stepped', accent: 0x5ff4ff, accentDay: 0x0796a6, body: 0xe9e2d4, bodyNight: 0x2a3550 },
  mawhoob: { kind: 'twist', accent: 0xe290ff, accentDay: 0x9b35c9, body: 0xf1e3ea, bodyNight: 0x33284d },
  'pure-consulting': { kind: 'office', accent: 0x8fb4ff, accentDay: 0x2f5fd6, body: 0xdfe6ee, bodyNight: 0x25304d },
  'zamalek-academy': { kind: 'stadium', accent: 0x5ff4ff, accentDay: 0xc4302b, body: 0xf3f1ea, bodyNight: 0x2b3148 },
  tcso: { kind: 'dome-tower', accent: 0xe290ff, accentDay: 0x8a3fb8, body: 0xe8dcc8, bodyNight: 0x2e2c48 },
  'be-cake': { kind: 'cake', accent: 0xff9ad5, accentDay: 0xd8508f, body: 0xfde6ef, bodyNight: 0x3a2a48 },
  discovery: { kind: 'observatory', accent: 0x5ff4ff, accentDay: 0x1a8fa0, body: 0xe7e9ee, bodyNight: 0x28324c },
  'vult-website': { kind: 'billboard', accent: 0xe290ff, accentDay: 0x7d3fd0, body: 0xe2ddd3, bodyNight: 0x2c2f4a },
  'amasi-tech': { kind: 'campus', accent: 0x8fb4ff, accentDay: 0x2457c9, body: 0xe6e1d6, bodyNight: 0x27304a },
};

/** Road control points (x, z). The road crosses the whole diorama. */
export const ROAD: readonly [number, number][] = [
  [-66, -2], [-54, -3], [-42, 3], [-29, 6], [-15, 1], [-2, -4], [12, -3], [25, 3], [38, 6], [50, 1], [66, -2],
];

/** Lot positions along the road (curve parameter + side). side -1 = behind the road, +1 = in front. */
export const LOTS: readonly { t: number; side: 1 | -1 }[] = [
  { t: 0.075, side: -1 },
  { t: 0.175, side: 1 },
  { t: 0.275, side: -1 },
  { t: 0.375, side: 1 },
  { t: 0.475, side: -1 },
  { t: 0.575, side: 1 },
  { t: 0.675, side: -1 },
  { t: 0.775, side: 1 },
  { t: 0.875, side: -1 },
];

export const SLAB = { w: 140, d: 66 } as const;
export const NILE = { z0: -33, z1: -23 } as const;
export const DESERT_X = 47;
