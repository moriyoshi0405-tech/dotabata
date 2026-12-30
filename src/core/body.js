/** 体の動きと、手の届く相手の決め方。体は円、台は四角。画面なしで試験できる。 */
import { CONFIG } from '../config.js';
import { walkable } from './maps.js';

const B = CONFIG.body, T = CONFIG.toss, TAKE = new Set(['crate', 'plates', 'sink', 'counter', 'board', 'stove', 'dirty', 'trash', 'serve', 'great', 'bellows']);
export const newBody = (map, i) => { const s = map.start(i); return { x: s.x, z: s.z, yaw: 0, speed: 0, dash: 0, wait: 0 }; };

/**
 * dt 秒だけ動かす。input は {x, z}(長さ 1 まで)。others: ほかの人の位置。重なったら自分だけがよける。
 * 歩けない所(閉まったふすま、流れた橋)に居たら、いちばん近い歩ける所へ出す。
 */
export function stepBody(b, input, dt, K, now, others = []) {
  const { map, stage, t0 } = K, len = Math.min(1, Math.hypot(input.x, input.z)), ok = (t) => walkable(t, stage, t0, now);
  if (len > 0.12) b.yaw = Math.atan2(input.x, input.z); b.wait = Math.max(0, b.wait - dt);
  let vx = 0, vz = 0; if (len > 0.12) { const k = (B.speed * Math.min(1, len * 1.15)) / Math.hypot(input.x, input.z); vx = input.x * k; vz = input.z * k; }
  if (b.dash > 0) { b.dash = Math.max(0, b.dash - dt); vx = Math.sin(b.yaw) * B.speed * B.dash; vz = Math.cos(b.yaw) * B.speed * B.dash; }
  b.speed = Math.hypot(vx, vz); const n = Math.max(1, Math.ceil((b.speed * dt) / 0.12));
  for (let i = 0; i < n; i++) {
    b.x += (vx * dt) / n; b.z += (vz * dt) / n;
    for (const o of others) { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz), r = B.radius * 1.7; if (d < r) { const k = (r - d) * Math.min(1, (dt / n) * 9), same = d < 0.02; b.x += (same ? Math.cos(b.side ?? 0) : dx / d) * k; b.z += (same ? Math.sin(b.side ?? 0) : dz / d) * k; } } // ぴったり同じ所なら、人ごとにちがう向きへ
    const c = map.over(b.x, b.z);
    if (!ok(c)) { let best = null, m = 1e9; for (const t of map.tiles) if (ok(t)) { const e = (t.x - b.x) ** 2 + (t.z - b.z) ** 2; if (e < m) { m = e; best = t; } } if (best) { const R = 0.5 - B.radius; b.x = Math.max(best.x - R, Math.min(best.x + R, b.x)); b.z = Math.max(best.z - R, Math.min(best.z + R, b.z)); } continue; }
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const t = map.at(c.c + dc, c.r + dr); if (!t || ok(t)) continue; const px = Math.max(t.x - 0.5, Math.min(t.x + 0.5, b.x)), pz = Math.max(t.z - 0.5, Math.min(t.z + 0.5, b.z)), dx = b.x - px, dz = b.z - pz, d = Math.hypot(dx, dz);
      if (d < B.radius && d > 1e-6) { b.x = px + (dx / d) * B.radius; b.z = pz + (dz / d) * B.radius; }
    }
  }
}
/** すべりこむ。 */
export function dash(b) { if (b.wait > 0) return false; b.dash = B.dashFor; b.wait = B.dashWait; return true; }

