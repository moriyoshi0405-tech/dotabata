/** 厨房と、まわりの里。動かない物は1つの形にまとめ、明かりを焼きこむ。動く物(いかだ・ふすま・火・川・大鍋)だけ別に持つ。 */
import * as T from 'three';
import { bake, ball, box, Builder, cone, lathe, ring, scatter, shade, smooth, tube } from './shapes.js';
import { food } from './models.js';
import { active, untilTurn } from '../core/maps.js';
import { PHASES } from '../core/final.js';

export const TOP = 0.8;
/** 時刻と場所の色あい。sky/ground: まわりの光、sun: 主な光と向き、lamp: ちょうちんの色。 */
const MOOD = {
  p: { sky: [0.62, 0.58, 0.86], ground: [0.3, 0.24, 0.36], sun: [0.5, 0.36, 0.42], dir: [-0.55, 1, 0.4], lamp: [1.25, 0.62, 0.26], back: 0x1d2244, land: 0x3d5a52, floor: 'plaza' },
  t: { sky: [0.74, 0.70, 0.76], ground: [0.36, 0.28, 0.26], sun: [0.72, 0.56, 0.36], dir: [-0.6, 1, 0.45], lamp: [0.8, 0.42, 0.18], back: 0x59708c, land: 0x6f9159, floor: 'plank' },
  k1: { sky: [0.74, 0.62, 0.72], ground: [0.34, 0.25, 0.28], sun: [0.86, 0.5, 0.3], dir: [-0.7, 0.95, 0.35], lamp: [0.95, 0.5, 0.2], back: 0x6d5470, land: 0x5f7f55, floor: 'plank' },
  k2: { sky: [0.60, 0.66, 0.92], ground: [0.26, 0.26, 0.38], sun: [0.42, 0.42, 0.56], dir: [0.45, 1, 0.5], lamp: [1.15, 0.6, 0.26], back: 0x26315c, land: 0x3f5f66, floor: 'stone' },
  k3: { sky: [0.72, 0.62, 0.62], ground: [0.32, 0.22, 0.22], sun: [0.45, 0.34, 0.26], dir: [-0.4, 1, 0.5], lamp: [1.2, 0.68, 0.32], back: 0x1c1b36, land: 0x37504a, floor: 'tatami' },
  f: { sky: [0.52, 0.50, 0.86], ground: [0.26, 0.2, 0.34], sun: [0.40, 0.32, 0.46], dir: [-0.5, 1, 0.4], lamp: [1.5, 0.72, 0.28], back: 0x141833, land: 0x33494a, floor: 'plaza' },
};
const WOOD = 0xa8734a, DARK = 0x6a4030, PALE = 0xe0b684, CLAY = 0xe9dcc6, PAPER = 0xfff1d0, INDIGO = 0x2f4a7c, RED = 0xc8432f;

/** ちょうちん。 */
function lantern(b, x, y, z, s = 1, c = 0xffb45c) { b.add(smooth([[0.05, -0.17], [0.15, -0.11], [0.18, 0], [0.15, 0.11], [0.05, 0.17]], 12, 8), (px, py) => (Math.abs(py * 30 + 90) % 1 < 0.22 ? 0xe88a3c : c), { x, y, z, s, glow: 1 }); for (const d of [-0.175, 0.175]) b.add(tube(0.075, 0.075, 0.035, 10), 0x2a2026, { x, y: y + d * s, z, s }); }
function house(b, x, z, w, d, ry, rnd, roof) {
  const at = new T.Matrix4().makeRotationY(ry).setPosition(x, 0, z), h = 1 + rnd() * 0.5, add = (g, c, o) => b.add(g, c, { ...o, in: at }); add(box(w, h, d, 0.03, 1), 0x7a5a48, { y: h / 2 }); add(box(w * 0.98, 0.1, d + 0.04, 0.02, 1), 0x4a3430, { y: h * 0.52 });
  for (let i = 0; i < Math.floor(w); i++) for (const s of [-1, 1]) if (rnd() < 0.72) add(box(0.5, 0.42, 0.03, 0.01, 1), 0xffc46a, { x: i - (Math.floor(w) - 1) / 2, y: h * 0.72, z: s * (d / 2 + 0.01), glow: 0.85 });
  const R = d * 0.5 + 0.35, up = 0.85; for (const s of [-1, 1]) { const len = Math.hypot(R, up), a = Math.atan2(up, R); for (let k = 0; k < 6; k++) add(box(w + 0.5, 0.09, len / 6 + 0.03, 0.03, 1), shade(roof, 0.82 + (k % 2) * 0.3), { y: h + up * (1 - (k + 0.5) / 6), z: s * R * ((k + 0.5) / 6), rx: s * a }); } add(box(w + 0.6, 0.16, 0.2, 0.05, 1), shade(roof, 0.65), { y: h + up + 0.04 });
}
function pine(b, x, z, s, rnd) { b.add(tube(0.12, 0.08, 0.7, 7), 0x5a4038, { x, y: 0.35 * s, z, s }); for (let i = 0; i < 3; i++) b.add(cone(0.72 - i * 0.17, 0.62, 9), shade(0x2f6a55, 0.8 + i * 0.22 + rnd() * 0.1), { x, y: (0.8 + i * 0.38) * s, z, s, ry: rnd() * 3 }); }

