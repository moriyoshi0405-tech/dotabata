/**
 * 広場から百福鍋までの進み。部屋に1つの記録 v/g を、先着の書きかえ(transaction)で進める。
 *   r 回(厨房を始めるたびに増える)  m 今いる所  t0 始まる時刻  seed 注文の種  crew はじめからいた人  fin 終わったときのちょうちん(-1 は途中)
 *   got 厨房ごとの、いちばんよかったちょうちん  best 点  ph 大鍋でたどり着いた段  sum だれが何をどれだけしたか(名前は入れない)
 */
import { CONFIG, STAGES } from '../config.js';

export const ROAD = ['t', 'k1', 'k2', 'k3', 'f'], GIFTS = ['k1', 'k2', 'k3'];
const num = (v, a, b, d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, Math.floor(v))) : d), KEYS = ['cut', 'put', 'serve', 'wash', 'toss', 'pump'], uid = /^[\w~-]{1,48}$/;
/** 届いた記録を、使える形に整える。 */
export function readG(v) {
  const o = v && typeof v === 'object' ? v : {}, g = { r: num(o.r, 0, 1e9, 0), m: STAGES[o.m] ? o.m : 'p', t0: num(o.t0, 0, 9e14, 0), seed: num(o.seed, 0, 1e9, 1), crew: (typeof o.crew === 'string' ? o.crew.split(',') : []).filter((x) => uid.test(x)).slice(0, 8), fin: num(o.fin, -1, 3, -1), score: num(o.score, 0, 1e6, 0), ph: num(o.ph, 0, 2, 0), got: {}, best: {}, sum: {} };
  for (const k of ROAD) { const n = num(o.got?.[k], 0, 3, 0); if (n) g.got[k] = n; const b = num(o.best?.[k], 0, 1e6, 0); if (b) g.best[k] = b; }
  for (const [k, t] of Object.entries(o.sum && typeof o.sum === 'object' ? o.sum : {}).slice(0, 24)) if (uid.test(k) && t && typeof t === 'object') g.sum[k] = Object.fromEntries(KEYS.map((x) => [x, num(t[x], 0, 1e6, 0)]));
  return g;
}
/** 記録に戻す形。 */
export const packG = (g) => ({ ...g, crew: g.crew.join(',') });
/** もう入れる厨房か。大鍋は、三つの福がそろってから。 */
export const unlocked = (g, k) => (k === 'f' ? GIFTS.every((x) => g.got[x]) : k === 't' || k === 'k1' || !!g.got[ROAD[ROAD.indexOf(k) - 1]]);
/** 次に行く所。全部すんだら 'p'。 */
export const nextOf = (g) => ROAD.find((k) => !g.got[k] && unlocked(g, k)) ?? 'p';
/** 厨房(か広場)へ移る。r が違えば、だれかが先に進めたので何もしない。 */
export function go(raw, r, to, { now, crew }) {
  const g = readG(raw); if (g.r !== r || (to !== 'p' && !unlocked(g, to))) return undefined; const run = g.r + 1; let seed = (Math.floor(now) ^ (run * 7919)) & 0xfffffff; if (to === 'f') seed = seed - (seed % 3) + g.ph;
  return packG({ ...g, r: run, m: to, t0: to === 'p' ? 0 : Math.round(now) + CONFIG.ready, seed, crew, fin: -1, score: 0 });
}
/** 厨房が終わったことを書く。最初の一人だけ。 */
export function close(raw, r, { lamps, score, tally, ph }) {
  const g = readG(raw); if (g.r !== r || g.fin >= 0 || g.m === 'p') return undefined; const m = g.m; g.fin = lamps; g.score = Math.max(0, score); if (lamps > (g.got[m] ?? 0)) g.got[m] = lamps; if (score > (g.best[m] ?? 0)) g.best[m] = score; g.ph = m === 'f' ? (lamps ? 0 : Math.min(2, ph ?? 0)) : g.ph;
  for (const [id, t] of Object.entries(tally)) { const o = (g.sum[id] ??= Object.fromEntries(KEYS.map((k) => [k, 0]))); for (const k of KEYS) o[k] += t[k] ?? 0; }
  return packG(g);
}
/** はじめから。 */
export const fresh = (raw, r) => { const g = readG(raw); return g.r !== r ? undefined : packG({ ...readG(null), r: g.r + 1 }); };
/** 結果に出す働き。いま部屋にいない人(番号が変わった人も)は 1 行にまとめる。印は '' が途中までいた人、'~h' が手伝い役。 */
export function gather(sum, here) {
  const out = {}; for (const [id, t] of Object.entries(sum)) { const k = here.includes(id) ? id : id.endsWith('~h') ? '~h' : '', o = (out[k] ??= Object.fromEntries(KEYS.map((q) => [q, 0]))); for (const q of KEYS) o[q] += t[q] ?? 0; } return out;
}
/** したことから、ほめ言葉。人ごとに違うものを、いちばん目立つ順に渡す。 */
const TITLES = { cut: 'まな板の名人', serve: '盛りつけ番長', wash: 'ぴかぴか係', toss: '投げわたし名人', pump: 'ふいごの足', put: '鍋のおもり' };
export function titles(sum) {
  const ids = Object.keys(sum), out = {}, all = []; for (const id of ids) for (const k of KEYS) { const mean = ids.reduce((a, x) => a + sum[x][k], 0) / ids.length || 1; all.push({ id, k, v: (sum[id][k] / mean) * (k === 'put' ? 0.8 : 1), n: sum[id][k] }); }
  const used = new Set(); for (const a of all.sort((x, y) => y.v - x.v || y.n - x.n)) if (a.n && !out[a.id] && !used.has(a.k)) { out[a.id] = TITLES[a.k]; used.add(a.k); } for (const id of ids) out[id] ??= '縁の下の力持ち'; return out;
}
