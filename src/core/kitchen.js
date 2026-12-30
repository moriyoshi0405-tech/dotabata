/**
 * 厨房ひとつの決まり。全員が同じ帳面(だれが・いつ・何をした)を同じ順に読むので、全員の厨房が同じになる。
 * 画面も通信も使わない。乱数と時計も使わず、時刻はすべて引数でもらう。
 *
 * しわざ(act)は配列:
 *   ['u', マス, 新しい物の名前] 取る・置く・盛る・出す   ['g', 物] 床(飛んでいる)物を取る   ['x', x, z] 床に置く   ['t', マス|-1, x, z, かかる時間] 投げる
 *   ['w', マス] 切る・洗うを始める   ['e'] やめる   ['q', だれ, x, z] 抜けた   ['j'] 加わった   ['p', マス] ふいご   ['b'] せーの
 * 戻り値は起きたことの名前。'!' で始まれば、できなかった理由。'' は何も起きない。
 */
import { CONFIG, STAGES } from '../config.js';
import { active, activeTime, plan } from './maps.js';
import { dishOf, FOODS, plateFits, potReady, potTakes, RECIPES, sorted } from './recipes.js';
import * as final from './final.js';

const W = CONFIG.work, FOREVER = 9e15;
export const isHelper = (id) => id.endsWith('~h');
/** 同じ種からは、いつも同じ数。 */
export function roll(seed, i) { let h = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; }
export function clone(v) { if (Array.isArray(v)) return v.map(clone); if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = clone(v[k]); return o; } return v; }

/** 決まりごとの束。状態(state)とは分けて持ち、写さない。 */
export function rules(id, t0, seed) { const stage = STAGES[id]; return { id, stage, map: plan(id), t0, seed, list: stage.recipes, end: stage.secs ? t0 + stage.secs * 1000 : FOREVER }; }

/** はじめの状態。@param {string[]} crew はじめからいる人 */
export function begin(K, crew) {
  const s = { t: K.t0, at: {}, hand: {}, floor: {}, fly: {}, work: {}, orders: [], seq: 0, next: K.list.length && !K.stage.quiet ? K.t0 : FOREVER, back: [], score: 0, served: 0, missed: 0, team: 0, tally: {}, crew: [], away: [], goal: 0, three: 0, over: 0, ev: [] };
  for (const t of K.map.tiles) {
    if (t.pot) s.at[t.i] = { id: `pot${t.i}`, k: 'pot', in: '', c: 0, at: 0, w: 0 };
    if (t.kind === 'plates') s.at[t.i] = { k: 'stack', n: K.stage.plates };
    if (t.kind === 'sink') s.at[t.i] = { k: 'sink', d: 0, c: 0, p: 0 };
  }
  for (const id of crew) enter(s, id);
  const n = Math.max(1, Math.min(4, humans(s))); s.goal = K.stage.goal[n - 1]; s.three = K.stage.three[n - 1];
  if (K.id === 'f') final.begin(K, s, n);
  return s;
}
export const humans = (s) => s.crew.filter((id) => !isHelper(id) && !s.away.includes(id)).length;
export const present = (s) => s.crew.filter((id) => !s.away.includes(id));
function enter(s, id) { if (s.away.includes(id)) { s.away = s.away.filter((x) => x !== id); return true; } if (s.crew.includes(id) || s.crew.length >= 24) return false; s.crew.push(id); s.hand[id] = null; s.tally[id] = { cut: 0, put: 0, serve: 0, wash: 0, toss: 0, pump: 0 }; return true; }
const bit = (s, id) => (s.crew.includes(id) ? 1 << s.crew.indexOf(id) : 0);
export const heads = (w) => { let n = 0; for (; w; w &= w - 1) n++; return n; };
function say(s, k, by, i, more) { s.ev.push({ k, by, i, t: s.t, key: `${k}:${by}:${i}:${s.t}`, ...more }); }

