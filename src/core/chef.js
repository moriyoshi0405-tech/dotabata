/** 料理人ひとり。人の操作でも、手伝い役の考えでも、同じ手足を使う。 */
import { CONFIG } from '../config.js';
import { aim, dash, facing, incoming, newBody, stepBody, underfoot } from './body.js';
import * as final from './final.js';
import { apply, canWork, clone, working } from './kitchen.js';
import { FOODS } from './recipes.js';

/** 名前(id)から決まる、0〜8 の番号。立つ所や、よける向きを人ごとに変える。 */
export const spot = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 9; };
export class Chef {
  /** @param {string} id @param {import('./ledger.js').Ledger} ledger @param {number} i 立つ所の番号 */
  constructor(id, ledger, i = 0) { this.id = id; this.ledger = ledger; this.K = ledger.K; this.body = newBody(this.K.map, i); this.body.side = spot(id) * 0.7; this.n = 0; this.tag = Math.random().toString(36).slice(2, 6); this.others = []; }
  get s() { return this.ledger.view; }
  get now() { return this.ledger.db.serverNow(); }
  get hand() { return this.s.hand[this.id] ?? null; }
  get busy() { return working(this.s, this.id); }
  /** 自分のほかの人の位置。[{id,x,z}] */
  step(dt, input, others) {
    this.others = others; const s = this.s; stepBody(this.body, input, dt, this.K, this.now, others);
    const at = working(s, this.id); if (at >= 0) { const t = this.K.map.tiles[at]; if (Math.hypot(t.x - this.body.x, t.z - this.body.z) > 1.3) this.ledger.act(this.id, ['e']); }
    if (!this.hand && !s.over) { const id = incoming(this.body, s, this.now, this.id); if (id) this.ledger.act(this.id, ['g', id]); } // 飛んできた物は、手が空いていれば受け取る
  }
  /** 本当にはせずに、できるかだけを見る。 */
  would(act) { return apply(this.K, clone(this.s), this.id, Math.round(this.now), act); }
  takes(i) { const s = clone(this.s), g = s.hand[this.id]; if (!g) return false; const r = apply(this.K, s, this.id, Math.round(this.now), ['u', i, 'x']); return r === 'put' || r === 'add'; }
  /** 今「取る・置く」を押したら何が起きるか。 { act, slot, r }。何もなければ act が null。 */
  plan() {
    const s = this.s, K = this.K, b = this.body, h = this.hand;
    if (!h) {
      const has = (t) => (t.kind === 'crate' ? true : t.kind === 'plates' ? s.at[t.i]?.n > 0 : t.kind === 'sink' ? s.at[t.i]?.c > 0 : !!s.at[t.i]), slot = facing(b, K, has), f = underfoot(b, s);
      if (f && (slot < 0 || f.d < 0.55)) return { act: ['g', f.id], slot: -1, floor: f.id, r: 'pick' };
      if (slot >= 0) return { act: ['u', slot], slot, r: 'pick' };
      return { act: null, slot: facing(b, K), r: '' };
    }
    let miss = null; const seen = new Set();
    for (let k = 0; k < 3; k++) { const slot = facing(b, K, (t) => !seen.has(t.i)); if (slot < 0) break; seen.add(slot); const r = this.would(['u', slot, 'x']); if (r && r[0] !== '!') return { act: ['u', slot], slot, r }; if (r && !miss) miss = { act: null, slot, r }; if (k === 0 && !r) miss ??= { act: null, slot, r: '' }; }
    if (miss) return miss;
    const x = b.x + Math.sin(b.yaw) * 0.6, z = b.z + Math.cos(b.yaw) * 0.6; return { act: ['x', x, z], slot: -1, r: 'drop' };
  }
  /** 取る・置く。 */
  use() { const p = this.plan(); if (!p.act) return p.r; return this.ledger.act(this.id, p.act[0] === 'u' ? ['u', p.slot, this.name()] : p.act); }
  name() { return `${this.tag}${(++this.n).toString(36)}`; }
  /** 切る・洗う・踏む・せーの の相手。 */
  job() {
    const s = this.s, K = this.K; if (K.id === 'f' && s.ph === 2) { const i = facing(this.body, K, (t) => t.kind === 'great'); return i >= 0 ? { act: ['b'], slot: i, r: 'beat' } : null; }
    const i = facing(this.body, K, (t) => (t.kind === 'bellows' ? s.ph === 1 : canWork(K, s, t.i))); if (i < 0) return null; return K.map.tiles[i].kind === 'bellows' ? { act: ['p', i], slot: i, r: 'pump' } : { act: ['w', i], slot: i, r: K.map.tiles[i].kind === 'sink' ? 'wash' : 'chop' };
  }
  work() { if (this.hand && this.s.ph !== 2) { const h = this.hand; return h.k === 'ing' && FOODS[h.g].cut && !h.c ? '!toboard' : '!hands'; } const j = this.job(); if (!j) return ''; if (this.busy === j.slot) return ''; return this.ledger.act(this.id, j.act); }
  /** 手に材料があれば投げる。なければ、すべりこむ。 */
  toss() {
    if (this.hand?.k === 'ing') return this.ledger.act(this.id, aim(this.body, this.K, this.s, this.now, this.others, (i) => this.takes(i)));
    if (this.hand) return '!toss'; return dash(this.body) ? 'dash' : '';
  }
  heat() { return this.K.id === 'f' ? final.heat(this.s, this.now) : 0; }
}
export const TOSS = CONFIG.toss;
