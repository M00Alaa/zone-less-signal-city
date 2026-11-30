/**
 * Signal City v2: procedural low-poly geometry. Every building faces +Z in its local space
 * (the engine turns each one towards its camera stop).
 */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BuildingKind } from './layout';
import { beamMat, cityMat } from './fx';

/** Box with its base at y = 0. */
export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  return g;
}
export function cyl(rt: number, rb: number, h: number, seg = 12, x = 0, y = 0, z = 0, open = false): CylinderGeometry {
  const g = new CylinderGeometry(rt, rb, h, seg, 1, open);
  g.translate(x, y + h / 2, z);
  return g;
}
/** Paints a flat vertex colour so merged meshes can share one material. */
export function tint(g: BufferGeometry, color: number): BufferGeometry {
  const c = new Color(color);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(a, 3));
  return g;
}
export function merge(gs: BufferGeometry[]): BufferGeometry {
  const clean = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of clean) {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  }
  const m = mergeGeometries(clean, false)!;
  gs.forEach((g) => g.dispose());
  return m;
}

export interface ScreenSpot {
  x: number;
  y: number;
  z: number;
  w: number;
  /** Extra local rotation (radians) around Y. */
  ry?: number;
}

export interface ProjectBuilding {
  group: Group;
  height: number;
  /** Height the camera looks at. */
  focusY: number;
  screen: ScreenSpot;
  signY: number;
  footprint: number;
  accentMats: MeshBasicMaterial[];
  beams: { mat: ReturnType<typeof beamMat>; night: number; day: number }[];
  extraLights: [number, number, number][]; // local positions of small glows (lamps, candle)
}

interface Colors {
  accent: number;
  body: number;
}

