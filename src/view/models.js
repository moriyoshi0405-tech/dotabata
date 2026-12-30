/** 材料・器・鍋・料理人の形。素材ファイルは使わず、全部ここで作る。 */
import * as T from 'three';
import { ball, box, Builder, cone, lathe, ring, smooth, tube } from './shapes.js';
import { potReady } from '../core/recipes.js';

export const INK = 0x2a1f24;
const cap = 0x8a5230, gill = 0xf0dcb8, radish = 0xf7f5ea, leaf = 0x5fa83c, tai = 0xe8604a, belly = 0xffe2d2, meat = 0xff9a7d, rice = 0xfffdf4, lacquer = 0xb83224, inner = 0x2c1b1a;

/** 材料。b に、位置 o で足す。 */
export function food(b, g, cut, o = {}) {
  const q = new T.Matrix4().compose(new T.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0), new T.Quaternion().setFromEuler(new T.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new T.Vector3().setScalar(o.s ?? 1)), add = (geo, c, p = {}) => b.add(geo, c, { ...p, in: q });
  if (g === 'k' && !cut) { add(smooth([[0, 0.13], [0.17, 0.12], [0.23, 0.14], [0.22, 0.2], [0.13, 0.28], [0, 0.3]], 18), (x, y, z) => (y > 0.13 ? (Math.abs(x * 7) % 1 < 0.13 && Math.abs(z * 7) % 1 < 0.13 ? 0xc99a68 : cap) : gill)); add(smooth([[0.075, 0], [0.06, 0.08], [0.075, 0.15]], 12, 6), gill); }
  if (g === 'k' && cut) for (let i = 0; i < 3; i++) { const p = { x: (i - 1) * 0.12, ry: 0.25 * (i - 1), y: 0.03 + i * 0.012, rx: -0.25 }; add(box(0.1, 0.035, 0.2, 0.017, 1), gill, p); add(smooth([[0, -0.02], [0.1, -0.018], [0.13, 0], [0.1, 0.018], [0, 0.02]], 12, 6), cap, { ...p, z: -0.08 }); }
  if (g === 'd' && !cut) { add(smooth([[0, -0.3], [0.03, -0.24], [0.085, -0.05], [0.105, 0.12], [0.08, 0.2], [0, 0.22]], 14), radish, { rz: Math.PI / 2, y: 0.11 }); for (const a of [-0.5, 0, 0.5]) add(cone(0.045, 0.2, 6), leaf, { x: -0.29, y: 0.13 + Math.abs(a) * 0.03, z: a * 0.13, rz: 1.45, ry: a }); }
  if (g === 'd' && cut) for (let i = 0; i < 3; i++) { const p = { x: (i - 1) * 0.11, y: 0.04 + i * 0.03, z: (i % 2) * 0.05 - 0.02, rx: 0.12 * i, rz: -0.12 }; add(tube(0.115, 0.115, 0.045, 16), radish, p); add(tube(0.075, 0.075, 0.048, 14), 0xffffff, p); }
  if (g === 'f' && !cut) { add(ball(1, 14, 10), (x, y) => (y < -0.25 ? belly : tai), { sx: 0.25, sy: 0.12, sz: 0.095, y: 0.13 }); add(cone(0.12, 0.14, 4), tai, { x: -0.29, y: 0.14, rz: -Math.PI / 2, sz: 0.35 }); add(cone(0.07, 0.12, 4), 0xc9402f, { x: 0.01, y: 0.27, sz: 0.3 }); for (const z of [0.082, -0.082]) { add(ball(0.03, 8, 6), 0xffffff, { x: 0.16, y: 0.155, z }); add(ball(0.017, 6, 5), INK, { x: 0.172, y: 0.158, z: z * 1.22 }); } }
  if (g === 'f' && cut) for (let i = 0; i < 3; i++) add(box(0.13, 0.05, 0.22, 0.022, 1), (x, y, z) => (Math.abs(z * 13 + 20) % 1 < 0.28 ? 0xffd9c9 : meat), { x: (i - 1) * 0.12, y: 0.035 + i * 0.022, ry: 0.35, rz: -0.18 });
  if (g === 'r') { add(box(0.34, 0.2, 0.34, 0.02, 1), 0xd9a765, { y: 0.1 }); add(box(0.28, 0.03, 0.28, 0.01, 1), 0x7a5230, { y: 0.195 }); add(ball(1, 12, 8), rice, { sx: 0.135, sy: 0.09, sz: 0.135, y: 0.19 }); }
}
const broth = { kk: 0xb87a3c, dk: 0xd8b46a, r: 0xfff8e6, kr: 0xe8c98e, k: 0xc99a62, d: 0xe6d9ae };
/** 煮物の見た目。半径 R の器の、高さ y に。 */
function stew(b, inside, R, y, dark) {
  const c = dark ? 0x1d1614 : (broth[inside] ?? 0xd8b46a); if (inside.includes('r')) { b.add(ball(1, 14, 8), c, { sx: R * 0.92, sy: R * 0.42, sz: R * 0.92, y: y - R * 0.1 }); if (inside.includes('k') && !dark) for (let i = 0; i < 4; i++) b.add(box(0.09, 0.03, 0.05, 0.012, 1), cap, { x: Math.sin(i * 1.7) * R * 0.45, z: Math.cos(i * 1.7) * R * 0.45, y: y + R * 0.2, ry: i }); return; }
  b.add(tube(R * 0.95, R * 0.95, 0.02, 20), c, { y }); if (dark) return; [...inside].forEach((g, i) => { for (let k = 0; k < 2; k++) { const a = i * 2.4 + k * 3.3, p = { x: Math.sin(a) * R * 0.5, z: Math.cos(a) * R * 0.5, y: y + 0.025, ry: a }; if (g === 'k') { b.add(ball(1, 10, 6), cap, { ...p, sx: R * 0.32, sy: 0.05, sz: R * 0.32 }); b.add(ball(1, 8, 5), 0xd9b080, { ...p, y: y + 0.06, sx: R * 0.1, sy: 0.02, sz: R * 0.1 }); } else b.add(tube(R * 0.3, R * 0.3, 0.05, 12), radish, p); } });
}
/** 器。dirty なら使ったあと。 */
export function bowl(b, o = {}) { const y = o.y ?? 0; b.add(lathe([[0, 0.02], [0.1, 0.02], [0.12, 0], [0.13, 0.03], [0.2, 0.07], [0.25, 0.15], [0.255, 0.17], [0.235, 0.165], [0.18, 0.09], [0, 0.07]], 22), (r0, y0, z0) => (o.dirty ? (y0 > 0.1 && Math.hypot(r0, z0) < 0.24 ? 0x6b4a34 : 0x9a6a58) : y0 > 0.155 ? 0xe2b04a : Math.hypot(r0, z0) < 0.236 && y0 > 0.06 ? inner : lacquer), { y }); if (o.dirty) b.add(tube(0.1, 0.13, 0.015, 12), 0x8c6a3c, { y: y + 0.085, x: 0.03 }); }

