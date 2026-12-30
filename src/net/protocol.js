/** 送り合う内容の作り方と読み方。届いたものはすべて疑って読む(部屋コードを知る人は誰でも書けるため)。ブラウザの機能は使わない。 */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 見まちがえやすい I O 0 1 は使わない
/** 料理人の候補。色と道具は一対一(色だけでも、形だけでも見分けられる)。 */
export const COLORS = [0xe2683c, 0x3d6fb8, 0x5b9a48, 0xd9688f, 0x8a62b4, 0xd9a640];
export const COLOR_NAMES = ['やかん', '土鍋', 'せいろ', 'とっくり', 'すり鉢', 'おひつ'];
/** 決まった言葉。番号だけを送るので、自由な文章は送れない(荒らし対策)。 */
export const PHRASES = ['投げて！', '切って！', '器おねがい！', '鍋あげて！', 'こげる！', 'まかせて！', 'ありがとう！', 'ナイス！'];

/** 6 文字の部屋コードを作る。islands のルールは 6 文字以上を求める。 @param {()=>number} rnd */
export const newCode = (rnd = Math.random) => Array.from({ length: 6 }, () => ALPHA[Math.floor(rnd() * ALPHA.length)]).join('');
/** 入力された部屋コードを整える。使えなければ ''。全角や小文字も受け取る。 */
export function readCode(s) {
  const c = String(s ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 6 && [...c].every((x) => ALPHA.includes(x)) ? c : '';
}
/** 名前。制御文字を除き、12 文字まで。 */
export function readName(s) {
  const n = [...String(typeof s === 'string' ? s : '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('');
  return n || '名なしさん';
}
/** 部屋でまだ誰も使っていない色。 @param {number[]} taken @param {number} mine */
export function freeColor(taken, mine) {
  if (!taken.includes(mine)) return mine;
  const i = COLORS.findIndex((_, k) => !taken.includes(k));
  return i < 0 ? mine : i;
}

/**
 * 体の状態を短い文字列にする決まり。ゲームに合わせて作りかえるのは、ここ(と Track の mix / ahead)だけでよい。
 * 例: 位置は cm、向きは 1/100 ラジアン、速さは 1/10 m/s の整数。1 回の送信を 100 バイトほどに保つ。
 */
export const bodyCodec = (reach) => ({
  pack(b) { const q = (v, k) => Math.round(v * k), a = Math.atan2(Math.sin(b.yaw), Math.cos(b.yaw)); return [q(b.x, 100), q(b.y ?? 0, 100), q(b.z, 100), q(a, 100), q(b.speed, 10)].join(','); },
  /** 範囲の外・形がおかしいものは null。 */
  unpack(s) {
    if (typeof s !== 'string' || s.length > 60 || !/^-?\d+(,-?\d+){4}$/.test(s)) return null;
    const v = s.split(',').map(Number), b = { x: v[0] / 100, y: v[1] / 100, z: v[2] / 100, yaw: v[3] / 100, speed: v[4] / 10 };
    return Math.abs(b.x) > reach || Math.abs(b.z) > reach || Math.abs(b.y) > 200 || Math.abs(b.yaw) > 3.2 || b.speed < 0 || b.speed > 30 ? null : b;
  },
  /** a と b の間。遠く離れていれば(ワープ・復帰)すべらせずに飛ばす。 */
  mix(a, b, k) {
    if (Math.hypot(b.x - a.x, b.z - a.z) > 12) return k < 0.5 ? a : b;
    const m = (u, v) => u + (v - u) * k, d = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), yaw: a.yaw + d * k, speed: m(a.speed, b.speed) };
  },
  /** 次の知らせが遅れたとき、t 秒だけ先へ進める。 */
  ahead(b, t) { return b.speed < 0.3 ? b : { ...b, x: b.x + Math.sin(b.yaw) * b.speed * t, z: b.z + Math.cos(b.yaw) * b.speed * t }; },
});

/** 1 人ぶんの記録を読む。使えなければ null。 @param {object} codec bodyCodec の戻り値 */
export function readPlayer(p, codec) {
  if (!p || typeof p !== 'object' || !Number.isFinite(p.t)) return null;
  const body = codec.unpack(p.s);
  if (!body) return null;
  const e = typeof p.e === 'string' && /^\d{1,2}:\d{1,14}$/.test(p.e) ? p.e.split(':').map(Number) : null;
  return {
    name: readName(p.n), color: Number.isInteger(p.c) && COLORS[p.c] !== undefined ? p.c : 0, t: p.t, body,
    say: e && PHRASES[e[0]] ? { i: e[0], n: e[1] } : null, hold: typeof p.h === 'string' && /^[a-z]\d{0,3}$/.test(p.h) ? p.h : '',
  };
}

/** 1 人の最近の位置。少し遅れて再生し、とびとびの知らせをなめらかな動きにする。 */
export class Track {
  /** @param {object} codec @param {number} delay 何 ms 遅れで見せるか @param {number} ahead 先読みの上限 ms */
  constructor(codec, delay = 280, ahead = 260) { this.codec = codec; this.delay = delay; this.ahead = ahead; this.list = []; }
  /** 時刻 t(ms、共通の時計)の位置を足す。古い知らせ・同じ知らせは捨てる。 */
  add(t, body) {
    const last = this.list.at(-1);
    if (last && t <= last.t) return;
    if (last && t - last.t > 450) this.list.push({ t: t - 130, body: last.body }); // 止まっていた間を、最初の一歩で引きのばさない
    this.list.push({ t, body });
    if (this.list.length > 40) this.list.splice(0, this.list.length - 40);
  }
  /** 時刻 now に見せる位置。まだ何も届いていなければ null。 */
  at(now) {
    const t = now - this.delay, l = this.list;
    if (!l.length) return null;
    let i = l.length - 1;
    while (i > 0 && l[i].t > t) i--;
    const a = l[i], b = l[i + 1];
    if (i > 1) l.splice(0, i - 1);
    if (t <= a.t) return a.body;
    return b ? this.codec.mix(a.body, b.body, Math.min(1, (t - a.t) / (b.t - a.t))) : this.codec.ahead(a.body, Math.min(this.ahead, t - a.t) / 1000);
  }
}
