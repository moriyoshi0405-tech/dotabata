/**
 * 帳面。islands/<部屋>/v/l/<回>/n0001, n0002, … に、したことを1行ずつ書く。次の番号は、先に書いた人だけが取れる。
 * 全員が同じ順に同じ計算をするので、判定役の端末が要らない。
 *   sure: 帳面に載ったことだけの厨房。   view: まだ載っていない自分たちのしたことを足し、今の時刻まで進めた厨房(画面はこれを見る)。
 */
import { advance, apply, begin, clone, rules } from './kitchen.js';

const ID = /^[\w~-]{1,48}$/, int = (s) => (/^-?\d{1,6}$/.test(s ?? '') ? Number(s) : NaN), P = 100, near = (v) => Math.abs(v) <= 30;
/** しわざ → 文字。位置は 1/100 マスの整数。 */
export function pack(a) { const q = (v) => Math.round(v * P); switch (a[0]) { case 'x': return `x,${q(a[1])},${q(a[2])}`; case 't': return `t,${a[1]},${q(a[2])},${q(a[3])},${Math.round(a[4])}`; case 'q': return `q,${a[1]},${q(a[2])},${q(a[3])}`; default: return a.join(','); } }
/** 文字 → しわざ。形や範囲がおかしければ null。 */
export function unpack(s) {
  const v = s.split(','), k = v[0], slot = int(v[1]), okSlot = slot >= 0 && slot < 200;
  switch (k) {
    case 'u': return v.length === 3 && okSlot && ID.test(v[2]) ? [k, slot, v[2]] : null;
    case 'g': return v.length === 2 && ID.test(v[1]) ? [k, v[1]] : null;
    case 'w': case 'p': return v.length === 2 && okSlot ? [k, slot] : null;
    case 'e': case 'j': case 'b': return v.length === 1 ? [k] : null;
    case 'x': { const x = int(v[1]) / P, z = int(v[2]) / P; return v.length === 3 && near(x) && near(z) ? [k, x, z] : null; }
    case 'q': { const x = int(v[2]) / P, z = int(v[3]) / P; return v.length === 4 && ID.test(v[1]) && near(x) && near(z) ? [k, v[1], x, z] : null; }
    case 't': { const x = int(v[2]) / P, z = int(v[3]) / P, d = int(v[4]); return v.length === 5 && slot >= -1 && slot < 200 && near(x) && near(z) && d >= 100 && d <= 3000 ? [k, slot, x, z, d] : null; }
    default: return null;
  }
}
export const line = (t, by, acts) => `${Math.round(t)}|${by}|${acts.map(pack).join(';')}`;
/** 1行を読む。使えなければ null(全員が同じく読み飛ばす)。 */
export function readLine(s) {
  const m = typeof s === 'string' && s.length < 600 ? /^(\d{1,15})\|([\w~-]{1,48})\|([\w,;~-]*)$/.exec(s) : null; if (!m) return null;
  const acts = m[3].split(';').slice(0, 12).map(unpack); return acts.some((a) => !a) ? null : { t: Number(m[1]), by: m[2], acts };
}
export const keyOf = (n) => `n${String(n).padStart(5, '0')}`;

export class Ledger {
  /** @param {object} db @param {string} path 帳面の場所 @param {{id:string,t0:number,seed:number,crew:string[]}} open はじまり */
  constructor(db, path, open) {
    this.db = db; this.path = path; this.K = rules(open.id, open.t0, open.seed); this.crew = open.crew; this.sure = begin(this.K, open.crew); this.view = clone(this.sure);
    this.lines = new Map(); this.next = 1; this.waiting = []; this.flying = null; this.closed = false; this.seen = new Set(); this.news = [];
    /** 自分たちのしたことが、先を越されて通らなかったとき。 */
    this.onLost = () => {};
    this.stop = db.onChild(path, (key, value) => { const n = /^n(\d{5})$/.exec(key); if (n) { this.lines.set(Number(n[1]), value); this.read(); } });
  }
  /** 届いた行を順に読む。 */
  read() {
    let any = false;
    while (this.lines.has(this.next)) {
      const raw = this.lines.get(this.next), v = readLine(raw), mine = this.flying && raw === this.flying.text ? this.flying : null; this.next++; any = true;
      if (v) v.acts.forEach((a, i) => { const r = apply(this.K, this.sure, v.by, v.t, a); if (mine && (!r || r[0] === '!') && 'ugwt'.includes(a[0])) this.onLost(v.by, a); });
      if (mine) this.flying = null;
    }
    if (!any) return; this.collect(this.sure); this.redo(); this.flush();
  }
  /** 厨房で起きたことを、同じ知らせは一度だけ、news にためる。 */
  collect(s) { for (const e of s.ev) if (!this.seen.has(e.key)) { this.seen.add(e.key); this.news.push(e); } s.ev.length = 0; }
  redo() {
    const s = clone(this.sure); for (const l of [this.flying, ...this.waiting]) if (l) for (const a of l.acts) apply(this.K, s, l.by, l.t, a);
    advance(this.K, s, this.db.serverNow()); this.view = s; this.collect(s);
  }
  /** 毎コマ呼ぶ。今の時刻まで進める。 */
  now() { advance(this.K, this.view, this.db.serverNow()); this.collect(this.view); return this.view; }
  /** 何かをする。すぐ画面に効き、あとから帳面に載る。戻り値は kitchen.apply と同じ。できないことは書かない。 */
  act(by, a) {
    const t = Math.round(this.db.serverNow()), r = apply(this.K, this.view, by, t, a); this.collect(this.view);
    if (!r || r[0] === '!') { this.redo(); return r; } // できなかったときの半端な変化(手を止めたなど)を戻す
    const l = this.waiting.at(-1); if (l && l.by === by && l.acts.length < 6 && t - l.t < 40) l.acts.push(a); else this.waiting.push({ t, by, acts: [a] });
    this.flush(); return r;
  }
  /** 待っている分を、次の番号へ書く。負けたら、その番号の行を読んでから、また次へ。 */
  async flush() {
    if (this.flying || this.closed || !this.waiting.length) return; const l = (this.flying = this.waiting.shift()); l.text = line(l.t, l.by, l.acts);
    for (let wait = 200; !this.closed && this.flying === l; wait = Math.min(3000, wait * 2)) {
      const n = this.next; let got; try { got = await this.db.claim(`${this.path}/${keyOf(n)}`, l.text); } catch { await new Promise((r) => setTimeout(r, wait)); continue; }
      if (this.closed) return; if (got != null && !this.lines.has(n)) { this.lines.set(n, got); this.read(); }
      if (this.flying === l && this.next === n) await new Promise((r) => setTimeout(r, wait)); // 進まなかった(切れているなど)。少し待つ
    }
  }
  close() { this.closed = true; this.stop?.(); }
}
