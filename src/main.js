/** 『どたばた厨房』 部屋・進み・厨房(core)と、画面・音・操作(view, ui)をつなぐ。 */
import { CONFIG, STAGES } from './config.js';
import { createFirebaseDB, createLocalDB, createMemoryDB } from './net/db.js';
import { bodyCodec, COLORS } from './net/protocol.js';
import { Session } from './net/session.js';
import { nextOf, packG, readG } from './core/campaign.js';
import { beatNear, heat } from './core/final.js';
import { Game } from './core/game.js';
import { potAt } from './core/kitchen.js';
import { untilTurn } from './core/maps.js';
import { FOODS, RECIPES } from './core/recipes.js';
import { View } from './view/view.js';
import { Ending } from './view/ending.js';
import { Builder } from './view/shapes.js';
import { chefShape, eyeShape, shapeOf } from './view/models.js';
import { guide, WHY } from './ui/guide.js';
import { Hud } from './ui/hud.js';
import { Labels } from './ui/labels.js';
import { party } from './ui/party.js';
import { Sound } from './ui/sound.js';

const $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search), local = query.get('db') === 'local', { room } = CONFIG, codec = bodyCodec(30), SOLO = 'SOLO22';
const store = { get: (k) => { try { return localStorage.getItem(`${room.prefix}_${k}`); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`${room.prefix}_${k}`, v); } catch { /* 保存できない設定 */ } } };
const openReal = local ? async () => createLocalDB() : async () => { const { firebaseConfig } = await import('./net/firebase-config.js'); return createFirebaseDB(firebaseConfig, room.prefix); };

// --- 絵(材料・料理・料理人)を、画面と同じ形から作る
const face = (k) => { const c = chefShape(k), b = new Builder(), put = (g, y = 0, z = 0, rx = 0) => { const p = g.attributes.position.array, n = g.attributes.normal.array, q = g.attributes.color.array, base = b.size, s = Math.sin(rx), d = Math.cos(rx); for (let i = 0; i < p.length; i += 3) { b.p.push(p[i], p[i + 1] * d - p[i + 2] * s + y, p[i + 1] * s + p[i + 2] * d + z); b.n.push(n[i], n[i + 1] * d - n[i + 2] * s, n[i + 1] * s + n[i + 2] * d); b.c.push(q[i], q[i + 1], q[i + 2]); } for (const i of g.index.array) b.i.push(base + i); }; put(c.body); put(c.lid, c.hinge); put(eyeShape(c.eye), c.eye[1], c.eye[2], -0.3); return b.build(); };
let view; try { view = new View($('#view'), { keep: query.has('film') }); } catch (e) { document.body.append(Object.assign(document.createElement('p'), { textContent: 'この端末では3Dの画面を開けませんでした。別のブラウザで試してください。', style: 'position:fixed;inset:0;display:grid;place-items:center;padding:24px;background:#1d2244' })); throw e; }
const icons = view.icons([...Object.keys(FOODS).flatMap((g) => [[`i${g}0`, shapeOf(`i${g}0`)], [`i${g}1`, shapeOf(g === 'r' ? 'ir0' : `i${g}1`)]]), ...Object.values(RECIPES).map((r) => [`b${r.pot}/${r.top}`, shapeOf(`b${r.pot}/${r.top}`)]), ...COLORS.map((_, i) => [`c${i}`, face(i)])]);
const labels = new Labels($('#over'), view, icons), sound = new Sound(store.get('sound') !== '0');

let game = null, playing = false, ending = null, shownEnd = -1, counted = 9, lostT = 0, seenTurn = -1, fever = 0; const looks = new Map();
const isSolo = () => game?.net.db?.kind === 'memory';
/** 部屋の人の名前。 */
const nameOf = (id) => { const n = id === game.me ? `${game.net.who.name}` : (game.net.others.get(id)?.name ?? (id.endsWith('~h') ? 'おたすけ' : '途中までいた人')); return n; };

