/** 百福鍋の終わり: ふたが上がり、湯気が竜になって、里の上をまわる。 */
import * as T from 'three';
import { ball, Builder, cone, gloss, smooth } from './shapes.js';

const RINGS = 96, SIDES = 14, FINS = 30, LENGTH = 3.7;
const GOLD = 0xffc65a, FIRE = 0xff9a62, WHITE = 0xffffff;
/** 体の太さ。q は頭 0 → しっぽ 1。 */
const thick = (q) => (0.3 + 0.17 * Math.sin(Math.min(1, q * 3.2) * Math.PI * 0.5)) * (1 - q) ** 0.62 + 0.012;

function headShape() {
  const b = new Builder(); b.add(ball(1, 20, 14), WHITE, { sx: 0.5, sy: 0.42, sz: 0.6 }); b.add(ball(1, 16, 12), 0xfff3dc, { sx: 0.35, sy: 0.25, sz: 0.4, y: -0.09, z: 0.5 });
  for (const s of [-1, 1]) {
    b.add(ball(1, 14, 10), 0x2a2030, { x: s * 0.27, y: 0.2, z: 0.36, sx: 0.115, sy: 0.12, sz: 0.1 }); b.add(ball(0.042, 8, 6), WHITE, { x: s * 0.29, y: 0.29, z: 0.41 }); b.add(ball(1, 10, 8), 0xffa9a0, { x: s * 0.36, y: 0.03, z: 0.42, sx: 0.09, sy: 0.05, sz: 0.09 }); b.add(ball(0.04, 8, 6), 0xd9a58c, { x: s * 0.12, y: 0.06, z: 0.85 });
    b.add(cone(0.1, 0.72, 8), GOLD, { x: s * 0.23, y: 0.52, z: -0.16, rx: -0.75, rz: -s * 0.32 }); b.add(cone(0.06, 0.34, 7), GOLD, { x: s * 0.42, y: 0.66, z: -0.3, rx: -0.2, rz: -s * 1.1 });
    for (let i = 0; i < 6; i++) b.add(ball(0.045 - i * 0.005, 7, 6), GOLD, { x: s * (0.32 + i * 0.13), y: -0.1 + Math.sin(i * 0.8) * 0.09, z: 0.72 - i * 0.12 });
    for (let i = 0; i < 4; i++) b.add(smooth([[0, 0], [0.12, 0.12], [0.1, 0.32], [0, 0.6]], 9, 8), i % 2 ? FIRE : 0xffd9a0, { x: s * (0.12 + i * 0.12), y: 0.3 - i * 0.12, z: -0.3, rx: -1.7 + i * 0.05, ry: s * i * 0.28 });
  }
  b.add(ball(1, 12, 9), 0x9fd4ff, { y: 0.42, z: 0.16, sx: 0.1, sy: 0.07, sz: 0.1 }); return b.build();
}
export class Ending {
  /** @param {import('./view.js').View} view */
  constructor(view) {
    this.view = view; this.t = 0; const mat = new T.MeshMatcapMaterial({ vertexColors: true, matcap: gloss({ top: '#ffffff', mid: '#eaf3ff', low: '#8fb2ec', rim: '#d8e8ff', warm: '#ffd9a8' }), side: T.DoubleSide }), n = (RINGS + 1) * SIDES, color = new Float32Array(n * 3), index = [], c = new T.Color();
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SIDES; j++) { const up = Math.sin((j / SIDES) * Math.PI * 2), scale = (i + (j % 2) * 0.5) % 2 < 1; c.setHex(up < -0.25 ? 0xffe9c2 : up > 0.55 ? 0xbfe0ff : 0xf3f8ff).multiplyScalar(scale ? 1 : 0.93); color.set([c.r, c.g, c.b], (i * SIDES + j) * 3); if (i < RINGS) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES); index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new T.BufferAttribute(color, 3)); g.setIndex(index);
    this.body = new T.Mesh(g, mat); const f = new Builder(); f.add(smooth([[0, 0], [0.13, 0.1], [0.1, 0.3], [0, 0.62]], 8, 8), (x, y) => (y > 0.34 ? 0xffd27a : FIRE), { sx: 0.45 }); this.fins = new T.InstancedMesh(f.build(), mat, FINS); this.head = new T.Mesh(headShape(), mat); this.parts = [this.body, this.fins, this.head]; for (const m of this.parts) { m.frustumCulled = false; view.scene.add(m); }
    this.m = new T.Matrix4(); this.p = new T.Vector3(); this.q = new T.Vector3(); this.r = new T.Vector3(); this.u = new T.Vector3(); this.v = new T.Vector3(); view.kitchen.lift = 0;
  }
  /** 竜の通り道。u は鍋からの進み。鍋から立ちのぼって、輪をひろげながら里をまわる。 */
  path(u, out) { const k = Math.max(0, u), side = this.view.side, r = 0.12 + 4.3 * (1 - Math.exp(-k * 0.55)), a = k * 1.02 + 0.5, wide = side ? 0.66 : 1.42, deep = side ? 1.42 : 0.66; return out.set(Math.sin(a) * r * wide, 0.85 + 3.1 * (1 - Math.exp(-k * 0.8)) + Math.sin(k * 2.6) * 0.5, Math.cos(a) * r * deep); }
  update(dt) {
    this.t += dt; const { view: v, t } = this, K = v.kitchen, head = Math.max(0, t - 0.6) * 1.12, P = this.body.geometry.attributes.position, N = this.body.geometry.attributes.normal; K.lid.visible = true; K.lift = Math.min(6, Math.max(0, t - 0.2) ** 2 * 3.4); if (K.lift >= 6) K.lid.visible = false; v.zoom = 1 + 0.26 * (1 - Math.exp(-Math.max(0, t - 0.8) * 0.9));
    for (let i = 0; i <= RINGS; i++) {
      const q = i / RINGS, u = head - q * LENGTH, w = thick(q) * Math.min(1, Math.max(0, u) * 1.6) * (1 + 0.05 * Math.sin(i * 0.5 - t * 9)); this.path(u, this.p); this.path(u + 0.03, this.q); this.q.sub(this.p).normalize(); if (this.q.lengthSq() < 0.5) this.q.set(0, 1, 0); this.r.crossVectors(this.q, Math.abs(this.q.y) > 0.98 ? this.u.set(0, 0, 1) : this.u.set(0, 1, 0)).normalize(); this.u.crossVectors(this.r, this.q);
      for (let j = 0; j < SIDES; j++) { const a = (j / SIDES) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), nx = this.r.x * x + this.u.x * y, ny = this.r.y * x + this.u.y * y, nz = this.r.z * x + this.u.z * y, k = i * SIDES + j; P.setXYZ(k, this.p.x + nx * w, this.p.y + ny * w, this.p.z + nz * w); N.setXYZ(k, nx, ny, nz); }
      if (i % 3 === 2 && (i - 2) / 3 < FINS) { const s = Math.max(0.0001, w * 2.5); this.v.copy(this.u).addScaledVector(this.q, -0.75).normalize(); const z = this.q.clone().cross(this.v).normalize(), y2 = this.v.clone().cross(z); this.m.makeBasis(z.multiplyScalar(s), this.v.clone().multiplyScalar(s), y2.multiplyScalar(-s)).setPosition(this.p.x + this.u.x * w * 0.8, this.p.y + this.u.y * w * 0.8, this.p.z + this.u.z * w * 0.8); this.fins.setMatrixAt((i - 2) / 3, this.m); }
      if (u > 0 && Math.random() < dt * 0.55) v.fx.steam(this.p.x, this.p.y - 0.3, this.p.z, 1.7, false, 0.3);
    }
    P.needsUpdate = N.needsUpdate = this.fins.instanceMatrix.needsUpdate = true; this.path(head, this.p); this.path(head + 0.12, this.q); this.head.position.copy(this.p); this.head.lookAt(this.q); this.head.rotateZ(Math.sin(t * 2.2) * 0.12); this.head.scale.setScalar(head > 0 ? 1.45 * Math.min(1, head * 1.8) : 0.0001);
    if (Math.random() < dt * 11) { const a = Math.random() * 6.28, r = 2.5 + Math.random() * 6; v.fx.spark(Math.sin(a) * r, 2.5 + Math.random() * 2.5, Math.cos(a) * r, [[1, 0.6, 0.25], [1, 0.85, 0.4], [0.6, 0.8, 1], [1, 0.5, 0.6]][Math.floor(Math.random() * 4)], 13, 2.4); } if (t < 1.6 && Math.random() < dt * 40) v.fx.steam((Math.random() - 0.5) * 2, 1.1, (Math.random() - 0.5) * 2, 2.4, false, 0.5);
  }
  remove() { this.parts[0].material.matcap.dispose(); for (const m of this.parts) { m.removeFromParent(); m.material.dispose(); m.geometry.dispose(); } this.view.zoom = 1; if (this.view.kitchen) this.view.kitchen.lift = 0; }
}
