/** 百福鍋の決まり。0 具を入れる → 1 火をそだてる → 2 せーの！ kitchen.js から呼ばれる。 */
import { CONFIG } from '../config.js';
const F = CONFIG.final, ORDER = ['k', 'd', 'f', 'r'], ASK = ['k', 'd', 'f'];
export const PHASES = ['具を入れる', '火をそだてる', 'せーの！'];

export function begin(K, s, n) { s.ph = K.seed % 3; s.need = {}; for (let i = 0; i < F.pieces[n - 1]; i++) { const g = ORDER[i % 4]; s.need[g] = (s.need[g] ?? 0) + 1; } s.total = F.pieces[n - 1]; s.h = 0; s.ht = K.t0; s.hp = 0; s.last = -1; s.asks = []; s.askAt = 0; s.askN = 0; s.b0 = 0; s.hit = {}; s.hits = 0; s.won = 0; const from = s.ph; s.ph = 0; while (s.ph < from) step(s, K.t0); }
/** 次の段へ。やり直すときは、たどり着いた段から始められる(種の余りで決める)。 */
function step(s, t) { s.ph++; if (s.ph === 1) { s.need = {}; s.h = 35; s.ht = t; s.hp = 0; s.askAt = t + 5000; } if (s.ph === 2) { s.asks = []; s.b0 = t + F.lead; } }
export const left = (s) => Object.values(s.need).reduce((a, b) => a + b, 0);
/** 火の強さ(0〜100)。 */
export const heat = (s, t) => Math.max(0, s.h - (F.cool * (t - s.ht)) / 1000);
const zoneMs = (s) => (s.h < F.zone ? 0 : Math.floor(((s.h - F.zone) / F.cool) * 1000));
/** ちょうどよい火を保てた時間(ms)。 */
export const held = (s, t) => Math.min(F.hold, s.hp + Math.min(t - s.ht, zoneMs(s)));
/** せーの！に必要な人数。4人からは1人休んでいてもよい。 */
export const needed = (s) => { const n = s.crew.length - s.away.length; return Math.max(1, n >= 4 ? n - 1 : n); };
/** 時刻 t にいちばん近い拍子の番号と、そこからのずれ(ms)。 */
export function beatNear(s, t) { const k = Math.max(0, Math.round((t - s.b0) / F.beat)); return { k, off: t - s.b0 - k * F.beat }; }

export function add(K, s, id, i, h, b, ok) {
  if (K.id !== 'f') return '!later'; if (h.k !== 'ing') return '!great'; if (!ok) return '!raw';
  if (s.ph === 0) { if (!(s.need[h.g] > 0)) return '!enough'; s.need[h.g]--; s.hand[id] = null; if (s.tally[id]) s.tally[id].put++; s.ev.push({ k: 'boil', by: id, i, t: s.t, key: `boil:${h.id}`, g: h.g }); if (!left(s)) { step(s, s.t); s.ev.push({ k: 'phase', by: '', i: 1, t: s.t, key: 'phase:1' }); } return 'add'; }
  const a = s.asks.findIndex((x) => x.g === h.g); if (s.ph !== 1 || a < 0) return '!enough';
  s.asks.splice(a, 1); s.hand[id] = null; if (s.tally[id]) s.tally[id].put++; settle(s); s.hp = Math.min(F.hold - 1, s.hp + F.gift); s.ev.push({ k: 'gift', by: id, i, t: s.t, key: `gift:${h.id}`, g: h.g }); return 'add';
}
function settle(s) { s.hp = held(s, s.t); s.h = heat(s, s.t); s.ht = s.t; }
/** ふいごを一踏み。反対側と、かわりばんこだと強くなる(本当に一人だけのときは、同じ側でもよい)。 */
export function pump(K, s, id, i, say) {
  if (s.ph !== 1 || K.map.tiles[i]?.kind !== 'bellows') return ''; const alt = s.last !== i || s.crew.length - s.away.length < 2; settle(s); s.last = i; s.h += alt ? F.alt : F.same; if (s.tally[id]) s.tally[id].pump++;
  if (s.h > F.top) { s.h = F.zone - 5; s.hp = Math.max(0, s.hp - F.spill); say(s, 'spill', id, i); return 'spill'; }
  say(s, alt ? 'pump' : 'puff', id, i); return alt ? 'pump' : 'puff';
}
export function beat(K, s, id, say) {
  if (s.ph !== 2) return ''; const { k, off } = beatNear(s, s.t); if (s.t < s.b0 - F.win || Math.abs(off) > F.win) return '!beat';
  const l = (s.hit[k] ??= []); if (l.includes(id)) return ''; l.push(id); for (const j in s.hit) if (Number(j) < k - 2) delete s.hit[j]; say(s, 'press', id, k);
  if (l.length === needed(s)) { s.hits++; say(s, 'heave', '', k, { n: s.hits }); if (s.hits >= F.hits) { s.won = s.over = s.t; say(s, 'won', '', 0); } }
  return 'press';
}
export function coming(K, s, see, say) {
  if (s.ph !== 1) return;
  if (s.hp + zoneMs(s) >= F.hold) see(s.ht + Math.max(0, F.hold - s.hp), () => { step(s, s.t); say(s, 'phase', '', 2); });
  see(s.askAt, () => { s.askAt = s.t + F.ask; if (s.asks.length < 2) { const g = ASK[(K.seed + s.askN) % 3]; s.askN++; s.asks.push({ g, t0: s.t, t1: s.t + F.askFor }); say(s, 'ask', '', s.askN, { g }); } });
  for (const a of s.asks) see(a.t1, () => { s.asks = s.asks.filter((x) => x !== a); });
}
