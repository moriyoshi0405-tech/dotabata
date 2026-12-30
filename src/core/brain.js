/**
 * 手伝い役の考え。今の厨房を見て「次に何をするか」を1つ選び、歩いて行ってする。
 * 一人で遊ぶときの「おたすけ」と、難しさを決めるための自動の練習相手の両方に使う。
 * ほかの人が何をするつもりか(hold)を見て、同じことをしに行かないようにする。hold は1文字と番号:
 *   u マスへ取りに・置きに行く   w マスで仕事   p 注文を運ぶ   y ふいご   g 床の物
 */
import { CONFIG } from '../config.js';
import * as final from './final.js';
import { isHot, potLook, potTime } from './kitchen.js';
import { untilTurn, walkable } from './maps.js';
import { dishOf, FOODS, minus, RECIPES, within } from './recipes.js';

const W = CONFIG.work, NEAR = [[0, 1], [0, -1], [1, 0], [-1, 0]], FAR = 999;
/** 床から床への歩数。from のマスの集まりから、歩ける所をたどる。 */
function flood(map, from, ok) { const d = new Int16Array(map.tiles.length).fill(FAR), q = []; for (const i of from) if (ok(map.tiles[i])) { d[i] = 0; q.push(i); } for (let k = 0; k < q.length; k++) { const t = map.tiles[q[k]]; for (const [c, r] of NEAR) { const n = map.at(t.c + c, t.r + r); if (n && d[n.i] === FAR && ok(n)) { d[n.i] = d[t.i] + 1; q.push(n.i); } } } return d; }
const loose = (t) => t.kind === 'floor' || t.kind === 'bridge' || t.kind === 'door';

export class Brain {
  /** @param {import('./chef.js').Chef} chef @param {{react?:number[], rnd?:() => number}} o react: 一つするごとの間(ms) */
  constructor(chef, o = {}) { this.chef = chef; this.react = o.react ?? [260, 520]; this.rnd = o.rnd ?? Math.random; this.goal = null; this.wait = 0; this.think = this.rnd() * 0.2; this.stuck = 0; this.bad = new Map(); this.hold = ''; const m = chef.K.map; this.gap = new Map(); this.stand = m.tiles.map((t) => NEAR.map(([c, r]) => m.at(t.c + c, t.r + r)).filter((x) => x && loose(x)).map((x) => x.i)); }
  /** 橋もふすまも無いとしたときの、2つのマスの歩数。 */
  steps(a, b) { const m = this.chef.K.map; if (!this.gap.has(a)) this.gap.set(a, flood(m, loose(m.tiles[a]) ? [a] : this.stand[a], loose)); const d = this.gap.get(a); return loose(m.tiles[b]) ? d[b] : Math.min(FAR, ...this.stand[b].map((i) => d[i])); }
  /** 今ここから、マス i の前までの歩数。 */
  reach(i) { return loose(this.chef.K.map.tiles[i]) ? this.d[i] : Math.min(FAR, ...this.stand[i].map((k) => this.d[k])); }

