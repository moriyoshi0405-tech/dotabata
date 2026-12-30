/** 形づくりの道具。小さな部品に色をつけて1つの形にまとめる(描画命令を減らすため)。 */
import * as T from 'three';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(), N = new T.Matrix3(), V = new T.Vector3(), C = new T.Color();
/** 角を落とした箱。r: 角の丸み。 */
export function box(w, h, d, r = 0.04, seg = 2) {
  const k = Math.min(r, w / 2, h / 2, d / 2), g = new T.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1), p = g.attributes.position, n = g.attributes.normal, half = [w / 2 - k, h / 2 - k, d / 2 - k], L = seg * 2 + 1;
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], o = [0, 0, 0], c = [0, 0, 0]; for (let a = 0; a < 3; a++) { const t = Math.round((v[a] + 0.5) * L); if (t <= seg) { c[a] = -half[a]; o[a] = -(1 - t / seg); } else { c[a] = half[a]; o[a] = (t - seg - 1) / seg; } } const l = Math.hypot(...o) || 1, m = Math.max(Math.abs(o[0]), Math.abs(o[1]), Math.abs(o[2])), f = m > 0 ? 1 / l : 0; p.setXYZ(i, c[0] + o[0] * f * k, c[1] + o[1] * f * k, c[2] + o[2] * f * k); n.setXYZ(i, o[0] * f, o[1] * f, o[2] * f); }
  return g;
}
/** 輪郭 [[半径, 高さ], …] を回した形。 */
export const lathe = (pts, seg = 20) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg);
/** なめらかな輪郭。 */
export const smooth = (pts, seg = 20, n = 14) => new T.LatheGeometry(new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y))).getPoints(n).map((v) => new T.Vector2(Math.max(0, v.x), v.y)), seg);
export const ball = (r = 1, a = 14, b = 10) => new T.SphereGeometry(r, a, b);
export const tube = (r0, r1, h, seg = 14, open = false) => new T.CylinderGeometry(r1, r0, h, seg, 1, open);
export const ring = (r, t, a = 8, b = 20, arc = Math.PI * 2) => new T.TorusGeometry(r, t, a, b, arc);
export const cone = (r, h, seg = 10) => new T.ConeGeometry(r, h, seg);

/** 部品をためて、1つの形にする。 */
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.glow = []; }
  /** @param {T.BufferGeometry} g @param {number|((x:number,y:number,z:number)=>number)} color @param {object} o x y z rx ry rz s(大きさ) sx sy sz glow(光る度合い: 影や明かりの影響を受けない) */
  add(g, color, o = {}) {
    const s = o.s ?? 1; M.compose(P.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), S.set((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s)); if (o.in) M.premultiply(o.in); N.getNormalMatrix(M);
    const a = g.attributes.position, b = g.attributes.normal, base = this.p.length / 3, k = typeof color === 'function' ? color : null; if (!k) { if (color.isColor) C.copy(color); else C.setHex(color); }
    for (let j = 0; j < a.count; j++) { V.fromBufferAttribute(a, j); if (k) { const h = k(V.x, V.y, V.z); if (h.isColor) C.copy(h); else C.setHex(h); } V.applyMatrix4(M); this.p.push(V.x, V.y, V.z); V.fromBufferAttribute(b, j).applyMatrix3(N).normalize(); this.n.push(V.x, V.y, V.z); this.c.push(C.r, C.g, C.b); this.glow.push(o.glow ?? 0); }
    if (g.index) for (let j = 0; j < g.index.count; j++) this.i.push(base + g.index.getX(j)); else for (let j = 0; j < a.count; j++) this.i.push(base + j);
    return this;
  }
  /** 四角い面を n × m に分けて足す(明かりを細かく焼くため)。上向き。 */
  floor(x, y, z, w, d, n, m, color) { const g = new T.PlaneGeometry(w, d, n, m); g.rotateX(-Math.PI / 2); return this.add(g, color, { x, y, z }); }
  get size() { return this.p.length / 3; }
  build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

/**
 * 明かりを頂点の色に焼く。動かない物は、これで影も明かりも計算なしで描ける。
 * @param {Builder} b @param {object} L { sky:[r,g,b], ground:[r,g,b], sun:[r,g,b], dir:[x,y,z], lamps:[{x,y,z,r,c:[r,g,b]}], boxes:[{x0,x1,z0,z1,h}] }
 */