async function enter(net, code, who) {
  const g = new Game(net, { helper: !query.has('alone'), brain: { react: [420, 900] } }); g.onLost = () => { hud.hint('ひと足先に、だれかが動かしたよ'); sound.hit('no'); }; g.onScene = (now) => { if (g === game) scene(g, now); }; g.onProgress = (p) => { if (g === game) { hud.road(p); if (isSolo()) store.set('solo', JSON.stringify(packG({ ...p, m: 'p', crew: [], fin: -1 }))); } };
  const taken = await g.join(code, who), old = game; game = g; if (g.ledger) scene(g, g.g); net.onChange = () => { if (g === game) { people.draw(); hud.road(g.g); } }; net.onChange(); old?.leave(); return taken; // 出た部屋の最後の知らせで、今の部屋の表示を上書きしない
}
async function solo() { const db = createMemoryDB('solo-me'); let was = null; try { was = JSON.parse(store.get('solo') ?? 'null'); } catch { was = null; } if (was) await db.set(`islands/${room.prefix}_${SOLO}/v/g`, packG({ ...readG(was), m: 'p', t0: 0 })); const w = people.who(); return enter(new Session(room, async () => db, codec), SOLO, w); }
/** 所が変わった。 */
function scene(g, now) { ending?.remove(); ending = null; view.look = null; view.zoom = 1; view.set(g.K); looks.clear(); shownEnd = -1; counted = 9; seenTurn = -1; fever = 0; $('#end').hidden = true; hud.pick = null; hud.hush(); sound.music(playing ? now.m : 'p'); chrome(); if (now.m !== 'p') { people.show(false); $('#talk').classList.remove('on'); } }
/** いま出すものを決める。 */
function chrome() { const m = game?.g.m ?? 'p', plaza = m === 'p'; document.body.classList.toggle('plaza', plaza); $('#title').hidden = playing; $('#hud').hidden = !playing || !!ending; $('#meter').hidden = plaza; $('#tickets').hidden = m === 'f' || plaza; if (plaza) $('#feast').hidden = true; $('#btns').hidden = !playing || !$('#end').hidden; $('#plaza').hidden = !playing || !plaza; $('#back-plaza').hidden = plaza; const pt = innerHeight > innerWidth && innerWidth < 700, low = innerHeight < 480; view.pad = !playing ? { top: innerHeight * 0.3, bottom: innerHeight * 0.2, left: 10, right: 10 } : pt ? { top: plaza ? 62 : 150, bottom: plaza ? 200 : 186, left: 5, right: 5 } : low ? { top: plaza ? 26 : 84, bottom: plaza ? 122 : 8, left: 20, right: plaza ? 20 : 182 } : { top: 124, bottom: plaza ? 160 : 34, left: 30, right: 30 }; const e = getComputedStyle($('#safe')); for (const k of ['Top', 'Bottom', 'Left', 'Right']) view.pad[k.toLowerCase()] += parseFloat(e[`padding${k}`]) || 0; if ($('#btns').hidden === false && plaza && (pt || low)) $('#btns').hidden = true; view.fit(); labels.fit(); }

const people = party({ game: () => game, online: () => !!game && !isSolo() && !!game.net.code, dress: (c) => { if (game?.net.who) { game.net.who.color = c; game.net.sent = ''; } }, leave: async () => { await solo(); }, join: async (code, who) => { sound.start(); const taken = await enter(new Session(room, openReal, codec), code, who); playing = true; chrome(); sound.music(game.g.m); return taken; } }, { prefix: room.prefix, local, faces: COLORS.map((_, i) => icons[`c${i}`]) });
const hud = new Hud(icons, { start: (k) => { sound.start(); game.start(k); } });
$('#solo').addEventListener('click', () => { sound.start(); playing = true; chrome(); sound.music('p'); }); $('#with').addEventListener('click', () => { sound.start(); people.show(true); });
$('#menu-open').addEventListener('click', () => people.show($('#party').hidden)); $('#back-plaza').addEventListener('click', () => { people.show(false); game.start('p'); });
const soundText = () => { $('#sound').textContent = `音：${sound.on ? '入' : '切'}`; }; $('#sound').addEventListener('click', () => { sound.start(); sound.toggle(); store.set('sound', sound.on ? '1' : '0'); soundText(); }); soundText();
$('#on').addEventListener('click', () => { const g = game.g, ok = g.fin > 0 || g.m === 't'; game.start(ok ? (g.m === 'f' ? 'p' : nextOf(g) === g.m ? 'p' : g.m === 't' || !g.got.f ? nextOf(g) : 'p') : g.m); }); $('#again').addEventListener('click', () => game.start(game.g.fin > 0 || game.g.m === 't' ? game.g.m : 'p'));

