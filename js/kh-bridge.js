/*
 * ゲームから kokohouse のデータを読むための小さな部品。
 * ゲームは kokohouse と同じ場所（同じドメイン）に置いてあるので、
 * kokohouse が保存した localStorage をそのまま読める。書きこみはしない。
 *
 *   KH.me()                 … { name, tag, icon } いまログインしている人（いなければ null）
 *   KH.odai(gameId)         … お題箱のお題（自分で足したぶん＋最初からあるぶん）
 *   KH.pick(gameId, names)  … お題を1つひく。〇〇 は names の誰かになる
 *   KH.smallIcon(size)      … アイコンを小さくした JPEG（Promise。ないときは null）
 *
 * kokohouse の外で開かれたとき（データがないとき）は、何も返さないだけでゲームは止めない。
 */
window.KH = (function () {
  'use strict';
  const KEY = 'kokohouse:v1', CUR = 'kokohouse:current';

  function account() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      const id = sessionStorage.getItem(CUR) || localStorage.getItem(CUR);
      return (d && d.accounts && id && d.accounts[id]) || null;
    } catch (e) { return null; }
  }

  function me() {
    const a = account();
    return a ? { name: a.name, tag: a.tag, icon: a.icon || null } : null;
  }

  function odai(gameId) {
    const a = account();
    const mine = (a && a.odai && a.odai[gameId]) || [];
    const base = (window.ODAI && window.ODAI[gameId]) || [];
    return mine.concat(base);
  }

  const MARK = /〇〇|○○/g;
  function fill(text, names) {
    const list = (names || []).filter(Boolean);
    return String(text).replace(MARK, () => (list.length ? list[Math.floor(Math.random() * list.length)] : 'だれか'));
  }

  function pick(gameId, names, avoid) {
    let list = odai(gameId);
    if (!list.length) return null;
    if (avoid && list.length > 1) list = list.filter((t) => t.theme !== avoid);
    const t = list[Math.floor(Math.random() * list.length)];
    return { theme: fill(t.theme, names), low: t.low || '', high: t.high || '', raw: t.theme };
  }

  function smallIcon(size) {
    const a = account();
    if (!a || !a.icon) return Promise.resolve(null);
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, size, size);
        const s = Math.min(img.width, img.height);
        x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        ok(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => ok(null);
      img.src = a.icon;
    });
  }

  return { me, odai, fill, pick, smallIcon };
})();