export class Kitchen3D {
  /** @param {T.Scene} scene @param {object} K 決まりごとの束 @param {object} mats { flat, gloss } */
  constructor(scene, K, mats) {
    this.K = K; this.map = K.map; this.root = new T.Group(); scene.add(this.root); this.mats = mats; this.mood = MOOD[K.id]; scene.background = new T.Color(this.mood.back); this.lamps = []; this.glows = []; this.steam = []; this.fire = new Map(); this.doors = []; this.own = [];
    const b = new Builder(), m = this.map, rnd = scatter(K.id.charCodeAt(0) * 91 + (K.id.charCodeAt(1) || 3) * 7); this.face = (t) => { for (const [c, r] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const n = m.at(t.c + c, t.r + r); if (n && ['floor', 'door', 'bridge'].includes(n.kind)) return Math.atan2(c, r); } return 0; };
    this.land(b, rnd); for (const t of m.tiles) this.tile(b, t, rnd); this.extras(b, rnd);
    const L = this.mood, tall = { water: 0, floor: 0, bridge: 0, door: 0, great: 1, crate: 0.62, trash: 0.7, bellows: 0.25 }, boxes = m.tiles.map((t) => ({ x0: t.x - 0.5, x1: t.x + 0.5, z0: t.z - 0.5, z1: t.z + 0.5, h: tall[t.kind] ?? TOP })).filter((q) => q.h > 0);
    bake(b, { ...L, lamps: this.lamps.map((l) => ({ ...l, r: l.r ?? 5.5, c: L.lamp.map((v) => v * 0.62 * (l.k ?? 1)) })), boxes }); this.add(b, mats.flat); this.moving(); this.time = 0;
  }
  add(b, mat, parent = this.root) { const mesh = new T.Mesh(b.build(), mat); mesh.matrixAutoUpdate = true; parent.add(mesh); this.own.push(mesh); return mesh; }
  lamp(b, x, y, z, k = 1, s = 1) { lantern(b, x, y, z, s); this.lamps.push({ x, y, z, k }); this.glows.push([x, y, z, 1.15 * s]); }

