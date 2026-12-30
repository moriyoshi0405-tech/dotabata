/** 厨房の上に重ねる、小さなしるし(煮え具合・切り具合・名前・ふきだし・点)。2D の画面1枚に毎コマ描く。 */
import { CONFIG } from '../config.js';
import { beatNear, heat, needed } from '../core/final.js';
import { isHelper, potLook, potTime, progress } from '../core/kitchen.js';
import { active, untilTurn } from '../core/maps.js';
import { COLORS, PHRASES } from '../net/protocol.js';

const W = CONFIG.work, F = CONFIG.final, INK = '#2b2026', FONT = '"Hiragino Maru Gothic ProN","Hiragino Sans","Noto Sans JP",sans-serif', css = (c) => `#${c.toString(16).padStart(6, '0')}`;
export class Labels {
  constructor(canvas, view, icons) { this.c = canvas; this.g = canvas.getContext('2d'); this.view = view; this.icons = {}; for (const k in icons) { const i = new Image(); i.src = icons[k]; this.icons[k] = i; } this.floats = []; }
  fit() { const r = Math.min(1.75, devicePixelRatio || 1); this.r = r; this.c.width = Math.round(innerWidth * r); this.c.height = Math.round(innerHeight * r); }
  float(x, y, z, text, color = '#fff', big = 1) { for (const f of this.floats) if (f.x === x && f.z === z && f.t > 0.08) f.t = Math.max(f.t, 1.18); this.floats.push({ x, y, z, text, color, big, t: 0 }); }
  text(s, x, y, size, color = '#fff', w = 700, line = 4) { const g = this.g; g.font = `${w} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (line) { g.lineWidth = line; g.strokeStyle = INK; g.lineJoin = 'round'; g.strokeText(s, x, y); } g.fillStyle = color; g.fillText(s, x, y); }
  bar(x, y, w, k, color) { const g = this.g, h = 7; g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, 6); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, Math.max(4, w * k), h, 4); g.fill(); }
  ring(x, y, r, k, color, fill = INK) { const g = this.g; g.fillStyle = fill; g.beginPath(); g.arc(x, y, r + 2.5, 0, 7); g.fill(); g.strokeStyle = '#ffffff30'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r - 1, 0, 7); g.stroke(); g.strokeStyle = color; g.beginPath(); g.arc(x, y, r - 1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k)); g.stroke(); }
  draw(dt, K, s, now, people, me, o) {
    const g = this.g, v = this.view, u = Math.max(17, Math.min(30, v.px * 0.42)), blink = Math.floor(now / 160) % 2; g.setTransform(this.r, 0, 0, this.r, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); if (o.quiet) return;
    for (const i in s.at) {
      const it = s.at[i], t = K.map.tiles[i];
      if (it.k === 'pot' && it.in) { const ms = potTime(K, s, i, now), look = potLook(K, it, ms), p = v.spot(t.x, 1.75, t.z), cold = t.kind === 'stove' && !active(K.stage, K.t0, now, t.group), n = it.in.length;
        if (look === 'cook' || look === 'part') this.ring(p.x, p.y, u * 0.62, look === 'part' ? 0 : ms / W.boil, cold ? '#8fa3c9' : '#ffb14a'); else if (look === 'done') this.ring(p.x, p.y, u * 0.62, 1, '#7ed06a', '#2f5a38'); else if (look === 'warn') this.ring(p.x, p.y, u * 0.68, 1 - (ms - W.boil - W.burn + W.warn) / W.warn, '#fff', blink ? '#e23d22' : '#8d1f12'); else this.ring(p.x, p.y, u * 0.62, 0, '#fff', '#191317');
        if (look === 'burnt') this.text('こげた', p.x, p.y, u * 0.5, '#ff9d86', 800, 3); else if (look === 'warn') this.text('!', p.x, p.y, u * 0.95, '#fff', 800, 0); else [...it.in].forEach((c, j) => this.icon(`i${c}1`, p.x + (j - (n - 1) / 2) * u * 0.5, p.y, u * (n > 1 ? 0.62 : 0.85)));
        if (look === 'done') this.text('できた', p.x, p.y - u * 0.98, u * 0.46, '#c9f7b8', 800, 3); if (cold && look === 'cook') this.text('湯気まち', p.x, p.y - u * 0.98, u * 0.44, '#c9d8ff', 800, 3); }
      if (t.kind === 'board' && it.k === 'ing' && !it.c) { const k = progress(K, s, i, now); if (k > 0) { const p = v.spot(t.x, 1.45, t.z); this.bar(p.x, p.y, u * 1.7, k, '#8fd46e'); } }
      if (t.kind === 'sink' && it.d > 0) { const k = progress(K, s, i, now), p = v.spot(t.x, 1.5, t.z); if (k > 0) this.bar(p.x, p.y, u * 1.7, k, '#7cd0e8'); }
    }
    if (K.stage.turn && now > K.t0) { const left = untilTurn(K.stage, K.t0, now); if (left < 3000 && !s.over) for (const t of K.map.tiles) if ((t.kind === 'door' || t.kind === 'bridge') && blink) { const p = v.spot(t.x, 1.2, t.z); this.text('!', p.x, p.y, u * 1.1, '#ffd98a', 800, 5); } }
    for (const p of people) {
      const q = v.spot(p.x, 1.55, p.z), mine = p.id === me; if (mine) { const y = q.y - u * 0.1 + Math.sin(now * 0.006) * 2, w = u * 0.3; g.fillStyle = css(COLORS[p.color] ?? 0); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(q.x - w, y - w * 1.1); g.lineTo(q.x + w, y - w * 1.1); g.lineTo(q.x, y); g.closePath(); g.stroke(); g.fill(); } else this.text(p.name ?? '', q.x, q.y - 4, isHelper(p.id) ? 11 : 12.5, '#fff', 700, 3.5);
      if (p.bubble && p.bubble.until > now) { const s2 = PHRASES[p.bubble.i]; g.font = `700 15px ${FONT}`; const w = g.measureText(s2).width + 22, y = q.y - 30, x = Math.max(w / 2 + 4, Math.min(innerWidth - w / 2 - 4, q.x)); g.fillStyle = '#fbf1dc'; g.beginPath(); g.roundRect(x - w / 2, y - 15, w, 30, 15); g.fill(); g.beginPath(); g.moveTo(q.x - 6, y + 13); g.lineTo(q.x + 6, y + 13); g.lineTo(q.x, y + 22); g.fill(); this.text(s2, x, y + 1, 15, INK, 700, 0); }
    }
    if (K.id === 'f' && !s.over) this.feast(K, s, now, u, me);
    if (o.arrow) { const p = v.spot(o.arrow.x, 1.5, o.arrow.z), y = p.y - 8 + Math.sin(now * 0.008) * 6, w = u * 0.62; g.fillStyle = '#ffd34a'; g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(p.x, y); g.lineTo(p.x - w, y - w); g.lineTo(p.x - w * 0.42, y - w); g.lineTo(p.x - w * 0.42, y - w * 2); g.lineTo(p.x + w * 0.42, y - w * 2); g.lineTo(p.x + w * 0.42, y - w); g.lineTo(p.x + w, y - w); g.closePath(); g.stroke(); g.fill(); }
    this.floats = this.floats.filter((f) => (f.t += dt) < 1.3); for (const f of this.floats) { const p = v.spot(f.x, f.y + f.t * 0.7, f.z); g.globalAlpha = Math.min(1, (1.3 - f.t) * 3); this.text(f.text, p.x, p.y, 20 * f.big, f.color, 800, 5); g.globalAlpha = 1; }
  }
  icon(k, x, y, s) { const i = this.icons[k]; if (i?.complete) this.g.drawImage(i, x - s / 2, y - s / 2, s, s); }
  feast(K, s, now, u, me) {
    const g = this.g, v = this.view, pot = K.map.of('great')[4]; if (s.ph === 1) for (const t of K.map.of('bellows')) if (s.last !== t.i) { const p = v.spot(t.x, 1.1, t.z); this.text('ふんで！', p.x, p.y + Math.sin(now * 0.01) * 3, u * 0.62, heat(s, now) + F.alt > F.top ? '#ffb199' : '#ffe07a', 800, 4); }
    if (s.ph === 1) for (const a of s.asks) { const p = v.spot(pot.x + (s.asks.indexOf(a) - (s.asks.length - 1) / 2) * 1.5, 1.9, pot.z), k = (a.t1 - now) / (a.t1 - a.t0); this.ring(p.x, p.y, u * 0.75, k, '#ffd34a'); this.icon(`i${a.g}1`, p.x, p.y, u * 1); }
    if (s.ph === 2) { const p = v.spot(pot.x, 1.7, pot.z), { k, off } = beatNear(s, now), R = u * 1.5, lead = off < 0 ? -off : F.beat - off, r = R + (Math.min(lead, 1800) / 1800) * R * 2.2, on = Math.abs(off) < F.win && now > s.b0 - F.win, n = s.hit[k]?.length ?? 0, need = needed(s); g.lineWidth = 6; g.strokeStyle = '#ffffffb0'; g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.stroke(); g.strokeStyle = on ? '#ffd34a' : '#ff8a5a'; g.lineWidth = on ? 10 : 5; g.beginPath(); g.arc(p.x, p.y, on ? R : r, 0, 7); g.stroke(); this.text(on ? 'せーの！' : 'そろえて', p.x, p.y - 6, u * (on ? 1 : 0.7), '#fff', 800, 6); for (let i = 0; i < need; i++) { g.fillStyle = i < n && Math.abs(off) < F.win * 2 ? '#ffd34a' : '#fff5'; g.beginPath(); g.arc(p.x + (i - (need - 1) / 2) * 17, p.y + u * 0.75, 6, 0, 7); g.fill(); } }
  }
}
