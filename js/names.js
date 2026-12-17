// ゲームの名前・札の名前・絵文字は、サイトのいちばん上にある config.json に書いてある。
// ゲームのファイルの中には書かずに、ここから読む。
//
//   const N = Names.game('hoshinoko');
//   N.title          ゲームの名前
//   N.name(7)        札（やコマ）の名前。config.json になければ番号のまま
//   N.emoji(7)       札の絵文字。なければ空
//   N.image(7)       札の写真のURL（config.json の "image"。サイトのいちばん上からのパスか https://）。なければ空
//   N.icon(7, 'pic') 写真があれば <img>、なければ絵文字（どちらもエスケープずみのHTML）
//   N.term('reborn') ゲームで使うことば。なければキーのまま
//   N.fmt('…{9}…')   {9} を札の名前、{title} をゲームの名前、{reborn} などをことばにおきかえる
//
// config.json の中身はどんな文字でもいい（画面に出すときは各ゲームでエスケープする）。
window.Names = (() => {
  const here = document.currentScript && document.currentScript.src;
  const root = here ? new URL('../', here) : new URL('/', location.href);
  let all = {};
  try {
    const x = new XMLHttpRequest();
    x.open('GET', new URL('config.json', root).href + '?t=' + Date.now(), false);
    x.send();
    if (x.status === 200) all = JSON.parse(x.responseText);
    else console.warn('config.json が見つからない', x.status);
  } catch (e) { console.warn('config.json を読めなかった', e); }

  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const str = v => (v === null || v === undefined ? null : String(v));
  function game(id) {
    const g = (all && typeof all[id] === 'object' && all[id]) || {};
    const cards = (g.cards && typeof g.cards === 'object') ? g.cards : {};
    const terms = (g.terms && typeof g.terms === 'object') ? g.terms : {};
    const title = str(g.title) ?? id;
    const card = v => (cards[v] && typeof cards[v] === 'object' ? cards[v] : {});
    const name = v => str(card(v).name) ?? String(v);
    const emoji = v => str(card(v).emoji) ?? '';
    // 写真のパス。http(s) とサイト内のファイルだけ
    const image = v => {
      const u = str(card(v).image); if (!u) return '';
      try { const x = new URL(u, root); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; }
    };
    const icon = (v, cls = 'pic', fallback = '') => {
      const u = image(v);
      if (u) return `<img class="${esc(cls)}" src="${esc(u)}" alt="${esc(name(v))}" draggable="false">`;
      return esc(emoji(v) || fallback);
    };
    const term = k => str(terms[k]) ?? k;
    const fmt = s => String(s).replace(/\{([\w-]+)\}/g, (m, k) =>
      k === 'title' ? title : k in cards ? name(k) : k in terms ? term(k) : m);
    return { id, title, name, emoji, image, icon, term, fmt, raw: g };
  }
  return { all, game };
})();
