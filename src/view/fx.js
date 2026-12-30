/** 湯気・火の粉・きらめき。点の集まり1つ(描画命令1つ)で、ふつうの重ね方と光る重ね方の両方をまかなう。 */
import * as T from 'three';

const N = 360;
const material = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { k: { value: 600 } }, vertexShader: 'attribute vec4 tint; attribute float size; uniform float k; varying vec4 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position,1.); gl_PointSize = size * k / -m.z; gl_Position = projectionMatrix * m; }', fragmentShader: `varying vec4 c; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., 0., d); a *= a; gl_FragColor = vec4(c.rgb * a, c.a * a);
  #include <colorspace_fragment>
  if (c.a > 0.) gl_FragColor = vec4(pow(c.rgb / c.a, vec3(.4545)) * c.a * a, c.a * a); }` }); // 湯気は、色を画面の明るさに直してから薄める。先に薄めると白く光ってしまう
export class Fx {
  constructor(scene) { const g = (this.g = new T.BufferGeometry()); this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 4); this.s = new Float32Array(N); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('tint', new T.BufferAttribute(this.c, 4)); g.setAttribute('size', new T.BufferAttribute(this.s, 1)); this.points = new T.Points(g, material()); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points); this.list = []; this.scene = scene; this.still = null; }
  /** 動かない明かりのにじみ。 */
  glows(list, color) { this.still?.removeFromParent(); this.still?.geometry.dispose(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap((l) => l.slice(0, 3)), 3)); g.setAttribute('tint', new T.Float32BufferAttribute(list.flatMap(() => [color[0] * 0.2, color[1] * 0.17, color[2] * 0.12, 0]), 4)); g.setAttribute('size', new T.Float32BufferAttribute(list.map((l) => l[3] * 1.5), 1)); this.still = new T.Points(g, this.points.material); this.still.frustumCulled = false; this.still.renderOrder = 4; this.scene.add(this.still); }
  /** 1つ出す。o: x y z vx vy vz life size grow color[r,g,b] a(濃さ) glow(光る) drag */
  add(o) { if (this.list.length >= N) this.list.shift(); this.list.push({ vx: 0, vy: 0, vz: 0, life: 1, size: 0.3, grow: 0, a: 0.5, drag: 0, g: 0, ...o, t: 0 }); }
  burst(n, f) { for (let i = 0; i < n; i++) this.add(f(i)); }
  steam(x, y, z, k = 1, dark = false, a = 0.42) { this.add({ x: x + (Math.random() - 0.5) * 0.25 * k, y, z: z + (Math.random() - 0.5) * 0.25 * k, vy: 0.55 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.18, life: 1.3 + Math.random() * 0.8, size: 0.28 * k, grow: 0.42 * k, a: dark ? 0.6 : a, color: dark ? [0.1, 0.08, 0.1] : [0.95, 0.95, 1] }); }
  spark(x, y, z, color = [1, 0.75, 0.3], n = 8, v = 1.8) { this.burst(n, (i) => { const a = (i / n) * 6.28 + Math.random(), u = v * (0.5 + Math.random() * 0.6); return { x, y, z, vx: Math.sin(a) * u, vz: Math.cos(a) * u, vy: 1.2 + Math.random() * 1.6, g: -5, life: 0.45 + Math.random() * 0.3, size: 0.13, color, glow: 1, a: 0.9 }; }); }
  puff(x, z, n = 5) { this.burst(n, (i) => { const a = (i / n) * 6.28; return { x, y: 0.08, z, vx: Math.sin(a) * 0.9, vz: Math.cos(a) * 0.9, vy: 0.25, drag: 3, life: 0.4, size: 0.2, grow: 0.3, a: 0.28, color: [0.9, 0.85, 0.8] }; }); }
  update(dt) {
    let n = 0; for (const q of this.list) { q.t += dt; if (q.t >= q.life) continue; q.vy += q.g * dt; const d = Math.exp(-q.drag * dt); q.vx *= d; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; this.list[n] = q; const k = q.t / q.life, f = Math.min(1, k * 6) * (1 - k) * q.a; this.p.set([q.x, q.y, q.z], n * 3); this.c.set([q.color[0] * f, q.color[1] * f, q.color[2] * f, q.glow ? 0 : f], n * 4); this.s[n] = q.size + q.grow * q.t; n++; } this.list.length = n;
    this.g.setDrawRange(0, n); for (const k of ['position', 'tint', 'size']) this.g.attributes[k].needsUpdate = true;
  }
}