// --- 操作
const keys = new Set(), stick = $('#stick'), push = { x: 0, y: 0 }; let base = null;
const live = () => playing && game?.chef && game.now >= game.K.t0 && !game.s.over && $('#party').hidden;
function say(r) { if (r?.[0] === '!') { sound.hit('no'); if (WHY[r]) hud.hint(WHY[r]); } }
const press = { use: () => { if (live()) say(game.chef.use()); }, work: () => { if (live()) say(game.chef.work()); }, toss: () => { if (!live()) return; const r = game.chef.toss(); if (r === 'dash') { sound.hit('dash'); view.fx.puff(game.chef.body.x, game.chef.body.z); } say(r); } };
const KEYS = { Space: 'use', KeyJ: 'use', Enter: 'use', KeyK: 'work', KeyE: 'work', KeyL: 'toss', KeyF: 'toss', ShiftLeft: 'toss' };
addEventListener('keydown', (e) => { if (e.target.matches?.('input')) return; sound.start(); if (e.code === 'Escape') people.show($('#party').hidden); const k = KEYS[e.code]; if (k && playing) { if (!(e.target.matches?.('button') && e.code === 'Enter')) e.preventDefault(); if (!e.repeat) press[k](); } if (/^Arrow/.test(e.code)) e.preventDefault(); keys.add(e.code); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); push.x = push.y = 0; });
for (const k of ['use', 'work', 'toss']) { const b = $(`#b-${k}`); b.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.start(); b.classList.add('on'); press[k](); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => b.classList.remove('on')); }
$('#view').addEventListener('pointerdown', (e) => { sound.start(); if (!playing || base || (e.pointerType === 'mouse' && e.button)) return; base = { id: e.pointerId, x: e.clientX, y: e.clientY }; stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.hidden = false; stick.firstElementChild.style.transform = ''; });
addEventListener('pointermove', (e) => { if (base?.id !== e.pointerId) return; const dx = e.clientX - base.x, dy = e.clientY - base.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 46); push.x = (dx / d) * k; push.y = (dy / d) * k; stick.firstElementChild.style.transform = `translate(${push.x * 36}px,${push.y * 36}px)`; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (base?.id !== e.pointerId) return; base = null; push.x = push.y = 0; stick.hidden = true; });
document.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('resize', chrome); addEventListener('pagehide', () => game?.leave());