/** Builds one of the nine project buildings. */
export function projectBuilding(kind: BuildingKind, c: Colors, lite: boolean): ProjectBuilding {
  const group = new Group();
  const accentMats: MeshBasicMaterial[] = [];
  const beams: ProjectBuilding['beams'] = [];
  const extraLights: [number, number, number][] = [];
  const body = cityMat(c.body, lite, { windows: true });
  const plain = cityMat(c.body, lite);
  const dark = cityMat(0x23262f, lite, { roughness: 0.6 });
  const glass = cityMat(0x2c3a52, lite, { glass: true, roughness: 0.35, metalness: 0.35 });
  const accent = () => {
    const m = new MeshBasicMaterial({ color: c.accent, toneMapped: false });
    accentMats.push(m);
    return m;
  };
  const add = (g: BufferGeometry, m: Material, cast = true) => {
    const mesh = new Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  /** Neon frame around the top edge of a box (4 thin bars). */
  const rim = (w: number, d: number, y: number, t = 0.16) => {
    const m = accent();
    add(merge([box(w + t, t, t, 0, y, d / 2), box(w + t, t, t, 0, y, -d / 2), box(t, t, d, w / 2, y, 0), box(t, t, d, -w / 2, y, 0)]), m, false);
  };
  let height = 10;
  let focusY = 4;
  let screen: ScreenSpot = { x: 0, y: 2, z: 3, w: 5 };
  let footprint = 7;

  switch (kind) {
    case 'stepped': {
      const tiers: [number, number, number][] = [
        [7.2, 7, 6.2],
        [5.8, 6, 5],
        [4.3, 5.5, 3.8],
      ];
      let y = 0;
      for (const [w, h, d] of tiers) {
        add(box(w, h, d, 0, y), body);
        rim(w, d, y + h);
        add(box(w - 0.4, 0.35, d - 0.4, 0, y + h), dark);
        y += h + 0.35;
      }
      add(cyl(0.08, 0.14, 4, 6, 0.6, y), dark, false);
      extraLights.push([0.6, y + 4.1, 0]);
      height = y + 4;
      focusY = 7;
      screen = { x: 0, y: 1.0, z: 3.15, w: 6.6 };
      break;
    }
    case 'twist': {
      const n = 15;
      const geo: BufferGeometry[] = [];
      for (let i = 0; i < n; i++) {
        const g = box(5.2, 1.0, 5.2, 0, 0, 0);
        g.rotateY((i * 5 * Math.PI) / 180);
        g.translate(0, 3.6 + i * 1.04, 0);
        geo.push(g);
      }
      add(merge(geo), body);
      const top = box(4.6, 0.3, 4.6);
      top.rotateY((n * 5 * Math.PI) / 180);
      top.translate(0, 3.6 + n * 1.04, 0);
      add(top, accent(), false);
      add(box(8, 3.6, 7.4), plain);
      rim(8, 7.4, 3.6);
      height = 3.6 + n * 1.04 + 0.3;
      focusY = 7.5;
      screen = { x: 0, y: 0.3, z: 3.75, w: 5.6 };
      footprint = 8;
      break;
    }
    case 'office': {
      add(box(8.4, 4.2, 7.4), plain);
      add(box(5.6, 18, 5.6, 0, 4.2), glass);
      rim(5.6, 5.6, 22.2, 0.2);
      add(merge([box(0.18, 2.6, 0.18, 2.7, 22.2, 2.7), box(0.18, 2.6, 0.18, -2.7, 22.2, 2.7), box(0.18, 2.6, 0.18, 2.7, 22.2, -2.7), box(0.18, 2.6, 0.18, -2.7, 22.2, -2.7)]), dark, false);
      rim(5.6, 5.6, 24.8, 0.14);
      height = 25;
      focusY = 9;
      screen = { x: 0, y: 0.35, z: 3.75, w: 6.6 };
      footprint = 8.4;
      break;
    }
    case 'stadium': {
      const outer = new CylinderGeometry(7, 7.6, 3.4, 28, 1, true);
      outer.scale(1.35, 1, 1);
      outer.translate(0, 1.7, 0);
      const om = cityMat(c.body, lite, { windows: false });
      om.side = DoubleSide;
      add(outer, om);
      const seats = new CylinderGeometry(6.8, 4.9, 3.0, 28, 1, true);
      seats.scale(1.35, 1, 1);
      seats.translate(0, 1.6, 0);
      const sm = cityMat(0xc23b33, lite);
      sm.side = DoubleSide;
      add(seats, sm, false);
      const pitch = new PlaneGeometry(10.4, 6.2);
      pitch.rotateX(-Math.PI / 2);
      pitch.translate(0, 0.16, 0);
      const pm = cityMat(0x2f8a3c, lite, { emissive: 0x0b2a10 });
      add(pitch, pm, false);
      // Pitch lines.
      const lm = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.7 });
      add(merge([box(10.4, 0.02, 0.08, 0, 0.18, 3.05), box(10.4, 0.02, 0.08, 0, 0.18, -3.05), box(0.08, 0.02, 6.2, 5.2, 0.18, 0), box(0.08, 0.02, 6.2, -5.2, 0.18, 0), box(0.08, 0.02, 6.2, 0, 0.18, 0)]), lm, false);
      const ring = new TorusGeometry(1.1, 0.04, 6, 32);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, 0.19, 0);
      add(ring, lm, false);
      add(new TorusGeometry(9.6, 0.06, 6, 48).rotateX(Math.PI / 2).scale(1, 1, 0.74).translate(0, 3.42, 0), accent(), false);
      // Floodlight masts with volumetric cones onto the pitch.
      for (const [x, z] of [[-9.2, -5.6], [9.2, -5.6], [-9.2, 5.6], [9.2, 5.6]] as const) {
        add(cyl(0.1, 0.16, 8.6, 6, x, 0, z), dark, true);
        add(box(1.6, 0.9, 0.3, x, 8.6, z), new MeshBasicMaterial({ color: new Color(0xfff4dc).multiplyScalar(3), toneMapped: false }), false);
        const len = Math.hypot(x, 8.4, z);
        const cone = new ConeGeometry(4.2, len, 20, 1, true);
        cone.translate(0, -len / 2, 0);
        // Point the cone from the lamp to the centre of the pitch.
        const bm = beamMat(0xfff1d6, 0.18);
        beams.push({ mat: bm, night: 0.2, day: 0.0 });
        const mesh = add(cone, bm, false);
        mesh.position.set(x, 8.6, z);
        mesh.lookAt(x * 0.12, 0.2, z * 0.12);
        mesh.rotateX(-Math.PI / 2);
        mesh.renderOrder = 5;
      }
      height = 8.6;
      focusY = 1.8;
      screen = { x: 0, y: 4.2, z: -6.6, w: 8 };
      footprint = 10;
      break;
    }
    case 'dome-tower': {
      add(cyl(2.7, 3, 14, 8, 0, 0), body);
      add(box(7, 4, 2.6, 0, 0, 2.6), plain);
      rim(7, 2.6, 4);
      add(cyl(3.1, 3.1, 0.4, 8, 0, 14), dark);
      const dome = new SphereGeometry(2.7, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.translate(0, 14.4, 0);
      add(dome, glass);
      add(new TorusGeometry(3.15, 0.14, 6, 24).rotateX(Math.PI / 2).translate(0, 14.45, 0), accent(), false);
      add(cyl(0.05, 0.16, 3.4, 6, 0, 17), dark, false);
      extraLights.push([0, 20.5, 0]);
      height = 20.4;
      focusY = 8;
      screen = { x: 0, y: 0.3, z: 3.95, w: 6.4 };
      break;
    }
    case 'cake': {
      const tiers: [number, number][] = [
        [4.6, 2.5],
        [3.6, 2.3],
        [2.6, 2.1],
      ];
      let y = 0;
      for (const [r, h] of tiers) {
        add(cyl(r, r, h, 24, 0, y), body);
        add(new TorusGeometry(r, 0.22, 8, 32).rotateX(Math.PI / 2).translate(0, y + h, 0), accent(), false);
        y += h;
      }
      add(cyl(0.25, 0.25, 1.6, 10, 0, y), cityMat(0xfff4e6, lite), false);
      const flame = new ConeGeometry(0.22, 0.6, 8);
      flame.translate(0, y + 1.9, 0);
      add(flame, new MeshBasicMaterial({ color: new Color(0xffb347).multiplyScalar(3), toneMapped: false }), false);
      extraLights.push([0, y + 2, 0]);
      height = y + 2.2;
      focusY = 3.4;
      screen = { x: 7.4, y: 1.2, z: 1.6, w: 6.2, ry: -0.35 };
      footprint = 9.5;
      break;
    }
    case 'observatory': {
      add(cyl(4, 4.2, 3.6, 20), body);
      add(box(4.4, 2.6, 3.4, 4.2, 0, 1.4), plain);
      const dome = new SphereGeometry(3.9, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.translate(0, 3.6, 0);
      add(dome, cityMat(0xdfe3ea, lite, { roughness: 0.4, metalness: 0.4 }));
      // Slit
      const slit = box(0.9, 0.08, 3.9, 0, 0, 0);
      slit.rotateX(-0.6);
      slit.translate(0, 6.6, 1.2);
      add(slit, accent(), false);
      const cone = new ConeGeometry(2.6, 60, 20, 1, true);
      cone.translate(0, -30, 0);
      cone.rotateX(Math.PI);
      const bm = beamMat(c.accent, 0.35);
      beams.push({ mat: bm, night: 0.35, day: 0.0 });
      const beam = add(cone, bm, false);
      beam.position.set(0, 6.4, 1);
      beam.rotation.set(-0.55, 0, 0.18);
      beam.renderOrder = 5;
      height = 7.6;
      focusY = 3.4;
      screen = { x: -7.2, y: 1.2, z: 1.6, w: 6.2, ry: 0.3 };
      footprint = 9;
      break;
    }
    case 'billboard': {
      add(box(6.6, 9, 5.4), body);
      rim(6.6, 5.4, 9);
      add(merge([box(0.3, 2.4, 0.3, -3.6, 9, 0), box(0.3, 2.4, 0.3, 3.6, 9, 0)]), dark, false);
      height = 9 + 2.4 + 6.2;
      focusY = 9;
      screen = { x: 0, y: 11.4, z: 0.3, w: 9.6 };
      break;
    }
    case 'campus': {
      add(box(5.2, 6, 4.4, -4.4, 0, 0), body);
      add(box(5.2, 9, 4.4, 2.2, 0, -2.6), body);
      add(box(4.2, 4.2, 4.2, 5.8, 0, 3.2), body);
      rim(5.2, 4.4, 6, 0.14);
      add(merge([box(2.2, 0.9, 1.4, -0.9, 4.2, -0.8), box(1.4, 0.9, 2, 5.2, 3.1, 0.6)]), new MeshBasicMaterial({ color: new Color(c.accent).multiplyScalar(0.9), toneMapped: false, transparent: true, opacity: 0.75 }), false);
      add(box(16, 0.12, 11, 0, 0, 0.5), cityMat(0x3c4a3a, lite), false);
      height = 9;
      focusY = 4.2;
      screen = { x: -4.4, y: 1.0, z: 2.25, w: 4.8 };
      footprint = 9;
      break;
    }
  }
  return { group, height, focusY, screen, signY: height + 1.8, footprint, accentMats, beams, extraLights };
}

