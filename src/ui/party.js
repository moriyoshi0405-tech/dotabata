/** 「いっしょに遊ぶ」の画面: 名前・料理人・部屋コード・招待リンク・ひとこと。 */
import { COLOR_NAMES, COLORS, freeColor, newCode, PHRASES, readCode, readName } from '../net/protocol.js';

export const css = (c) => `#${c.toString(16).padStart(6, '0')}`;
/** 友だちを同じ部屋へ招くリンク。?room= は盤遊びのロビーからの引きつぎとも同じ名前。 */
export function inviteUrl(href, code, local) { const u = new URL(href); u.hash = ''; u.search = ''; u.searchParams.set('room', code); if (local) u.searchParams.set('db', 'local'); return u.toString(); }

/**
 * @param {object} app { game(), online(), join(code, who), leave(), dress(color) }
 * @param {{prefix:string, local:boolean, faces:string[]}} o
 */
export function party(app, o) {
  const $ = (s) => document.querySelector(s), box = $('#party'), note = $('#note');
  // 盤遊びに置くと、ほかのゲームと保存場所が共通になる。名前の前にゲームの印を付ける
  const keep = (k, v) => { try { localStorage.setItem(`${o.prefix}_${k}`, v); } catch { /* 保存できない設定 */ } }, kept = (k) => { try { return localStorage.getItem(`${o.prefix}_${k}`); } catch { return null; } };
  let color = Number(kept('color')) || 0, busy = false; if (!COLORS[color]) color = 0;
  $('#who').value = kept('name') ?? ''; $('#code').value = readCode(new URLSearchParams(location.search).get('room'));
  const show = (on) => { box.hidden = !on; if (on) draw(); }, button = (act, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.addEventListener('click', act); return b; };
  COLORS.forEach((c, i) => { const b = button(() => { color = i; keep('color', i); app.dress(i); draw(); }, ''), im = new Image(); im.src = o.faces[i]; im.alt = ''; b.append(im, COLOR_NAMES[i]); $('#colors').append(b); });
  PHRASES.forEach((p, i) => { const b = button(() => { app.game().net.say(i); $('#talk').classList.remove('on'); }, 'pill'); b.textContent = p; $('#say').append(b); });
  const draw = () => {
    const on = app.online(), net = app.game()?.net, others = on ? [...net.others.values()] : [], used = others.map((p) => p.color); // 同じ料理人が二人いたら、id の大きい方が、空いているものに変わる(入った時に相手が見えていないことがある)
    if (on && others.some((p) => p.color === net.who.color && p.id < net.db.uid)) { color = freeColor(used, net.who.color); app.dress(color); }
    [...$('#colors').children].forEach((b, i) => { b.disabled = used.includes(i) && i !== color; }); $('#before').hidden = $('#rooms').hidden = on; $('#after').hidden = $('#talk').hidden = !on; [...$('#colors').children].forEach((b, i) => b.setAttribute('aria-pressed', i === color)); $('#party-name').textContent = on ? '部屋' : 'いっしょに遊ぶ'; if (!on) return;
    $('#room').textContent = net.code; $('#members').replaceChildren(...[{ name: `${net.who.name}（自分）`, color: net.who.color }, ...net.others.values()].map((p) => { const e = document.createElement('li'), d = document.createElement('i'); d.style.background = css(COLORS[p.color]); e.append(d, p.name); return e; })); // 名前は必ず文字として入れる(innerHTML は使わない)
    if (!busy && !/コピー|http/.test(note.textContent)) note.textContent = net.online ? '' : '通信が切れています。つながり直すのを待っています。';
  };
  const go = async (code) => {
    if (busy) return; if (!code) { note.textContent = '部屋コードは6文字です。'; return; } busy = true; note.textContent = 'つないでいます…'; const name = readName($('#who').value); keep('name', name); $('#who').value = name;
    try { const taken = await app.join(code, { name, color }), free = freeColor(taken, color); if (free !== color) { color = free; app.dress(color); } note.textContent = ''; const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u); if (taken.length) show(false); }
    catch (e) { note.textContent = /[ぁ-ん]/.test(e.message) ? e.message : 'つながりませんでした。この場所からは通信できないか、通信が切れています。'; console.warn('room', e.message); } busy = false; draw();
  };
  $('#close').addEventListener('click', () => show(false)); $('#make').addEventListener('click', () => go(newCode())); $('#enter').addEventListener('submit', (e) => { e.preventDefault(); go(readCode($('#code').value)); });
  $('#leave').addEventListener('click', async () => { await app.leave(); const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); note.textContent = ''; draw(); });
  $('#copy').addEventListener('click', async () => { const url = inviteUrl(location.href, app.game().net.code, o.local), here = /^(localhost|127\.|\[::1\])/.test(location.hostname); try { await navigator.clipboard.writeText(url); note.textContent = here ? 'コピーしました。いまの場所はこのMacの中なので、このMacでだけ開けます。' : '招待リンクをコピーしました。'; } catch { note.textContent = url; } });
  $('#talk-open').addEventListener('click', () => $('#talk').classList.toggle('on')); draw();
  return { show, draw, who: () => ({ name: readName($('#who').value), color }), invited: () => !!$('#code').value };
}