// --- 鍋
/** 鍋が火にかかっていた時間(ms)。 */
export function potTime(K, s, i, t) { const p = s.at[i], tile = K.map.tiles[i]; if (!p || p.k !== 'pot') return 0; return p.c + (tile.kind === 'stove' && p.at && potReady(K.list, p.in) ? activeTime(K.stage, K.t0, p.at, t, tile.group) : 0); }
/** 時間から見た鍋の様子。 'empty' からっぽ | 'part' まだ材料が足りない | 'cook' | 'done' | 'warn' もうすぐこげる | 'burnt' */
export function potLook(K, pot, ms) { if (!pot.in) return 'empty'; if (ms >= W.boil + W.burn) return 'burnt'; if (ms >= W.boil + W.burn - W.warn) return 'warn'; if (ms >= W.boil) return 'done'; return potReady(K.list, pot.in) ? 'cook' : 'part'; }
export const potAt = (K, s, i, t) => potLook(K, s.at[i], potTime(K, s, i, t));
export const isHot = (K, i, t) => K.map.tiles[i].kind === 'stove' && active(K.stage, K.t0, t, K.map.tiles[i].group);
const pourable = (look) => look === 'done' || look === 'warn';
const light = (K, s, i) => { const p = s.at[i]; p.at = K.map.tiles[i].kind === 'stove' && potReady(K.list, p.in) ? s.t : 0; };
const empty = (p) => { p.in = ''; p.c = 0; p.at = 0; p.w = 0; };
const cooked = (g) => !FOODS[g.g].cut || g.c === 1; // そのまま鍋に入れてよい

// --- 仕事(切る・洗う)
const need = (K, i) => (K.map.tiles[i].kind === 'sink' ? W.wash : W.chop);
function settle(s, i) { const w = s.work[i]; if (!w) return; s.at[i].p = (s.at[i].p ?? 0) + (s.t - w.t) * w.by.length; w.t = s.t; }
/** 切り具合・洗い具合(0〜1)。 */
export function progress(K, s, i, t) { const a = s.at[i], w = s.work[i]; return a ? Math.min(1, ((a.p ?? 0) + (w ? (t - w.t) * w.by.length : 0)) / need(K, i)) : 0; }
function rest(s, id) { let any = false; for (const i of Object.keys(s.work)) { const w = s.work[i]; if (!w.by.includes(id)) continue; settle(s, i); w.by = w.by.filter((x) => x !== id); if (!w.by.length) delete s.work[i]; any = true; } return any; }
/** その人が今、手を動かしているマス。なければ -1。 */
export function working(s, id) { for (const i in s.work) if (s.work[i].by.includes(id)) return Number(i); return -1; }
/** 仕事を始められるか。 */
export function canWork(K, s, i) { const t = K.map.tiles[i], a = s.at[i]; if (t?.kind === 'board') return a?.k === 'ing' && FOODS[a.g].cut && !a.c; return t?.kind === 'sink' && a.d > 0; }
function toil(K, s, id, i) {
  if (s.hand[id]) return '!hands'; if (!canWork(K, s, i)) return ''; rest(s, id); settle(s, i);
  (s.work[i] ??= { by: [], t: s.t }).by.push(id); say(s, 'work', id, i); return 'work';
}

