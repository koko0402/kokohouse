/* kokohouse の画面たち */
(function () {
  'use strict';

  const root = document.getElementById('app');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const GAMES = window.GAMES || [];
  const gameById = (id) => GAMES.find((g) => g.id === id) || null;
  const MODE = { near: '近く', online: 'オンライン' };
  const SPLASHES = [
    '友達とワイワイ！', '今日は何して遊ぶ？', '部屋を作ってみよう！', 'アイコンは手描きでも写真でも！', 'じこしょうかいを書こう！',
    '新しいゲーム募集中！', 'ルールは説明画面で！', 'フレンドを増やそう！', 'おためし版です！', '近くでもオンラインでも！',
  ];

  /* ---------- 小さな道具 ---------- */
  function toast(msg, kind = 'info') {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'show ' + kind;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { el.className = ''; }, 2400);
    if (kind === 'ng') Sound.play('ng');
    if (kind === 'ok') Sound.play('ok');
  }

  const modals = [];
  function modal(html, onClose) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal panel" role="dialog" aria-modal="true">${html}</div>`;
    document.body.append(wrap);
    const m = {
      el: wrap,
      close(v) { wrap.remove(); modals.splice(modals.indexOf(m), 1); onClose && onClose(v); },
    };
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) m.close(null); });
    modals.push(m);
    const f = $('input,textarea,[data-yes]', wrap);
    if (f) setTimeout(() => f.focus(), 30);
    return m;
  }
  function confirmBox(msg, { ok = 'OK', danger = false } = {}) {
    return new Promise((res) => {
      const m = modal(`<p class="modal-msg">${esc(msg)}</p>
        <div class="row"><button class="btn" data-no>キャンセル</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(ok)}</button></div>`,
      (v) => res(v === true));
      $('[data-yes]', m.el).onclick = () => m.close(true);
      $('[data-no]', m.el).onclick = () => m.close(false);
    });
  }
  function promptBox(msg, { placeholder = '', type = 'text' } = {}) {
    return new Promise((res) => {
      const m = modal(`<p class="modal-msg">${esc(msg)}</p>
        <input class="input" type="${type}" placeholder="${esc(placeholder)}" maxlength="20">
        <div class="row"><button class="btn" data-no>キャンセル</button><button class="btn primary" data-yes>OK</button></div>`,
      (v) => res(typeof v === 'string' ? v : null));
      const inp = $('input', m.el);
      $('[data-yes]', m.el).onclick = () => m.close(inp.value);
      $('[data-no]', m.el).onclick = () => m.close(null);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.close(inp.value); });
    });
  }

  const icon = (a, size = 40, cls = '') => a && a.icon
    ? `<img class="icon ${cls}" src="${esc(a.icon)}" width="${size}" height="${size}" alt="">`
    : `<span class="icon icon-empty ${cls}" style="width:${size}px;height:${size}px"></span>`;
  const who = (a) => a ? `${esc(a.name)}<span class="tag">#${esc(a.tag)}</span>` : '<span class="muted">（いなくなった人）</span>';
  const fmt = (ts) => {
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const head = (title, sub = '', backAttr = 'data-back') =>
    `<header class="screen-head">${backAttr ? `<button class="btn small back" ${backAttr} aria-label="もどる">←</button>` : ''}
     <div class="head-text"><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div></header>`;
  const gameMark = (g, size = '') => `<div class="game-mark ${size}" style="--c:${esc(g.color || '#777')}">${esc(g.mark || g.title[0])}</div>`;
  const statusBadge = (g) => g.status === 'open' ? '<span class="pill ok">遊べる</span>' : '<span class="pill">準備中</span>';
  const players = (g) => g.players[0] === g.players[1] ? `${g.players[0]}人` : `${g.players[0]}〜${g.players[1]}人`;
  const badge = (n) => (n > 0 ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : '');

  /* ---------- ノートの外側（ヘッダー・メニュー） ---------- */
  const NAV = [['title', 'ホーム'], ['games', 'ゲーム'], ['friends', 'フレンド'], ['settings', '設定']];
  const TAB_OF = {
    title: 'title', games: 'games', gameDetail: 'games', guideDetail: 'games', guide: 'games', roomMenu: 'games', roomCreate: 'games',
    roomFind: 'games', lobby: 'games', playMode: 'games', gameSelect: 'games', friends: 'friends', userProfile: 'friends', settings: 'settings',
  };
  function shell(name, inner) {
    const on = TAB_OF[name] || '';
    return `<div class="screen book">
      <div class="rings" aria-hidden="true"></div>
      <div class="page">
        <header class="topbar">
          <button class="brand" data-nav="title" aria-label="ホーム">${Art.house}<span>KOKOHOUSE</span></button>
          <div class="top-right">
            <button class="me-chip" data-go="profile" aria-label="プロフィール" data-me></button>
            <button class="gear" data-nav="settings" aria-label="設定">${Art.nav.settings}</button>
          </div>
        </header>
        <div class="page-body">
          <nav class="side" aria-label="メニュー">${NAV.map(([k, t]) => `<button class="side-item ${k === on ? 'on' : ''}" data-nav="${k}">${Art.nav[k]}<span>${t}</span><span class="side-badge" data-badge="${k}"></span></button>`).join('')}</nav>
          <main class="content screen-${name}"></main>
        </div>
      </div>
    </div>`;
  }
  function paintShell() {
    const me = Store.me();
    const chip = $('[data-me]', root);
    if (chip && me) chip.innerHTML = `${icon(me, 40)}<span class="me-name">${esc(me.name)}</span>`;
    const fb = $('[data-badge=friends]', root);
    if (fb) fb.innerHTML = badge(Store.unread().friend);
  }

  function tabs(items, cur) {
    return `<div class="tabs">${items.map(([k, t]) => `<button type="button" class="tab ${k === cur ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>`;
  }

  /* ---------- ページをめくるアニメーション ---------- */
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  // いまのページを写し取る（キャンバスの絵や入力中の文字もいっしょに）
  function snapshot(el) {
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const copy = el.cloneNode(true);
    const a = el.querySelectorAll('canvas'), b = copy.querySelectorAll('canvas');
    a.forEach((c, i) => { try { b[i].getContext('2d').drawImage(c, 0, 0); } catch (e) { /* 写せない絵は白のまま */ } });
    const ia = el.querySelectorAll('input, textarea, select'), ib = copy.querySelectorAll('input, textarea, select');
    ia.forEach((n, i) => { if (n.type !== 'file') ib[i].value = n.value; });
    copy.classList.add('no-anim');
    copy.removeAttribute('id');
    return { copy, rect };
  }
  let flipping = null;
  function flipPage(old, now, dir) {
    if (flipping) flipping();
    if (calm.matches) return;
    Sound.play('page');
    const layer = document.createElement('div');
    layer.className = 'flip-layer';
    const box = (r) => `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    const page = (copy, r, cls) => {
      const p = document.createElement('div');
      p.className = `flip-page ${cls}`;
      p.style.cssText = box(r);
      p.innerHTML = '<div class="flip-face front"></div><div class="flip-face back"></div>';
      p.firstChild.appendChild(copy);
      return p;
    };
    now.classList.add('no-anim');
    let turning;
    if (dir === 'rev') {
      // 前のページが左からもどってきて、上にかぶさる
      const under = document.createElement('div');
      under.className = 'flip-page';
      under.style.cssText = box(old.rect);
      under.innerHTML = '<div class="flip-face front"></div>';
      under.firstChild.appendChild(old.copy);
      const fresh = snapshot(now);
      turning = page(fresh.copy, fresh.rect, 'rev');
      layer.append(under, turning);
      now.style.visibility = 'hidden';
    } else {
      // いまのページが右から左へめくれて、下から次のページが出てくる
      turning = page(old.copy, old.rect, 'fwd');
      layer.append(turning);
      now.classList.add('under');
    }
    document.body.appendChild(layer);
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      layer.remove();
      now.style.visibility = '';
      now.classList.remove('under');
      flipping = null;
    };
    flipping = end;
    turning.addEventListener('animationend', (e) => { if (e.target === turning) end(); });
    setTimeout(end, 900);
  }

  /* ---------- 画面の切りかえ ---------- */
  const App = {
    stack: [],
    cur: null,
    go(name, params = {}) { this.stack.push({ name, params }); this.show('fwd'); },
    tab(name) { this.stack = name === 'title' ? [{ name, params: {} }] : [{ name: 'title', params: {} }, { name, params: {} }]; this.show('fwd'); },
    replace(name, params = {}) { this.stack[this.stack.length - 1] = { name, params }; this.show(); },
    reset(name, params = {}) { this.stack = [{ name, params }]; this.show('fwd'); },
    back() { if (this.stack.length > 1) { this.stack.pop(); this.show('rev'); } },
    show(dir) {
      if (this.cur && this.cur.unmount) this.cur.unmount();
      const old = this.cur && dir ? snapshot(root.firstElementChild) : null;
      let { name, params } = this.stack[this.stack.length - 1];
      if (!Store.me() && !['welcome', 'createAccount'].includes(name)) {
        this.stack = [{ name: 'welcome', params: {} }];
        name = 'welcome'; params = {};
      }
      const scr = Screens[name](params);
      if (scr.bare === 'stage') root.innerHTML = `<div class="screen stage-screen screen-${name}">${scr.html}</div>`;
      else if (scr.bare) {
        root.innerHTML = `<div class="screen book bare"><div class="rings" aria-hidden="true"></div><div class="page"><main class="content screen-${name}"></main></div></div>`;
      } else root.innerHTML = shell(name, '');
      const content = $('.content', root) || root.firstElementChild;
      if (scr.bare !== 'stage') content.innerHTML = scr.html;
      if (!scr.bare) paintShell();
      root.scrollTop = 0;
      this.cur = scr;
      this.content = content;
      if (scr.mount) scr.mount(content);
      if (old) flipPage(old, root.firstElementChild, dir);
    },
    refresh() { paintShell(); if (this.cur && this.cur.onData) this.cur.onData(this.content); },
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-back]');
    if (b) { App.back(); return; }
    const nv = e.target.closest('[data-nav]');
    if (nv) { App.tab(nv.dataset.nav); return; }
    const g = e.target.closest('[data-go]');
    if (g) App.go(g.dataset.go, g.dataset.params ? JSON.parse(g.dataset.params) : {});
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('.btn,.tab,.chip,.card,.sw,.list-item.clickable')) Sound.play('click');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (modals.length) { modals[modals.length - 1].close(null); return; }
    const leave = $('[data-leave]', root);
    if (leave) leave.click();
    else if ($('[data-back]', root)) App.back();
  });

  function applySettings() {
    const s = Store.settings();
    BG.set(s);
    Sound.vol = s.se;
  }

  async function tryJoin(roomId) {
    const r = Store.room(roomId);
    const me = Store.me();
    if (!r) { toast('部屋が見つからないよ', 'ng'); return false; }
    let pw = '';
    if (r.password && !r.members.some((m) => m.id === me.id)) {
      pw = await promptBox('あいことばを入れてね', { placeholder: 'あいことば' });
      if (pw === null) return false;
    }
    const res = Store.joinRoom(roomId, pw);
    const msg = {
      full: '満員だよ', playing: 'いまゲーム中なので入れないよ', password: 'あいことばがちがうよ',
      friendsOnly: 'フレンド限定の部屋だよ', notfound: '部屋が見つからないよ',
    }[res];
    if (res !== 'ok') { toast(msg, 'ng'); return false; }
    Sound.play('ok');
    App.go('lobby', { roomId });
    return true;
  }

  /* ========== 画面 ========== */
  const Screens = {};

  /* ---------- はじめて ---------- */
  Screens.welcome = () => {
    const accs = Store.accounts();
    return {
      bare: true,
      html: `
        <div class="welcome-logo">${Art.house}<h1>KOKOHOUSE</h1><p>友達とワイワイ遊ぶ、みんなのゲーム置き場</p></div>
        <section class="panel narrow">
          <p class="lead">ようこそ！ まずはアカウントを作ろう。</p>
          <button class="btn big google" data-google ${Auth.ready ? '' : 'disabled'}><span class="g-mark">G</span>Googleではじめる</button>
          ${Auth.ready ? '' : `<p class="hint">Googleログインは準備中：${esc(Auth.why())}</p>`}
          <button class="btn big primary" data-go="createAccount">Googleを使わずにはじめる</button>
          ${accs.length ? `<h3 class="section-title">この端末のアカウント</h3>
            <div class="list">${accs.map((a) => `<button class="list-item clickable" data-login="${esc(a.id)}">${icon(a, 40)}<span class="li-main">${who(a)}</span><span class="li-side">▶</span></button>`).join('')}</div>` : ''}
        </section>`,
      mount(el) {
        $('[data-google]', el).addEventListener('click', async () => {
          try { await Auth.signInGoogle(); } catch (err) { toast(err.message, 'ng'); }
        });
        $$('[data-login]', el).forEach((b) => b.addEventListener('click', () => {
          Store.login(b.dataset.login);
          applySettings();
          App.reset('title');
        }));
      },
    };
  };

  Screens.createAccount = ({ google = null } = {}) => {
    let editor = null;
    return {
      bare: true,
      html: `${head('アカウントを作る')}
        <section class="panel narrow">
          ${google ? `<p class="hint ok-line">Google（${esc(google.email)}）でログインしたよ。あとは名前を決めよう。</p>` : ''}
          <label class="field"><span>なまえ（12文字まで）</span><input class="input" maxlength="12" data-name placeholder="なまえ" autocomplete="nickname"></label>
          <h3 class="section-title">アイコン</h3>
          <p class="hint">自分で描くか、写真を入れてね。あとで描いてもOK（そのときは名前の一文字になるよ）。</p>
          <div data-editor></div>
          <button class="btn big primary" data-create>これではじめる</button>
        </section>`,
      mount(el) {
        editor = IconEditor.mount($('[data-editor]', el), { kind: 'icon', saveLabel: null });
        const name = $('[data-name]', el);
        if (google && google.name) name.value = google.name.slice(0, 12);
        name.focus();
        const create = () => {
          const v = name.value.trim();
          if (!v) { toast('なまえを入れてね', 'ng'); name.focus(); return; }
          if (google && Store.accountByGoogle(google.uid)) { toast('このGoogleアカウントはもう使われているよ', 'ng'); return; }
          const r = editor.result();
          const iconUrl = r.image || IconEditor.defaultIcon(v);
          try { Store.createAccount({ name: v, icon: iconUrl, iconType: r.image ? r.meta.type : 'default', google }); } catch (err) { toast(err.message, 'ng'); return; }
          applySettings();
          toast(`ようこそ、${v}さん！`, 'ok');
          App.reset('title');
        };
        $('[data-create]', el).onclick = create;
        name.addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
      },
    };
  };

  /* ---------- タイトル ---------- */
  Screens.title = () => {
    const me = Store.me();
    const open = GAMES.filter((g) => g.status === 'open');
    const news = (el) => {
      const read = Store.me().readNews;
      $('[data-news]', el).innerHTML = Store.news().slice(0, 3).map((n) => `
        <button class="list-item clickable" data-go="mailRead" data-params='${esc(JSON.stringify({ newsId: n.id }))}'>
          <span class="li-main"><b>${esc(n.title)}</b><span class="li-sub">${esc(n.date)}</span></span>
          ${read.includes(n.id) ? '' : '<span class="pill new">NEW</span>'}<span class="li-side">›</span></button>`).join('') || '<p class="empty">お知らせはないよ。</p>';
    };
    return {
      html: `
        <section class="hero">${Art.hero}
          <div class="hero-text"><p class="hero-big">みんなで遊ぼう！</p><p class="hero-small">KOKOHOUSE へようこそ、${esc(me.name)} さん</p></div>
        </section>
        <section class="home-sec">
          <div class="sec-head"><h3>${Art.nav.games}おすすめのゲーム</h3><button class="link" data-nav="games">すべて見る ›</button></div>
          <div class="shelf">${open.map((g) => gameTile(g)).join('') || '<p class="empty">まだゲームがないよ。</p>'}</div>
        </section>
        <section class="home-sec">
          <div class="sec-head"><h3>お知らせ</h3></div>
          <div class="list card-list" data-news></div>
        </section>`,
      mount: news,
      onData: news,
    };
  };

  /* ---------- ゲーム ---------- */
  const gameTile = (g, withSummary = false) => `
    <button class="game-tile" data-go="gameDetail" data-params='${esc(JSON.stringify({ gameId: g.id }))}'>
      ${Art.thumb(g)}
      <span class="gt-title">${esc(g.title)}</span>
      <span class="gt-sub">${players(g)} ・ ${g.modes.map((m) => MODE[m]).join(' / ')}${g.status === 'open' ? '' : ' ・ 準備中'}</span>
      ${withSummary ? `<span class="gt-sum">${esc(g.summary || '')}</span>` : ''}
    </button>`;

  Screens.games = ({ filter = 'all' } = {}) => {
    let cur = filter;
    const list = (el) => {
      $$('[data-filter]', el).forEach((b) => b.classList.toggle('on', b.dataset.filter === cur));
      const gs = GAMES.filter((g) => cur === 'all' || g.modes.includes(cur));
      $('[data-grid]', el).innerHTML = gs.map((g) => gameTile(g, true)).join('') || '<p class="empty">このなかにはまだないよ。</p>';
    };
    return {
      html: `${head('ゲーム', `${GAMES.length}こ のゲーム`, null)}
        <div class="chips" role="group" aria-label="しぼりこみ">
          <button class="chip" data-filter="all">すべて</button>
          <button class="chip" data-filter="near">近くで遊べる</button>
          <button class="chip" data-filter="online">オンラインで遊べる</button>
        </div>
        <div class="game-grid" data-grid></div>
        <section class="panel idea">
          <div><b>こんなゲームがほしい！</b><p class="hint">新しいゲームの案や、直してほしいところを送れるよ。</p></div>
          <button class="btn" data-go="guide">アイデアを送る</button>
        </section>`,
      mount(el) {
        list(el);
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-filter]');
          if (!b) return;
          cur = b.dataset.filter;
          App.stack[App.stack.length - 1].params.filter = cur;
          list(el);
        });
      },
    };
  };

  Screens.gameDetail = ({ gameId }) => {
    const g = gameById(gameId);
    if (!g) return { html: `${head('ゲーム')}<p class="empty panel">見つからないよ。</p>` };
    const vids = (g.videos || []).filter((v) => /^https?:\/\//.test(v.url));
    const playBtn = (m) => g.ownRoom && g.path
      ? `<button class="btn big primary" data-go="play" data-params='${esc(JSON.stringify({ gameId, mode: m }))}'>${MODE[m]}で遊ぶ</button>`
      : `<button class="btn big primary" data-go="roomMenu" data-params='${esc(JSON.stringify({ mode: m, gameId }))}'>${MODE[m]}で遊ぶ</button>`;
    const hint = g.ownRoom ? [
      g.modes.includes('near') ? (g.players[1] === 2 ? '近く：1台のスマホを2人の間に置いて、交代で遊べるよ。' : '近く：みんなスマホで開いて、同じ部屋IDで入ってね。') : '',
      g.modes.includes('online') ? 'オンライン：部屋はゲームの中で作るよ。部屋IDを友達に教えてね。' : '',
    ].filter(Boolean).map((t) => `<p class="hint">${t}</p>`).join('') : '';
    return {
      html: `${head(esc(g.title), `${players(g)} ・ ${g.modes.map((m) => MODE[m]).join(' / ')}`)}
        <section class="panel detail">
          ${Art.thumb(g, 'lg')}
          <div class="detail-main">
            <p class="lead">${esc(g.summary || '')}</p>
            ${g.status === 'open' ? `<div class="play-row">${g.modes.map(playBtn).join('')}</div>${hint}` : '<p class="hint">このゲームはまだ準備中だよ。</p>'}
          </div>
        </section>
        <section class="panel">
          <h3 class="section-title">ルール</h3>
          <ol class="rules">${(g.rules || []).map((r) => `<li>${esc(r)}</li>`).join('') || '<li>準備中</li>'}</ol>
          <dl class="facts"><dt>元ネタ</dt><dd>${esc(g.origin || '―')}</dd></dl>
          ${vids.length ? `<h3 class="section-title">参考動画</h3><div class="list">${vids.map((v) => `<a class="list-item clickable" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">▶ <span class="li-main">${esc(v.title || v.url)}</span><span class="li-side">ひらく</span></a>`).join('')}</div>` : ''}
        </section>
        <div class="row end"><button class="btn" data-go="guide" data-params='${esc(JSON.stringify({ gameId }))}'>このゲームの改善案を送る</button></div>`,
    };
  };
  Screens.guideDetail = Screens.gameDetail;

  /* ---------- プレイ ---------- */
  Screens.playMode = () => ({
    html: `${head('プレイ', 'どこにいる友達と遊ぶ？')}
      <div class="choice-grid">
        <button class="card choice" data-go="gameSelect" data-params='{"mode":"near"}'>
          <div class="choice-icon near"></div>
          <h3>近く</h3><p>同じ場所にいる友達と。<br>部屋コードでみんな集まる。</p>
        </button>
        <button class="card choice" data-go="gameSelect" data-params='{"mode":"online"}'>
          <div class="choice-icon online"></div>
          <h3>オンライン</h3><p>はなれた友達と。<br>部屋を探して参加する。</p>
        </button>
      </div>`,
  });

  Screens.gameSelect = ({ mode }) => {
    const list = GAMES.filter((g) => g.modes.includes(mode));
    return {
      html: `${head('ゲームをえらぶ', `${MODE[mode]}で遊べるゲーム`)}
        <div class="game-grid">
          ${list.map((g) => `
            <button class="card game-card" data-go="roomMenu" data-params='${esc(JSON.stringify({ mode, gameId: g.id }))}'>
              ${gameMark(g)}
              <div class="gc-text"><h3>${esc(g.title)}</h3><p>${esc(g.summary || '')}</p>
              <div class="pills"><span class="pill">${players(g)}</span>${statusBadge(g)}</div></div>
            </button>`).join('') || '<p class="empty panel">まだゲームがないよ。</p>'}
        </div>`,
    };
  };

  Screens.roomMenu = ({ mode, gameId }) => {
    const g = gameById(gameId);
    return {
      html: `${head(esc(g.title), `${MODE[mode]} ・ ${players(g)}`)}
        <section class="panel narrow">
          <div class="game-hero">${gameMark(g, 'lg')}<p>${esc(g.summary || '')}</p></div>
          ${g.ownRoom && g.path ? `
          <button class="btn big primary" data-go="play" data-params='${esc(JSON.stringify({ mode, gameId }))}'>あそぶ</button>
          <p class="hint">${mode === 'near' && g.players[1] === 2 ? '1台のスマホを2人の間に置いて、交代で遊べるよ。' : '部屋づくりはゲームの中でやるよ。部屋IDを友達に教えてね。'}</p>` : `
          <button class="btn big primary" data-go="roomCreate" data-params='${esc(JSON.stringify({ mode, gameId }))}'>部屋を作る</button>
          <button class="btn big" data-go="roomFind" data-params='${esc(JSON.stringify({ mode, gameId }))}'>部屋を探す</button>`}
          <button class="btn small ghost" data-go="guideDetail" data-params='${esc(JSON.stringify({ gameId }))}'>ルールを見る</button>
        </section>`,
    };
  };

  // 自分で部屋を持っているゲームを、そのまま大きく開く
  Screens.play = ({ gameId }) => {
    const g = gameById(gameId);
    return {
      bare: 'stage',
      html: `<div class="stage">
          <div class="stage-bar"><button class="btn small" data-back>← もどる</button><b>${esc(g.title)}</b>
            <button class="btn small" data-go="gameDetail" data-params='${esc(JSON.stringify({ gameId }))}'>ルール</button></div>
          <iframe class="stage-frame" src="${esc(g.path)}" title="${esc(g.title)}" allow="autoplay; fullscreen; clipboard-write"></iframe>
        </div>`,
    };
  };

  Screens.roomCreate = ({ mode, gameId }) => {
    const g = gameById(gameId), me = Store.me();
    const counts = [];
    for (let n = g.players[0]; n <= g.players[1]; n++) counts.push(n);
    return {
      html: `${head('部屋を作る', esc(g.title))}
        <section class="panel narrow">
          <label class="field"><span>部屋の名前</span><input class="input" data-f="name" maxlength="20" value="${esc(me.name)}の部屋"></label>
          <label class="field"><span>人数（さいだい）</span><select class="input" data-f="max">${counts.map((n) => `<option ${n === g.players[1] ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          ${mode === 'online' ? `
            <div class="field"><span>だれが入れる？</span><div class="chips" data-vis>
              <button type="button" class="chip on" data-v="public">だれでも</button>
              <button type="button" class="chip" data-v="friends">フレンドだけ</button></div></div>
            <label class="field"><span>あいことば（なくてもOK）</span><input class="input" data-f="password" maxlength="20" placeholder="なし"></label>`
          : '<p class="hint">作ると4けたの「部屋コード」が出るよ。近くの友達にコードを教えて入ってもらおう。</p>'}
          <button class="btn big primary" data-create>部屋を作る</button>
        </section>`,
      mount(el) {
        let vis = 'public';
        const visEl = $('[data-vis]', el);
        if (visEl) visEl.addEventListener('click', (e) => {
          const c = e.target.closest('[data-v]');
          if (!c) return;
          vis = c.dataset.v;
          $$('[data-v]', visEl).forEach((b) => b.classList.toggle('on', b === c));
        });
        $('[data-create]', el).onclick = () => {
          const f = (k) => { const i = $(`[data-f=${k}]`, el); return i ? i.value.trim() : ''; };
          const roomId = Store.createRoom({
            gameId, mode, name: f('name') || `${me.name}の部屋`, max: +f('max'), password: f('password'), visibility: vis,
          });
          Sound.play('ok');
          App.replace('lobby', { roomId });
        };
      },
    };
  };

  Screens.roomFind = ({ mode, gameId }) => {
    const g = gameById(gameId);
    let friendsOnly = false;
    const renderList = (el) => {
      const me = Store.me();
      let rooms = Store.rooms({ gameId, mode });
      if (friendsOnly) rooms = rooms.filter((r) => me.friends.includes(r.hostId));
      $('[data-list]', el).innerHTML = rooms.length ? rooms.map((r) => {
        const host = Store.account(r.hostId);
        const full = r.members.length >= r.max;
        return `<div class="list-item">
          ${icon(host, 40)}
          <div class="li-main"><b>${esc(r.name)}</b>
            <div class="li-sub">ホスト：${who(host)} ・ ${r.members.length}/${r.max}人
              ${r.password ? ' ・ <span class="pill">あいことば</span>' : ''}${r.visibility === 'friends' ? ' ・ <span class="pill">フレンド限定</span>' : ''}
              ${r.status === 'playing' ? ' ・ <span class="pill warn">ゲーム中</span>' : ''}</div></div>
          <button class="btn small primary" data-join="${esc(r.id)}" ${full || r.status === 'playing' ? 'disabled' : ''}>${full ? '満員' : '入る'}</button>
        </div>`;
      }).join('') : `<p class="empty">いま${mode === 'near' ? '近くの' : ''}部屋はないみたい。<br>自分で作ってみよう！</p>`;
    };
    return {
      html: `${head('部屋を探す', `${esc(g.title)} ・ ${MODE[mode]}`)}
        ${mode === 'near' ? `
          <section class="panel narrow">
            <label class="field"><span>部屋コード（4けた）</span>
              <input class="input code-input" data-code inputmode="numeric" maxlength="4" placeholder="0000" autocomplete="off"></label>
            <button class="btn big primary" data-code-join>コードで入る</button>
          </section>` : `
          <div class="toolbar"><label class="check"><input type="checkbox" data-friends> フレンドの部屋だけ</label>
          <button class="btn small" data-reload>更新</button></div>`}
        <section class="panel">
          <h3 class="section-title">${mode === 'near' ? '近くの部屋' : 'みんなの部屋'}</h3>
          <div class="list" data-list></div>
        </section>`,
      mount(el) {
        renderList(el);
        el.addEventListener('click', (e) => {
          const j = e.target.closest('[data-join]');
          if (j) tryJoin(j.dataset.join);
          if (e.target.closest('[data-reload]')) renderList(el);
        });
        const fr = $('[data-friends]', el);
        if (fr) fr.addEventListener('change', () => { friendsOnly = fr.checked; renderList(el); });
        const code = $('[data-code]', el);
        if (code) {
          code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, ''); });
          const go = () => {
            const r = Store.findRoomByCode(code.value);
            if (!r || r.gameId !== gameId) { toast('その部屋コードは見つからないよ', 'ng'); return; }
            tryJoin(r.id);
          };
          $('[data-code-join]', el).onclick = go;
          code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        }
      },
      onData: renderList,
    };
  };

  /* ---------- ロビー（部屋の中） ---------- */
  Screens.lobby = ({ roomId }) => {
    let timer = null, lastStatus = null, gone = false;
    const leave = () => { Store.leaveRoom(roomId); };
    const onHide = () => leave();

    function stage(el, r, g, isHost) {
      const s = $('[data-stage]', el);
      if (r.status !== 'playing') { s.innerHTML = ''; s.hidden = true; return; }
      s.hidden = false;
      const me = Store.me();
      const src = g.path ? `${g.path}?room=${encodeURIComponent(r.id)}&player=${encodeURIComponent(me.id)}` : '';
      s.innerHTML = `
        <div class="stage-bar"><b>${esc(g.title)}</b>
          ${isHost ? '<button class="btn small" data-lobby>ロビーにもどる</button>' : '<span class="muted">ホストがロビーにもどすまで遊べるよ</span>'}</div>
        ${src ? `<iframe class="stage-frame" src="${esc(src)}" allow="autoplay; fullscreen"></iframe>`
          : `<div class="stage-empty panel narrow"><div class="game-hero">${gameMark(g, 'lg')}</div>
              <p class="lead">ゲームスタート！</p>
              <p>…なんだけど、このゲームはまだ置かれていません（準備中）。<br>ゲームを置いたら、ここで遊べるようになるよ。</p></div>`}`;
    }

    function render(el) {
      if (gone) return;
      const r = Store.room(roomId), me = Store.me();
      if (!r || !r.members.some((m) => m.id === me.id)) {
        gone = true;
        toast('部屋から出ました');
        App.back();
        return;
      }
      const g = gameById(r.gameId) || { title: '？', players: [1, 99] };
      const isHost = r.hostId === me.id;
      const mine = r.members.find((m) => m.id === me.id);
      const others = r.members.filter((m) => m.id !== r.hostId);
      const short = g.players[0] - r.members.length;
      const canStart = isHost && short <= 0 && others.every((m) => m.ready);

      $('[data-code-box]', el).innerHTML = `<span class="muted">部屋コード</span><b class="room-code">${esc(r.code)}</b>
        <span class="muted">${MODE[r.mode]}${r.password ? ' ・ あいことばあり' : ''}${r.visibility === 'friends' ? ' ・ フレンド限定' : ''}</span>`;
      const slots = [];
      for (const m of r.members) {
        const a = Store.account(m.id);
        const st = m.id === r.hostId ? '<span class="pill host">ホスト</span>' : m.ready ? '<span class="pill ok">準備OK</span>' : '<span class="pill">まだ</span>';
        slots.push(`<div class="member ${m.id === me.id ? 'me' : ''}">${icon(a, 56)}<div class="m-name">${who(a)}</div>${st}</div>`);
      }
      for (let i = r.members.length; i < r.max; i++) slots.push('<div class="member empty-slot"><span class="icon icon-empty" style="width:56px;height:56px"></span><div class="m-name muted">あき</div></div>');
      $('[data-members]', el).innerHTML = slots.join('');
      $('[data-count]', el).textContent = `${r.members.length}/${r.max}人`;

      $('[data-controls]', el).innerHTML = isHost
        ? `<button class="btn big primary" data-start ${canStart ? '' : 'disabled'}>ゲームスタート</button>
           <p class="hint center">${short > 0 ? `あと${short}人そろうとスタートできるよ` : canStart ? 'みんなそろった！' : 'みんなの「準備OK」を待っています'}</p>`
        : `<button class="btn big ${mine.ready ? '' : 'primary'}" data-ready>${mine.ready ? '準備OKを取り消す' : '準備OK！'}</button>
           <p class="hint center">ホストがスタートするのを待っています</p>`;

      if (r.status !== lastStatus) {
        if (r.status === 'playing') Sound.play('ok');
        lastStatus = r.status;
        stage(el, r, g, isHost);
      }
    }

    return {
      html: `${head('ロビー', '', 'data-leave')}
        <section class="panel">
          <div class="code-box" data-code-box></div>
          <div class="row between"><h3 class="section-title">メンバー <span data-count></span></h3>
</div>
          <div class="members" data-members></div>
          <div data-controls class="controls"></div>
        </section>
        <div class="stage" data-stage hidden></div>`,
      mount(el) {
        const r = Store.room(roomId), me = Store.me();
        if (r && !r.members.some((m) => m.id === me.id)) Store.joinRoom(roomId);
        $('.screen-head h2', el).textContent = r ? r.name : 'ロビー';
        const g = r && gameById(r.gameId);
        if (g) $('.head-text', el).insertAdjacentHTML('beforeend', `<p class="sub">${esc(g.title)}</p>`);
        render(el);
        if (gone) return;
        timer = setInterval(() => Store.heartbeat(roomId), 5000);
        window.addEventListener('pagehide', onHide);
        el.addEventListener('click', async (e) => {
          if (e.target.closest('[data-leave]')) {
            if (await confirmBox('部屋から出る？', { ok: '出る' })) { gone = true; leave(); App.back(); }
            return;
          }
          if (e.target.closest('[data-ready]')) {
            const m = Store.room(roomId).members.find((x) => x.id === Store.currentId());
            Store.setReady(roomId, !m.ready);
          }
          if (e.target.closest('[data-start]')) Store.startRoom(roomId);
          if (e.target.closest('[data-lobby]')) Store.backToLobby(roomId);
          if (e.target.closest('[data-invite]')) invite();
        });
      },
      onData: render,
      unmount() {
        clearInterval(timer);
        window.removeEventListener('pagehide', onHide);
      },
    };

    function invite() {
      const me = Store.me(), r = Store.room(roomId), g = gameById(r.gameId);
      const friends = me.friends.map((id) => Store.account(id)).filter(Boolean);
      const m = modal(`<h3 class="section-title">フレンドを招待</h3>
        ${friends.length ? `<div class="list">${friends.map((a) => `<div class="list-item">${icon(a, 36)}<span class="li-main">${who(a)}</span>
          <button class="btn small primary" data-send="${esc(a.id)}">招待メール</button></div>`).join('')}</div>`
          : '<p class="empty">まだフレンドがいないよ。<br>近くの友達には部屋コードを教えてね。</p>'}
        <div class="row end"><button class="btn" data-no>とじる</button></div>`);
      $('[data-no]', m.el).onclick = () => m.close();
      $$('[data-send]', m.el).forEach((b) => b.addEventListener('click', () => {
        Store.sendMail(b.dataset.send, `【招待】${g ? g.title : 'ゲーム'}であそぼ！`,
          `${me.name}さんから「${r.name}」への招待です。\n\n部屋コード：${r.code}\n（このメールの「部屋に入る」ボタンからも入れるよ）`,
          { invite: { roomId: r.id, code: r.code } });
        b.disabled = true;
        b.textContent = '送ったよ';
        Sound.play('pop');
      }));
    }
  };

  /* ---------- ゲーム説明 ---------- */
  Screens.guide = ({ gameId = '' } = {}) => {
    const cur = 'feedback';
    const body = (el) => {
      $$('[data-tab]', el).forEach((b) => b.classList.toggle('on', b.dataset.tab === cur));
      const box = $('[data-body]', el);
      if (cur === 'games') {
        box.innerHTML = `<div class="game-grid">${GAMES.map((g) => `
          <button class="card game-card" data-go="guideDetail" data-params='${esc(JSON.stringify({ gameId: g.id }))}'>
            ${gameMark(g)}<div class="gc-text"><h3>${esc(g.title)}</h3><p>${esc(g.summary || '')}</p>
            <div class="pills"><span class="pill">${players(g)}</span>${g.modes.map((m) => `<span class="pill">${MODE[m]}</span>`).join('')}${statusBadge(g)}</div></div>
          </button>`).join('')}</div>`;
        return;
      }
      const fb = Store.feedback();
      const KIND = { idea: '新しいゲームの案', improve: '改善してほしいこと', other: 'その他' };
      box.innerHTML = `
        <section class="panel">
          <h3 class="section-title">フィードバックを送る</h3>
          <div class="field"><span>なにについて？</span><div class="chips" data-kind>
            ${Object.entries(KIND).map(([k, t], i) => `<button type="button" class="chip ${(gameId ? k === 'improve' : i === 0) ? 'on' : ''}" data-v="${k}">${t}</button>`).join('')}</div></div>
          <label class="field" data-game-field ${gameId ? '' : 'hidden'}><span>どのゲーム？</span>
            <select class="input" data-game>${GAMES.map((g) => `<option value="${esc(g.id)}" ${g.id === gameId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
          <label class="field"><span>タイトル</span><input class="input" data-title maxlength="40" placeholder="ひとことで"></label>
          <label class="field"><span>くわしく</span><textarea class="input" data-text rows="5" maxlength="1000" placeholder="元ネタのゲーム名、ルール、こうしたら楽しそう…など自由に"></textarea></label>
          <button class="btn primary" data-send>送る</button>
          <p class="hint">いまはこの端末に保存されます。オンライン対応したら作者（koko）に届くようになるよ。</p>
        </section>
        <section class="panel">
          <h3 class="section-title">みんなのフィードバック</h3>
          <div class="list">${fb.length ? fb.map((f) => {
            const a = Store.account(f.author), g = gameById(f.gameId);
            return `<div class="list-item top">${icon(a, 36)}<div class="li-main">
              <div><span class="pill">${KIND[f.kind] || 'その他'}</span>${g ? ` <span class="pill">${esc(g.title)}</span>` : ''} <b>${esc(f.title)}</b></div>
              <p class="pre">${esc(f.text)}</p><div class="li-sub">${who(a)} ・ ${fmt(f.at)}</div></div></div>`;
          }).join('') : '<p class="empty">まだないよ。最初の案を送ってみて！</p>'}</div>
        </section>`;
      let kind = gameId ? 'improve' : 'idea';
      const kindEl = $('[data-kind]', box);
      kindEl.addEventListener('click', (e) => {
        const c = e.target.closest('[data-v]');
        if (!c) return;
        kind = c.dataset.v;
        $$('[data-v]', kindEl).forEach((b) => b.classList.toggle('on', b === c));
        $('[data-game-field]', box).hidden = kind !== 'improve';
      });
      $('[data-send]', box).onclick = () => {
        const title = $('[data-title]', box).value.trim(), text = $('[data-text]', box).value.trim();
        if (!title || !text) { toast('タイトルとくわしい内容を入れてね', 'ng'); return; }
        Store.addFeedback({ kind, gameId: kind === 'improve' ? $('[data-game]', box).value : '', title, text });
        gameId = '';
        toast('送ったよ！ありがとう', 'ok');
      };
    };
    return {
      html: `${head('アイデア・改善案', '新しいゲームの案や、直してほしいところ')}<div data-body></div>`,
      mount: body,
      onData(el) { if (!$('[data-title]', el).value && !$('[data-text]', el).value) body(el); },
    };
  };

  /* ---------- プロフィール ---------- */
  Screens.profile = () => {
    const me = Store.me();
    return {
      html: `${head('プロフィール')}
        <section class="panel narrow">
          <div class="profile-top">
            <button class="icon-btn" data-go="iconEditor" aria-label="アイコンを変える">${icon(me, 128, 'profile-icon')}<span class="icon-edit">変える</span></button>
            <div><div class="profile-name">${who(me)}</div>
              <div class="li-sub">フレンド ${me.friends.length}人 ・ ${new Date(me.createdAt).toLocaleDateString('ja-JP')} から</div></div>
          </div>
          <label class="field"><span>なまえ</span><input class="input" data-f="name" maxlength="12" value="${esc(me.name)}"></label>
          <label class="field"><span>ひとこと</span><input class="input" data-f="comment" maxlength="40" value="${esc(me.comment)}" placeholder="よろしく！"></label>
          <label class="field"><span>お気に入りのゲーム</span><select class="input" data-f="favorite"><option value="">えらばない</option>
            ${GAMES.map((g) => `<option value="${esc(g.id)}" ${g.id === me.favorite ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
          <div class="row"><button class="btn" data-go="iconEditor">アイコンを描く</button><button class="btn primary" data-save>保存</button></div>
        </section>
        <section class="panel narrow">
          <h3 class="section-title">じこしょうかい</h3>
          ${me.card ? `<img class="card-img" src="${esc(me.card)}" alt="じこしょうかい">` : '<p class="empty">まだ書いてないよ。手書きか写真で、自由に書いてみよう！</p>'}
          <div class="row"><button class="btn" data-go="cardEditor">${me.card ? '書きなおす' : 'じこしょうかいを書く'}</button>
            ${me.card ? '<button class="btn" data-card-del>消す</button>' : ''}</div>
        </section>`,
      mount(el) {
        const del = $('[data-card-del]', el);
        if (del) del.onclick = async () => {
          if (await confirmBox('じこしょうかいを消す？', { ok: '消す', danger: true })) { Store.updateMe({ card: null, cardType: null }); App.replace('profile'); }
        };
        $('[data-save]', el).onclick = () => {
          const v = (k) => $(`[data-f=${k}]`, el).value.trim();
          if (!v('name')) { toast('なまえを入れてね', 'ng'); return; }
          Store.updateMe({ name: v('name'), comment: v('comment'), favorite: v('favorite') });
          toast('保存したよ', 'ok');
          App.back();
        };
      },
    };
  };

  Screens.iconEditor = () => ({
    html: `${head('アイコン', '自分で描くか、写真を入れるか')}<section class="panel wide" data-editor></section>`,
    mount(el) {
      const me = Store.me();
      IconEditor.mount($('[data-editor]', el), {
        kind: 'icon',
        init: { image: me.icon, type: me.iconType },
        onError: (m) => toast(m, 'ng'),
        onSave(url, meta) {
          try { Store.updateMe({ icon: url, iconType: meta.type }); } catch (e) { toast(e.message, 'ng'); return; }
          toast('アイコンを変えたよ！', 'ok');
          App.back();
        },
      });
    },
  });

  Screens.cardEditor = () => ({
    html: `${head('じこしょうかい', '手書きでも写真でもOK')}<section class="panel wide" data-editor></section>`,
    mount(el) {
      const me = Store.me();
      IconEditor.mount($('[data-editor]', el), {
        kind: 'card',
        init: me.card ? { image: me.card, type: me.cardType } : null,
        saveLabel: 'これにする',
        onError: (m) => toast(m, 'ng'),
        onSave(url, meta) {
          try { Store.updateMe({ card: url, cardType: meta.type }); } catch (e) { toast(e.message, 'ng'); return; }
          toast('じこしょうかいを保存したよ！', 'ok');
          App.back();
        },
      });
    },
  });

  /* ---------- ほかの人のプロフィール ---------- */
  Screens.userProfile = ({ id }) => {
    const a = Store.account(id);
    if (!a) return { html: `${head('プロフィール')}<section class="panel narrow"><p class="empty">見つからなかったよ。</p></section>` };
    const fav = GAMES.find((g) => g.id === a.favorite);
    return {
      html: `${head('プロフィール')}
        <section class="panel narrow">
          <div class="profile-top">${icon(a, 128, 'profile-icon')}
            <div><div class="profile-name">${who(a)}</div>
              ${a.comment ? `<div class="li-sub">「${esc(a.comment)}」</div>` : ''}
              ${fav ? `<div class="li-sub">お気に入り：${esc(fav.title)}</div>` : ''}</div>
          </div>
          ${a.card ? `<img class="card-img" src="${esc(a.card)}" alt="じこしょうかい">` : '<p class="empty">じこしょうかいはまだないみたい。</p>'}
        </section>`,
    };
  };

  /* ---------- メール ---------- */
  Screens.mail = ({ tab = 'news' } = {}) => {
    let cur = tab;
    const render = (el) => {
      const u = Store.unread();
      $('.tabs', el).outerHTML = tabs([['news', `お知らせ${badge(u.news)}`], ['inbox', `受信${badge(u.mail)}`], ['sent', '送信']], cur);
      const box = $('[data-list]', el);
      const me = Store.me();
      if (cur === 'news') {
        const ns = Store.news();
        box.innerHTML = ns.map((n) => `<button class="list-item clickable ${me.readNews.includes(n.id) ? '' : 'unread'}" data-news="${esc(n.id)}">
          <span class="mail-icon news">i</span><span class="li-main"><b>${esc(n.title)}</b><span class="li-sub">${esc(n.date)}</span></span><span class="li-side">▶</span></button>`).join('')
          || '<p class="empty">お知らせはないよ。</p>';
        return;
      }
      const list = cur === 'inbox' ? Store.inbox() : Store.sent();
      box.innerHTML = list.map((m) => {
        const a = Store.account(cur === 'inbox' ? m.from : m.to);
        return `<button class="list-item clickable ${cur === 'inbox' && !m.read ? 'unread' : ''}" data-mail="${esc(m.id)}">${icon(a, 36)}
          <span class="li-main"><b>${esc(m.subject || '（件名なし）')}</b><span class="li-sub">${cur === 'inbox' ? 'から' : 'へ'}：${who(a)} ・ ${fmt(m.at)}</span></span><span class="li-side">▶</span></button>`;
      }).join('') || `<p class="empty">${cur === 'inbox' ? '受信したメールはないよ。' : '送ったメールはないよ。'}</p>`;
    };
    return {
      html: `${head('メール')}<div class="row between"><div class="tabs"></div><button class="btn small primary" data-go="mailCompose">書く</button></div>
        <section class="panel"><div class="list" data-list></div></section>`,
      mount(el) {
        render(el);
        el.addEventListener('click', (e) => {
          const t = e.target.closest('[data-tab]');
          if (t) { cur = t.dataset.tab; App.stack[App.stack.length - 1].params.tab = cur; render(el); return; }
          const n = e.target.closest('[data-news]');
          if (n) App.go('mailRead', { newsId: n.dataset.news });
          const m = e.target.closest('[data-mail]');
          if (m) App.go('mailRead', { mailId: m.dataset.mail });
        });
      },
      onData: render,
    };
  };

  Screens.mailRead = ({ newsId, mailId }) => {
    if (newsId) {
      const n = Store.news().find((x) => x.id === newsId);
      if (!n) return { html: `${head('お知らせ')}<p class="empty panel">見つからないよ。</p>` };
      return {
        html: `${head('お知らせ')}<section class="panel"><h3 class="mail-subject">${esc(n.title)}</h3><div class="li-sub">${esc(n.date)} ・ kokohouse</div><p class="pre mail-body">${esc(n.body)}</p></section>`,
        mount() { Store.markNewsRead(newsId); },
      };
    }
    const m = Store.mail(mailId), me = Store.me();
    if (!m) return { html: `${head('メール')}<p class="empty panel">このメールは見つからないよ。</p>` };
    const incoming = m.to === me.id;
    const other = Store.account(incoming ? m.from : m.to);
    return {
      html: `${head('メール')}
        <section class="panel">
          <h3 class="mail-subject">${esc(m.subject || '（件名なし）')}</h3>
          <div class="mail-from">${icon(other, 36)}<span>${incoming ? 'から' : 'へ'}：${who(other)}</span><span class="li-sub">${fmt(m.at)}</span></div>
          <p class="pre mail-body">${esc(m.body)}</p>
          ${m.invite ? '<button class="btn primary" data-join>部屋に入る</button>' : ''}
        </section>
        <div class="row">
          ${incoming && other ? '<button class="btn primary" data-reply>返信</button>' : ''}
          <button class="btn danger" data-del>削除</button>
        </div>`,
      mount(el) {
        if (incoming && !m.read) Store.markRead(mailId);
        const j = $('[data-join]', el);
        if (j) j.onclick = () => tryJoin(m.invite.roomId);
        const r = $('[data-reply]', el);
        if (r) r.onclick = () => App.go('mailCompose', { to: m.from, subject: m.subject.startsWith('Re:') ? m.subject : `Re: ${m.subject}` });
        $('[data-del]', el).onclick = async () => {
          if (!(await confirmBox('このメールを削除する？', { ok: '削除', danger: true }))) return;
          Store.hideMail(mailId);
          toast('削除したよ');
          App.back();
        };
      },
    };
  };

  Screens.mailCompose = ({ to = '', subject = '' } = {}) => {
    const me = Store.me();
    const friends = me.friends.map((id) => Store.account(id)).filter(Boolean);
    if (!friends.length) {
      return {
        html: `${head('メールを書く')}<section class="panel narrow"><p class="empty">メールはフレンドに送れるよ。<br>まずはフレンドを追加しよう！</p>
          <button class="btn primary" data-go="friends" data-params='{"tab":"search"}'>フレンドを探す</button></section>`,
      };
    }
    return {
      html: `${head('メールを書く')}
        <section class="panel narrow">
          <label class="field"><span>あて先</span><select class="input" data-to>${friends.map((a) => `<option value="${esc(a.id)}" ${a.id === to ? 'selected' : ''}>${esc(a.name)} #${esc(a.tag)}</option>`).join('')}</select></label>
          <label class="field"><span>件名</span><input class="input" data-subject maxlength="40" value="${esc(subject)}"></label>
          <label class="field"><span>本文</span><textarea class="input" data-body rows="7" maxlength="1000"></textarea></label>
          <button class="btn big primary" data-send>送る</button>
        </section>`,
      mount(el) {
        $(subject ? '[data-body]' : '[data-subject]', el).focus();
        $('[data-send]', el).onclick = () => {
          const body = $('[data-body]', el).value.trim();
          if (!body) { toast('本文を書いてね', 'ng'); return; }
          Store.sendMail($('[data-to]', el).value, $('[data-subject]', el).value.trim(), body);
          toast('送ったよ！', 'ok');
          App.back();
        };
      },
    };
  };

  /* ---------- フレンド ---------- */
  Screens.friends = ({ tab = 'list' } = {}) => {
    let cur = tab, q = '';
    const row = (a, actions) => `<div class="list-item"><button class="icon-btn" data-profile="${esc(a.id)}" aria-label="${esc(a.name)}のプロフィール">${icon(a, 44)}</button><div class="li-main"><b>${who(a)}</b>${a.comment ? `<div class="li-sub">${esc(a.comment)}</div>` : ''}</div><div class="li-actions">${actions}</div></div>`;
    const results = (el) => {
      const box = $('[data-results]', el);
      if (!box) return;
      if (!q.trim()) { box.innerHTML = '<p class="hint">なまえ（または なまえ#1234）で探せるよ。</p>'; return; }
      const list = Store.searchAccounts(q);
      box.innerHTML = list.length ? list.map((a) => {
        const st = Store.friendState(a.id);
        const btn = {
          friend: '<span class="pill ok">フレンド</span>',
          sent: '<span class="pill">申請中</span>',
          received: `<button class="btn small primary" data-accept="${esc(a.id)}">承認する</button>`,
          none: `<button class="btn small primary" data-request="${esc(a.id)}">申請する</button>`,
        }[st];
        return row(a, btn);
      }).join('') : '<p class="empty">見つからなかったよ。</p>';
    };
    const render = (el) => {
      const me = Store.me(), u = Store.unread();
      $('.tabs', el).outerHTML = tabs([['list', `フレンド（${me.friends.length}）`], ['requests', `申請${badge(u.friend)}`], ['search', 'さがす']], cur);
      const box = $('[data-body]', el);
      if (cur === 'search') {
        if (!$('[data-q]', box)) {
          box.innerHTML = `<input class="input" data-q placeholder="なまえで探す" value="${esc(q)}" autocomplete="off"><div class="list" data-results></div>`;
          const inp = $('[data-q]', box);
          inp.addEventListener('input', () => { q = inp.value; results(el); });
          inp.focus();
        }
        results(el);
        return;
      }
      if (cur === 'requests') {
        const reqs = me.requests.map((id) => Store.account(id)).filter(Boolean);
        box.innerHTML = `<div class="list">${reqs.map((a) => row(a, `<button class="btn small primary" data-accept="${esc(a.id)}">承認</button><button class="btn small" data-decline="${esc(a.id)}">ことわる</button>`)).join('') || '<p class="empty">届いている申請はないよ。</p>'}</div>`;
        return;
      }
      const fr = me.friends.map((id) => Store.account(id)).filter(Boolean);
      box.innerHTML = `<div class="list">${fr.map((a) => row(a, `<button class="btn small" data-remove="${esc(a.id)}">はずす</button>`)).join('')
        || '<p class="empty">まだフレンドがいないよ。「さがす」から追加しよう！</p>'}</div>`;
    };
    return {
      html: `${head('フレンド', '', null)}
        <p class="my-id">あなたのID：<b>${who(Store.me())}</b>（これを友達に教えると見つけてもらいやすいよ）</p>
        <p class="hint">アイコンを押すと、その人のじこしょうかいが見られるよ。</p>
        <div class="tabs"></div><section class="panel" data-body></section>`,
      mount(el) {
        render(el);
        el.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-tab]');
          if (t) { cur = t.dataset.tab; App.stack[App.stack.length - 1].params.tab = cur; $('[data-body]', el).innerHTML = ''; render(el); return; }
          const b = e.target.closest('button');
          if (!b) return;
          if (b.dataset.profile) { App.go('userProfile', { id: b.dataset.profile }); return; }
          if (b.dataset.request) {
            const r = Store.sendRequest(b.dataset.request);
            toast(r === 'accepted' ? 'フレンドになったよ！' : '申請したよ', 'ok');
          } else if (b.dataset.accept) { Store.acceptRequest(b.dataset.accept); toast('フレンドになったよ！', 'ok'); }
          else if (b.dataset.decline) { Store.declineRequest(b.dataset.decline); }
          else if (b.dataset.mailto) App.go('mailCompose', { to: b.dataset.mailto });
          else if (b.dataset.remove) {
            const a = Store.account(b.dataset.remove);
            if (await confirmBox(`${a.name} さんをフレンドからはずす？`, { ok: 'はずす', danger: true })) Store.removeFriend(a.id);
          }
        });
      },
      onData: render,
    };
  };

  /* ---------- 設定 ---------- */
  Screens.settings = ({ tab = 'bg' } = {}) => {
    let cur = tab;
    const body = (el) => {
      $$('[data-tab]', el).forEach((b) => b.classList.toggle('on', b.dataset.tab === cur));
      const s = Store.settings(), me = Store.me(), box = $('[data-body]', el);
      if (cur === 'bg') {
        box.innerHTML = `
          <h3 class="section-title">背景</h3>
          <div class="theme-grid">${BG.themes.map(([k, t]) => {
            const img = k === 'custom' ? s.customBg : BG.preview(k);
            const on = s.bg === k || (k === 'oak' && !BG.themes.some(([x]) => x === s.bg));
            return `<button class="card theme ${on ? 'on' : ''}" data-theme="${k}"><span class="theme-sw t-${k}" ${img ? `style="background-image:url('${esc(img)}')"` : ''}></span>${t}</button>`;
          }).join('')}</div>
          <input type="file" accept="image/*" hidden data-bgfile>
          ${s.bg === 'custom' && s.customBg ? '<button class="btn small" data-bgchange>ほかの画像にする</button>' : ''}`;
        return;
      }
      if (cur === 'sound') {
        box.innerHTML = `
          <h3 class="section-title">音</h3>
          <label class="field"><span>効果音の大きさ</span><input type="range" class="range" min="0" max="1" step="0.05" value="${s.se}" data-se></label>
          <button class="btn small" data-test>鳴らしてみる</button>
          <p class="hint">BGMはあとで追加予定。</p>`;
        return;
      }
      if (cur === 'account') {
        box.innerHTML = `
          <h3 class="section-title">アカウント連携</h3>
          <p class="hint">つないでおくと、次から「Googleではじめる」でこのアカウントに入れるよ。</p>
          <div class="list">
            <div class="list-item"><span class="g-mark">G</span><span class="li-main">Google${me.google ? `<br><span class="muted small">${esc(me.google.email)}</span>` : ''}</span>
              ${me.google ? '<button class="btn small" data-gunlink>はずす</button>' : `<button class="btn small" data-glink ${Auth.ready ? '' : 'disabled'}>${Auth.ready ? 'つなぐ' : '準備中'}</button>`}</div>
            ${['Discord', 'LINE', 'Apple'].map((n) => `<div class="list-item"><span class="li-main">${n}</span><button class="btn small" disabled>準備中</button></div>`).join('')}
          </div>
          ${Auth.ready || me.google ? '' : `<p class="hint">Google：${esc(Auth.why())}</p>`}
          <h3 class="section-title">この端末のアカウント</h3>
          <button class="btn" data-switch>アカウントを切りかえる / 新しく作る</button>
          <button class="btn danger" data-delete>このアカウントを消す</button>`;
        return;
      }
      box.innerHTML = `
        <h3 class="section-title">データ</h3>
        <p class="hint">おためし版なので、データはこのブラウザの中にだけ保存されています。</p>
        <button class="btn" data-export>バックアップを保存</button>
        <label class="btn">バックアップから読みこむ<input type="file" accept="application/json,.json" hidden data-import></label>
        <button class="btn danger" data-reset>この端末の kokohouse データをぜんぶ消す</button>`;
    };
    return {
      html: `${head('設定', '', null)}${tabs([['bg', '背景'], ['sound', '音'], ['account', 'アカウント'], ['data', 'データ']], cur)}<section class="panel" data-body></section>`,
      mount(el) {
        body(el);
        el.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-tab]');
          if (t) { cur = t.dataset.tab; body(el); return; }
          const th = e.target.closest('[data-theme]');
          if (th) {
            if (th.dataset.theme === 'custom' && !Store.settings().customBg) { $('[data-bgfile]', el).click(); return; }
            Store.updateSettings({ bg: th.dataset.theme });
            applySettings(); body(el);
          }
          if (e.target.closest('[data-bgchange]')) $('[data-bgfile]', el).click();
          if (e.target.closest('[data-test]')) Sound.play('ok');
          if (e.target.closest('[data-glink]')) { try { await Auth.signInGoogle(Store.currentId()); } catch (err) { toast(err.message, 'ng'); } }
          if (e.target.closest('[data-gunlink]')) {
            if (await confirmBox('Googleとのつながりをはずす？ 次からはこの端末の一覧から入ることになるよ。', { ok: 'はずす' })) {
              Store.unlinkGoogle(Store.currentId()); await Auth.signOut(); body(el); toast('はずしたよ', 'ok');
            }
          }
          if (e.target.closest('[data-switch]')) { await Auth.signOut(); Store.logout(); App.reset('welcome'); }
          if (e.target.closest('[data-delete]')) {
            if (await confirmBox('このアカウントを消す？ フレンドやアイコンも消えて、元にもどせないよ。', { ok: '消す', danger: true })) {
              Store.deleteAccount(Store.currentId());
              await Auth.signOut();
              App.reset('welcome');
            }
          }
          if (e.target.closest('[data-export]')) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' }));
            a.download = `kokohouse-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }
          if (e.target.closest('[data-reset]')) {
            if (await confirmBox('この端末のアカウント・メール・部屋・フィードバックをぜんぶ消す？ 元にもどせないよ。', { ok: 'ぜんぶ消す', danger: true })) {
              Store.resetAll();
              applySettings();
              App.reset('welcome');
            }
          }
        });
        el.addEventListener('change', (e) => {
          if (e.target.matches('[data-se]')) { Store.updateSettings({ se: +e.target.value }); applySettings(); Sound.play('pop'); }
          if (e.target.matches('[data-bgfile]')) {
            const f = e.target.files[0];
            if (!f) return;
            const im = new Image();
            im.onload = () => {
              const k = Math.min(1, 1600 / Math.max(im.width, im.height));
              const c = document.createElement('canvas');
              c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
              c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
              try { Store.updateSettings({ bg: 'custom', customBg: c.toDataURL('image/jpeg', 0.8) }); } catch (err) { toast(err.message, 'ng'); return; }
              applySettings(); body(el); toast('背景を変えたよ', 'ok');
            };
            im.src = URL.createObjectURL(f);
          }
          if (e.target.matches('[data-import]')) {
            const f = e.target.files[0];
            if (!f) return;
            f.text().then(async (txt) => {
              if (!(await confirmBox('いまのデータをバックアップの内容で置きかえる？', { ok: '置きかえる', danger: true }))) return;
              try { Store.importJSON(txt); } catch (err) { toast(err.message, 'ng'); return; }
              toast('読みこんだよ', 'ok');
              applySettings();
              App.reset(Store.me() ? 'title' : 'welcome');
            });
          }
        });
      },
    };
  };

  /* ---------- はじまり ---------- */
  Store.onChange(() => { applySettings(); App.refresh(); });
  applySettings();
  App.reset(Store.me() ? 'title' : 'welcome');
  window.kokohouse = { App, Store };

  // Googleから戻ってきたときの処理
  Auth.start().then(async (r) => {
    if (r.kind === 'login') {
      if (Store.currentId() !== r.id) { Store.login(r.id); applySettings(); App.reset('title'); toast(`おかえり、${Store.me().name}さん！`, 'ok'); }
    } else if (r.kind === 'linked') {
      Store.login(r.id); applySettings();
      App.reset('title'); App.go('settings', { tab: 'account' });
      toast('Googleとつないだよ', 'ok');
    } else if (r.kind === 'new') {
      if (Store.me()) return; // 端末のアカウントで遊んでいるときはそのまま
      App.reset('welcome'); App.go('createAccount', { google: r.google });
    } else if (r.kind === 'taken') {
      await Auth.signOut();
      toast('そのGoogleアカウントは、もうほかのアカウントにつながっているよ', 'ng');
    } else if (r.kind === 'error') {
      toast(`ログインでエラー：${r.message}`, 'ng');
    }
  });
})();
