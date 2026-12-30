/** 部屋・進み・帳面・料理人をつなぐ。画面の機能は使わない(試験でも同じものを動かす)。 */
import { CONFIG } from '../config.js';
import { isHelper, Session } from '../net/session.js';
import { Brain } from './brain.js';
import { close, go, readG } from './campaign.js';
import { Chef, spot } from './chef.js';
import { humans, lamps } from './kitchen.js';
import { Ledger } from './ledger.js';

const HELPER = '~h';
export class Game {
  /** @param {Session} net @param {{helper?:boolean, brain?:object}} o helper: 一人のとき手伝い役を呼ぶか */
  constructor(net, o = {}) {
    this.net = net; this.o = o; this.g = readG(null); this.ledger = null; this.chef = null; this.helper = null; this.input = { x: 0, z: 0 }; this.gone = new Map(); this.closing = 0; this.hold = '';
    /** 所が変わった / 進みの記録が変わった / 先を越された */
    this.onScene = () => {}; this.onProgress = () => {}; this.onLost = () => {};
    net.onShared = (v) => this.shared(v);
  }
  get now() { return this.net.db?.serverNow() ?? Date.now(); }
  get me() { return this.net.db?.uid ?? ''; }
  get s() { return this.ledger?.view; }
  get K() { return this.ledger?.K; }
  /** 部屋に入る。 */
  async join(code, who) { this.leaving = false; this.drop(); this.g = readG(null); this.run = -1; return this.net.join(code, who); }
  async leave() { this.leaving = true; await this.dismiss(); this.drop(); await this.net.leave(); } // leaving: 返事を待つ間に、手伝い役を呼び直さない
  drop() { this.ledger?.close(); this.ledger = this.chef = null; this.run = -1; }
  shared(raw) {
    const g = readG(raw), was = this.g; this.g = g;
    if (g.r !== this.run) {
      const at = this.chef?.body, from = this.K?.id; this.drop(); this.run = g.r; this.closing = 0; this.gone.clear();
      this.ledger = new Ledger(this.net.db, `${this.net.root}/v/l/${g.r}`, { id: g.m, t0: g.t0, seed: g.seed, crew: g.crew }); this.ledger.onLost = (id, a) => id === this.me && this.onLost(a);
      const seat = (id) => { if (g.m === 'p') return spot(id); const i = g.crew.indexOf(id); return i >= 0 ? i : g.crew.length + [...this.net.others.keys(), this.me].sort().indexOf(this.me); };
      this.chef = new Chef(this.me, this.ledger, seat(this.me)); if (from === 'p' && g.m === 'p' && at) Object.assign(this.chef.body, at);
      if (this.helper) { this.helper.chef = new Chef(this.helper.id, this.ledger, seat(this.helper.id)); this.helper.brain = new Brain(this.helper.chef, this.o.brain); }
      this.onScene(g, was);
    }
    this.onProgress(g);
  }
  /** ほかの人。[{id,x,z,hold,name,color,…}] 位置は少し遅れて見える。 */
  mates(of = this.me) {
    const now = this.now, out = []; for (const o of this.net.others.values()) { if (o.id === of || o.id === this.helper?.id) continue; const p = o.track.at(now); if (p) out.push({ ...p, id: o.id, hold: o.hold, name: o.name, color: o.color, bubble: o.bubble }); }
    const mine = (id, chef, who, hold, bubble) => id !== of && chef && out.push({ ...chef.body, id, hold, name: who?.name, color: who?.color, bubble, near: true });
    if (this.helper) mine(this.helper.id, this.helper.chef, this.helper.net.who, this.helper.brain.hold, null); mine(this.me, this.chef, this.net.who, '', this.net.bubble); return out;
  }
  /** 一人のとき、手伝い役を呼ぶ。人が増えたら、次の厨房から帰る。 */
  async manageHelper() {
    if (this.calling || this.leaving || !this.o.helper || !this.chef) return; const alone = [...this.net.others.keys()].every((id) => isHelper(id));
    if (alone && !this.helper) { this.calling = true; const db = { ...this.net.db, uid: this.me + HELPER }, net = new Session(this.net.cfg, async () => db, this.net.codec), used = [this.net.who.color]; try { await net.join(this.net.code, { name: 'おたすけ', color: [5, 2, 1, 0].find((c) => !used.includes(c)) }); if (this.chef && !this.leaving) { const chef = new Chef(db.uid, this.ledger, 1); chef.body.x = Math.max(-4, Math.min(4, chef.body.x)); this.helper = { id: db.uid, net, chef, brain: new Brain(chef, this.o.brain) }; } else await net.leave(); } catch { /* 次のコマでやり直す */ } this.calling = false; }
    else if (!alone && this.helper && (this.g.m === 'p' || this.s.over)) await this.dismiss(); // 厨房の途中では帰らない。結果の画面から次へ進むこともある
  }
  async dismiss() { const h = this.helper; this.helper = null; if (h) { const { x, z } = h.chef.body; if (this.ledger) this.ledger.act(h.id, ['q', h.id, x, z]); await h.net.leave(); } }
  /** はじめからいる人の一覧。 */
  crew() { return [this.me, ...[...this.net.others.keys()].filter((id) => !isHelper(id)), ...(this.helper && [...this.net.others.keys()].every(isHelper) ? [this.helper.id] : [])].sort((a, b) => isHelper(a) - isHelper(b) || (a < b ? -1 : 1)); }
  /** 次の所へ、みんなを連れて移る。 */
  async start(to) { const r = this.g.r, now = this.now, crew = this.crew(); const v = await this.net.change((raw) => go(raw, r, to, { now, crew })); if (v && readG(v).r === r + 1 && r >= 0) this.net.db.remove(`${this.net.root}/v/l/${r}`)?.catch?.(() => {}); }
  /** ゲームを dt 秒進める。描画とは分けてある。 */
  tick(dt) {
    if (!this.net.code || !this.ledger) return; const now = this.now, s = this.ledger.now(), waiting = now < this.K.t0, mates = this.mates(); this.manageHelper();
    this.chef.step(dt, waiting || s.over ? { x: 0, z: 0 } : this.input, mates); this.net.doing(this.hold); this.net.update(dt, this.chef.body);
    if (this.helper) { const h = this.helper, m = this.mates(h.id), v = waiting ? { x: 0, z: 0 } : h.brain.step(dt, m); h.chef.step(dt, v, m); h.net.doing(h.brain.hold); h.net.update(dt, h.chef.body); }
    this.watch(now); if (s.over && this.g.fin < 0 && this.g.m !== 'p') this.finish(dt);
  }
  /** 抜けた人の持ち物を、床に出す。気づいた人のうち、名前の順に早い人が書く。 */
  watch(now) {
    const s = this.s; if (s.over) return; const here = [this.me, ...this.net.others.keys(), ...(this.helper ? [this.helper.id] : [])].sort(), rank = here.indexOf(this.me);
    for (const id of s.crew) { if (s.away.includes(id) || here.includes(id)) { this.gone.delete(id); continue; } if (!this.gone.has(id)) this.gone.set(id, { t: now, at: this.last?.get(id) }); const g = this.gone.get(id); if (now - g.t > CONFIG.gone.wait + rank * CONFIG.gone.lag) { this.ledger.act(this.me, ['q', id, g.at?.x ?? 0, g.at?.z ?? 0]); this.gone.delete(id); } }
    this.last = new Map([...(this.last ?? []), ...this.mates().map((p) => [p.id, { x: p.x, z: p.z }])]);
  }
  /** 終わったことを書く。遅れて届く行を少し待ってから。 */
  finish(dt) {
    this.closing += dt; const rank = this.crew().filter((id) => !isHelper(id)).indexOf(this.me); if (this.closing < 1 + rank * 0.8 || this.writing) return; this.writing = true; const { r } = this.g, s = this.s, out = { lamps: lamps(this.K, s), score: s.score, tally: s.tally, ph: s.ph };
    this.net.change((raw) => close(raw, r, out)).finally(() => { this.writing = false; this.closing = 0; });
  }
  get people() { return this.s ? humans(this.s) : 0; }
}