/** 前にあるマス。なければ -1。pick(tile) が偽のマスは見ない。 */
export function facing(b, K, pick = () => true) {
  const x = b.x + Math.sin(b.yaw) * B.reach, z = b.z + Math.cos(b.yaw) * B.reach, c = K.map.over(b.x, b.z); let best = -1, m = 0.86; if (!c) return -1;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const t = K.map.at(c.c + dc, c.r + dr); if (!t || !TAKE.has(t.kind) || !pick(t)) continue; const d = Math.hypot(t.x - x, t.z - z) + (dr && dc ? 0.25 : 0); if (d < m) { m = d; best = t.i; } }
  return best;
}
/** 手の届く床の物。なければ null。 */
export function underfoot(b, s) { let best = null, m = B.grab; const x = b.x + Math.sin(b.yaw) * 0.4, z = b.z + Math.cos(b.yaw) * 0.4; for (const id in s.floor) { const f = s.floor[id], d = Math.hypot(f.x - x, f.z - z); if (d < m) { m = d; best = { id, d }; } } return best; }
/** 飛んできて、もうすぐ手元に着く物。 */
export function incoming(b, s, now, me) { for (const id in s.fly) { const f = s.fly[id]; if (f.by !== me && f.slot < 0 && now >= f.t1 - T.catch + 20 && Math.hypot(f.x - b.x, f.z - b.z) < 1.25) return id; } return null; }

/** 間に閉まったふすまがあるか。あれば、その手前の位置。 */
function blocked(b, x, z, K, now) { const d = Math.hypot(x - b.x, z - b.z), n = Math.ceil(d / 0.2); for (let i = 1; i <= n; i++) { const px = b.x + ((x - b.x) * i) / n, pz = b.z + ((z - b.z) * i) / n, t = K.map.over(px, pz); if (t?.kind === 'door' && !walkable(t, K.stage, K.t0, now)) return { x: b.x + ((x - b.x) * Math.max(0, i - 4)) / n, z: b.z + ((z - b.z) * Math.max(0, i - 4)) / n }; } return null; }
/**
 * 投げる先を決める。向いている方の、手の空いた人 → 置ける台・鍋 → 床 の順。
 * @param {{id:string,x:number,z:number}[]} mates @param {(i:number)=>boolean} takes そのマスが、今その物を受け取れるか
 * @returns しわざ ['t', マス, x, z, 時間]
 */
export function aim(b, K, s, now, mates, takes) {
  const turn = (x, z) => Math.abs(Math.atan2(Math.sin(Math.atan2(x - b.x, z - b.z) - b.yaw), Math.cos(Math.atan2(x - b.x, z - b.z) - b.yaw))), far = (x, z) => Math.hypot(x - b.x, z - b.z), throwTo = (slot, x, z) => ['t', slot, x, z, Math.round(Math.max(T.least, (far(x, z) / T.speed) * 1000))], fits = (x, z, a) => far(x, z) <= T.far && far(x, z) >= T.near && turn(x, z) <= a && !blocked(b, x, z, K, now);
  let best = null, m = 1e9; for (const p of mates) if (!s.hand[p.id] && fits(p.x, p.z, T.aim)) { const e = turn(p.x, p.z) * 3 + far(p.x, p.z) * 0.1; if (e < m) { m = e; best = p; } }
  if (best) return throwTo(-1, best.x, best.z);
  let slot = null; m = 1e9; for (const t of K.map.tiles) if (['stove', 'board', 'counter', 'great'].includes(t.kind) && fits(t.x, t.z, T.slot) && takes(t.i)) { const e = turn(t.x, t.z) * far(t.x, t.z) + (t.kind === 'counter' ? 0.5 : 0) + Math.abs(far(t.x, t.z) - 4.5) * 0.1; if (e < m) { m = e; slot = t; } }
  if (slot) { const back = floorBy(K, slot, b); return throwTo(slot.i, back.x, back.z); }
  const sx = Math.sin(b.yaw), sz = Math.cos(b.yaw); let end = blocked(b, b.x + sx * T.far, b.z + sz * T.far, K, now), top = end ? far(end.x, end.z) : 5;
  for (const d of [...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((k) => top - k), ...(end ? [] : [5.5, 6, 6.5])]) { if (d < 0.6) continue; const t = K.map.over(b.x + sx * d, b.z + sz * d); if (t?.kind === 'floor') return throwTo(-1, b.x + sx * d, b.z + sz * d); }
  return throwTo(-1, b.x, b.z);
}
/** 台のとなりの床(落ちたときの置き場)。投げた人に近い方。 */
function floorBy(K, t, b) { let best = null, m = 1e9; for (const [c, r] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const f = K.map.at(t.c + c, t.r + r); if (f?.kind === 'floor') { const e = Math.hypot(f.x - b.x, f.z - b.z); if (e < m) { m = e; best = f; } } } return best ?? t; }