/** A billboard frame with legs, holding a w x w*0.625 screen whose bottom sits at y + legs. */
export function billboardFrame(w: number, legs: number, mat: Material): BufferGeometry {
  const h = w * 0.625;
  return merge([
    box(w + 0.5, h + 0.5, 0.35, 0, legs - 0.25, -0.25),
    box(0.25, legs, 0.25, -w * 0.32, 0, -0.3),
    box(0.25, legs, 0.25, w * 0.32, 0, -0.3),
  ]);
}

/* ------------------------------------------------------------ landmark geometry */

/** Cairo Tower: a tapering lotus-lattice shaft, the observation deck and a mast. */
export function cairoTowerGeo(): { shaft: BufferGeometry; deck: BufferGeometry; h: number } {
  const shaft = new CylinderGeometry(0.95, 1.55, 26, 12, 8, false);
  shaft.translate(0, 13, 0);
  const deck = merge([
    cyl(2.1, 1.0, 1.4, 16, 0, 26),
    cyl(1.8, 2.1, 1.4, 16, 0, 27.4),
    cyl(0.9, 1.2, 1.2, 12, 0, 28.8),
    cyl(0.06, 0.18, 4.5, 6, 0, 30),
  ]);
  return { shaft, deck, h: 34.5 };
}

/** Mosque: base hall, drum + dome, one or two minarets. Returns body + lit-ring geometry. */
export function mosqueGeo(minarets: number): { body: BufferGeometry; rings: BufferGeometry; tips: [number, number, number][] } {
  const parts: BufferGeometry[] = [box(7, 3.4, 7), cyl(2.3, 2.5, 1.6, 16, 0, 3.4)];
  const dome = new SphereGeometry(2.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, 1.25, 1);
  dome.translate(0, 5, 0);
  parts.push(dome, cyl(0.03, 0.12, 1.4, 6, 0, 7.9));
  const rings: BufferGeometry[] = [new TorusGeometry(2.5, 0.09, 6, 24).rotateX(Math.PI / 2).translate(0, 5.0, 0)];
  const tips: [number, number, number][] = [];
  const spots: [number, number][] = minarets > 1 ? [[3.9, 3.9], [-3.9, 3.9]] : [[3.9, 3.9]];
  for (const [x, z] of spots) {
    parts.push(cyl(0.55, 0.65, 6, 8, x, 0, z), cyl(0.75, 0.55, 0.4, 8, x, 6, z), cyl(0.42, 0.5, 3.2, 8, x, 6.4, z), cyl(0.6, 0.42, 0.35, 8, x, 9.6, z), cyl(0.3, 0.36, 1.8, 8, x, 9.95, z));
    const tip = new ConeGeometry(0.34, 1.3, 8);
    tip.translate(x, 12.4, z);
    parts.push(tip);
    rings.push(new TorusGeometry(0.72, 0.07, 6, 16).rotateX(Math.PI / 2).translate(x, 6.25, z), new TorusGeometry(0.58, 0.07, 6, 16).rotateX(Math.PI / 2).translate(x, 9.8, z));
    tips.push([x, 13.2, z]);
  }
  return { body: merge(parts), rings: merge(rings), tips };
}

