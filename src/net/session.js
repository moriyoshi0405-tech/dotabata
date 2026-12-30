/**
 * みんなで入る部屋ひとつ。
 *   islands/<prefix>_<コード>/p/<uid>  その人の名前・色・位置・ひとこと・今していること。抜けると消える
 *   islands/<prefix>_<コード>/v/g      部屋で達成したこと。残るので、別の日に続きから遊べる。名前は入れない
 *   islands/<prefix>_<コード>/v/l/<回>  厨房の帳面(core/ledger.js)。次の回が始まったら消す
 */
import { bodyCodec, readPlayer, Track } from './protocol.js';

/** 手伝い役(コンピューター)の記録か。人数の上限には数えない。 */
export const isHelper = (id) => id.endsWith('~h');

export class Session {
  /** @param {object} cfg CONFIG.room @param {() => Promise<object>} open データベースを開く関数 @param {object} [codec] */
  constructor(cfg, open, codec = bodyCodec(60)) {
    this.cfg = cfg; this.open = open; this.codec = codec; this.db = null; this.code = ''; this.others = new Map(); this.stops = [];
    this.online = false; this.hold = ''; this.said = null; this.bubble = null; this.last = null; this.sent = ''; this.wait = 0;
    /** 人・色・通信の状態が変わったとき / 部屋の共有記録(v)が変わったとき */
    this.onChange = () => {}; this.onShared = () => {};
  }
  get root() { return `islands/${this.cfg.prefix}_${this.code}`; }
  get mine() { return `${this.root}/p/${this.db.uid}`; }

  /** 部屋に入る。だれもいなければ作る。読める言葉の Error を投げる。 @param {{name:string,color:number}} who @returns {Promise<number[]>} ほかの人の色 */
  async join(code, who) {
    if (this.code) await this.leave();
    const root = `islands/${this.cfg.prefix}_${code}`;
    let timer, taken = [];
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('つながりませんでした。通信の状態を確かめて、もう一度押してください。')), this.cfg.timeout); });
    try {
      await Promise.race([late, (async () => {
        this.db ??= await this.open();
        const all = (await this.db.get(`${root}/p`)) ?? {}, now = this.db.serverNow();
        const here = Object.entries(all).filter(([u, p]) => u !== this.db.uid && now - (p?.t ?? 0) < this.cfg.stale);
        if (here.filter(([u]) => !isHelper(u)).length >= this.cfg.players && !isHelper(this.db.uid)) throw new Error(`この部屋は満員です（${this.cfg.players}人まで）。`);
        taken = here.map(([, p]) => p.c);
        for (const [u, p] of Object.entries(all)) if (u !== this.db.uid && now - (p?.t ?? 0) > 60000) this.db.remove(`${root}/p/${u}`).catch(() => {}); // 落ちた端末の置き土産
      })()]);
    } finally { clearTimeout(timer); }
    this.code = code; this.who = who; this.sent = ''; this.wait = 0;
    this.stops = [
      this.db.onConnected((on) => { this.online = on; if (on && this.code) Promise.resolve(this.db.onDisconnectRemove(this.mine)).catch(() => {}); this.sent = ''; this.onChange(); }), // つなぎ直すたびに予約し直す
      this.db.onValue(`${this.root}/p`, (v) => this.read(v ?? {})),
      this.db.onValue(`${this.root}/v/g`, (v) => this.onShared(v)),
    ];
    this.beat = setInterval(() => { if (this.last) this.send(this.last); this.sweep(); }, this.cfg.keepAlive);
    this.onChange();
    return taken;
  }
  /** ほかの人の記録を取りこむ。 */
  read(all) {
    let changed = false;
    for (const [u, raw] of Object.entries(all).slice(0, 40)) {
      if (u === this.db.uid) continue;
      const p = readPlayer(raw, this.codec);
      if (!p || this.db.serverNow() - p.t > this.cfg.stale) continue;
      let o = this.others.get(u);
      if (!o) {
        if (!isHelper(u) && [...this.others.keys()].filter((k) => !isHelper(k)).length >= this.cfg.players - (isHelper(this.db.uid) ? 0 : 1)) continue;
        this.others.set(u, (o = { id: u, track: new Track(this.codec, this.cfg.delay, this.cfg.ahead), bubble: null, heard: 0 })); changed = true;
      }
      if (o.name !== p.name || o.color !== p.color) changed = true;
      Object.assign(o, { name: p.name, color: p.color, t: p.t, hold: p.hold, body: p.body });
      o.track.add(p.t, p.body);
      if (p.say && p.say.n !== o.heard) { o.heard = p.say.n; o.bubble = { i: p.say.i, until: p.say.n + this.cfg.bubble }; } // 時刻で決めるので、入る前の古いひとことは出ない
    }
    for (const u of [...this.others.keys()]) if (!all[u]) { this.others.delete(u); changed = true; }
    if (changed) this.onChange();
  }
  /** 便りのない人を外す。 */
  sweep() { let gone = false; for (const [u, o] of this.others) if (this.db.serverNow() - o.t > this.cfg.stale) { this.others.delete(u); gone = true; } if (gone) this.onChange(); }
  send(body) {
    const v = { n: this.who.name, c: this.who.color, t: this.db.serverNow(), s: (this.sent = this.codec.pack(body)) };
    if (this.hold) v.h = this.hold;
    if (this.said) v.e = `${this.said.i}:${this.said.n}`;
    return Promise.resolve(this.db.set(this.mine, v)).catch(() => {});
  }
  /** 毎フレーム呼ぶ。変わったときだけ、決まった回数で送る。 */
  update(dt, body) { if (!this.code) return; this.last = body; this.wait -= dt; if (this.wait <= 0 && this.codec.pack(body) !== this.sent) { this.wait = 1 / this.cfg.rate; this.send(body); } }
  /** 今していること(1 文字と番号)を、すぐ知らせる。 */
  doing(what) { if (what !== this.hold) { this.hold = what; this.sent = ''; this.wait = 0; } }
  /** 進み具合(v/g)を、今の値を見て書きかえる。fn が undefined を返したら書かない。 */
  async change(fn) { if (!this.code) return null; try { return await this.db.transaction(`${this.root}/v/g`, fn); } catch { return null; } }
  /** 決まった言葉をひとこと。 */
  say(i) { if (!this.code) return; const now = this.db.serverNow(); this.said = { i, n: Math.round(now) }; this.bubble = { i, until: now + this.cfg.bubble }; if (this.last) this.send(this.last); }
  /** 部屋を出て、自分の記録を消す。 */
  async leave() {
    if (!this.code) return;
    clearInterval(this.beat); for (const f of this.stops) f?.(); this.stops = [];
    const mine = this.mine;
    this.code = ''; this.others.clear(); this.last = this.said = this.bubble = null; this.hold = ''; this.onChange();
    // 消してから予約を取り消す。逆にすると、ページを閉じる途中で通信が切れたとき、抜けた人の記録が残ってしまう
    try { await this.db.remove(mine); await this.db.cancelOnDisconnect(mine); } catch { /* 切れていれば、予約のほうが消してくれる */ }
  }
}