export function bake(b, L) {
  const d = new T.Vector3(...L.dir).normalize(), rays = [[0, 0], [0.09, 0.04], [-0.07, 0.08], [0.03, -0.1], [-0.1, -0.05]].map(([u, v]) => new T.Vector3(d.x + u, d.y, d.z + v).normalize());
  const cell = new Map(), key = (x, z) => `${Math.floor(x)},${Math.floor(z)}`; for (const q of L.boxes) for (let x = Math.floor(q.x0); x <= Math.floor(q.x1 - 1e-6); x++) for (let z = Math.floor(q.z0); z <= Math.floor(q.z1 - 1e-6); z++) { const k = `${x},${z}`; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(q); }
  const high = (x, z) => { let h = 0; for (const q of cell.get(key(x, z)) ?? []) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) h = Math.max(h, q.h); return h; };
  const lit = (x, y, z) => { let n = 0; for (const r of rays) { let ok = 1; for (let t = 0.12; t < 3; t += 0.17) { const py = y + r.y * t; if (py > 2.2) break; if (high(x + r.x * t, z + r.z * t) > py + 0.02) { ok = 0; break; } } n += ok; } return n / rays.length; };
  for (let j = 0; j < b.size; j++) {
    if (b.glow[j] >= 1) continue; const x = b.p[j * 3], y = b.p[j * 3 + 1], z = b.p[j * 3 + 2], nx = b.n[j * 3], ny = b.n[j * 3 + 1], nz = b.n[j * 3 + 2], up = ny * 0.5 + 0.5, X = x + nx * 0.03, Y = y + ny * 0.03, Z = z + nz * 0.03;
    let ao = 1; if (y < 1.2) { let k = 0; for (let a = 0; a < 8; a++) { const s = Math.sin(a * 0.785), c = Math.cos(a * 0.785); if (high(X + s * 0.22, Z + c * 0.22) > Y + 0.05) k += 0.6; if (high(X + s * 0.45, Z + c * 0.45) > Y + 0.15) k += 0.4; } ao = 1 - (k / 8) * 0.55; }
    const face = Math.max(0, nx * d.x + ny * d.y + nz * d.z), sun = face > 0 ? face * lit(X, Y, Z) : 0, out = [0, 1, 2].map((i) => (L.ground[i] * (1 - up) + L.sky[i] * up) * ao + L.sun[i] * sun);
    for (const l of L.lamps) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, D = Math.hypot(dx, dy, dz); if (D > l.r) continue; const f = (1 - D / l.r) ** 2 * (0.45 + 0.55 * Math.max(0, (nx * dx + ny * dy + nz * dz) / D)) * (0.4 + 0.6 * ao); for (let i = 0; i < 3; i++) out[i] += l.c[i] * f; }
    for (let i = 0; i < 3; i++) b.c[j * 3 + i] *= out[i] * (1 - b.glow[j]) + b.glow[j];
  }
  return b;
}
/** つやのある焼き物のような見え方の丸い絵(matcap)。動く物は、これで明かりの計算なしに立体に見せる。 */
export function gloss({ top = '#fff6e4', mid = '#cfc3c4', low = '#5a4a68', rim = '#8d7fa8', shine = 1, warm = '#ffbf80' } = {}) {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); let f = g.createLinearGradient(n * 0.3, 0, n * 0.62, n); f.addColorStop(0, top); f.addColorStop(0.5, mid); f.addColorStop(1, low); g.fillStyle = f; g.fillRect(0, 0, n, n);
  f = g.createRadialGradient(n * 0.5, n * 0.5, n * 0.34, n * 0.5, n * 0.5, n * 0.5); f.addColorStop(0, '#0000'); f.addColorStop(0.75, '#1a103055'); f.addColorStop(1, `${rim}aa`); g.fillStyle = f; g.fillRect(0, 0, n, n);
  f = g.createRadialGradient(n * 0.86, n * 0.62, 2, n * 0.86, n * 0.62, n * 0.34); f.addColorStop(0, `${warm}99`); f.addColorStop(1, `${warm}00`); g.fillStyle = f; g.fillRect(0, 0, n, n);
  if (shine) { f = g.createRadialGradient(n * 0.36, n * 0.25, 1, n * 0.36, n * 0.25, n * 0.17); f.addColorStop(0, `rgba(255,255,255,${0.95 * shine})`); f.addColorStop(0.35, `rgba(255,255,255,${0.42 * shine})`); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, n, n); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
/** 数の並びから、いつも同じ散らばり。 */
export function scatter(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
export const shade = (hex, k) => { const c = new T.Color(hex); return new T.Color(c.r * k, c.g * k, c.b * k); };