  /** まわりの里。 */
  land(b, rnd) {
    const { w, h } = this.map, L = this.mood, X = w / 2, Z = h / 2, river = this.K.id === 'k1', colX = river ? this.map.of('water')[0].x + 0.5 : 0; b.floor(0, -0.32, 0, 46, 46, 46, 46, (x, y, z) => shade(L.land, 0.86 + 0.14 * Math.sin(x * 1.3) * Math.cos(z * 1.7) + (Math.abs(Math.sin(x * 5 + z * 3)) < 0.1 ? 0.1 : 0)));
    if (this.mood.floor === 'plaza') { b.add(tube(Math.hypot(X, Z) + 1.7, Math.hypot(X, Z) + 1.5, 0.3, 40), 0x8d8496, { y: -0.2 }); } else { for (const [x0, x1] of river ? [[-X - 0.25, colX - 1], [colX + 1, X + 0.25]] : [[-X - 0.25, X + 0.25]]) b.add(box(x1 - x0, 0.5, h + 0.5, 0.06), 0x5c3f38, { x: (x0 + x1) / 2, y: -0.27 }); for (let i = 0; i <= w; i += 2) if (!river || Math.abs(i - X - colX) > 1.05) for (const s of [-1, 1]) b.add(tube(0.1, 0.1, 0.9, 7), 0x45302c, { x: i - X, y: -0.1, z: s * (Z + 0.3) }); }
    const free = (x, z, r) => !(Math.abs(x) < X + r && Math.abs(z) < Z + r) && !(river && Math.abs(x - colX) < 1.6 + r * 0.4), spots = [];
    const roofs = [0x55688f, 0x7c5a7a, 0x4f7480, 0x8a5b55]; for (let k = 0; k < 400 && spots.length < 26; k++) { const x = (rnd() - 0.5) * 38, z = (rnd() - 0.5) * 38; if (!free(x, z, 3) || spots.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4.4)) continue; spots.push([x, z]); house(b, x, z, 2.2 + Math.floor(rnd() * 2), 1.8 + rnd() * 0.5, (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.2, rnd, roofs[spots.length % 4]); if (rnd() < 0.6) this.steam.push([x + 0.6, 2, z, 0.7]); if (rnd() < 0.55) this.lamps.push({ x: x + 1, y: 1.1, z: z + 1.4, k: 0.8, r: 3.4 }); }
    for (let k = 0, n = 0; k < 400 && n < 46; k++) { const x = (rnd() - 0.5) * 40, z = (rnd() - 0.5) * 40; if (!free(x, z, 1.5) || spots.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.1)) continue; n++; if (rnd() < 0.7) pine(b, x, z, 0.9 + rnd() * 0.7, rnd); else b.add(ball(1, 9, 7), shade(0x8b8694, 0.8 + rnd() * 0.3), { x, y: -0.15, z, sx: 0.35 + rnd() * 0.3, sy: 0.3, sz: 0.3 + rnd() * 0.3, ry: rnd() * 3 }); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = sx * (X + 0.75), z = sz * (Z + 0.75); b.add(tube(0.07, 0.06, 2.1, 7), 0x5a3a30, { x, y: 0.85, z }); b.add(box(0.5, 0.06, 0.06, 0.02, 1), 0x5a3a30, { x: x - sx * 0.2, y: 1.85, z }); this.lamp(b, x - sx * 0.4, 1.58, z, 1.15, 1.25); }
    for (let i = 1; i < 4; i++) { const x = -X + (w * i) / 4; if (river && Math.abs(x - colX) < 1.2) continue; for (const s of [-1, 1]) this.lamp(b, x, 1.25, s * (Z + 0.6), 0.75, 0.95); } for (const s of [-1, 1]) for (const z of [-Z / 2, Z / 2]) this.lamp(b, s * (X + 0.6), 1.25, z, 0.7, 0.95);
  }
  tile(b, t, rnd) {
    const { x, z, kind } = t, look = this.mood.floor, ry = this.face(t), at = new T.Matrix4().makeRotationY(ry).setPosition(x, 0, z), add = (g, c, o = {}) => b.add(g, c, { ...o, in: at });
    if (kind === 'water') return;
    if (kind === 'floor' || kind === 'door') {
      if (look === 'plank') for (let i = 0; i < 3; i++) b.floor(x, 0, z + (i - 1) / 3, 1, 1 / 3 - 0.02, 4, 2, shade(0xb98a66, 0.86 + (((t.c * 7 + t.r * 3 + i * 5) % 7) / 7) * 0.2)); else if (look === 'tatami') { const v = (t.c + t.r) % 2; b.floor(x, 0, z, 0.98, 0.98, 4, 4, shade(0xc4c38a, 0.92 + v * 0.1)); for (const s of [-1, 1]) b.floor(x + (v ? 0 : s * 0.46), 0.004, z + (v ? s * 0.46 : 0), v ? 0.98 : 0.05, v ? 0.05 : 0.98, 4, 4, 0x39513f); } else if (look === 'stone') b.floor(x, 0, z, 0.96, 0.96, 4, 4, shade(0xa9a7b4, 0.86 + ((t.c * 5 + t.r * 11) % 6) * 0.04)); else b.floor(x, 0, z, 0.97, 0.97, 4, 4, shade((t.c + t.r) % 2 ? 0xc9b6a6 : 0xbda898, 0.95 + rnd() * 0.08));
      b.floor(x, -0.015, z, 1, 1, 2, 2, look === 'plank' ? 0x7a4f34 : look === 'tatami' ? 0x6d6a48 : 0x5c5566); return;
    }
    if (kind === 'bridge' || kind === 'great') { if (kind === 'great') b.floor(x, 0, z, 1, 1, 2, 2, 0x8a7a7a); return; }
    if (kind === 'crate') { add(box(0.96, 0.56, 0.96, 0.03), 0xb98452, { y: 0.28 }); for (const y of [0.16, 0.4]) add(box(1, 0.08, 1, 0.02, 1), 0x8a5a36, { y }); add(box(0.8, 0.04, 0.8, 0.02, 1), 0x4a3024, { y: 0.56 }); const g = t.food; const lay = { k: Array.from({ length: 6 }, (_, i) => ({ x: Math.sin(i * 1.257) * (i < 5 ? 0.24 : 0), z: Math.cos(i * 1.257) * (i < 5 ? 0.24 : 0), y: i < 5 ? 0.55 : 0.66, ry: i, s: 1.25 })), d: [-0.25, 0, 0.25].map((z, i) => ({ x: 0.06, y: 0.55 + (i % 2) * 0.05, z, s: 1.3, ry: i % 2 ? 0.12 : -0.06 })), f: [-0.25, 0, 0.25].map((z, i) => ({ x: 0.02, y: 0.52 + (i % 2) * 0.05, z, s: 1.25, rx: -0.9, ry: i % 2 ? 0.1 : -0.08 })), r: [{ x: 0, y: 0.54, z: 0, s: 2.1 }] }; for (const p of lay[g]) { const o = new Builder(); food(o, g, false, p); this.join(b, o, at); } return; }
    if (kind === 'trash') { add(lathe([[0, 0.02], [0.32, 0.02], [0.4, 0.66], [0.36, 0.68], [0.33, 0.3], [0, 0.26]], 18), (px, py, pz) => (Math.hypot(px, pz) < 0.35 && py > 0.2 ? 0x241a1e : 0x5d6a58)); for (const y of [0.2, 0.5]) add(ring(0.345 + y * 0.07, 0.02, 5, 20), 0x2f3a34, { y, rx: Math.PI / 2 }); return; }
    if (kind === 'bellows') return;
    // 台
    const stone = kind === 'stove' || kind === 'sink'; add(box(1, TOP - 0.08, 1, 0.03), stone ? CLAY : WOOD, { y: (TOP - 0.08) / 2 }); if (stone || kind === 'serve') add(box(1.03, 0.1, 1.03, 0.035), stone ? 0xf5ecdb : 0xb8432f, { y: TOP - 0.05 }); else for (let i = 0; i < 3; i++) add(box(1.02, 0.1, 0.335, 0.022), shade(PALE, 0.86 + (((t.c * 5 + t.r * 3 + i * 4) % 5) / 5) * 0.24), { y: TOP - 0.05, z: (i - 1) * 0.342 });
    if (!stone) for (const s of [-1, 1]) add(box(0.36, 0.44, 0.03, 0.015, 1), DARK, { x: s * 0.23, y: 0.36, z: 0.5 });
    if (kind === 'board') { add(box(0.78, 0.06, 0.58, 0.02), 0xf2dcae, { y: TOP + 0.03 }); add(box(0.2, 0.015, 0.09, 0.005, 1), 0xdfe6ee, { x: 0.36, y: TOP + 0.075, z: -0.2, ry: 0.3 }); add(box(0.13, 0.04, 0.05, 0.012, 1), 0x3a2622, { x: 0.22, y: TOP + 0.08, z: -0.155, ry: 0.3 }); }
    if (kind === 'stove') { add(ring(0.33, 0.055, 7, 22), 0x9b8f86, { y: TOP + 0.015, rx: Math.PI / 2 }); add(tube(0.3, 0.3, 0.03, 20), 0x2b2126, { y: TOP }); add(box(0.46, 0.34, 0.06, 0.03, 1), 0x241a1e, { y: 0.32, z: 0.485 }); add(ring(0.23, 0.035, 6, 14, Math.PI), 0xb8a898, { y: 0.4, z: 0.51 }); }
    if (kind === 'plates') { add(box(0.8, 0.05, 0.8, 0.02), INDIGO, { y: TOP + 0.02 }); add(box(0.62, 0.02, 0.62, 0.01, 1), 0x4b6ca4, { y: TOP + 0.045 }); }
    if (kind === 'dirty') { add(box(0.84, 0.05, 0.84, 0.02), 0x7c6a58, { y: TOP + 0.02 }); for (const s of [-1, 1]) add(box(0.06, 0.12, 0.84, 0.02, 1), 0x6a4f3c, { x: s * 0.42, y: TOP + 0.06 }); }
    if (kind === 'sink') { add(box(0.92, 0.06, 0.92, 0.03), 0x8f97a4, { y: TOP + 0.02 }); add(box(0.5, 0.05, 0.76, 0.03), 0x6fc3cf, { x: -0.19, y: TOP + 0.045 }); for (let i = 0; i < 5; i++) add(ball(0.055 + (i % 2) * 0.03, 8, 6), 0xf2fbff, { x: -0.32 + (i % 3) * 0.13, y: TOP + 0.07, z: -0.25 + i * 0.12, sy: 0.6 }); add(tube(0.03, 0.03, 0.3, 8), 0xb9853f, { x: -0.19, y: TOP + 0.16, z: -0.4 }); }
    if (kind === 'serve') { add(box(0.74, 0.02, 0.74, 0.01, 1), 0xf3cf74, { y: TOP + 0.005 }); for (const s of [-1, 1]) add(box(0.09, 1.15, 0.09, 0.02, 1), 0x7a2f24, { x: s * 0.47, y: TOP + 0.5, z: -0.44 }); add(box(1.12, 0.1, 0.16, 0.03, 1), 0x7a2f24, { y: TOP + 1.05, z: -0.44 }); for (let i = 0; i < 3; i++) { add(box(0.27, 0.34, 0.025, 0.01, 1), INDIGO, { x: (i - 1) * 0.29, y: TOP + 0.83, z: -0.42 }); add(ring(0.055, 0.016, 5, 12), PAPER, { x: (i - 1) * 0.29, y: TOP + 0.84, z: -0.4 }); } this.glows.push([x, TOP + 0.5, z, 0.9]); }
  }
  join(b, o, at) { const base = b.size, v = new T.Vector3(), n = new T.Matrix3().getNormalMatrix(at); for (let i = 0; i < o.size; i++) { v.set(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2]).applyMatrix4(at); b.p.push(v.x, v.y, v.z); v.set(o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2]).applyMatrix3(n); b.n.push(v.x, v.y, v.z); b.c.push(o.c[i * 3], o.c[i * 3 + 1], o.c[i * 3 + 2]); b.glow.push(0); } for (const i of o.i) b.i.push(base + i); }
  extras(b) {
    const id = this.K.id, { w, h } = this.map; if (id === 'k1') { const q = this.map.of('water'), x0 = q[0].x, x1 = q.at(-1).x; for (const s of [-1, 1]) { const x = s < 0 ? x0 - 0.52 : x1 + 0.52; b.add(box(0.1, 0.5, h + 0.5, 0.03, 1), 0x4a3834, { x, y: -0.26 }); for (let z = -18; z <= 18; z += 0.8) if (Math.abs(z) > h / 2 + 0.5) b.add(ball(1, 7, 6), shade(0x9a95a5, 0.8 + ((z * 13) % 3) * 0.06), { x: x + s * 0.2, y: -0.3, z, sx: 0.34, sy: 0.24, sz: 0.42 }); } for (let z = -16; z <= 16; z += 4) if (Math.abs(z) > h / 2) this.steam.push([(x0 + x1) / 2, 0, z, 1.1]); }
    if (id === 'k3') for (const d of this.map.of('door')) for (const s of [-1, 1]) b.add(box(0.12, 1.25, 0.09, 0.02, 1), 0x4a2c26, { x: d.x, y: 0.62, z: d.z + s * 0.49 });
    if (id === 'k2') for (const t of this.map.of('stove')) { const s = Math.sign(t.x); b.add(tube(0.13, 0.13, 1.4, 12), 0x8f6a4e, { x: t.x + s * 1.1, y: 0.35, z: t.z, rz: Math.PI / 2 }); for (const k of [0.6, 1.2]) b.add(ring(0.145, 0.03, 6, 14), 0x5d4334, { x: t.x + s * k, y: 0.35, z: t.z, ry: Math.PI / 2 }); }
    if (id === 'p' || id === 'f') for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, R = Math.hypot(w, h) / 2 + 1.15; this.lamp(b, Math.sin(a) * R, 1.7 + (i % 2) * 0.12, Math.cos(a) * R * 0.86, 0.6, 1.05); }
  }
  /** 動く物。 */
  moving() {
    const { K, map: m, mats } = this, id = K.id;
    if (id === 'k1') { const q = m.of('water'), x = (q[0].x + q.at(-1).x) / 2, g = new T.PlaneGeometry(2.1, 44, 1, 1); g.rotateX(-Math.PI / 2); this.water = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: `varying vec2 p; uniform float t;
      float h(vec2 q){ return sin(q.x*3.1+sin(q.y*1.7-t*2.2)*1.3)*sin(q.y*2.3-t*3.4+sin(q.x*2.4)); }
      void main(){ float a = h(p), b = h(p*1.9+3.7); vec3 c = mix(vec3(.16,.50,.56), vec3(.36,.74,.74), .5+.5*a); c += vec3(.55,.62,.55)*smoothstep(.72,.95,b*.6+a*.5); float e = smoothstep(.72,1.05,abs(p.x)); c = mix(c, vec3(.86,.95,.92), e*.6*(.6+.4*sin(p.y*6.-t*5.)));
      gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
      }` })); this.water.position.set(x, -0.24, 0); this.root.add(this.water); this.own.push(this.water);
      const b = new Builder(); for (let i = 0; i < 5; i++) b.add(tube(0.105, 0.105, 2.04, 9), shade(0xc99256, 0.88 + (i % 2) * 0.16), { z: (i - 2) * 0.195, y: -0.1, rz: Math.PI / 2 }); for (const s of [-1, 1]) b.add(box(0.1, 0.06, 0.98, 0.02, 1), 0x7a4a2c, { x: s * 0.75, y: 0 }); this.raft = this.add(b, mats.gloss); this.raft.position.x = x; }
    for (const t of m.of('door')) { const b = new Builder(); b.add(box(0.13, 1.16, 0.96, 0.015, 1), 0x4a2c26); b.add(box(0.24, 0.1, 1.02, 0.03, 1), 0xd8553a, { y: 0.6 }); for (const s of [-1, 1]) b.add(ball(0.075, 10, 8), 0xffd27a, { y: 0.66, z: s * 0.36 }); for (const s of [-1, 1]) for (const u of [-1, 1]) b.add(box(0.02, 1.02, 0.42, 0.005, 1), (x, y, z) => (Math.hypot(y - 0.1, (z + u * 0.02) * 1.6) < 0.2 ? 0xe88f52 : 0xf6e7c4), { x: s * 0.068, z: u * 0.225 }); const d = this.add(b, mats.gloss); d.position.set(t.x, 0.58, t.z); const g = new T.PlaneGeometry(0.96, 0.96); g.rotateX(-Math.PI / 2); const stop = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xc8432f, transparent: true, depthWrite: false })); stop.position.set(t.x, 0.012, t.z); this.root.add(stop); this.own.push(stop); this.doors.push({ t, mesh: d, stop, y: 0.58 }); }
    for (const t of m.of('stove')) { const b = new Builder(), ry = this.face(t); b.add(tube(0.27, 0.27, 0.02, 18), 0xff7a2a, { y: TOP + 0.022 }); b.add(tube(0.15, 0.15, 0.022, 14), 0xffd27a, { y: TOP + 0.026 }); b.add(box(0.38, 0.26, 0.02, 0.02, 1), 0xff8a32, { x: Math.sin(ry) * 0.51, y: 0.3, z: Math.cos(ry) * 0.51, ry }); const f = this.add(b, new T.MeshBasicMaterial({ vertexColors: true })); f.position.set(t.x, 0, t.z); this.fire.set(t.i, { mesh: f, t, k: 0 }); }
    this.pads = m.of('bellows').map((t) => { const b = new Builder(), g = new T.Group(); b.add(box(0.94, 0.12, 0.94, 0.04), 0x6a4030, { y: 0.06 }); const lid = new Builder(); lid.add(box(0.8, 0.08, 0.8, 0.03), RED, { y: 0.4 }); lid.add(ring(0.2, 0.03, 6, 16), 0xffd98a, { y: 0.445, rx: Math.PI / 2 }); const fold = new Builder(); for (let i = 0; i < 3; i++) fold.add(box(0.66 + (i % 2) * 0.1, 0.09, 0.66 + (i % 2) * 0.1, 0.03), 0xd9b27a, { y: 0.15 + i * 0.085 }); g.position.set(t.x, 0, t.z); this.root.add(g); this.add(b, mats.gloss, g); const c = this.add(lid, mats.gloss, g), f = this.add(fold, mats.gloss, g); return { t, lid: c, fold: f, k: 0 }; });
    if (m.of('great').length) this.pot(m, mats);
  }
  /** まん中の大鍋。具が入るほど、中身が育つ。 */
  pot(m, mats) {
    const c = m.of('great')[4], g = (this.great = new T.Group()); g.position.set(c.x, 0, c.z); this.root.add(g); const b = new Builder(); b.add(smooth([[0, 0.18], [0.95, 0.2], [1.36, 0.5], [1.42, 0.86], [1.38, 1.0]], 40, 20), 0x39404f); b.add(lathe([[1.38, 1.0], [1.47, 1.03], [1.47, 1.09], [1.36, 1.09], [1.3, 0.96], [1.2, 0.7], [0, 0.55]], 40), 0x5a6478); for (let i = 0; i < 5; i++) b.add(ball(1, 8, 6), 0x9a92a0, { x: Math.sin(i * 1.257) * 1.15, z: Math.cos(i * 1.257) * 1.15, y: 0.12, sx: 0.3, sy: 0.2, sz: 0.24 }); for (const s of [-1, 1]) b.add(ring(0.17, 0.05, 8, 16), 0x23262f, { x: s * 1.5, y: 0.85, ry: Math.PI / 2 }); for (let i = 0; i < 16; i++) b.add(box(0.1, 0.07, 0.02, 0.01, 1), 0xf0c766, { x: Math.sin(i * 0.3927) * 1.435, z: Math.cos(i * 0.3927) * 1.435, y: 0.8, ry: i * 0.3927 }); this.add(b, mats.gloss, g);
    const s = new Builder(); s.add(tube(1.3, 1.3, 0.03, 36), 0xd49a52); this.soup = this.add(s, mats.gloss, g); this.soup.position.y = 0.78; this.bits = new T.Group(); g.add(this.bits); this.bitShapes = ['k', 'd', 'f', 'r'].map((f) => { const o = new Builder(); if (f === 'r') o.add(ball(1, 12, 8), 0xfffdf4, { sx: 0.24, sy: 0.14, sz: 0.2 }); else food(o, f, f !== 'k', { s: 1.7 }); const q = o.build(); this.own.push({ geometry: q }); return q; });
    const l = new Builder(); l.add(smooth([[1.4, 0], [1.36, 0.1], [0.9, 0.3], [0.2, 0.38], [0, 0.39]], 40, 14), (x, y, z) => (Math.abs(Math.hypot(x, z) - 0.95) < 0.05 ? 0xf0c766 : 0x9a5a34)); l.add(smooth([[0.16, 0], [0.12, 0.1], [0.24, 0.22], [0, 0.27]], 18, 8), 0x5a3022, { y: 0.36 }); this.lid = this.add(l, mats.gloss, g); this.lid.visible = false; this.lidY = 1.08;
    this.fires = new T.Mesh(tube(1.1, 1.25, 0.2, 30), new T.MeshBasicMaterial({ color: 0xff8a32 })); this.fires.position.y = 0.12; g.add(this.fires); this.own.push(this.fires);
  }
  /** 大鍋の中に浮かぶ具を、数だけ並べる。 */
  fill(counts) { const key = counts.join(); if (key === this.filled) return; this.filled = key; this.bits.clear(); let i = 0; counts.forEach((n, k) => { for (let j = 0; j < Math.min(8, n); j++, i++) { const a = i * 2.4, r = 0.28 + Math.sqrt(i / 26) * 0.95, q = new T.Mesh(this.bitShapes[k], this.mats.gloss); q.position.set(Math.sin(a) * r, 0.8, Math.cos(a) * r); q.rotation.set(0, a * 1.3, 0); q.userData.a = a; this.bits.add(q); } }); }

  /** @param {object} s 厨房の今 @param {number} now 共通の時計 @param {{heat?:number, got?:number[], live:boolean}} o */
  update(dt, s, now, o) {
    this.time += dt; const { K } = this, t = this.time, ease = (a, b, k) => a + (b - a) * Math.min(1, dt * k); if (this.water) this.water.material.uniforms.t.value = t;
    if (this.raft) { const m = this.map.of('bridge'), z0 = m[0].z, z1 = m.at(-1).z, on = active(K.stage, K.t0, now, 0) ? 0 : 1, left = untilTurn(K.stage, K.t0, now), T0 = K.stage.turn - left, want = left < 700 ? on + (on ? -1 : 1) * (0.5 - (left / 700) * 0.5) : T0 < 700 && now - K.t0 > K.stage.turn ? on + (on ? -1 : 1) * (0.5 - (T0 / 700) * 0.5) : on; this.raft.position.z = z0 + (z1 - z0) * want; this.raft.position.y = 0.02 + Math.sin(t * 2.1) * 0.012; this.raft.rotation.z = Math.sin(t * 1.4) * 0.012; }
    for (const d of this.doors) { const open = active(K.stage, K.t0, now, d.t.group); d.y = ease(d.y, open ? -0.74 : 0.58, 9); d.mesh.position.y = d.y; d.stop.material.opacity = 0.62 * Math.max(0, (d.y + 0.74) / 1.32); const left = untilTurn(K.stage, K.t0, now); d.mesh.position.x = d.t.x + (left < 3000 ? Math.sin(t * 38) * 0.018 : 0); }
    for (const [i, f] of this.fire) { const hot = o.live && active(K.stage, K.t0, now, f.t.group); f.k = ease(f.k, hot ? 1 : 0, 6); const v = f.k * (0.85 + 0.15 * Math.sin(t * 13 + i)) + 0.12; f.mesh.material.color.setRGB(v, v * (0.75 + 0.25 * f.k), v * (0.7 + 0.3 * f.k)); }
    for (const p of this.pads) { p.k = ease(p.k, 0, 7); p.lid.position.y = -p.k * 0.22; p.fold.scale.y = 1 - p.k * 0.55; }
    if (this.great) { if (K.id === 'f') { const total = this.total ??= { ...s.need }; if (s.ph > 0 && !Object.keys(total).length) this.total = null; const base = [3, 3, 3, 3], got = ['k', 'd', 'f', 'r'].map((g, i) => (s.ph > 0 ? Math.max(5, (total[g] ?? 5)) : (total[g] ?? base[i]) - (s.need[g] ?? 0))); this.fill(got); const n = got.reduce((a, b) => a + b); this.soup.position.y = ease(this.soup.position.y, 0.72 + Math.min(1, n / 14) * 0.2, 4); const h = (o.heat ?? 0) / 100, v = s.ph === 1 ? 0.25 + h * 0.95 : s.ph === 2 ? 1 : 0.35; this.fires.material.color.setRGB(v * (0.9 + 0.1 * Math.sin(t * 11)), v * 0.5, v * 0.18); this.lid.visible = s.ph === 2; }
      else { this.fill(o.got ?? [0, 0, 0, 0]); this.soup.position.y = 0.74; this.fires.material.color.setRGB(0.32, 0.14, 0.08); }
      for (const q of this.bits.children) { q.position.y = this.soup.position.y + 0.05 + Math.sin(t * 1.8 + q.userData.a * 3) * 0.022; q.rotation.y += dt * 0.12; } this.bits.rotation.y += dt * (s?.ph === 1 ? 0.5 : 0.08); if (this.jump > 0) { this.jump = Math.max(0, this.jump - dt * 2.2); } this.lid.position.y = this.lidY + Math.sin(Math.PI * (this.jump ?? 0)) * 0.45 + (this.lift ?? 0); this.lid.rotation.z = Math.sin(t * 30) * 0.02 * (s?.ph === 2 ? 1 : 0) + (this.lift ?? 0) * 0.12; }
  }
  dispose() { this.root.removeFromParent(); for (const o of this.own) { o.geometry?.dispose(); if (o.material && !Object.values(this.mats).includes(o.material)) o.material.dispose(); } }
}
export { PHASES };
