/*
 * ゲームから kokohouse のデータを読むための小さな部品。
 * ゲームは kokohouse と同じ場所（同じドメイン）に置いてあるので、
 * kokohouse が保存した localStorage をそのまま読める。書きこみはしない。
 *
 *   KH.me()                 … { name, tag, icon } いまログインしている人（いなければ null）
 *   KH.odai(gameId)         … 案箱のお題（自分で足したぶん＋フレンドのぶん＋最初からあるぶん）
 *   KH.odaiMine(gameId)     … 案箱のお題のうち、自分で足したぶんだけ
 *   KH.odaiFriends(gameId)  … フレンドの案箱のお題（by に入れた人の名前）
 *   KH.illust()             … 案箱のイラスト（data URL の配列）
 *   KH.illustFriends()      … フレンドの案箱のイラスト
 *   KH.smallAvatar()        … アバターを小さくした PNG（Promise。ないときは null）
 *   KH.pick(gameId, names)  … お題を1つひく。〇〇 は names の誰かになる
 *   KH.smallIcon(size)      … アイコンを小さくした JPEG（Promise。ないときは null）
 *
 * kokohouse の外で開かれたとき（データがないとき）は、何も返さないだけでゲームは止めない。
 */
window.KH = (function () {
  'use strict';
  if (window.frameElement?.classList.contains('stage-frame')) document.documentElement.classList.add('kh-stage');
  const KEY = 'kokohouse:v1', CUR = 'kokohouse:current';

  const curId = () => sessionStorage.getItem(CUR) || localStorage.getItem(CUR);
  function account() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY)), id = curId();
      return (d && d.accounts && id && d.accounts[id]) || null;
    } catch (e) { return null; }
  }

  // フレンドの案箱の控え（js/store.js が置く）[{ name, odai, illust }]
  function friendBoxes() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY)), id = curId(), me = d.accounts[id];
      const f = JSON.parse(localStorage.getItem('kokohouse:friendbox'));
      if (!me || !f || f.me !== id) return [];
      return me.friends.filter((x) => f.b[x]).map((x) => ({
        name: ((d.people && d.people[x]) || d.accounts[x] || {}).name || '', odai: f.b[x].odai || {}, illust: f.b[x].illust || [],
      }));
    } catch (e) { return []; }
  }
  const odaiFriends = (gameId) => friendBoxes().flatMap((f) => (f.odai[gameId] || []).map((o) => Object.assign({}, o, { by: f.name })));
  const illustFriends = () => friendBoxes().flatMap((f) => f.illust).filter((x) => typeof x === 'string');

  function me() {
    const a = account();
    return a ? { name: a.name, tag: a.tag, icon: a.icon || null } : null;
  }

  function odaiMine(gameId) {
    const a = account();
    return ((a && a.odai && a.odai[gameId]) || []).slice();
  }

  // 案箱のイラスト（起承転結など）
  function illust() {
    const a = account();
    return ((a && a.illust) || []).map((x) => x.img).filter((x) => typeof x === 'string');
  }

  function odai(gameId) {
    const a = account();
    const mine = (a && a.odai && a.odai[gameId]) || [];
    const base = (window.ODAI && window.ODAI[gameId]) || [];
    return mine.concat(odaiFriends(gameId), base);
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

  // アバターは 3:4。オンラインで送るので小さくする
  function smallAvatar(w = 96) {
    const a = account();
    const src = a && a.avatar && a.avatar.image;
    if (!src) return Promise.resolve(null);
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const h = Math.round(w * 4 / 3), c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        ok(c.toDataURL('image/png'));
      };
      img.onerror = () => ok(null);
      img.src = src;
    });
  }

  return { me, odai, odaiMine, odaiFriends, illust, illustFriends, fill, pick, smallIcon, smallAvatar };
})();