// --- 取る・置く
function lift(K, s, i) { const a = s.at[i]; if (a.k === 'pot') { a.c = potTime(K, s, i, s.t); a.at = 0; } settle(s, i); delete s.work[i]; delete s.at[i]; return a; }
/** 手の物 h と、マスの物 a を合わせる。 */
function join(K, s, id, i, h, a, b) {
  const L = K.list, look = (p, there) => potLook(K, p, there ? potTime(K, s, i, s.t) : p.c), done = (r) => { a.w |= b | h.w; s.tally[id] && s.tally[id].put++; return r; };
  const cook = (p, g, there) => { p.c = Math.floor((there ? potTime(K, s, i, s.t) : p.c) / 2); p.in = sorted(p.in + g.g); p.w |= g.w | b; if (there) light(K, s, i); };
  const pour = (plate, p, there) => { const l = look(p, there); if (l === 'burnt') return '!burnt'; if (!p.in) return ''; if (!pourable(l)) return '!cook'; if (plate.pot || !plateFits(L, p.in, plate.top)) return '!mix'; plate.pot = p.in; plate.w |= p.w | b; empty(p); return 'pour'; };
  if (a.k === 'pot' && h.k === 'ing') { if (!cooked(h)) return '!raw'; if (look(a, true) === 'burnt') return '!burnt'; if (!potTakes(L, a.in, h.g)) return '!mix'; cook(a, h, true); s.hand[id] = null; return done('add'); }
  if (a.k === 'pot' && h.k === 'plate') { const r = pour(h, a, true); if (r === 'pour') s.tally[id] && s.tally[id].put++; return r; }
  if (a.k === 'plate' && h.k === 'pot') { const r = pour(a, h, false); return r === 'pour' ? done(r) : r; }
  if (a.k === 'plate' && h.k === 'ing') { if (!h.c) return FOODS[h.g].cut ? '!raw' : '!mix'; if (!plateFits(L, a.pot, sorted(a.top + h.g))) return '!mix'; a.top = sorted(a.top + h.g); s.hand[id] = null; return done('add'); }
  if (a.k === 'ing' && h.k === 'plate') { if (!a.c) return FOODS[a.g].cut ? '!raw' : '!mix'; if (!plateFits(L, h.pot, sorted(h.top + a.g))) return '!mix'; h.top = sorted(h.top + a.g); h.w |= a.w | b; lift(K, s, i); s.tally[id] && s.tally[id].put++; return 'add'; }
  if (a.k === 'ing' && h.k === 'pot') { if (!cooked(a)) return '!raw'; if (look(h, false) === 'burnt') return '!burnt'; if (!potTakes(L, h.in, a.g)) return '!mix'; cook(h, a, false); lift(K, s, i); return 'add'; }
  if (a.k === 'ing' && h.k === 'ing' && a.c && !h.c && K.map.tiles[i].kind === 'board') { const up = lift(K, s, i); up.w |= b; s.at[i] = h; s.hand[id] = up; return 'swap'; }
  if (a.k === 'dirty' && h.k === 'dirty') { a.n += h.n; s.hand[id] = null; return 'put'; }
  return '!full';
}
function use(K, s, id, i, nid, b = bit(s, id)) {
  const t = K.map.tiles[i], h = s.hand[id] ?? null, a = s.at[i] ?? null; if (!t) return '';
  if (!h) {
    const get = (x) => { x.w = (x.w ?? 0) | b; s.hand[id] = x; return 'pick'; };
    if (t.kind === 'crate') return get({ id: nid, k: 'ing', g: t.food, c: 0 });
    if (t.kind === 'plates') return a.n > 0 ? (a.n--, get({ id: nid, k: 'plate', pot: '', top: '' })) : '!noplate';
    if (t.kind === 'sink') return a.c > 0 ? (a.c--, get({ id: nid, k: 'plate', pot: '', top: '' })) : a.d > 0 ? '!wash' : '';
    return a ? get(lift(K, s, i)) : '';
  }
  switch (t.kind) {
    case 'trash': if (h.k === 'ing') { s.hand[id] = null; return 'trash'; } if (h.k === 'pot' && h.in) { empty(h); return 'trash'; } if (h.k === 'plate' && (h.pot || h.top)) { h.pot = h.top = ''; h.w = 0; return 'trash'; } return '';
    case 'serve': return serve(K, s, id, h, b, i);
    case 'crate': if (h.k === 'ing' && !h.c && h.g === t.food) { s.hand[id] = null; return 'put'; } return '!full';
    case 'plates': if (h.k === 'plate' && !h.pot && !h.top) { a.n++; s.hand[id] = null; return 'put'; } return '';
    case 'sink': if (h.k === 'dirty') { settle(s, i); a.d += h.n; s.hand[id] = null; return 'put'; } return '';
    case 'great': return final.add(K, s, id, i, h, b, cooked(h));
    case 'bellows': return '';
    case 'stove': if (!a && h.k !== 'pot') return '!stove'; break;
    case 'board': if (!a && h.k !== 'ing') return '!board'; break;
    case 'dirty': if (!a && h.k !== 'dirty') return ''; break;
    default:
  }
  if (a) return join(K, s, id, i, h, a, b);
  h.w = (h.w ?? 0) | b; s.at[i] = h; s.hand[id] = null; if (h.k === 'pot') light(K, s, i); return 'put';
}
function serve(K, s, id, h, b, i) {
  if (h.k !== 'plate') return '!plate'; const r = dishOf(K.list, h.pot, h.top); if (!r) return h.pot || h.top ? '!half' : '!plate';
  const o = s.orders.filter((x) => x.r === r).sort((x, y) => x.t1 - y.t1 || x.i - y.i)[0]; if (!o) return '!order';
  const S = CONFIG.score, left = (o.t1 - s.t) / (o.t1 - o.t0), n = heads(h.w | b), extra = Math.max(0, n - 1) * S.team, pay = RECIPES[r].pay + extra + (left > 0.55 ? S.fast : left > 0.25 ? S.ok : 0);
  s.orders = s.orders.filter((x) => x !== o); s.score += pay; s.team += extra; s.served++; s.hand[id] = null; s.back.push(s.t + S.back); s.tally[id].serve++; say(s, 'serve', id, i, { r, pay, n, o: o.i });
  if (!s.orders.length) s.next = Math.min(s.next, s.t + CONFIG.order.empty);
  if (K.stage.serve && s.served >= K.stage.serve) s.over = s.t;
  return 'serve';
}

