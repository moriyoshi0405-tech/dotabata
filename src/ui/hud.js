/** 上の段(時間・点・注文札)、広場の道のり、始まりの説明、結果。 */
import { CONFIG, STAGES } from '../config.js';
import { gather, GIFTS, nextOf, ROAD, titles, unlocked } from '../core/campaign.js';
import { PHASES, heat, held } from '../core/final.js';
import { isHelper } from '../core/kitchen.js';
import { RECIPES } from '../core/recipes.js';

const $ = (s) => document.querySelector(s), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, F = CONFIG.final;
/** ちょうちんの形のしるし。on は灯っている。 */
const lamps = (n, all = 3) => Array.from({ length: all }, (_, i) => el('i', { className: i < n ? 'lan on' : 'lan' }));
const NOTE = { t: 'まずは練習。時間は気にしなくて大丈夫', k1: '一の福「福しいたけ」がもらえる', k2: '二の福「福米」がもらえる', k3: '三の福「福の鯛」がもらえる', f: '三つの福がそろった。全員で大鍋を炊きあげよう' };
export class Hud {
  /** @param {object} icons 絵の名前 → 画像 @param {{start:(k:string)=>void}} app */
  constructor(icons, app) {
    this.icons = icons; this.app = app; this.cards = new Map(); this.pick = null; this.said = ''; this.hintT = 0; this.bigT = 0; this.last = {};
    for (const k of ROAD) { const b = el('button', { type: 'button' }); b.dataset.k = k; b.addEventListener('click', () => { this.pick = k; this.road(this.g); }); $('#road').append(el('li', {}, b)); }
    $('#go').addEventListener('click', () => app.start(this.pick ?? nextOf(this.g)));
  }
  img(k, cls = '') { return el('img', { src: this.icons[k] ?? '', alt: '', className: cls }); }
  text(sel, v) { if (this.last[sel] !== v) { this.last[sel] = v; $(sel).textContent = v; } }
  big(t, s = 1.4) { $('#big').textContent = t; $('#big').classList.add('on'); this.bigT = s; }
  hint(t, s = 2.4) { if (t !== this.said) { $('#hint').textContent = t; this.said = t; } $('#hint').classList.add('on'); this.hintT = s; }
  hush() { this.hintT = 0; $('#hint').classList.remove('on'); }
  /** 広場の道のり。 */
  road(g) {
    this.g = g; const next = nextOf(g); if (!this.pick || !unlocked(g, this.pick)) this.pick = next === 'p' ? 'f' : next; for (const b of $('#road').querySelectorAll('button')) { const k = b.dataset.k, n = g.got[k] ?? 0; b.disabled = !unlocked(g, k); b.setAttribute('aria-pressed', k === this.pick); b.replaceChildren(el('em', {}, ...lamps(n, k === 't' || k === 'f' ? 1 : 3)), { t: 'けいこ', k1: '湯の川', k2: '釜場', k3: '大座敷', f: '百福鍋' }[k]); }
    const S = STAGES[this.pick], best = g.best[this.pick]; $('#next-tip').replaceChildren(el('b', { textContent: S.name }), el('br'), g.got.f && this.pick === 'f' ? 'もう一度、祭りの夜へ' : NOTE[this.pick], ...(best && GIFTS.includes(this.pick) ? [el('br'), `いちばんよかった点 ${best}`] : []));
  }
  /** 始まりの説明。left: 始まるまで(ms)。 */
  intro(K, left) {
    const on = left > 0 && !!K; if ($('#intro').hidden === on) { $('#intro').hidden = !on; if (on) { $('#intro h2').textContent = K.stage.name; $('#intro p').textContent = K.stage.tip; $('#intro .how').replaceChildren(...[...new Set(K.list)].map((r) => this.recipe(r))); } } if (on) { const n = Math.ceil(left / 1000); this.text('#count', n > 3 ? 'よーい…' : String(n)); return n; } return 0;
  }
  recipe(r) { const R = RECIPES[r], kids = []; if (R.pot) kids.push(...[...R.pot].map((g) => this.img(`i${g}1`)), el('em', { textContent: '煮る' })); if (R.top) kids.push(...(R.pot ? ['＋'] : []), ...[...R.top].map((g) => this.img(`i${g}1`)), el('em', { textContent: '切る' })); return el('div', {}, ...kids, this.img(`b${R.pot}/${R.top}`, 'dish'), R.name); }
  /** 毎コマ。 */
  update(dt, K, s, now) {
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.hush(); if (this.bigT > 0 && (this.bigT -= dt) <= 0) $('#big').classList.remove('on'); if (!K) return; const plaza = K.id === 'p'; if (plaza) { this.tickets([], now); return; }
    const left = K.stage.secs ? Math.max(0, Math.ceil((K.end - Math.max(now, K.t0)) / 1000)) : -1; this.text('#time', left < 0 ? 'けいこ' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`); $('#time').classList.toggle('hurry', left >= 0 && left <= 30);
    const key = `${s.score}/${s.goal}/${s.three}/${s.served}/${K.id}`; if (this.last.score !== key) { this.last.score = key; const e = $('#score'); if (K.id === 't') e.replaceChildren(el('b', { textContent: `${s.served} / ${K.stage.serve}` }), ' 皿'); else if (K.id === 'f') e.replaceChildren(el('em', { textContent: '祭りの夜' })); else { const mid = Math.round((s.goal + s.three) / 2), next = s.score < s.goal ? s.goal : s.score < mid ? mid : s.three, n = s.score >= s.three ? 3 : s.score >= mid ? 2 : s.score >= s.goal ? 1 : 0; e.replaceChildren(el('b', { textContent: s.score }), ` / ${next}`, el('br'), ...(n ? lamps(n) : [el('em', { textContent: '合格まで' })])); } }
    this.tickets(s.orders, now); if (K.id === 'f') this.feast(s, now); $('#feast').hidden = K.id !== 'f';
  }
  tickets(orders, now) {
    const box = $('#tickets'), seen = new Set(); for (const o of [...orders].sort((a, b) => a.i - b.i)) { let c = this.cards.get(o.i); if (!c || c.r !== o.r) { c?.e.remove(); const R = RECIPES[o.r], bar = el('i'), parts = el('div', {}); if (R.pot) parts.append(el('span', { className: 'pot' }, ...[...R.pot].map((g) => this.img(`i${g}1`)))); if (R.top) parts.append(el('span', { className: 'raw' }, ...[...R.top].map((g) => this.img(`i${g}1`)))); c = { r: o.r, bar, e: el('div', { className: 'ticket', title: R.name }, this.img(`b${R.pot}/${R.top}`), parts, el('u', {}, bar)) }; this.cards.set(o.i, c); box.append(c.e); } seen.add(o.i); const k = Math.max(0, Math.min(1, (o.t1 - now) / (o.t1 - o.t0))); if (Math.abs(k - (c.k ?? 2)) > 0.008) { c.k = k; c.bar.style.transform = `scaleX(${k.toFixed(3)})`; } c.e.classList.toggle('late', k < 0.2); }
    for (const [i, c] of this.cards) if (!seen.has(i)) { c.e.remove(); this.cards.delete(i); }
  }
  feast(s, now) {
    const box = $('#feast'), key = `${s.ph}:${JSON.stringify(s.need)}:${s.hits}`; if (this.last.feast !== key) { this.last.feast = key; const head = el('b', { textContent: PHASES[s.ph] }); if (s.ph === 0) box.replaceChildren(head, el('div', { className: 'need' }, ...Object.entries(s.need).filter(([, n]) => n > 0).map(([g, n]) => el('span', {}, this.img(`i${g}1`), `×${n}`)))); if (s.ph === 1) { this.a = el('i'); this.b = el('i'); const line = (name, bar) => el('div', { className: 'line' }, el('small', { textContent: name }), bar); box.replaceChildren(head, line('火', el('div', { className: 'bar heat' }, this.a, el('u'))), line('煮え', el('div', { className: 'bar' }, this.b)), el('p', { textContent: '2つのふいごを、かわりばんこに踏もう' })); } if (s.ph === 2) box.replaceChildren(head, el('p', { textContent: `大鍋のまわりで、輪が重なったら全員で押す（${s.hits} / ${F.hits}）` })); }
    if (s.ph === 1 && this.a) { this.a.style.transform = `scaleX(${(Math.min(100, heat(s, now)) / 100).toFixed(3)})`; this.b.style.transform = `scaleX(${(held(s, now) / F.hold).toFixed(3)})`; }
  }
  /** 結果。name(id) は表示する名前。 */
  end(K, g, s, name, here) {
    const f = K.id === 'f', ok = g.fin > 0, all = gather(f && ok ? g.sum : s.tally, here), tag = titles(all), $e = $('#end'); $e.querySelector('h2').textContent = f ? (ok ? '百福鍋、できあがり！' : 'もう少しだった！') : K.id === 't' ? 'けいこ、おしまい' : ok ? `${K.stage.name}、やりきった！` : 'おしい！ あと少し'; const row = $e.querySelector('.lamps'); row.hidden = f || K.id === 't'; row.replaceChildren(...lamps(g.fin));
    $e.querySelector('p').textContent = f ? (ok ? '湯気が竜になって昇り、里にお湯がもどった。' : `「${PHASES[s.ph]}」まで進んだ。次は、ここから始められる。`) : K.id === 't' ? '切る、煮る、盛る、出す。もう一人前だ。' : `${g.score}点（合格 ${s.goal}点）　出した ${s.served}皿　逃した ${s.missed}${ok && STAGES[K.id].gift ? `　「${STAGES[K.id].gift}」を手に入れた！` : ''}`;
    const cols = f ? [['cut', '切った'], ['put', '入れた'], ['pump', '踏んだ']] : [['cut', '切った'], ['serve', '出した'], ['wash', '洗った'], ['toss', '投げた']]; $e.querySelector('table').replaceChildren(el('tr', {}, el('th', { textContent: ok ? 'みんなの働き' : '今回の働き' }), ...cols.map(([, t]) => el('th', { textContent: t }))), ...Object.entries(all).sort(([a], [b]) => isHelper(a) - isHelper(b) || (a === '') - (b === '')).map(([id, t]) => el('tr', {}, el('td', {}, name(id), el('small', { textContent: tag[id] })), ...cols.map(([k]) => el('td', { textContent: t[k] })))));
    $('#on').textContent = ok || K.id === 't' ? (f ? '広場へ' : 'つぎへ') : 'もう一度'; $('#again').textContent = ok || K.id === 't' ? 'もう一度' : '広場へ'; $e.hidden = false;
  }
}
