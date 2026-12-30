/** 料理人の動き。歩く・切る・洗う・投げる・踏む・よろこぶ。 */
import * as T from 'three';
import { chefShape, eyeShape, footShape, handShape } from './models.js';

const shapes = new Map(), foot = { g: null };
const get = (kind) => { if (!shapes.has(kind)) { const c = chefShape(kind); shapes.set(kind, { ...c, eyes: eyeShape(c.eye), hands: handShape(kind) }); } return shapes.get(kind); };
export class Actor {
  constructor(parent, mat) { this.root = new T.Group(); this.tilt = new T.Group(); this.root.add(this.tilt); parent.add(this.root); this.mat = mat; this.kind = -1; this.t = Math.random() * 9; this.walk = 0; this.hop = 0; this.swing = 0; this.blink = 2; this.yaw = 0; this.lean = 0; this.joy = 0; this.carry = new T.Vector3(); }
  dress(kind) {
    if (kind === this.kind) return; this.kind = kind; this.tilt.clear(); const s = (this.shape = get(kind)), mesh = (g) => { const m = new T.Mesh(g, this.mat); this.tilt.add(m); return m; }; foot.g ??= footShape();
    this.body = mesh(s.body); this.lid = mesh(s.lid); this.eyes = mesh(s.eyes); this.eyes.position.set(0, s.eye[1], s.eye[2]); this.eyes.rotation.x = -0.3; this.hands = [mesh(s.hands), mesh(s.hands)]; this.feet = [new T.Mesh(foot.g, this.mat), new T.Mesh(foot.g, this.mat)]; this.root.add(...this.feet); this.lid.position.y = s.hinge;
  }
  /** @param {{x:number,z:number,yaw:number,speed:number,act:string,hold:boolean}} o act: '' | chop | wash */
  update(dt, o) {
    this.t += dt; const s = this.shape, run = Math.min(1.6, o.speed / 4), t = this.t, e = (a, b, k) => a + (b - a) * Math.min(1, dt * k), dy = Math.atan2(Math.sin(o.yaw - this.yaw), Math.cos(o.yaw - this.yaw)); this.yaw += dy * Math.min(1, dt * 16); this.walk += dt * (6 + run * 9) * (run > 0.05 ? 1 : 0); this.lean = e(this.lean, run * 0.14, 9);
    this.hop = Math.max(0, this.hop - dt * 3.2); this.swing = Math.max(0, this.swing - dt * 4.5); this.joy = Math.max(0, this.joy - dt); const step = Math.sin(this.walk), bob = run > 0.05 ? Math.abs(step) * 0.075 * run : Math.sin(t * 2.4) * 0.008, jump = Math.sin(Math.PI * this.hop) * 0.38 + (this.joy > 0 ? Math.abs(Math.sin(t * 9)) * 0.2 : 0);
    this.root.position.set(o.x, jump, o.z); this.root.rotation.y = this.yaw; this.tilt.position.y = bob; this.tilt.rotation.set(this.lean + (o.act ? 0.16 : 0) - this.swing * 0.25, 0, run > 0.05 ? step * 0.07 * run : 0); const q = 1 + (run > 0.05 ? Math.abs(step) * 0.05 * run : Math.sin(t * 2.4) * 0.012) + Math.sin(Math.PI * this.hop) * 0.08; this.tilt.scale.set(2 - q, q, 2 - q); this.root.scale.setScalar(1.16);
    this.lid.position.y = s.hinge + (run > 0.05 ? Math.max(0, Math.sin(this.walk * 1.0 + 0.7)) * 0.05 * run : Math.max(0, Math.sin(t * 2.2) - 0.86) * 0.12) + Math.sin(Math.PI * this.hop) * 0.12; this.lid.rotation.z = run > 0.05 ? Math.sin(this.walk + 1) * 0.09 * run : 0;
    this.feet.forEach((f, i) => { const k = Math.sin(this.walk + i * Math.PI); f.position.set((i ? 1 : -1) * 0.15, Math.max(0, k) * 0.13 * run, Math.cos(this.walk + i * Math.PI) * -0.17 * run); f.rotation.x = -k * 0.4 * run; });
    const r = s.hand; this.hands.forEach((h, i) => { const d = i ? 1 : -1; let x = d * (r + 0.05), y = 0.3 + Math.sin(this.walk + i * Math.PI) * 0.05 * run, z = 0.08 + Math.cos(this.walk + i * Math.PI) * 0.2 * run; if (o.hold) { x = d * 0.23; y = 0.42; z = r + 0.13; } if (o.act === 'chop') { x = d * 0.14; z = r + 0.16; y = i ? 0.46 + Math.abs(Math.sin(t * 15)) * 0.26 : 0.46; } if (o.act === 'wash') { x = d * 0.16 + Math.sin(t * 9) * 0.07; z = r + 0.16 + Math.cos(t * 9) * 0.05; y = 0.46; } if (this.swing > 0) { y += Math.sin(Math.PI * this.swing) * 0.32; z += 0.2; } if (this.joy > 0) { y = 0.72; z = 0.05; } h.position.set(e(h.position.x, x, 18), e(h.position.y, y, 22), e(h.position.z, z, 18)); });
    this.blink -= dt; this.eyes.scale.y = this.blink < 0.1 ? 0.12 : 1; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.4;
    const c = Math.cos(this.yaw), n = Math.sin(this.yaw), f = r + 0.2; this.carry.set(o.x + n * f, jump + 0.4 + bob, o.z + c * f);
  }
  remove() { this.root.removeFromParent(); }
}