  /** @param {{id:string,x:number,z:number,hold?:string}[]} mates @returns {{x:number,z:number}} 歩く向き */
  step(dt, mates) {
    const c = this.chef, { K, s, now } = c, b = c.body, m = K.map; this.mates = mates; if (s.over) { this.hold = ''; return { x: 0, z: 0 }; }
    if (this.wait > 0) { this.wait -= dt; return { x: 0, z: 0 }; }
    if (c.busy >= 0 && !(this.goal && this.goal.urgent)) { this.hold = `w${c.busy}`; this.think -= dt; if (this.think > 0) return { x: 0, z: 0 }; this.think = 0.4; }
    this.ok = (t) => walkable(t, K.stage, K.t0, now); const here = m.over(b.x, b.z); this.here = here.i; this.think -= dt;
    if (this.think <= 0 || !this.goal) { this.think = 0.18 + this.rnd() * 0.12; this.d = flood(m, [here.i], this.ok); const was = this.goal; this.goal = this.choose(); if (was && this.goal && was.key === this.goal.key) this.goal.age = was.age; }
    const g = this.goal; if (!g) { if (c.busy >= 0) return { x: 0, z: 0 }; this.hold = ''; return this.roam(here); }
    this.hold = g.hold ?? ''; g.age = (g.age ?? 0) + dt; if (g.age > 9) { this.bad.set(g.key, now + 4000); this.goal = null; if (c.hand && g.age < 99) this.wait = 0.3; return { x: 0, z: 0 }; }
    if (g.stay) { g.age = 0; }
    if (g.stay) return this.go(here, g.slot, g.at) ?? { x: 0, z: 0 };
    if (g.toss) { b.yaw = Math.atan2(m.tiles[g.slot].x - b.x, m.tiles[g.slot].z - b.z); c.ledger.act(c.id, g.toss); this.done(); return { x: 0, z: 0 }; }
    const move = this.go(here, g.slot, g.at); if (move) return move; this.act(g); return { x: 0, z: 0 };
  }
  done(k = 1) { this.goal = null; this.wait = ((this.react[0] + this.rnd() * (this.react[1] - this.react[0])) / 1000) * k; this.think = 0; }
  act(g) {
    const c = this.chef, t = g.slot >= 0 ? c.K.map.tiles[g.slot] : null; if (t) c.body.yaw = Math.atan2(t.x - c.body.x, t.z - c.body.z);
    let r = ''; if (g.do === 'use') r = c.ledger.act(c.id, ['u', g.slot, c.name()]); if (g.do === 'work') { r = c.ledger.act(c.id, ['w', g.slot]); if (r === 'work') { this.goal = null; this.wait = 0.2; return; } } if (g.do === 'grab') r = c.ledger.act(c.id, ['g', g.id]); if (g.do === 'pump') r = c.ledger.act(c.id, ['p', g.slot]); if (g.do === 'beat') r = c.ledger.act(c.id, ['b']); if (g.do === 'drop') r = c.ledger.act(c.id, ['x', c.body.x, c.body.z]);
    if (!r || r[0] === '!') this.bad.set(g.key, c.now + 1500); this.done(g.do === 'pump' || g.do === 'beat' ? 0.4 : 1);
  }
  /** マス slot(か、床の点 at)の前へ歩く向き。着いていれば null。 */
  go(here, slot, at) {
    const c = this.chef, b = c.body, m = c.K.map; let goals; if (at) { if (Math.hypot(at.x - b.x, at.z - b.z) < 0.6) return null; const t = m.over(at.x, at.z); goals = [t.i]; } else goals = loose(m.tiles[slot]) ? [slot] : this.stand[slot].filter((i) => this.ok(m.tiles[i]));
    const to = flood(m, goals, this.ok); if (to[here.i] === 0) { const t = at ?? here, d = Math.hypot(t.x - b.x, t.z - b.z); if (d < (at ? 0.6 : 0.24)) return null; return { x: ((t.x - b.x) / d) * Math.min(1, d * 3 + 0.3), z: ((t.z - b.z) / d) * Math.min(1, d * 3 + 0.3) }; }
    if (to[here.i] === FAR) return { x: 0, z: 0 };
    let t = here; const path = []; while (path.length < 5 && to[t.i] > 0) { const n = NEAR.map(([x, z]) => m.at(t.c + x, t.r + z)).filter((x) => x && to[x.i] === to[t.i] - 1); if (!n.length) break; t = n[0]; path.push(t); }
    let aim = path[0]; for (const p of path.slice(1)) if (this.clear(b, p)) aim = p; const d = Math.hypot(aim.x - b.x, aim.z - b.z) || 1; return { x: (aim.x - b.x) / d, z: (aim.z - b.z) / d };
  }
  clear(b, p) { const m = this.chef.K.map, d = Math.hypot(p.x - b.x, p.z - b.z), n = Math.ceil(d / 0.2), sx = (-(p.z - b.z) / d) * 0.3, sz = ((p.x - b.x) / d) * 0.3; for (let i = 0; i <= n; i++) { const x = b.x + ((p.x - b.x) * i) / n, z = b.z + ((p.z - b.z) * i) / n; if (!this.ok(m.over(x + sx, z + sz)) || !this.ok(m.over(x - sx, z - sz))) return false; } return true; }
  roam(here) { const c = this.chef; for (const p of this.mates) { const d = Math.hypot(p.x - c.body.x, p.z - c.body.z); if (d < 1 && d > 0.01) return { x: ((c.body.x - p.x) / d) * 0.6, z: ((c.body.z - p.z) / d) * 0.6 }; } return { x: 0, z: 0 }; }

