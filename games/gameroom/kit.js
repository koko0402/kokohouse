// ゲーム部屋の共通の骨組み。盤やカードのゲームを少ない行数で作るための部品。
//
//   Kit.start({
//     id, title, min, max,           // 人数のはば
//     names: n => [...],             // 席の呼び名（なければ「1番」「2番」…）
//     hidden: true,                  // 手札など、ほかの人に見せないものがあるゲーム（1台のときは番ごとに画面をかくす）
//     setup: n => state,             // 新しいゲームの状態
//     actor: S => 席 | [席...] | null, // いま操作できる人
//     viewer: S => 席 | null,        // 1台のときに画面を見ていい人（なければ actor の最初）
//     move: (S, p, a) => {},         // p 番の人の操作 a = {t, v, w} で S を書きかえる
//     view: (S, me) => html,         // me = この画面の人（1台で hidden でないときは null）
//     status: S => html,             // 上の1行
//     rules: [...],                  // ルールの箇条書き
//   });
//
// 画面の中の data-a="t:v:w" の付いたものを押すと move が呼ばれる（v, w は数字なら数字になる）。
// オンラインのときは、入った人は操作だけを送り、部屋を作った人が動かして盤面を配る。
const Kit = (() => {
  const K = {};
  let G, S = null, viewSeat = null, peekOk = null, box, turnEl, countEl;
  const sp = new URLSearchParams(location.search);

  K.esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  K.rnd = n => Math.floor(Math.random() * n);
  K.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = K.rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  K.range = n => Array.from({ length: n }, (_, i) => i);
  K.COLORS = ['#e4572e', '#2f6fde', '#2e9e6a', '#e0a800', '#8e5bd6', '#e05fa0', '#16a3b5', '#8a6a4a', '#5f6b7a', '#c2410c'];
  K.col = p => (G && G.colors ? G.colors[p] : K.COLORS[p % K.COLORS.length]);
  K.log = (S, t) => { (S.log = S.log || []).push(t); if (S.log.length > 8) S.log.shift(); };

  K.online = () => Online.active && !Online.watching();
  K.host = () => !Online.active || Online.me === 0;
  K.me = () => (Online.active ? Online.me : G.hidden ? viewSeat : null);
  // この画面で p 番の人の操作をしていいか
  K.mine = p => (Online.active ? Online.me === p : !G.hidden || viewSeat === null || viewSeat === p);

  const defNames = n => (G.names ? G.names(n) : K.range(n).map(i => `${i + 1}番`));
  K.name = p => {
    const x = Online.active && Online.people[p];
    return x && x.name ? x.name : (S && S._names ? S._names[p] : defNames(10)[p]) || `${p + 1}番`;
  };
  K.face = (p, size = 26) => {
    const x = Online.active && Online.people[p];
    return x && x.icon
      ? `<img class="kface" src="${K.esc(x.icon)}" alt="" style="width:${size}px;height:${size}px;border-color:${K.col(p)}">`
      : `<span class="kface none" style="width:${size}px;height:${size}px;border-color:${K.col(p)};background:${K.col(p)}"></span>`;
  };
  K.who = p => `<span class="kwho">${Online.active || G.faces ? K.face(p, 22) : ''}<b>${K.esc(K.name(p))}</b></span>`;

  // トランプ。0〜51 が ♠♥♦♣ の A〜K、52・53 がジョーカー
  K.SUITS = ['♠', '♥', '♦', '♣'];
  K.suit = c => (c >= 52 ? 4 : Math.floor(c / 13));
  K.rank = c => (c >= 52 ? 0 : (c % 13) + 1);
  K.RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  K.deck = (jokers = 0) => K.range(52 + jokers);
  K.card = (c, o = {}) => {
    const tag = o.a ? 'button' : 'div';
    const cls = ['pc', o.small && 'sm', o.on && 'on', o.dim && 'dim', o.cls].filter(Boolean).join(' ');
    const attr = (o.a ? ` data-a="${o.a}"` : '') + (o.dis ? ' disabled' : '');
    if (o.back || c === null || c === undefined) return `<${tag} class="${cls} back"${attr}></${tag}>`;
    if (c >= 52) return `<${tag} class="${cls} jk"${attr}><b>JOKER</b><i>★</i></${tag}>`;
    const s = K.suit(c), red = s === 1 || s === 2;
    return `<${tag} class="${cls}${red ? ' red' : ''}"${attr}><b>${K.RANKS[K.rank(c)]}</b><i>${K.SUITS[s]}</i></${tag}>`;
  };
  K.cardName = c => (c >= 52 ? 'ジョーカー' : K.SUITS[K.suit(c)] + K.RANKS[K.rank(c)]);

  function actors() {
    if (!S || !G.actor) return null;
    const a = G.actor(S);
    return a === null || a === undefined ? null : [].concat(a);
  }
  function viewerOf() {
    if (G.viewer) return G.viewer(S);
    const a = actors();
    return a ? a[0] : null;
  }

  function apply(a, p) {
    if (!S || !a || typeof a.t !== 'string') return;
    if (a.t === '__new') { if (p === 0 || !Online.active) newGame(headcount()); return; }
    const ac = actors();
    if (!G.free && ac && !ac.includes(p)) return;
    try { G.move(S, p, a); } catch (e) { console.warn(e); }
    S._m = (S._m || 0) + 1;
    render();
  }
  K.act = a => {
    if (Online.watching()) return;
    if (!Online.active) {
      const p = a.p !== undefined ? a.p : G.hidden && viewSeat !== null ? viewSeat : (actors() || [0])[0];
      return apply(a, p);
    }
    if (Online.me === 0) return apply(a, 0);
    Online.act(a);
  };
  // タイマーなどで部屋を作った人の画面から動かすとき
  K.tick = fn => { if (!K.host() || !S) return; fn(S); S._m = (S._m || 0) + 1; render(); };

  // 新しく始めるときの人数。オンラインなら、ぬけた人の席をつめてから数える
  function headcount() {
    if (!Online.active || Online.me !== 0) return S.n;
    if (Online.compact) Online.compact();
    return Online.count();
  }
  function newGame(n) {
    n = Math.max(G.min, Math.min(G.max, n || G.min));
    S = G.setup(n);
    S.n = n; S._m = 0; S._names = defNames(n);
    viewSeat = null; peekOk = null;
    render();
  }
  K.newGame = n => newGame(n);
  K.state = () => S;
  K.render = () => render();

  function render() {
    if (!S) return;
    // 1台で手札をかくすゲーム：見る人が変わったら幕をおろす
    const v = !Online.active && G.hidden ? viewerOf() : null;
    if (!Online.active && G.hidden && v !== null && v !== undefined && v !== peekOk) {
      viewSeat = null;
      curtain(v);
    } else {
      if (!Online.active && G.hidden) viewSeat = v ?? null;
      hideCurtain();
    }
    box.innerHTML = G.view(S, K.me());
    turnEl.innerHTML = G.status ? G.status(S) : '';
    paintCount();
    if (K.host() && Online.active) Online.sync();
    if (G.after) G.after(S);
  }

  let cur;
  function curtain(p) {
    cur.hidden = false;
    cur.innerHTML = `<div>${K.face(p, 56)}</div><b>${K.esc(K.name(p))}の番</b><p>ほかの人に画面が見えないようにしてね</p><button class="btn" data-peek="${p}">見る</button>`;
  }
  function hideCurtain() { if (cur) cur.hidden = true; }

  function paintCount() {
    if (!countEl) return;
    if (G.min === G.max || Online.active) { countEl.innerHTML = ''; return; }
    countEl.innerHTML = K.range(G.max - G.min + 1).map(i => G.min + i)
      .map(n => `<button class="btn${n === S.n ? ' on' : ''}" data-n="${n}">${n}人</button>`).join('');
  }

  K.start = g => {
    G = g;
    document.title = g.title;
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.innerHTML = `<div class="top"><a href="../../index.html" target="_top">← kokohouse</a><h1>${K.esc(g.title)}</h1></div>
      <p class="turn" id="turn"></p>
      <div id="game"></div>
      <div class="bar"><button class="btn" id="reset">最初から</button><span class="kcount" id="kcount"></span></div>
      <details class="rules"${g.rulesOpen ? ' open' : ''}><summary>ルール</summary><ul>${(g.rules || []).map(r => `<li>${r}</li>`).join('')}</ul></details>`;
    document.body.prepend(wrap);
    cur = document.createElement('div');
    cur.className = 'kcurtain'; cur.hidden = true;
    document.body.append(cur);
    box = wrap.querySelector('#game'); turnEl = wrap.querySelector('#turn'); countEl = wrap.querySelector('#kcount');

    const read = el => {
      const [t, v, w] = el.dataset.a.split(':');
      const num = x => (x !== undefined && x !== '' && !isNaN(x) ? +x : x);
      const a = { t, v: num(v), w: num(w) };
      if (el.dataset.p !== undefined) a.p = +el.dataset.p;
      return a;
    };
    document.addEventListener('click', e => {
      const pk = e.target.closest('[data-peek]');
      if (pk) { peekOk = +pk.dataset.peek; render(); return; }
      const el = e.target.closest('[data-a]');
      if (!el || el.disabled || el.closest('.kcurtain')) return;
      K.act(read(el));
    });
    countEl.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) newGame(+b.dataset.n); });
    wrap.querySelector('#reset').onclick = () => {
      if (!K.host()) return;
      newGame(headcount());
    };

    Online.init({
      game: g.id, max: g.max, names: defNames(g.max),
      getState: () => S,
      setState: s => { S = s; render(); },
      turn: () => null,
      onAction: (a, p) => apply(a, p),
      onConnect: () => { if (Online.me === 0 && S && !S._m) newGame(headcount()); },
      onPeople: () => render(),
      onBlob: () => { clearTimeout(K._bt); K._bt = setTimeout(render, 60); },
    });
    const khN = +sp.get('khn');
    newGame(khN >= g.min && khN <= g.max ? khN : g.start || g.min);
  };
  return K;
})();