const cache = new Map();
/** 物の形の名前。中身が同じなら同じ形を使い回す。 */
export function lookOf(it, burnt) { if (it.k === 'ing') return `i${it.g}${it.c}`; if (it.k === 'pot') return `p${it.in}${burnt ? '!' : ''}`; if (it.k === 'plate') return `b${it.pot}/${it.top}`; if (it.k === 'dirty') return `d${Math.min(5, it.n)}`; if (it.k === 'stack') return `s${Math.min(6, it.n)}`; return 'x'; }
export function shapeOf(look) {
  if (cache.has(look)) return cache.get(look); const b = new Builder(), k = look[0], v = look.slice(1);
  if (k === 'i') food(b, v[0], v[1] === '1' && v[0] !== 'r', { s: 1.25 });
  if (k === 'p') { const dark = v.endsWith('!'), inside = v.replace('!', ''); b.add(smooth([[0, 0.02], [0.2, 0.03], [0.31, 0.1], [0.335, 0.2], [0.32, 0.29]], 24), 0x3a3f4c); b.add(lathe([[0.32, 0.29], [0.35, 0.3], [0.35, 0.325], [0.31, 0.325], [0.29, 0.29], [0.27, 0.16], [0, 0.12]], 24), 0x5b6274); for (const s of [-1, 1]) b.add(ring(0.075, 0.022, 7, 12), 0x23262f, { x: s * 0.385, y: 0.245, rx: Math.PI / 2 }); if (inside) stew(b, inside, 0.29, 0.255, dark); }
  if (k === 'b') { const [pot, top] = v.split('/'); bowl(b); if (pot) stew(b, pot, 0.215, 0.13); [...top].forEach((g, i) => food(b, g, true, pot.includes('r') ? { y: 0.21, s: 0.8, ry: 0.5 } : { x: (i - (top.length - 1) / 2) * 0.17, y: 0.11, z: i ? 0.03 : -0.02, s: 0.66, ry: i * 0.6 })); }
  if (k === 'd') for (let i = 0; i < Number(v); i++) bowl(b, { y: i * 0.075, dirty: true });
  if (k === 's') for (let i = 0; i < Number(v); i++) bowl(b, { y: i * 0.075 });
  const g = b.build(); cache.set(look, g); return g;
}

