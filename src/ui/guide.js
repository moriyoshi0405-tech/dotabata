/** けいこ場の手引きと、できなかったときの一言。 */
import { potAt } from '../core/kitchen.js';

/** できなかった理由 → 伝える言葉。 */
export const WHY = { '!raw': '先に、まな板で切ろう', '!cook': 'まだ煮えていないよ', '!burnt': 'こげちゃった。ごみ箱で中身を捨てよう', '!mix': 'その組み合わせの料理はないよ', '!full': 'そこは、もういっぱい', '!order': 'その料理の注文は、いま出ていない', '!half': 'まだ途中。注文札と見くらべよう', '!plate': '料理は、器に盛って出そう', '!stove': 'かまどに置けるのは鍋だけ', '!board': 'まな板に置けるのは材料だけ', '!noplate': 'きれいな器がない。洗おう！', '!wash': '「洗う」を押そう', '!hands': '手がふさがっているよ', '!toboard': 'まな板に置いてから切ろう', '!toss': '投げられるのは材料だけ', '!enough': 'それはもう足りているよ', '!great': '大鍋に入れるのは具だけ', '!later': '大鍋は、祭りの夜のおたのしみ', '!beat': 'おしい！ 輪が重なったときに押そう' };

/** けいこ場で、次にすること。 { text, at:{x,z}|null } */
export function guide(K, s, id, now) {
  const m = K.map, h = s.hand[id], near = (kind, f = () => true) => m.of(kind).find(f), items = Object.entries(s.at), pots = items.filter(([, a]) => a.k === 'pot').map(([i, a]) => ({ t: m.tiles[i], a, look: potAt(K, s, i, now) })), ready = pots.find((p) => p.look === 'done' || p.look === 'warn'), open = pots.find((p) => p.a.in.length < 2 && p.look !== 'burnt'), cooking = pots.filter((p) => p.look === 'cook').length, spot = (t, text) => ({ text, at: t ? { x: t.x, z: t.z } : null }), P = '「取る」';
  if (h?.k === 'plate') { if (h.pot) return spot(near('serve'), '出し口へ運んで「出す」'); if (ready) return spot(ready.t, '鍋の前で「盛る」'); return spot(pots.find((p) => p.look === 'cook')?.t, '煮えるまで、もう少し'); }
  if (h?.k === 'ing') { if (!h.c) return spot(near('board', (t) => !s.at[t.i]) ?? near('counter'), 'まな板に「置く」'); return open ? spot(open.t, '鍋に「入れる」') : spot(near('counter', (t) => !s.at[t.i]), '台に置いておこう'); }
  if (h?.k === 'pot') return pots.some((p) => p.t.kind === 'stove') && h.in ? spot(near('trash'), 'こげたら、ごみ箱へ') : spot(near('stove', (t) => !s.at[t.i]), 'かまどに「置く」'); if (h?.k === 'dirty') return spot(near('sink'), '洗い場に「置く」');
  if (ready) return spot(near('plates'), `器を${P}`); const cut = items.find(([, a]) => a.k === 'ing' && a.c), raw = items.find(([i, a]) => a.k === 'ing' && !a.c && m.tiles[i].kind === 'board' && !s.work[i]);
  if (raw) return spot(m.tiles[raw[0]], '「切る」を押そう'); if (s.work && Object.values(s.work).some((w) => w.by.includes(id))) return { text: '切っている間、はなれないで', at: null }; if (cut && open) return spot(m.tiles[cut[0]], `切ったしいたけを${P}`); if (cooking && !open) return spot(near('plates'), `煮えるまでに、器を${P}`); if (cooking >= 1 && s.served + cooking >= K.stage.serve) return spot(near('plates'), `煮えるまでに、器を${P}`); return spot(near('crate'), `しいたけを${P}`);
}
