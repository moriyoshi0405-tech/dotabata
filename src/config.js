/** 調整できる値はすべてここに置く。長さはマス(1マス = 1)、時間は特に書かなければ ms。 */
export const CONFIG = {
  /**
   * prefix: Firebase の islands/<prefix>_<部屋コード> に使う。ほかのゲームと重ねない。players: 人の上限(手伝い役は数えない)。
   * rate: 動いている間の送信回数/秒。delay: ほかの人を何 ms 遅れで描くか。ahead: 知らせが遅れたとき先読みする上限。
   * stale: これだけ便りが無い人は、いないとみなす。keepAlive: 止まっていても送る間隔。
   */
  room: { prefix: 'dota', players: 4, rate: 8, delay: 200, ahead: 220, stale: 8000, keepAlive: 2500, bubble: 4000, timeout: 15000 },
  /** speed: マス/秒。dash: 速さの倍率。reach: 前の何マス先を手の届く所とするか。 */
  body: { speed: 4.2, radius: 0.31, dash: 2.3, dashFor: 0.2, dashWait: 0.7, reach: 0.72, grab: 0.95 },
  /** need: まな板で切る時間。wash: 皿1枚。boil: 煮える。burn: 煮えてからこげるまで。warn: こげる何 ms 前から知らせるか。 */
  work: { chop: 2200, wash: 2000, boil: 10000, burn: 13000, warn: 6000 },
  /** speed: マス/秒。far: 届く距離。aim: 人・台を狙いやすくする角度(ラジアン)。catch: 着く何 ms 前から受け取れるか。 */
  toss: { speed: 9.5, far: 6.6, near: 1.6, aim: 0.5, slot: 0.3, least: 320, catch: 260 },
  /** team: もう一人手をかけるごとの点。fast/ok: 早く出したときの上乗せ。miss: 注文を逃したとき。back: 食べ終わった皿が戻るまで。 */
  score: { team: 4, fast: 6, ok: 3, miss: 6, back: 6500 },
  /** 注文。max: 同時に出る数。first: 2つめが来るまで。empty: 1つも無いとき次が来るまで。 */
  order: { max: 5, first: 5000, empty: 1500 },
  /** 百福鍋。per: 具の数(人数ごと)。火: cool/秒で冷め、かわりばんこの一踏みで alt、同じ方なら same だけ上がる。zone 以上を hold だけ保つ。拍子: beat ごと、前後 win まで。 */
  final: { pieces: [12, 13, 19, 25], cool: 7, alt: 12, same: 3, zone: 55, top: 100, spill: 3000, hold: 36000, ask: 9000, askFor: 16000, gift: 3500, beat: 2600, win: 420, hits: 5, lead: 3200 },
  /** 抜けたとみなすまでの待ち。lag: 書く人の順番ごとの遅れ。 */
  gone: { wait: 1500, lag: 700 },
  /** はじめる を押してから動き出すまで。 */
  ready: 3600,
};
/**
 * 厨房ごとの決まり。goal/three: [1人+手伝い, 2人, 3人, 4人] の合格点と、ちょうちん3つの点。gap: 注文の間隔。life: 注文の待ち時間。
 * turn: 橋・湯気・ふすまが入れかわる間隔。数字の決め方は design/tuning.md。
 */
export const STAGES = {
  p: { name: '祭りの広場', tip: '', secs: 0, quiet: true, recipes: ['kinoko'], plates: 0, gap: [9e9, 9e9, 9e9, 9e9], life: 9e9, goal: [0, 0, 0, 0], three: [0, 0, 0, 0] },
  t: { name: 'けいこ場', tip: 'しいたけを切って、煮て、器に盛って、出してみよう', secs: 0, serve: 2, recipes: ['kinoko'], plates: 3, gap: [9e9, 9e9, 9e9, 9e9], life: 9e9, goal: [0, 0, 0, 0], three: [0, 0, 0, 0] },
  k1: { name: '湯の川の厨房', tip: '材料は川の向こう。投げて渡そう。橋は、ときどき流れて動く', gift: '福しいたけ', secs: 180, recipes: ['kinoko', 'sashimi', 'kinoko', 'konsai'], plates: 4, turn: 30000, gap: [17000, 15000, 11500, 9500], life: 75000, goal: [110, 110, 170, 220], three: [290, 300, 410, 440] },
  k2: { name: '湯けむり釜場', tip: '火の入るかまどが、向こうとこちらで入れかわる。冷めると、鍋は進まない', gift: '福米', secs: 180, recipes: ['kinoko', 'takikomi', 'kaisen'], plates: 5, turn: 22000, gap: [18000, 16000, 12000, 10000], life: 80000, goal: [140, 140, 220, 270], three: [330, 350, 430, 500] },
  k3: { name: 'ふすまの大座敷', tip: 'ふすまが閉まると、となりの部屋へ行けない。台ごしに渡そう', gift: '福の鯛', secs: 200, recipes: ['kinoko', 'kaisen', 'gozen'], plates: 5, turn: 20000, gap: [20000, 17000, 13000, 11000], life: 90000, goal: [110, 100, 180, 240], three: [230, 240, 385, 490] },
  f: { name: '百福鍋', tip: 'みんなで一つの大鍋を炊きあげる', secs: 300, recipes: [], plates: 0, gap: [9e9, 9e9, 9e9, 9e9], life: 9e9, goal: [0, 0, 0, 0], three: [0, 0, 0, 0] },
};