/** Palm: curved trunk + drooping fronds, vertex-coloured so one instanced mesh draws them all. */
export function palmGeo(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const segs = 5;
  let x = 0;
  for (let i = 0; i < segs; i++) {
    const g = cyl(0.13 - i * 0.012, 0.16 - i * 0.012, 0.95, 6, x, i * 0.92, 0);
    parts.push(tint(g, i % 2 ? 0x7a5a3a : 0x6a4c30));
    x += 0.07 * i * 0.4;
  }
  const top = segs * 0.92;
  for (let k = 0; k < 7; k++) {
    const f = new ConeGeometry(0.32, 2.4, 4, 1);
    f.translate(0, 1.2, 0);
    f.scale(1, 1, 0.28);
    f.rotateZ(-1.15 - (k % 2) * 0.25);
    f.rotateY((k / 7) * Math.PI * 2);
    f.translate(x, top, 0);
    parts.push(tint(f, k % 2 ? 0x2f6b3a : 0x3b7d42));
  }
  return merge(parts);
}

/** Felucca: slim hull + mast + lateen sail (vertex-coloured). */
export function feluccaGeo(): BufferGeometry {
  const hull = new CylinderGeometry(0.42, 0.25, 3.2, 6, 1);
  hull.rotateZ(Math.PI / 2);
  hull.scale(1, 0.55, 0.9);
  hull.translate(0, 0.2, 0);
  const sail = new BufferGeometry();
  sail.setAttribute('position', new Float32BufferAttribute([-1.6, 0.6, 0, 1.3, 4.8, 0, 0.5, 0.6, 0, -1.6, 0.6, 0, 0.5, 0.6, 0, 1.3, 4.8, 0], 3));
  sail.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 1], 2));
  sail.computeVertexNormals();
  return merge([tint(hull, 0x5a3b26), tint(cyl(0.04, 0.05, 3.6, 5, 0.3, 0.3, 0), 0x3b2a1c), tint(sail, 0xf3ece0)]);
}

export function lampGeo(): BufferGeometry {
  return merge([cyl(0.06, 0.09, 3.4, 6), box(0.9, 0.08, 0.1, 0.4, 3.35, 0)]);
}

export function carGeo(): BufferGeometry {
  const body = box(1.7, 0.5, 0.8, 0, 0.18, 0);
  const cabin = box(0.95, 0.38, 0.72, -0.12, 0.68, 0);
  const wheels = merge([box(0.36, 0.3, 0.86, 0.5, 0.0, 0), box(0.36, 0.3, 0.86, -0.55, 0.0, 0)]);
  return merge([tint(body, 0xffffff), tint(cabin, 0x9aa3b2), tint(wheels, 0x15161a)]);
}