// --- 厨房で起きたことを、音と光にする
function react(e, now) {
  if (now - e.t > 1500) return; const mine = e.by === game.me, v = mine ? 1 : 0.45, t = e.i >= 0 && !['order', 'miss', 'ask', 'press', 'heave', 'phase', 'won'].includes(e.k) ? game.K.map.tiles[e.i] : null, fx = view.fx, act = view.actors.get(e.by);
  if (e.k === 'serve') { sound.hit('serve'); if (t) { fx.spark(t.x, 1.3, t.z, [1, 0.8, 0.35], 18, 2.4); labels.float(t.x, 1.4, t.z, `+${e.pay}`, '#ffe07a', 1.4); if (e.n > 1) labels.float(t.x, 0.75, t.z, ['', '', 'ふたりの味', '三人の味', '四人の味'][Math.min(4, e.n)], '#ffd0b0', 0.85); } if (act) act.joy = 0.9; return; }
  if (e.k === 'land') { sound.hit(e.how === 'add' ? 'add' : 'put', { v: 0.8 }); if (t) fx.spark(t.x, 1, t.z, [1, 0.9, 0.7], 7, 1.1); return; } if (e.k === 'splash') { sound.hit('splash'); fx.burst(10, () => ({ x: e.x, y: -0.1, z: e.z, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, vy: 2 + Math.random(), g: -7, life: 0.6, size: 0.18, a: 0.8, color: [0.75, 0.95, 1] })); labels.float(e.x, 0.6, e.z, 'ぽちゃん', '#c9f0ff'); return; }
  if (e.k === 'toss' && act) act.swing = 1; if (e.k === 'catch') { if (act) act.joy = 0.35; const p = game.mates('').find((q) => q.id === e.by); if (p) labels.float(p.x, 1.7, p.z, 'ナイス！', '#c9f7b8'); } if (e.k === 'cut' && t) fx.spark(t.x, 1, t.z, [0.8, 1, 0.6], 6, 1); if (e.k === 'miss') { labels.float(0, 1.5, -game.K.map.h / 2, 'お客さんが帰った…', '#ffb199'); }
  if (e.k === 'pump' || e.k === 'puff' || e.k === 'spill') { const p = view.kitchen.pads.find((q) => q.t.i === e.i); if (p) p.k = 1; if (act) act.hop = 1; if (e.k === 'pump') fx.spark(0, 0.3, 1.4, [1, 0.6, 0.2], 10, 1.6); if (e.k === 'spill') { view.shake = 1; hud.hint('ふきこぼれた！ 火が強すぎたみたい'); fx.burst(20, () => ({ x: (Math.random() - 0.5) * 3, y: 1, z: (Math.random() - 0.5) * 3, vy: 1, life: 1.2, size: 0.6, grow: 0.8, a: 0.5, color: [1, 1, 1] })); } }
  if (e.k === 'press' && act) act.hop = 1; if (e.k === 'heave') { view.kitchen.jump = 1; view.shake = 0.8; hud.big(`せーの！ ${e.n}`, 0.7); fx.burst(16, (i) => ({ x: Math.sin(i * 0.39) * 1.4, y: 1.1, z: Math.cos(i * 0.39) * 1.4, vx: Math.sin(i * 0.39) * 1.6, vz: Math.cos(i * 0.39) * 1.6, vy: 0.8, life: 0.8, size: 0.5, grow: 0.6, a: 0.5, color: [1, 1, 1] })); } if (e.k === 'phase') hud.big(e.i === 1 ? '火をそだてよう' : 'ふたを開けるぞ', 1.6); if (e.k === 'gone' && !e.by.endsWith('~h')) hud.hint('一人ぬけた。持っていた物は床にあるよ'); if (e.k === 'gift' || e.k === 'boil') fx.spark(0, 1.2, 0, [1, 0.9, 0.6], 10, 1.5);
  sound.hit(e.k === 'swap' ? 'pick' : e.k === 'boil' ? 'add' : e.k, { v: ['order', 'miss', 'spill', 'heave'].includes(e.k) ? 1 : v });
}
/** 鍋の知らせと、切る・洗う音、もうすぐ形が変わる知らせ。 */
let tap = 0; function listen(dt, K, s, now) {
  for (const i in s.at) if (s.at[i].k === 'pot') { const l = potAt(K, s, i, now), was = looks.get(i); if (was !== undefined && was !== l) { if (l === 'done') sound.hit('done'); if (l === 'warn') sound.hit('warn'); if (l === 'burnt') { sound.hit('burnt'); view.shake = 0.5; } } looks.set(i, l); }
  tap -= dt; const busy = Object.entries(s.work); if (busy.length && tap <= 0) { tap = 0.21; for (const [i, w] of busy.slice(0, 2)) sound.hit(K.map.tiles[i].kind === 'sink' ? 'wash' : 'chop', { v: w.by.includes(game.me) ? 0.8 : 0.3 }); }
  if (K.stage.turn && now > K.t0 && !s.over) { const left = untilTurn(K.stage, K.t0, now), n = Math.floor((now - K.t0) / K.stage.turn); if (left < 3000 && seenTurn !== n) { seenTurn = n; sound.hit('soon'); hud.hint({ k1: 'まもなく、橋が流れるよ', k2: 'まもなく、湯気の道が入れかわるよ', k3: 'まもなく、ふすまが動くよ' }[K.id], 2.8); } if (n !== fever) { fever = n; if (n) { sound.hit('turn'); if (K.id !== 'k2') view.shake = 0.4; } } }
  if (K.id === 'f' && s.ph === 2) { const { k, off } = beatNear(s, now); if (off >= 0 && off < 200 && counted !== 1000 + k) { counted = 1000 + k; sound.hit('beat'); } }
}
/** ゲームを dt 秒進める。描画とは分けてあるので、画面が裏にあっても試験から進められる。 */
function tick(dt) {
  if (!game?.ledger) return; const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), x = push.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = push.y + k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'), d = Math.max(1, Math.hypot(x, y)); if (!window.__game.auto) game.input = playing && $('#party').hidden ? view.turn(x / d, y / d) : { x: 0, z: 0 };
  if (window.__game.auto && playing) window.__game.auto.step(dt); else game.tick(dt); const { K, s, now, g } = game, left = K.t0 - now, n = K.id === 'p' ? 0 : hud.intro(K, playing ? left : 0);
  for (const e of game.ledger.news.splice(0)) react(e, now); listen(dt, K, s, now); if (n && n <= 3 && n < counted) { counted = n; sound.hit('count'); } if (!n && counted < 9 && counted > 0 && left <= 0) { counted = 0; sound.hit('start'); hud.big(K.id === 't' ? 'やってみよう' : 'はじめ！', 1); }
  if (K.end < 9e14 && !s.over) { const r = (K.end - now) / 1000; sound.fast = r < 30 ? 1.22 : 1; if (r < 30.2 && r > 29.8 && !s.hurry) { s.hurry = 1; hud.big('のこり30秒', 1.2); } }
  if (s.over && shownEnd !== g.r && playing) { if (s.won && !ending) { ending = new Ending(view); hud.big('できあがり！', 2.2); hud.hush(); sound.hit('win'); sound.music('p'); $('#btns').hidden = $('#hud').hidden = true; } if (!s.won && counted !== -1) { counted = -1; sound.hit('end'); hud.big(K.id === 't' ? 'よくできました' : 'そこまで！', 1.3); sound.music(null); } if (g.fin >= 0 && (!s.won || ending.t > 8.5)) { shownEnd = g.r; hud.end(K, g, s, nameOf, [game.me, ...game.net.others.keys()].filter((id) => !id.endsWith('~h'))); sound.hit(g.fin > 0 ? 'win' : 'lose'); $('#btns').hidden = true; } }
  hud.update(dt, K, s, now);
}
let label = ''; function buttons(plan, job) { const h = game.chef.hand, t = plan.slot >= 0 ? game.K.map.tiles[plan.slot] : null, use = !h ? '取る' : t?.kind === 'serve' ? '出す' : t?.kind === 'trash' ? '捨てる' : plan.r === 'add' ? '入れる' : plan.r === 'pour' ? '盛る' : '置く', work = job ? { chop: '切る', wash: '洗う', pump: '踏む', beat: 'せーの' }[job.r] : game.s.ph === 1 ? '踏む' : game.s.ph === 2 ? 'せーの' : '切る', toss = h?.k === 'ing' ? '投げる' : '走る', key = [use, !!plan.act, work, !!job, toss].join(); if (key === label) return; label = key; $('#b-use span').textContent = use; $('#b-use').classList.toggle('dim', !plan.act); $('#b-work span').textContent = work; $('#b-work').classList.toggle('dim', !job); $('#b-toss span').textContent = toss; }
let planT = 0, plan = { act: null, slot: -1, r: '' }, job = null;
function draw(dt) {
  if (!game?.ledger) return; const { K, s, now, me } = game, all = game.mates(''), on = live(); if ((planT -= dt) <= 0) { planT = 0.09; plan = game.chef.plan(); job = game.chef.job(); if (playing) buttons(plan, job); }
  const mark = on ? (plan.act && plan.slot >= 0 ? plan.slot : job ? job.slot : -1) : -1, g = K.id === 't' && on ? guide(K, s, me, now) : null; if (g && (hud.hintT <= 0 || g.text === hud.said)) hud.hint(g.text, 0.6);
  view.update(dt, s, now, all, { mark, floor: on && plan.floor ? s.floor[plan.floor] : null, heat: heat0(K, s, now), got: ['k1', null, 'k3', 'k2'].map((k) => (k && game.g.got[k] ? 5 : 0)), live: now >= K.t0 }); ending?.update(dt); view.render(); labels.draw(dt, K, s, now, all, playing ? me : '', { arrow: g?.at, quiet: !playing || !!ending });
}
const heat0 = (K, s, now) => (K.id === 'f' && s.ph === 1 ? heat(s, now) : K.id === 'f' && s.ph === 2 ? 60 : 0);
// 1コマの時間を見て、細かさを上げ下げする
let last = performance.now(), sum = 0, frames = 0; const top = Math.min(devicePixelRatio || 1, 2);
function pace(ms) { sum += ms; if (++frames < 50) return; const avg = sum / frames; sum = frames = 0; if (document.hidden) return; const was = view.scale; if (avg > 23) view.scale = Math.max(0.75, view.scale * 0.86); else if (avg < 17.4 && view.scale < top) view.scale = Math.min(top, view.scale * 1.06); if (Math.abs(was - view.scale) > 0.02) view.fit(); }
const frame = (t) => { const ms = t - last, dt = Math.max(0, Math.min(0.1, ms / 1000)); last = t; if (!window.__game.held) { tick(dt); draw(dt); if (ms > 0 && ms < 200) pace(ms); } requestAnimationFrame(frame); }; // 最初の dt は負になることがあるので 0 で止める
/** 試験用の取っ手。 */
window.__game = { get game() { return game; }, view, hud, labels, sound, tick, draw, press, people, CONFIG, STAGES, get playing() { return playing; } };
await solo(); chrome(); requestAnimationFrame(frame); if (people.invited()) people.show(true);
if (local && query.has('bots')) import('./dev/bots.js').then((m) => m.start(window.__game, Number(query.get('bots')) || 2, query.has('auto'))); // dev/ は公開用に入らない
