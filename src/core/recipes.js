/** 材料と料理。文字は 1 字の記号で持ち、鍋や器の中身は記号を並べた文字列(いつも並べかえてある)で表す。 */
export const FOODS = {
  k: { name: 'しいたけ', cut: true }, d: { name: 'だいこん', cut: true }, f: { name: 'さかな', cut: true }, r: { name: 'おこめ', cut: false },
};
/** pot: 鍋で煮るもの。top: 切って、そのまま器にのせるもの。pay: 点。 */
export const RECIPES = {
  kinoko: { name: 'しいたけ汁', pot: 'kk', top: '', pay: 24 },
  konsai: { name: 'だいこん汁', pot: 'dk', top: '', pay: 24 },
  sashimi: { name: 'お造り', pot: '', top: 'df', pay: 22 },
  takikomi: { name: 'きのこめし', pot: 'kr', top: '', pay: 24 },
  kaisen: { name: 'さかな丼', pot: 'r', top: 'f', pay: 26 },
  gozen: { name: '福めし', pot: 'kr', top: 'f', pay: 34 },
};
export const sorted = (s) => [...s].sort().join('');
/** a の中身がすべて b にあるか(数もくらべる)。 */
export function within(a, b) { let r = b; for (const c of a) { const i = r.indexOf(c); if (i < 0) return false; r = r.slice(0, i) + r.slice(i + 1); } return true; }
/** b から a を引いた残り。 */
export function minus(b, a) { for (const c of a) { const i = b.indexOf(c); if (i >= 0) b = b.slice(0, i) + b.slice(i + 1); } return b; }
/** 鍋に g を足せるか。その厨房のどれかの料理になるときだけ。 */
export const potTakes = (list, inside, g) => list.some((r) => within(sorted(inside + g), RECIPES[r].pot));
/** 鍋の中身が、このまま煮てよい組み合わせか。 */
export const potReady = (list, inside) => inside !== '' && list.some((r) => RECIPES[r].pot === inside);
/** 器に(煮物 pot と生もの top)を入れて、どれかの料理になる途中か。 */
export const plateFits = (list, pot, top) => list.some((r) => (pot === '' || RECIPES[r].pot === pot) && within(top, RECIPES[r].top));
/** ちょうど出来上がった料理。なければ undefined。 */
export const dishOf = (list, pot, top) => list.find((r) => RECIPES[r].pot === pot && RECIPES[r].top === top);