// --- 床と、飛んでいる物
/** 床に置く。橋・ふすま・台の上なら、いちばん近いふつうの床へ。 */
function drop(K, s, it, x, z) {
  const t = K.map.over(x, z); if (t?.kind !== 'floor') { let best = null, d = 1e9; for (const f of K.map.floors) { const e = (f.x - x) ** 2 + (f.z - z) ** 2; if (e < d - 1e-9) { d = e; best = f; } } x = best.x; z = best.z; }
  s.floor[it.id] = { it, x, z };
}
function land(K, s, id) {
  const f = s.fly[id]; delete s.fly[id]; const b = bit(s, f.by);
  if (f.slot >= 0) { s.hand['*'] = f.it; const r = use(K, s, '*', f.slot, '', b), left = s.hand['*']; delete s.hand['*']; if (r && r[0] !== '!' && !left) { say(s, 'land', f.by, f.slot, { how: r }); return; } }
  else if (K.map.over(f.x, f.z)?.kind === 'water') { say(s, 'splash', f.by, -1, { x: f.x, z: f.z }); return; }
  drop(K, s, f.it, f.x, f.z); say(s, 'drop', f.by, -1, { x: f.x, z: f.z });
}

// --- 時間を進める
function order(K, s) {
  const O = CONFIG.order, n = Math.max(1, Math.min(4, humans(s))); if (s.orders.length >= O.max) { s.next = s.t + 2000; return; }
  const i = s.seq++, r = K.list[i === 0 ? 0 : roll(K.seed, i) % K.list.length]; s.orders.push({ i, r, t0: s.t, t1: s.t + K.stage.life });
  s.next = K.stage.serve ? FOREVER : i === 0 ? s.t + O.first : s.t + K.stage.gap[n - 1]; say(s, 'order', '', i, { r });
}
function finish(K, s, i) {
  const w = s.work[i], a = s.at[i]; a.p = 0; w.t = s.t; const kind = K.map.tiles[i].kind; for (const id of w.by) if (s.tally[id]) s.tally[id][kind === 'sink' ? 'wash' : 'cut']++;
  if (kind === 'sink') { a.d--; a.c++; say(s, 'washed', w.by[0], i); if (a.d > 0) return; } else { a.c = 1; for (const id of w.by) a.w |= bit(s, id); say(s, 'cut', w.by[0], i); }
  delete s.work[i];
}
/** 次に自然に起きること。{ t, run }。 */
function coming(K, s) {
  let best = null; const see = (t, run) => { if (!best || t < best.t) best = { t, run }; };
  for (const id in s.fly) see(s.fly[id].t1, () => land(K, s, id));
  for (const i in s.work) { const w = s.work[i], left = need(K, i) - (s.at[i].p ?? 0); see(w.t + Math.ceil(left / w.by.length), () => finish(K, s, i)); }
  for (const o of s.orders) see(o.t1, () => { s.orders = s.orders.filter((x) => x !== o); s.score = Math.max(0, s.score - CONFIG.score.miss); s.missed++; say(s, 'miss', '', o.i, { r: o.r }); if (!s.orders.length) s.next = Math.min(s.next, s.t + CONFIG.order.empty); });
  if (s.next < FOREVER) see(s.next, () => order(K, s));
  if (s.back.length) see(s.back[0], () => { s.back.shift(); const d = K.map.of('dirty')[0], a = s.at[d.i]; if (a) a.n++; else s.at[d.i] = { id: `d${s.t}`, k: 'dirty', n: 1, w: 0 }; say(s, 'back', '', d.i); });
  if (K.id === 'f') final.coming(K, s, see, say);
  return best;
}
/** 時刻 to まで進める。何回に分けて呼んでも、同じ結果になる。 */
export function advance(K, s, to) {
  for (let n = 0; n < 5000 && !s.over; n++) { const e = coming(K, s); if (!e || e.t > to || e.t >= K.end) break; s.t = Math.max(s.t, e.t); e.run(); }
  if (s.over) return s; s.t = Math.max(s.t, Math.min(to, K.end)); if (s.t >= K.end) s.over = K.end; return s;
}
/** 帳面の1行の中の、しわざ1つ。時刻は戻らない(遅れて届いた古い時刻は、今のこととして扱う)。 */
export function apply(K, s, id, t, act) {
  advance(K, s, t); if (s.over) return ''; const [a, p, q, r, d] = act;
  if (a === 'q') return leave(K, s, p, q, r);
  const fresh = enter(s, id); if (a === 'j') return fresh ? 'join' : '';
  if (a === 'w') return toil(K, s, id, p);
  if (a === 'e') return rest(s, id) ? 'stop' : '';
  if (a === 'p') return final.pump(K, s, id, p, say);
  if (a === 'b') return final.beat(K, s, id, say);
  const h = s.hand[id]; let out = '';
  if (a === 'u') { rest(s, id); out = use(K, s, id, p, q); }
  if (a === 'g') { const f = s.floor[p], y = s.fly[p]; if (h || !(f || (y && s.t >= y.t1 - CONFIG.toss.catch))) return ''; rest(s, id); s.hand[id] = (f ?? y).it; s.hand[id].w |= bit(s, id); delete s.floor[p]; delete s.fly[p]; out = y ? 'catch' : 'pick'; }
  if (a === 'x') { if (!h) return ''; drop(K, s, h, p, q); s.hand[id] = null; out = 'put'; }
  if (a === 't') { if (h?.k !== 'ing') return ''; s.hand[id] = null; s.fly[h.id] = { it: h, by: id, slot: p, x: q, z: r, t0: s.t, t1: s.t + d }; s.tally[id].toss++; out = 'toss'; }
  if (out && out !== 'serve') say(s, out, id, a === 'u' ? p : -1);
  return out;
}
function leave(K, s, id, x, z) {
  if (!s.crew.includes(id) || s.away.includes(id)) return ''; rest(s, id); const h = s.hand[id]; if (h) { drop(K, s, h, x, z); s.hand[id] = null; }
  const n = humans(s); if (!isHelper(id) && n >= 2 && n <= 4) { const part = K.end < FOREVER ? (K.end - s.t) / (K.end - K.t0) : 1, less = (l) => Math.round((l[n - 1] - l[n - 2]) * part); s.goal -= less(K.stage.goal); s.three -= less(K.stage.three); } // 減った人数のぶん、残り時間に合わせて合格点を下げる
  s.away.push(id); say(s, 'gone', id, -1); return 'gone';
}
/** ちょうちんの数(0〜3)。 */
export function lamps(K, s) { if (K.id === 't') return s.over ? 3 : 0; if (K.id === 'f') return s.won ? 3 : 0; return s.score >= s.three ? 3 : s.score >= (s.goal + s.three) / 2 ? 2 : s.score >= s.goal ? 1 : 0; }
