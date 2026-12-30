/**
 * 厨房の間取り。1文字が1マス。
 *   # 台   . 床   ~ 湯の川(歩けない)   k d f r 材料の箱   B まな板   P きれいな器   O 出し口   D 下げた器   W 洗い場   X ごみ箱
 *   S 鍋つきのかまど   1 / 2 湯気が入れかわる鍋つきのかまど(組 0 / 組 1)   3 / 4 同じで鍋なし
 *   [ ] 流れて動く橋   a b 開け閉めするふすま   G 大鍋   Y ふいご
 */
const PLANS = {
  p: ['##kk#####ff##', '#...........#', '#...........#', '#....GGG....#', '#....GGG....#', '#....GGG....#', '#...........#', '#...........#', '####BB#BB####'],
  t: ['#kk#BB#P#', '#.......#', 'S.......O', 'S.......O', '#.......D', '#X##W####'],
  k1: ['#kkB#~~#P#X##', '#....[[.....#', 'B....~~.....S', '#....~~.....S', '#....~~.....#', 'd....~~.....O', '#....]].....O', '#ff##~~#W#D##'],
  k2: ['##rr##P##ff##', '#...........#', '1...........2', '1....BB.....4', '#....##.....#', '#....##.....#', '#...........#', '##kk#W#D#XOO#'],
  k3: ['##kk###P#####', '#...a....b..#', 'B...#....#..O', '#...#....#..O', 'B...#....#..#', '#...a....b..X', '#...#....#..D', '##rf#SSS##W##'],
  f: ['##kk##r##dd##', '#...........#', 'B...........B', '#....GGG....#', 'Y....GGG....Y', '#....GGG....#', 'B...........B', '#...........#', '###ff###X####'],
};
const KIND = { '#': 'counter', '.': 'floor', '~': 'water', B: 'board', P: 'plates', O: 'serve', D: 'dirty', W: 'sink', X: 'trash', S: 'stove', 1: 'stove', 2: 'stove', 3: 'stove', 4: 'stove', '[': 'bridge', ']': 'bridge', a: 'door', b: 'door', G: 'great', Y: 'bellows', k: 'crate', d: 'crate', f: 'crate', r: 'crate' };
const GROUP = { 1: 0, 2: 1, 3: 0, 4: 1, '[': 0, ']': 1, a: 0, b: 1 };

/** @param {string} id @returns 間取り。tiles[i] = { i, c, r, x, z, kind, food?, group? }。x, z は真ん中が 0 */
export function plan(id) {
  const rows = PLANS[id], w = rows[0].length, h = rows.length, tiles = [];
  rows.forEach((row, r) => { if (row.length !== w) throw new Error(`間取りの幅が違う: ${id} ${r}`); [...row].forEach((ch, c) => tiles.push({ i: tiles.length, c, r, x: c - (w - 1) / 2, z: r - (h - 1) / 2, kind: KIND[ch], ...(KIND[ch] === 'crate' && { food: ch }), ...(GROUP[ch] !== undefined && { group: GROUP[ch] }), ...('S12'.includes(ch) && { pot: true }) })); });
  const m = { id, w, h, tiles };
  m.at = (c, r) => (c < 0 || r < 0 || c >= w || r >= h ? null : tiles[r * w + c]);
  m.over = (x, z) => m.at(Math.round(x + (w - 1) / 2), Math.round(z + (h - 1) / 2));
  m.of = (kind) => tiles.filter((t) => t.kind === kind);
  /** はじめに立つ所。i 番目の人。 */
  m.start = (i) => { const f = m.floors, k = id === 'p' ? [0.1, 0.2, 0.3, 0.42, 0.55, 0.7, 0.8, 0.9, 0.96][i % 9] : [0.3, 0.7, 0.45, 0.58, 0.2][i % 5]; return f[Math.floor(f.length * k)]; };
  m.floors = m.of('floor');
  return m;
}
/** 入れかわりの相(0 か 1)。0 のとき group 0 が開いている・熱い・かかっている。turn がなければ、いつも両方。 */
export const phase = (stage, t0, t) => (stage.turn ? Math.floor(Math.max(0, t - t0) / stage.turn) % 2 : -1);
/** その組が、今はたらいているか。 */
export const active = (stage, t0, t, group) => { if (group === undefined) return true; const p = phase(stage, t0, t); return p < 0 || p === group; };
/** from から to までに、その組がはたらいていた時間(ms)。 */
export function activeTime(stage, t0, from, to, group) {
  if (to <= from) return 0;
  if (group === undefined || !stage.turn) return to - from;
  const T = stage.turn, sum = (t) => { const q = Math.max(0, t - t0), n = Math.floor(q / T), full = Math.floor((n + (group === 0 ? 1 : 0)) / 2) * T; return full + (n % 2 === group ? q - n * T : 0); };
  return sum(to) - sum(from);
}
/** 次に入れかわるまで(ms)。 */
export const untilTurn = (stage, t0, t) => (stage.turn ? stage.turn - (Math.max(0, t - t0) % stage.turn) : Infinity);
/** 今、歩ける所か。 */
export const walkable = (tile, stage, t0, t) => !!tile && (tile.kind === 'floor' || ((tile.kind === 'bridge' || tile.kind === 'door') && active(stage, t0, t, tile.group)));