// --- 料理人(台所道具)。0 やかん 1 土鍋 2 せいろ 3 とっくり 4 すり鉢 5 おひつ
const cloth = [0xe2683c, 0x3d6fb8, 0x5b9a48, 0xd9688f, 0x8a62b4, 0xd9a640];
/** @returns {{body:T.BufferGeometry, lid:T.BufferGeometry, hinge:number, eye:[number,number,number], hand:number}} */
export function chefShape(kind) {
  const b = new Builder(), l = new Builder(), c = cloth[kind]; let hinge = 0.6, eye = [0.13, 0.42, 0.33], hand = 0.36;
  const band = (r, y, t = 0.045) => { b.add(ring(r, t, 8, 26), c, { y, rx: Math.PI / 2 }); b.add(ball(0.06, 8, 6), c, { y, z: -r - 0.02 }); for (const s of [-1, 1]) b.add(box(0.09, 0.03, 0.17, 0.014, 1), c, { x: s * 0.055, y: y - 0.05, z: -r - 0.09, rx: 0.7, ry: s * 0.35 }); };
  if (kind === 0) { b.add(smooth([[0, 0.1], [0.26, 0.1], [0.4, 0.24], [0.41, 0.4], [0.31, 0.56], [0.17, 0.61]], 26), 0xd98a4e); b.add(ring(0.175, 0.02, 6, 20), 0xa55c2c, { y: 0.61, rx: Math.PI / 2 }); b.add(smooth([[0.055, 0], [0.045, 0.1], [0.04, 0.2], [0.055, 0.22]], 10, 6), 0xd98a4e, { x: 0.36, y: 0.36, rz: -0.75 }); b.add(ring(0.3, 0.028, 7, 18, Math.PI), 0x8c4a24, { y: 0.56, ry: 0 }); band(0.4, 0.28); l.add(smooth([[0.17, 0], [0.15, 0.05], [0, 0.08]], 20, 6), 0xe9a468); l.add(ball(0.05, 10, 8), 0x3a2a26, { y: 0.11 }); hinge = 0.61; eye = [0.13, 0.46, 0.335]; }
  if (kind === 1) { b.add(smooth([[0, 0.1], [0.28, 0.1], [0.42, 0.24], [0.46, 0.42], [0.44, 0.48]], 26), (x, y) => (y > 0.38 ? 0x51678c : 0xe9e0cf)); for (const s of [-1, 1]) b.add(box(0.13, 0.07, 0.17, 0.03), 0x51678c, { x: s * 0.49, y: 0.41 }); band(0.445, 0.31); l.add(smooth([[0.45, 0], [0.42, 0.06], [0.25, 0.16], [0, 0.19]], 26, 10), (x, y, z) => (Math.abs(Math.hypot(x, z) - 0.28) < 0.05 ? 0xf3ead8 : 0x51678c)); l.add(smooth([[0.06, 0], [0.05, 0.04], [0.09, 0.09], [0, 0.11]], 14, 6), 0xe9e0cf, { y: 0.17 }); hinge = 0.49; eye = [0.15, 0.37, 0.415]; hand = 0.42; }
  if (kind === 2) { for (const y of [0.1, 0.33]) { b.add(lathe([[0, y], [0.37, y], [0.385, y + 0.02], [0.385, y + 0.2], [0.37, y + 0.22], [0, y + 0.22]], 26), (x, yy) => (yy < y + 0.05 || yy > y + 0.17 ? 0xb98a4c : 0xe6c587)); } b.add(box(0.05, 0.4, 0.03, 0.01, 1), 0x9a6d38, { x: 0.36, y: 0.32, z: 0.14, ry: 1.2 }); band(0.39, 0.325, 0.04); l.add(smooth([[0.39, 0], [0.39, 0.05], [0.3, 0.09], [0, 0.13]], 26, 10), (x, y, z) => ((Math.floor(x * 11 + 50) + Math.floor(z * 11 + 50)) % 2 ? 0xdcb877 : 0xc69a58)); l.add(ring(0.07, 0.02, 6, 12, Math.PI), 0x8a5f30, { y: 0.11 }); hinge = 0.56; eye = [0.14, 0.45, 0.355]; hand = 0.38; }
  if (kind === 3) { b.add(smooth([[0, 0.1], [0.24, 0.1], [0.36, 0.22], [0.35, 0.4], [0.24, 0.57], [0.16, 0.67], [0.15, 0.74], [0.2, 0.79]], 26, 20), (x, y) => (y > 0.7 || (y > 0.2 && y < 0.235) ? 0xd9688f : 0xf6f1ea)); band(0.29, 0.52, 0.04); l.add(lathe([[0, 0.07], [0.18, 0.0], [0.2, 0.0], [0.12, 0.1], [0.1, 0.12], [0, 0.12]], 20), 0xf0b9cb); hinge = 0.79; eye = [0.12, 0.38, 0.32]; hand = 0.34; }
  if (kind === 4) { b.add(smooth([[0, 0.1], [0.2, 0.1], [0.27, 0.2], [0.38, 0.42], [0.45, 0.56]], 26), (x, y) => (y > 0.47 ? 0x6b4a86 : 0xb98f76)); b.add(lathe([[0.45, 0.56], [0.47, 0.59], [0.44, 0.61], [0.4, 0.57]], 26), 0x6b4a86); band(0.36, 0.37, 0.042); l.add(lathe([[0.42, 0], [0, -0.06]], 24), 0x8d6a56); l.add(smooth([[0.05, 0], [0.06, 0.1], [0.075, 0.36], [0.06, 0.44], [0, 0.46]], 12, 8), 0xe3c79a, { x: -0.1, z: -0.12, y: -0.04, rz: 0.35, rx: -0.25 }); hinge = 0.58; eye = [0.14, 0.46, 0.375]; hand = 0.36; }
  if (kind === 5) { b.add(lathe([[0, 0.1], [0.35, 0.1], [0.38, 0.12], [0.4, 0.5], [0.38, 0.52], [0, 0.52]], 26), (x, y, z) => (y > 0.17 && y < 0.2 ? 0xc77c33 : Math.floor((Math.atan2(x, z) * 26) / Math.PI / 2 + 40) % 2 ? 0xe8c78e : 0xdcb676)); b.add(ring(0.395, 0.017, 6, 26), 0xc77c33, { y: 0.19, rx: Math.PI / 2 }); band(0.4, 0.31, 0.042); l.add(lathe([[0.43, 0], [0.43, 0.07], [0.41, 0.09], [0, 0.09]], 26), 0xe3bf82); l.add(box(0.5, 0.05, 0.09, 0.015, 1), 0xc99a58, { y: 0.115 }); hinge = 0.52; eye = [0.14, 0.42, 0.375]; }
  return { body: b.build(), lid: l.build(), hinge, eye, hand };
}
export function eyeShape(e) { const b = new Builder(); for (const s of [-1, 1]) { b.add(ball(0.062, 12, 9), 0xffffff, { x: s * e[0], z: 0, sy: 1.15, sz: 0.6 }); b.add(ball(0.042, 10, 8), INK, { x: s * e[0], z: 0.022, sy: 1.2, sz: 0.6 }); b.add(ball(0.014, 6, 5), 0xffffff, { x: s * e[0] + 0.014, y: 0.018, z: 0.05 }); b.add(ball(0.04, 8, 6), 0xf39a86, { x: s * (e[0] + 0.085), y: -0.075, z: -0.02, sz: 0.4, sy: 0.6 }); } b.add(ring(0.032, 0.011, 5, 10, Math.PI), INK, { y: -0.06, z: 0.02, rz: Math.PI }); return b.build(); }
export function handShape(kind) { const b = new Builder(); b.add(ball(0.085, 12, 9), 0xfff0dc); b.add(ring(0.062, 0.024, 6, 12), cloth[kind], { z: -0.055 }); return b.build(); }
export function footShape() { const b = new Builder(); b.add(ball(1, 12, 8), 0x4a3440, { sx: 0.085, sy: 0.065, sz: 0.125, y: 0.05, z: 0.03 }); return b.build(); }
export const complete = (list, inside) => potReady(list, inside);