  // --- 今の厨房の見立て
  /** 物のありか、注文ごとに足りない物を数える。 */
  survey() {
    const { K, s, now } = this.chef, L = K.list, pots = [], plates = [], cut = [], raw = [], dirty = [], me = this.chef.id, taken = new Set(), runs = new Set();
    for (const p of this.mates) { const m = /^([a-z])(\d+)$/.exec(p.hold ?? ''); if (m && 'uwy'.includes(m[1])) taken.add(Number(m[2])); if (m?.[1] === 'p') runs.add(Number(m[2])); const t = m?.[1] === 'u' ? K.map.tiles[m[2]] : null; if (t?.kind === 'crate' && !s.hand[p.id]) raw.push({ g: t.food, who: p.id }); }
    const see = (it, slot, who, floor) => { const w = { it, slot, who, floor }; if (it.k === 'pot') { const ms = who || floor ? it.c : potTime(K, s, slot, now); pots.push({ ...w, ms, look: potLook(K, it, ms), hot: slot >= 0 && isHot(K, slot, now) }); } if (it.k === 'plate') plates.push(w); if (it.k === 'dirty') dirty.push(w); if (it.k === 'ing') (it.c || !FOODS[it.g].cut ? cut : raw).push({ ...w, g: it.g }); };
    for (const i in s.at) see(s.at[i], Number(i)); for (const id in s.hand) if (s.hand[id] && id !== me && !s.away.includes(id)) see(s.hand[id], -1, id); for (const id in s.floor) see(s.floor[id].it, K.map.over(s.floor[id].x, s.floor[id].z).i, '', s.floor[id]); for (const id in s.fly) see(s.fly[id].it, s.fly[id].slot, 'fly');
    if (s.hand[me]) this.mine = s.hand[me];
    let clean = 0; for (const t of K.map.tiles) { if (t.kind === 'plates') clean += s.at[t.i].n; if (t.kind === 'sink') clean += s.at[t.i].c; }
    const jobs = [...s.orders].sort((a, b) => a.t1 - b.t1).map((o) => ({ o: o.i, r: RECIPES[o.r], left: o.t1 - now })); for (const r of new Set(L)) jobs.push({ o: -1, r: RECIPES[r], left: 60000, soon: true });
    const wants = [], P = [...pots], D = plates.filter((p) => p.it.pot || p.it.top), C = [...cut], R = [...raw]; let rank = 0;
    for (const j of jobs) {
      const plate = D.find((p) => (p.it.pot === '' || p.it.pot === j.r.pot) && within(p.it.top, j.r.top) && (p.it.pot || p.it.top)); if (plate) D.splice(D.indexOf(plate), 1); j.plate = plate; j.rank = rank++;
      if (j.r.pot && !plate?.it.pot) {
        const find = (f) => P.filter((p) => !['burnt'].includes(p.look) && f(p)).sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || b.ms - a.ms)[0], pot = find((p) => p.it.in === j.r.pot) ?? find((p) => p.it.in && p.it.in !== j.r.pot && within(p.it.in, j.r.pot) && p.look === 'part') ?? find((p) => !p.it.in) ?? find((p) => p.it.in !== j.r.pot && within(p.it.in, j.r.pot)) ?? null;
        if (pot) { P.splice(P.indexOf(pot), 1); j.pot = pot; for (const g of minus(j.r.pot, pot.it.in)) wants.push({ g, pot, j }); } else { j.nopot = true; if (!j.soon) wants.block = true; }
      }
      for (const g of minus(j.r.top, plate?.it.top ?? '')) wants.push({ g, plate: plate && !plate.who ? plate : null, top: true, j });
    }
    for (const w of wants) { if (w.j.nopot && w.top && w.j.soon) { w.stage = 'skip'; continue; } const c = C.findIndex((x) => x.g === w.g); if (c >= 0) { w.item = C.splice(c, 1)[0]; w.item.for = w; w.stage = 'cut'; continue; } const r = R.findIndex((x) => x.g === w.g); if (r >= 0) { w.item = R.splice(r, 1)[0]; w.item.for = w; w.stage = 'raw'; continue; } w.stage = 'none'; }
    return { pots, plates, cut, raw, dirty, clean, jobs, wants, taken, runs, spare: C, idle: P };
  }
  /** 空いている台のうち、score がいちばん小さいもの。 */
  shelf(score, kinds = ['counter']) { const { K, s } = this.chef; let best = -1, m = FAR; for (const t of K.map.tiles) { if (!kinds.includes(t.kind) || s.at[t.i] || !this.stand[t.i].length || this.v.taken.has(t.i)) continue; const e = score(t.i); if (e < m) { m = e; best = t.i; } } return best; }
  /** 手の物を slot へ届ける。行けなければ、間の台に置く・投げる・待つ。 */
  bring(slot, key, hold) {
    const c = this.chef, { K, s, now } = c, m = K.map, r = this.reach(slot);
    if (c.hand?.k === 'ing' && (r > 6 || r === FAR)) { const a = this.lob(slot); if (a) return a; }
    if (r < FAR) return { do: 'use', slot, key, hold: hold ?? `u${slot}` };
    const side = flood(m, this.stand[slot], this.ok), pass = this.shelf((i) => { const d = this.reach(i); return d < FAR && this.stand[i].some((k) => side[k] < FAR) ? d + Math.min(...this.stand[i].map((k) => side[k])) : FAR; });
    if (pass >= 0 && untilTurn(K.stage, K.t0, now) > 2500) return { do: 'use', slot: pass, key: `pass${pass}`, hold: `u${pass}` };
    const wait = this.edge(slot); return { stay: true, slot: wait, key: `wait${wait}`, hold: '' };
  }
  /** 今行ける所のうち、slot にいちばん近い床。 */
  edge(slot) { const m = this.chef.K.map; let best = m.over(this.chef.body.x, this.chef.body.z).i, e = FAR * 2; for (const t of m.floors) if (this.d[t.i] < FAR) { const k = this.steps(slot, t.i) * 2 + this.d[t.i] * 0.1; if (k < e) { e = k; best = t.i; } } return best; }
  /** 遠い slot の近くへ投げる。 */
  lob(slot) {
    const c = this.chef, b = c.body, { K, now } = c, m = K.map, near = (i) => this.steps(slot, i), fit = (t) => { const d = Math.hypot(t.x - b.x, t.z - b.z); if (d > CONFIG.toss.far || d < 2) return false; const n = Math.ceil(d / 0.25); for (let k = 1; k < n; k++) { const q = m.over(b.x + ((t.x - b.x) * k) / n, b.z + ((t.z - b.z) * k) / n); if (q.kind === 'door' && !this.ok(q)) return false; } return true; };
    if (untilTurn(K.stage, K.t0, now) < 400) return null; let best = null, e = Math.min(4, this.reach(slot) - 4);
    for (const t of m.tiles) { if (!['counter', 'stove', 'board'].includes(t.kind) || !this.stand[t.i].length) continue; const k = t.i === slot ? -1 : near(t.i); if (k >= e || !fit(t) || !c.takes(t.i)) continue; e = k; best = t; }
    if (!best) return null; const f = m.tiles[this.stand[best.i].find((i) => m.tiles[i].kind === 'floor') ?? best.i]; return { toss: ['t', best.i, f.x, f.z, Math.round(Math.max(CONFIG.toss.least, (Math.hypot(best.x - b.x, best.z - b.z) / CONFIG.toss.speed) * 1000))], slot: best.i, key: `lob${best.i}`, hold: `u${best.i}` };
  }

  choose() {
    const c = this.chef, { s, now } = c; if (c.K.id === 'p') return this.follow(); this.v = this.survey(); if (c.K.id === 'f') return this.feast();
    const free = (g) => g && !((this.bad.get(g.key) ?? 0) > now); if (c.hand) { const g = this.full(c.hand); if (free(g)) return g; const t = this.shelf((i) => this.reach(i)); return t >= 0 && this.reach(t) < FAR ? { do: 'use', slot: t, key: `rid${t}`, hold: `u${t}` } : { do: 'drop', slot: -1, at: { x: c.body.x, z: c.body.z }, key: 'drop' }; }
    let best = null, m = -1e9; for (const g of this.empty(s, now)) { if (!free(g)) continue; const away = g.d >= FAR, v = away ? g.v - 22 - this.steps(g.slot, this.here) * 1.1 : g.v - g.d * 1.1; if (v > m) { m = v; best = away ? { stay: true, slot: this.edge(g.slot), key: `edge${g.key}`, hold: g.hold, v: 0, d: 0 } : g; } } if (c.busy >= 0) return best && best.v >= 70 && best.d < 6 ? { ...best, urgent: true } : null; return best;
  }
  /** 手に何か持っているとき。 */
  full(h) {
    const c = this.chef, { K, s, now } = c, v = this.v, m = K.map, at = (kind) => m.of(kind).map((t) => t.i).sort((a, b) => this.reach(a) - this.reach(b) || this.steps(a, m.over(c.body.x, c.body.z).i) - this.steps(b, m.over(c.body.x, c.body.z).i));
    const hub = (m.of('plates')[0] ?? m.of('great')[0]).i, staging = () => this.shelf((i) => this.steps(hub, i) + Math.min(this.reach(i), 30) * 0.35);
    if (h.k === 'dirty') return this.bring(at('sink')[0], 'sink');
    if (h.k === 'ing' && FOODS[h.g].cut && !h.c) { const b = this.shelf((i) => Math.min(this.reach(i), 40 + this.steps(i, m.over(c.body.x, c.body.z).i)), ['board']); if (b >= 0) return this.bring(b, `b${b}`); const near = at('board')[0]; const f = this.shelf((i) => this.steps(near, i) + Math.min(this.reach(i), 50) * 0.5); return f >= 0 ? this.bring(f, `n${f}`) : null; }
    if (h.k === 'ing') {
      const w = v.wants.filter((x) => x.g === h.g && !(x.stage === 'cut' && x.item?.who)).sort((a, b) => a.j.rank - b.j.rank); for (const x of w) { if (x.pot && x.pot.slot >= 0 && !x.pot.floor) return this.bring(x.pot.slot, `pot${x.pot.slot}`); if (x.top && x.plate && x.plate.slot >= 0 && !x.plate.floor) return this.bring(x.plate.slot, `pl${x.plate.slot}`); if (x.top) break; }
      const f = staging(); return f >= 0 ? this.bring(f, `st${f}`) : { do: 'use', slot: at('trash')[0], key: 'trash', hold: '' };
    }
    if (h.k === 'pot') {
      const look = potLook(K, h, h.c); if (look === 'burnt' || (h.in && v.wants.block && !v.jobs.some((j) => !j.soon && within(h.in, j.r.pot)))) return this.bring(at('trash')[0], 'trash'); const done = look === 'done' || look === 'warn';
      if (done) { const p = v.plates.find((x) => x.slot >= 0 && !x.floor && !x.it.pot && v.jobs.some((j) => !j.soon && j.r.pot === h.in && within(x.it.top, j.r.top))); if (p) return this.bring(p.slot, `pour${p.slot}`); const f = staging(); if (f >= 0) return this.bring(f, `st${f}`); }
      const st = this.shelf((i) => Math.min(this.reach(i), 40) + (isHot(K, i, now) ? 0 : 12), ['stove']); return st >= 0 ? this.bring(st, `sv${st}`) : null;
    }
    // 器
    const dish = dishOf(K.list, h.pot, h.top), order = v.jobs.find((j) => !j.soon && j.r === RECIPES[dish]); if (dish && order) return this.bring(at('serve')[0], 'serve', `p${order.o % 1000}`);
    const open = v.jobs.filter((j) => !j.soon && (!h.pot || h.pot === j.r.pot) && within(h.top, j.r.top) && !v.runs.has(j.o % 1000)); let best = null, m2 = 1e9;
    for (const j of open) {
      let next = null, cost = j.rank * 4, need = []; for (const g of minus(j.r.top, h.top)) need.push(v.cut.find((x) => x.g === g && !x.who && !need.includes(x)) ?? null);
      const pot = j.r.pot && !h.pot ? v.pots.filter((p) => p.it.in === j.r.pot && !p.who && p.look !== 'burnt').sort((a, b) => b.ms - a.ms)[0] ?? null : undefined; if (pot === null) continue; const cook = pot ? Math.max(0, W.boil - pot.ms) : 0; if (cook > 4500 || (cook > 0 && !pot.hot)) continue; if (need.includes(null)) { if (!h.top && !h.pot) continue; cost += 30; }
      const spots = [...need.filter(Boolean), ...(pot && cook === 0 ? [pot] : [])].filter((x) => !x.floor && x.slot >= 0); next = spots.sort((a, b) => this.reach(a.slot) - this.reach(b.slot))[0]; if (!next && pot) { next = { slot: pot.slot, stay: true }; cost += 5; } if (!next) continue; cost += Math.min(30, this.reach(next.slot)); if (cost < m2) { m2 = cost; best = { j, next }; }
    }
    if (best) { const g = this.reach(best.next.slot) < FAR || !best.next.stay ? this.bring(best.next.slot, `run${best.next.slot}`, `p${best.j.o % 1000}`) : { stay: true, slot: this.edge(best.next.slot), key: 'near' }; if (best.next.stay && g.do) { delete g.do; g.stay = true; } g.hold = `p${best.j.o % 1000}`; return g; }
    if (!h.pot && !h.top) { const p = at('plates')[0]; return this.bring(p, 'back'); }
    if (dish) { const f = this.shelf((i) => this.steps(at('serve')[0], i) + Math.min(30, this.reach(i)) * 0.3); if (f >= 0) return this.bring(f, `keep${f}`); } const f = staging(); return f >= 0 ? this.bring(f, `keep${f}`) : null;
  }
  /** 手が空いているとき。したいことの候補を、値打ち v と歩数 d つきで返す。 */
  empty(s, now) {
    const c = this.chef, { K } = c, v = this.v, m = K.map, out = [], add = (g) => { if (g.slot >= 0 && v.taken.has(g.slot) && !g.share) return; g.d ??= g.slot >= 0 ? this.reach(g.slot) : 0; g.hold ??= `u${g.slot}`; out.push(g); }, late = (j) => (j.soon ? -14 : (j.left < 25000 ? 14 : 0) - j.rank * 3);
    // 出来上がり・運びかけの器
    for (const p of v.plates) if (!p.who && p.slot >= 0) { const dish = dishOf(K.list, p.it.pot, p.it.top), j = v.jobs.find((x) => !x.soon && x.plate === p); if (j) { const full = RECIPES[dish] === j.r, rest = !full && this.ready(j); if (full || rest) add(p.floor ? { do: 'grab', id: p.it.id, at: p.floor, slot: p.slot, key: `fl${p.it.id}`, v: 80 + late(j), hold: `p${j.o % 1000}` } : { do: 'use', slot: p.slot, key: `pl${p.slot}`, v: 82 + late(j), hold: `p${j.o % 1000}` }); } else if (!p.it.pot && !p.it.top) add({ do: p.floor ? 'grab' : 'use', id: p.it.id, at: p.floor, slot: p.slot, key: `ep${p.slot}`, v: 6 }); }
    // 器を取りに行く
    for (const j of v.jobs) if (!j.soon && !j.plate && !v.runs.has(j.o % 1000) && this.ready(j)) for (const t of m.tiles) if ((t.kind === 'plates' && s.at[t.i].n) || (t.kind === 'sink' && s.at[t.i].c)) add({ do: 'use', slot: t.i, key: `get${t.i}:${j.o}`, v: 62 + late(j), hold: `p${j.o % 1000}`, share: true });
    // 鍋
    for (const p of v.pots) if (!p.who && p.slot >= 0) { if (p.look === 'burnt') add({ do: p.floor ? 'grab' : 'use', id: p.it.id, at: p.floor, slot: p.slot, key: `bu${p.slot}`, v: 44 }); else if (p.look === 'warn' && p.hot && !v.runs.size) add({ do: 'use', slot: p.slot, key: `sv${p.slot}`, v: 74 }); else if (m.tiles[p.slot].kind !== 'stove' && (p.look === 'empty' || p.look === 'part' || p.look === 'cook') && this.freeStove(now) >= 0) add({ do: p.floor ? 'grab' : 'use', id: p.it.id, at: p.floor, slot: p.slot, key: `rt${p.slot}`, v: 40 }); else if (m.tiles[p.slot].kind === 'stove' && !p.hot && p.look === 'cook' && this.freeStove(now, true) >= 0 && untilTurn(K.stage, K.t0, now) > 9000) add({ do: 'use', slot: p.slot, key: `mv${p.slot}`, v: 36 }); }
    if (v.wants.block) for (const p of v.idle) if (p.it.in && !p.who && p.slot >= 0) add({ do: p.floor ? 'grab' : 'use', id: p.it.id, at: p.floor, slot: p.slot, key: `no${p.slot}`, v: 30 });
    // 材料
    for (const w of v.wants) {
      if (w.stage === 'skip') continue; const it = w.item, lateW = late(w.j) + (w.pot ? 4 : 0); if (w.stage === 'none') { if (w.j.nopot && w.pot) continue; for (const t of m.tiles) if (t.food === w.g) add({ do: 'use', slot: t.i, key: `cr${t.i}`, v: 34 + lateW, share: true }); continue; }
      if (it.who || it.slot < 0) continue; const tile = m.tiles[it.slot];
      if (w.stage === 'raw') { if (it.floor) add({ do: 'grab', id: it.it.id, at: it.floor, slot: it.slot, key: `fl${it.it.id}`, v: 42 + lateW, hold: 'g0' }); else if (tile.kind === 'board') { if (!s.work[it.slot]) add({ do: 'work', slot: it.slot, key: `ch${it.slot}`, v: 48 + lateW, hold: `w${it.slot}` }); } else if (this.shelf((i) => this.reach(i), ['board']) >= 0 || !m.of('board').some((b) => this.reach(b.i) < FAR)) add({ do: 'use', slot: it.slot, key: `rw${it.slot}`, v: 40 + lateW }); continue; }
      if (it.floor) { add({ do: 'grab', id: it.it.id, at: it.floor, slot: it.slot, key: `fl${it.it.id}`, v: 48 + lateW, hold: 'g0' }); continue; }
      if (w.pot && w.pot.slot >= 0 && (this.reach(w.pot.slot) < FAR || this.steps(w.pot.slot, it.slot) > 1 + this.steps(w.pot.slot, this.edge(w.pot.slot)))) add({ do: 'use', slot: it.slot, key: `ca${it.slot}`, v: 52 + lateW });
      if (w.top && w.plate && w.plate.slot >= 0) add({ do: 'use', slot: it.slot, key: `ca${it.slot}`, v: 50 + lateW });
      else if (w.top) { const hub = (m.of('plates')[0] ?? { i: 0 }).i; if (this.steps(hub, it.slot) > 6 || tile.kind === 'board') { const f = this.shelf((i) => this.steps(hub, i) + Math.min(this.reach(i), 30) * 0.35); if (f >= 0 && this.steps(hub, f) + 2 < this.steps(hub, it.slot)) add({ do: 'use', slot: it.slot, key: `ca${it.slot}`, v: 38 + lateW }); } }
    }
    for (const it of v.raw) if (!it.for && !it.who && it.slot >= 0 && !it.floor && m.tiles[it.slot].kind === 'board' && !s.work[it.slot]) add({ do: 'work', slot: it.slot, key: `ch${it.slot}`, v: 22, hold: `w${it.slot}` });
    for (const it of v.spare) if (!it.who && it.slot >= 0 && (it.floor || m.tiles[it.slot].kind === 'board')) add({ do: it.floor ? 'grab' : 'use', id: it.it.id, at: it.floor, slot: it.slot, key: `sp${it.slot}`, v: 12 });
    // 器を洗う
    const short = v.clean <= 1; for (const t of m.of('sink')) if (s.at[t.i].d > 0 && !s.work[t.i]) add({ do: 'work', slot: t.i, key: 'wash', v: short ? 58 : 24, hold: `w${t.i}` }); for (const p of v.dirty) if (!p.who && p.slot >= 0) add({ do: p.floor ? 'grab' : 'use', id: p.it.id, at: p.floor, slot: p.slot, key: `di${p.slot}`, v: short ? 57 : 23 + Math.min(12, p.it.n * 4) });
    return out;
  }
  freeStove(now, hot) { const { K, s } = this.chef; return K.map.tiles.findIndex((t) => t.kind === 'stove' && !s.at[t.i] && (!hot || isHot(K, t.i, now)) && this.reach(t.i) < FAR && !this.v.taken.has(t.i)); }
  /** その注文の中身がそろっている(もうすぐそろう)か。 */
  ready(j) { const v = this.v, used = []; for (const g of minus(j.r.top, j.plate?.it.top ?? '')) { const c = v.cut.find((x) => x.g === g && !x.who && !x.floor && !used.includes(x) && (x.slot < 0 || this.reach(x.slot) < FAR)); if (!c) return false; used.push(c); } if (j.r.pot && !j.plate?.it.pot) { const p = v.pots.find((x) => x.it.in === j.r.pot && !x.who && !x.floor && x.look !== 'burnt' && this.reach(x.slot) < FAR && (x.ms >= W.boil || (x.hot && W.boil - x.ms < 3500))); if (!p) return false; } return true; }

  /** 広場では、人のそばをついて歩く。 */
  follow() { const c = this.chef, p = this.mates[0]; if (!p || Math.hypot(p.x - c.body.x, p.z - c.body.z) < 2.2) return null; const t = c.K.map.over(p.x, p.z); return t?.kind === 'floor' ? { stay: true, slot: t.i, key: `f${t.i}`, hold: '' } : null; }

  // --- 百福鍋
  feast() {
    const c = this.chef, { K, s, now } = c, v = this.v, m = K.map, great = m.of('great').filter((t) => this.stand[t.i].length).map((t) => t.i).sort((a, b) => this.reach(a) - this.reach(b)), h = c.hand, near = (kind) => m.of(kind).map((t) => t.i).sort((a, b) => this.reach(a) - this.reach(b));
    if (s.ph === 2) { if (h) return { do: 'use', slot: this.shelf((i) => this.reach(i)), key: 'rid', hold: '' }; const { k, off } = final.beatNear(s, now), g = great.find((i) => !v.taken.has(i)) ?? great[0]; if (this.reach(g) > 0) return { stay: true, slot: g, key: 'rim', hold: `y${g}`, age: 0 }; if (this.beatAt !== k) { this.beatAt = k; this.late = (this.rnd() - 0.35) * 260; } if (now < s.b0 - 100 || s.hit[k]?.includes(c.id) || off < this.late || off > this.late + 260) return { stay: true, slot: g, key: `rim${k}`, hold: `y${g}` }; return { do: 'beat', slot: g, key: `beat${k}`, hold: `y${g}` }; }
    const need = s.ph === 0 ? { ...s.need } : Object.fromEntries(s.asks.map((a) => [a.g, 1])); for (const w of [...v.cut, ...v.raw]) if (need[w.g] > 0 && w.who) { need[w.g]--; w.for = 1; }
    if (h?.k === 'ing') { if (FOODS[h.g].cut && !h.c) { const b = this.shelf((i) => this.reach(i), ['board']); return b >= 0 ? this.bring(b, `b${b}`) : this.bring(this.shelf((i) => this.reach(i)), 'n'); } if (need[h.g] > 0) return this.bring(great[0], 'pot', ''); const f = this.shelf((i) => this.reach(i) + this.steps(great[0], i)); return f >= 0 ? this.bring(f, `st${f}`) : { do: 'use', slot: near('trash')[0], key: 'trash' }; }
    if (h) return { do: 'use', slot: near('trash')[0], key: 'trash' };
    if (s.ph === 1) {
      const y = m.of('bellows').map((t) => t.i), foot = (p) => y.find((i) => Math.hypot(m.tiles[i].x - p.x, m.tiles[i].z - p.z) < 1.4), held = new Set(this.mates.map((p) => (/^y(\d+)$/.exec(p.hold ?? '') ? Number(p.hold.slice(1)) : foot(p))).filter((x) => x !== undefined)); let mine = this.y ?? -1; if (mine >= 0 && held.has(mine) && (this.reach(mine) > 0 || this.mates.some((p) => foot(p) === mine && (!p.hold || p.id < c.id)))) mine = -1; if (mine < 0) mine = y.filter((i) => !held.has(i)).sort((a, b) => this.reach(a) - this.reach(b))[0] ?? -1;
      const alone = held.size === 0 && this.mates.length === 0; this.y = mine; if (mine >= 0) { const at = this.reach(mine) === 0, heat = final.heat(s, now), turn = s.last !== mine; if (!at) return { stay: true, slot: mine, key: `y${mine}`, hold: `y${mine}`, age: 0 }; const go = heat + CONFIG.final.alt < CONFIG.final.top - 2 && (turn || alone || (now - s.ht > 2600 && heat < CONFIG.final.zone + 6)); return go ? { do: 'pump', slot: mine, key: `pump${s.ht}`, hold: `y${mine}` } : { stay: true, slot: mine, key: `y${mine}:${s.ht}`, hold: `y${mine}`, age: 0 }; }
    }
    let best = null, e = -1e9; const add = (g) => { if (v.taken.has(g.slot) && !g.share) return; const x = g.v - this.reach(g.slot) * 1.1; if (this.reach(g.slot) < FAR && x > e && !((this.bad.get(g.key) ?? 0) > now)) { e = x; best = { hold: `u${g.slot}`, ...g }; } };
    for (const w of v.cut) if (!w.who && need[w.g] > 0) { need[w.g]--; w.for = 1; add(w.floor ? { do: 'grab', id: w.it.id, at: w.floor, slot: w.slot, key: `fl${w.it.id}`, v: 50, hold: 'g0' } : { do: 'use', slot: w.slot, key: `ca${w.slot}`, v: 52 }); }
    for (const w of v.raw) if (!w.who && need[w.g] > 0) { need[w.g]--; w.for = 1; if (m.tiles[w.slot].kind === 'board' && !w.floor) { if (!s.work[w.slot]) add({ do: 'work', slot: w.slot, key: `ch${w.slot}`, v: 48, hold: `w${w.slot}` }); } else add(w.floor ? { do: 'grab', id: w.it.id, at: w.floor, slot: w.slot, key: `fl${w.it.id}`, v: 42, hold: 'g0' } : { do: 'use', slot: w.slot, key: `rw${w.slot}`, v: 41 }); }
    for (const t of m.of('crate')) if (need[t.food] > 0) add({ do: 'use', slot: t.i, key: `cr${t.i}`, v: 34, share: true }); return best;
  }
}
