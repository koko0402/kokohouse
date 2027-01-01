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
    // 指をはなしたときに閉じる（押した瞬間に消すと、下のゲームまで押してしまう）
    let outside = false;
    wrap.addEventListener('pointerdown', (e) => { outside = e.target === wrap; });
    wrap.addEventListener('click', (e) => { if (outside && e.target === wrap) m.close(null); });
    modals.push(m);
    const f = $('input,textarea,[data-yes]', wrap);
    if (f) setTimeout(() => f.focus(), 30);
    return m;
  }
  function confirmBox(msg, { ok = 'OK', danger = false, img = '' } = {}) {
    return new Promise((res) => {
      const m = modal(`<p class="modal-msg">${esc(msg)}</p>${img ? `<img class="modal-img" src="${esc(img)}" alt="">` : ''}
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
    `<header class="screen-head"><button class="btn small back" ${backAttr}>← もどる</button>
     <div class="head-text"><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div></header>`;
  const gameMark = (g, size = '') => g.icon ? `<img class="game-mark ${size}" src="${esc(g.icon.sq)}" alt="" loading="lazy">` : `<div class="game-mark ${size}" style="--c:${esc(g.color || '#777')}">${esc(g.mark || g.title[0])}</div>`;
  // ランチャー（サイバー風）のときはゲームの絵、ノートのときは文字のマーク
  const gameFace = (g, size = '') => isLauncher() ? Art.thumb(g, `cy-thumb ${size}`) : gameMark(g, size);
  const statusBadge = (g) => g.status === 'open' ? '<span class="pill ok">遊べる</span>' : '<span class="pill">準備中</span>';
  const players = (g) => g.players[0] === g.players[1] ? `${g.players[0]}人` : `${g.players[0]}〜${g.players[1]}人`;
  const badge = (n) => (n > 0 ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : '');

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
    if (calm.matches || isLauncher()) return;
    Sound.play('page');
    const layer = document.createElement('div');
    layer.className = 'flip-layer';
    layer.inert = true;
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
  // 新しい版が公開されていたら読みこみ直す（ブラウザに前の版が残るため）。
  // 部屋・ゲーム・入力のじゃまをしないように、いちばん最初の画面にいるときだけ
  const Update = {
    now: +((document.querySelector('script[src*="app.js?v="]') || { src: '' }).src.split('v=')[1] || 0),
    next: 0, at: 0,
    async check() {
      if (!this.now || document.hidden || Date.now() - this.at < 60000) return;
      this.at = Date.now();
      try {
        const t = await (await fetch(location.pathname, { cache: 'reload' })).text();
        this.next = +((t.match(/app\.js\?v=(\d+)/) || [])[1] || 0);
      } catch (e) { return; } // つながらないときは今の版のまま
      if (App.stack.length === 1 && !modals.length) this.apply();
    },
    apply() {
      if (this.next <= this.now || Room.get().code || /[?&#](code|access_token|error)=/.test(location.href)) return false;
      try {
        if (+sessionStorage.getItem('kokohouse:update') === this.next) return false; // 1つの版につき1回だけ
        sessionStorage.setItem('kokohouse:update', this.next);
      } catch (e) { return false; }
      location.reload();
      return true;
    },
  };
  document.addEventListener('visibilitychange', () => Update.check());

  const App = {
    stack: [],
    cur: null,
    go(name, params = {}) {
      const t = this.stack[this.stack.length - 1];
      if (t) t.scroll = root.scrollTop; // もどったときに同じ位置から見られるように
      this.stack.push({ name, params });
      this.show('fwd');
    },
    replace(name, params = {}) { this.stack[this.stack.length - 1] = { name, params }; this.show(); },
    reset(name, params = {}) { this.stack = [{ name, params }]; this.show('fwd'); },
    back() { if (this.stack.length > 1) { this.stack.pop(); this.show('rev'); } },
    show(dir) {
      if (this.stack.length === 1 && Update.apply()) return;
      if (this.cur && this.cur.unmount) this.cur.unmount();
      const old = this.cur && dir ? snapshot(root.firstElementChild) : null;
      let { name, params } = this.stack[this.stack.length - 1];
      if (!Store.me() && !['welcome', 'createAccount'].includes(name)) {
        this.stack = [{ name: 'welcome', params: {} }];
        name = 'welcome'; params = {};
      }
      const scr = Screens[name](params);
      root.innerHTML = `<div class="screen screen-${name}">${scr.html}</div>`;
      root.scrollTop = 0;
      this.cur = scr;
      if (scr.mount) scr.mount(root.firstElementChild);
      if (dir === 'rev') root.scrollTop = this.stack[this.stack.length - 1].scroll || 0;
      if (old) flipPage(old, root.firstElementChild, dir);
    },
    refresh() { if (this.cur && this.cur.onData) this.cur.onData(root.firstElementChild); },
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-back]');
    if (b) { App.back(); return; }
    const g = e.target.closest('[data-go]');
    if (g) {
      if (g.closest('.menu')) g.classList.add('tab-selected');
      const name = g.dataset.go === 'room' && Room.get().code ? 'roomLobby' : g.dataset.go;
      App.go(name, g.dataset.params ? JSON.parse(g.dataset.params) : {});
    }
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

  const isLauncher = () => document.body.classList.contains('ui-launcher');
  function applySettings() {
    const s = Store.settings();
    document.body.classList.toggle('ui-launcher', s.ui === 'launcher');
    document.querySelector('meta[name="theme-color"]').setAttribute('content', s.ui === 'launcher' ? '#0a0718' : '#b8875a');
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
      html: `
        <div class="logo-wrap"><h1 class="logo"><span class="l1">KOKO</span><span class="l2">HOUSE</span></h1></div>
        <section class="panel narrow">
          <button class="btn big google" data-google ${Auth.ready ? '' : 'disabled'}><span class="g-mark">G</span>Googleではじめる</button>
          ${Auth.ready ? '' : `<p class="hint">Googleログインは準備中：${esc(Auth.why())}</p>`}
          <button class="btn big primary" data-go="createAccount">名前で始める</button>
          <button class="btn" data-code ${Auth.ready ? '' : 'disabled'}>引きつぎコードで入る</button>
          ${accs.length ? `<h3 class="section-title">この端末のアカウント</h3>
            <div class="list">${accs.map((a) => `<button class="list-item clickable" data-login="${esc(a.id)}">${icon(a, 40)}<span class="li-main">${who(a)}</span><span class="li-side">▶</span></button>`).join('')}</div>` : ''}
        </section>`,
      mount(el) {
        $('[data-google]', el).addEventListener('click', async () => {
          try { await Auth.signInGoogle(); } catch (err) { toast(err.message, 'ng'); }
        });
        $('[data-code]', el).addEventListener('click', async () => {
          const code = await promptBox('引きつぎコード', { placeholder: '' });
          if (!code) return;
          try { Store.login(await Cloud.useCode(code)); } catch (err) { toast(err.message, 'ng'); return; }
          applySettings(); App.reset('title'); toast(`おかえり、${Store.me().name}さん！`, 'ok');
          Cloud.soon(0);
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
      html: `${head('アカウントを作る')}
        <section class="panel narrow">
          ${google ? `<p class="hint ok-line">Google（${esc(google.email)}）でログインしたよ。あとは名前を決めよう。</p>` : ''}
          <label class="field"><span>なまえ（12文字まで）</span><input class="input" maxlength="12" data-name placeholder="なまえ" autocomplete="nickname"></label>
          <details class="optional-icon">
            <summary>アイコンを設定（任意）</summary>
            <p class="hint">未設定の場合は名前の頭文字を使います。</p>
            <div data-editor></div>
          </details>
          <button class="btn big primary" data-create>アカウントを作る</button>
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
  const playLabel = () => Room.get().code ? `部屋 ${esc(Room.get().code)} に戻る` : '遊ぶ';
  Screens.title = () => {
    if (isLauncher()) return Screens.launcher();
    const render = (el) => {
      const me = Store.me(), u = Store.unread();
      $('[data-play-label]', el).innerHTML = playLabel();
      $('.account-chip', el).innerHTML = `${icon(me, 32)}<span>${esc(me.name)}</span>`;
      $('[data-badge=mail]', el).innerHTML = badge(u.news);
      $('[data-badge=friend]', el).innerHTML = badge(u.friend);
    };
    return {
      html: `
        <button class="account-chip" data-go="profile" aria-label="プロフィール"></button>
        <h1 class="note-title"><img src="img/notebook.svg" alt="KOKO HOUSE"></h1>
        <nav class="menu">
          <button class="btn big note-play" data-go="room">${Art.nav.games}<span data-play-label></span></button>
          <button class="btn big" data-go="guide">${Art.nav.book}遊び方</button>
          <button class="btn big" data-go="odai">${Art.nav.idea}案箱</button>
          <div class="row note-tools">
            <button class="btn" data-go="friends">${Art.nav.friends}フレンド<span data-badge="friend"></span></button>
            <button class="btn" data-go="news">${Art.nav.bell}お知らせ<span data-badge="mail"></span></button>
            <button class="btn" data-go="settings">${Art.nav.settings}設定</button>
          </div>
        </nav>`,
      mount: render,
      onData: render,
    };
  };

  /* ---------- ゲームランチャー（サイバー風）のタイトル ---------- */
  // ノートと同じくプレイから部屋へ進む。
  const CY_RING = `<svg class="cy-ring" viewBox="0 0 200 200" aria-hidden="true">
    <defs>
      <linearGradient id="cyA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5ad9"/><stop offset="1" stop-color="#8a5cff"/></linearGradient>
      <linearGradient id="cyB" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#46dcff"/><stop offset="1" stop-color="#7b5cff"/></linearGradient>
      <radialGradient id="cyC"><stop offset="0" stop-color="#2a1a5e"/><stop offset="1" stop-color="#120b2c"/></radialGradient>
    </defs>
    <g class="cy-spin-slow"><circle cx="100" cy="100" r="95" fill="none" stroke="rgba(160,130,255,.4)" stroke-width="1" stroke-dasharray="1.5 4.5"/></g>
    <g class="cy-spin"><circle cx="100" cy="100" r="82" fill="none" stroke="url(#cyB)" stroke-width="6" stroke-dasharray="132 18 70 18 150 127"/></g>
    <circle cx="100" cy="100" r="71" fill="none" stroke="#8669fc" stroke-opacity=".6"/>
    <g class="cy-spin-light" fill="#fff">
      <circle cx="100" cy="100" r="71" fill="none" stroke="#88faff" stroke-width="2.5" stroke-dasharray="24 422" stroke-linecap="round"/>
      <circle cx="167" cy="124" r="3"/>
    </g>
    <g class="cy-spin-rev"><circle cx="100" cy="100" r="63" fill="none" stroke="url(#cyA)" stroke-width="5" stroke-dasharray="64 22 110 200"/></g>
    <circle class="core-light" cx="100" cy="100" r="47" fill="url(#cyC)" stroke="#f3eaff" stroke-width="3.5"/>
    <g transform="translate(76 75) scale(1)" fill="none" stroke="#f6ecff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 23 24 7l19 16"/><path d="M10 19v21h28V19"/><path d="M20 40V29h8v11"/><path d="M33 13V8h4v8.5"/>
    </g>
  </svg>`;
  Screens.launcher = () => {
    let ni = 0;
    const paint = (el) => {
      const me = Store.me(), u = Store.unread();
      $('[data-play-label]', el).innerHTML = playLabel();
      $('[data-me]', el).innerHTML = `${icon(me, 46)}<span class="cy-me-text"><b>${esc(me.name)}</b><span>#${esc(me.tag)}</span></span>`;
      $('[data-badge=friend]', el).innerHTML = badge(u.friend);
      $('[data-badge=news]', el).innerHTML = badge(u.news);
      const ns = Store.news();
      const box = $('[data-update]', el);
      if (!ns.length) { box.hidden = true; return; }
      ni = Math.min(ni, ns.length - 1);
      const n = ns[ni], read = me.readNews.includes(n.id);
      box.hidden = false;
      $('[data-update-body]', box).innerHTML = `${read ? '' : '<span class="cy-new">NEW</span>'}<b>${esc(n.title)}</b><span class="cy-date">${esc(n.date)}</span>`;
      $('[data-update-body]', box).dataset.params = JSON.stringify({ newsId: n.id });
      $('[data-update-next]', box).hidden = ns.length < 2;
    };
    return {
      html: `
        <header class="cy-top">
          <div class="cy-hud">
            <button class="cy-me" data-go="profile" data-me aria-label="プロフィール"></button>
            <button class="cy-ic" data-go="friends" aria-label="フレンド">${Art.nav.friends}フレンド<span data-badge="friend"></span></button>
            <button class="cy-ic" data-go="news" aria-label="お知らせ">${Art.nav.bell}お知らせ<span data-badge="news"></span></button>
          </div>
        </header>
        <div class="cy-stage">
          <div class="cy-traces" aria-hidden="true"></div>
          <h1 class="cy-logo">KOKO<span>HOUSE</span></h1>
          <div class="cy-core" aria-hidden="true">${CY_RING}</div>
          <nav class="cy-menu" aria-label="メニュー">
            <button class="btn cy-play" data-go="room">${Art.nav.games}<span data-play-label></span></button>
            <button class="btn" data-go="guide">${Art.nav.book}遊び方</button>
            <button class="btn" data-go="odai">${Art.nav.idea}案箱</button>
            <button class="btn" data-go="settings">${Art.nav.settings}設定</button>
          </nav>
          <section class="cy-update" data-update hidden>
            <button class="cy-update-body" data-go="mailRead" data-update-body></button>
            <div class="cy-update-foot"><button class="cy-update-next" data-update-next aria-label="次のお知らせ">›</button></div>
          </section>
        </div>`,
      mount(el) {
        paint(el);
        $('[data-update-next]', el).onclick = () => { ni = (ni + 1) % Store.news().length; Sound.play('pop'); paint(el); };
      },
      onData: paint,
    };
  };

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

  // ゲームを種類ごとに見出しをつけて並べる
  const CATS = [['party', 'みんなでしゃべる'], ['board', '盤のゲーム'], ['card', 'カード'], ['dice', 'サイコロ']];
  const byCat = (list, card) => CATS.map(([c, name]) => {
    const xs = list.filter((g) => (g.cat || 'board') === c);
    return xs.length ? `<h3 class="cat-head">${name}<span class="muted small">${xs.length}</span></h3><div class="game-grid">${xs.map(card).join('')}</div>` : '';
  }).join('');

  // 「昔遊び」のフォルダ。外の一覧にはフォルダを1つ出し、中に入ると old のゲームだけが並ぶ
  const OLD = '昔遊び';
  const oldFolder = (list, attr, on = false) => {
    const xs = list.filter((g) => g.old);
    return xs.length ? `<button class="card folder-card${on ? ' on' : ''}" ${attr}>
        <svg class="folder-mark" viewBox="0 0 64 52" aria-hidden="true"><path d="M4 10a5 5 0 0 1 5-5h14l6 7h26a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path class="front" d="M4 21h56v22a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/></svg>
        <span class="folder-name">${OLD}</span><span class="pill">${xs.length}こ</span></button>` : '';
  };
  const gameList = (list, card, { old = false, attr = '', on = false } = {}) =>
    (old ? '' : oldFolder(list, attr, on)) + byCat(list.filter((g) => !!g.old === old), card);
  const goAttr = (name, params) => `data-go="${name}" data-params='${esc(JSON.stringify(params))}'`;

  Screens.gameSelect = ({ mode, old = false }) => {
    const list = GAMES.filter((g) => g.modes.includes(mode));
    return {
      html: `${head(old ? OLD : 'ゲームをえらぶ', `${MODE[mode]}で遊べるゲーム`)}
        ${gameList(list, (g) => `
            <button class="card game-card" data-go="roomMenu" data-params='${esc(JSON.stringify({ mode, gameId: g.id }))}'>
              ${gameFace(g)}
              <div class="gc-text"><h3>${esc(g.title)}</h3><p>${esc(g.summary || '')}</p>
              <div class="pills"><span class="pill">${players(g)}</span>${statusBadge(g)}</div></div>
            </button>`, { old, attr: goAttr('gameSelect', { mode, old: true }) }) || '<p class="empty panel">まだゲームがないよ。</p>'}`,
    };
  };

  Screens.roomMenu = ({ mode, gameId }) => {
    const g = gameById(gameId);
    return {
      html: `${head(esc(g.title), `${MODE[mode]} ・ ${players(g)}`)}
        <section class="panel narrow">
          <div class="game-hero">${gameFace(g, 'lg')}<p>${esc(g.summary || '')}</p></div>
          ${g.ownRoom && g.path ? `
          <button class="btn big primary" data-go="play" data-params='${esc(JSON.stringify({ mode, gameId }))}'>あそぶ</button>
          <p class="hint">${mode === 'near' && g.players[1] === 2 ? '1台のスマホを2人の間に置いて、交代で遊べるよ。' : mode === 'near' && g.roomKind === 'peerN' ? '1台のスマホで交代で遊べるよ。' : '部屋づくりはゲームの中でやるよ。部屋IDを友達に教えてね。'}</p>` : `
          <button class="btn big primary" data-go="roomCreate" data-params='${esc(JSON.stringify({ mode, gameId }))}'>部屋を作る</button>
          <button class="btn big" data-go="roomFind" data-params='${esc(JSON.stringify({ mode, gameId }))}'>部屋を探す</button>`}
          <button class="btn small ghost" data-go="guideDetail" data-params='${esc(JSON.stringify({ gameId }))}'>ルールを見る</button>
        </section>`,
    };
  };

  // 自分で部屋を持っているゲームを、そのまま大きく開く
  // ゲームに「近く / オンライン」を伝える（ito は近くのとき数字をかくす）
  const withMode = (path, mode) => mode ? `${path}${path.includes('?') ? '&' : '?'}mode=${encodeURIComponent(mode)}` : path;
  // kokohouse の部屋から入るときの、ゲームのURL（ゲームの部屋にそのまま入るための印をつける）
  function roomSrc(g) {
    const r = Room.get(), host = r.isHost ? 1 : 0;
    const add = (q) => `${g.path}${g.path.includes('?') ? '&' : '?'}${q}`;
    const mode = `mode=${encodeURIComponent(r.mode)}`;
    if (g.roomKind === 'ito') return add(`${mode}&khroom=${Room.gameRoomId('digits4')}&khhost=${host}`);
    if (g.roomKind === 'wau') return add(`${mode}&khroom=${Room.gameRoomId('chars6')}&khhost=${host}`);
    // 部屋に自分しかいない「近く」は1台で遊ぶ。2人以上いれば、近くでもみんなの画面をつなぐ
    const single = r.mode === 'near' && r.members.length < 2;
    if (g.roomKind === 'peer2') {
      if (single) return add(mode);
      const seat = Room.seat(), id = Room.gameRoomId('chars4');
      if (seat === 0) return add(`${mode}&khhost=${id}`);
      if (seat === 1) return add(`${mode}&kh=1&room=${id}`);
      return add(`${mode}&khwatch=1`);
    }
    if (g.roomKind === 'peerN') {
      const max = g.players[1], n = Math.min(r.members.length, max);
      if (single) return add(mode);
      const seat = Room.seat(), id = Room.gameRoomId('chars4');
      if (seat === 0) return add(`${mode}&khn=${n}&khhost=${id}`);
      if (seat > 0 && seat < max) return add(`${mode}&kh=1&room=${id}`);
      return add(`${mode}&khwatch=1`);
    }
    return add(mode);
  }
  Screens.play = ({ gameId, mode, room }) => {
    const g = gameById(gameId);
    const src = room ? roomSrc(g) : withMode(g.path, mode);
    let sheet = null;
    return {
      // ゲームの画面はそのまま残して、上にルールを重ねる
      mount(el) {
        const open = $('[data-rules]', el);
        open.onclick = () => {
          const body = guideBody(g);
          let stop = null;
          sheet = modal(`<div class="sheet-head"><h3>${esc(g.title)}</h3><button class="btn small" data-close>閉じる</button></div>${body.html}`, () => {
            sheet = null;
            stop();
            if (open.isConnected) open.focus({ preventScroll: true });
          });
          stop = body.start(sheet.el);
          const close = $('[data-close]', sheet.el);
          close.onclick = () => sheet.close();
          close.focus({ preventScroll: true });
        };
      },
      unmount() { if (sheet) sheet.close(); },
      html: `<div class="stage">
          <div class="stage-bar"><button class="btn small" data-back>${room ? '← 部屋' : '← もどる'}</button><b>${esc(g.title)}</b>
            <button class="btn small" data-rules>ルール</button></div>
          <iframe class="stage-frame" src="${esc(src)}" title="${esc(g.title)}" allow="autoplay; fullscreen; clipboard-write"></iframe>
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
          : `<div class="stage-empty panel narrow"><div class="game-hero">${gameFace(g, 'lg')}</div>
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
  const guideCard = (g) => `
      <button class="card game-card" data-go="guideDetail" data-params='${esc(JSON.stringify({ gameId: g.id }))}'>
        ${gameMark(g)}<div class="gc-text"><h3>${esc(g.title)}</h3>
        <p>${players(g)}${g.modes.length === 1 ? ` ・ ${MODE[g.modes[0]]}向け` : ''}${g.status === 'open' ? '' : ' ・ 準備中'}</p></div>
      </button>`;
  Screens.guide = (p = {}) => {
    if (p.old) return { html: head(OLD) + gameList(GAMES, guideCard, { old: true }) };
    let cur = p.tab || 'games', gameId = p.gameId || '';
    const drawGames = (box) => {
      const q = gameText(p.text || '');
      const hit = GAMES.filter((g) => gameText(g.title).includes(q));
      $('[data-games]', box).innerHTML = !q ? gameList(GAMES, guideCard, { attr: goAttr('guide', { old: true }) })
        : hit.length ? `<div class="game-grid">${hit.map(guideCard).join('')}</div>` : '<p class="empty">該当するゲームはありません。</p>';
    };
    const body = (el) => {
      $$('[data-tab]', el).forEach((b) => b.classList.toggle('on', b.dataset.tab === cur));
      const box = $('[data-body]', el);
      if (cur === 'games') {
        box.innerHTML = `<div class="row guide-search"><input class="input" type="search" placeholder="ゲームを検索" aria-label="ゲーム名で検索" data-search value="${esc(p.text || '')}"></div><div data-games></div>`;
        $('[data-search]', box).oninput = (e) => { p.text = e.target.value; drawGames(box); };
        drawGames(box);
        return;
      }
      const fb = Store.feedback();
      const KIND = { idea: '新しいゲームの案', improve: '改善してほしいこと', other: 'その他' };
      box.innerHTML = `
        <section class="panel">
          <h3 class="section-title">フィードバックを書く</h3>
          <div class="field"><span>なにについて？</span><div class="chips" data-kind>
            ${Object.entries(KIND).map(([k, t], i) => `<button type="button" class="chip ${(gameId ? k === 'improve' : i === 0) ? 'on' : ''}" data-v="${k}">${t}</button>`).join('')}</div></div>
          <label class="field" data-game-field ${gameId ? '' : 'hidden'}><span>どのゲーム？</span>
            <select class="input" data-game>${GAMES.map((g) => `<option value="${esc(g.id)}" ${g.id === gameId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
          <label class="field"><span>タイトル</span><input class="input" data-title maxlength="40" placeholder="ひとことで"></label>
          <label class="field"><span>くわしく</span><textarea class="input" data-text rows="5" maxlength="1000" placeholder="元ネタのゲーム名、ルール、こうしたら楽しそう…など自由に"></textarea></label>
          <button class="btn primary" data-send>この端末に保存</button>
          <p class="hint">この端末に残るだけで、作者（koko）にはまだ届きません。</p>
        </section>
        <section class="panel">
          <h3 class="section-title">保存したフィードバック</h3>
          <div class="list">${fb.length ? fb.map((f) => {
            const g = gameById(f.gameId);
            return `<div class="list-item top"><div class="li-main">
              <div><span class="pill">${KIND[f.kind] || 'その他'}</span>${g ? ` <span class="pill">${esc(g.title)}</span>` : ''} <b>${esc(f.title)}</b></div>
              <p class="pre">${esc(f.text)}</p><div class="li-sub">${fmt(f.at)}</div></div></div>`;
          }).join('') : '<p class="empty">まだないよ。</p>'}</div>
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
        try { Store.addFeedback({ kind, gameId: kind === 'improve' ? $('[data-game]', box).value : '', title, text }); } catch (e) { toast(e.message, 'ng'); return; }
        gameId = p.gameId = '';
        body(el); // 入力を空にして、いま保存したものを下の一覧に出す
        toast('この端末に保存したよ', 'ok');
      };
    };
    return {
      html: `${head('遊び方')}${tabs([['games', 'ゲーム一覧'], ['feedback', 'フィードバック']], cur)}<div data-body></div>`,
      mount(el) {
        body(el);
        $('.tabs', el).addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) { cur = p.tab = t.dataset.tab; body(el); } });
      },
      onData(el) { if (cur === 'feedback' && !$('[data-title]', el).value && !$('[data-text]', el).value) body(el); },
    };
  };

  // YouTubeの動画のうち、parts に書いたところだけを続けて流す（間は飛ばす）
  let ytApi = null;
  const loadYT = () => ytApi || (ytApi = new Promise((ok, ng) => {
    if (window.YT && YT.Player) { ok(); return; }
    window.onYouTubeIframeAPIReady = ok;
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.onerror = () => { ytApi = null; sc.remove(); ng(new Error('youtube')); };
    document.head.appendChild(sc);
  }));
  function playParts(frame, { yt: id, parts }) {
    let p = null, timer = 0, dead = false, jump = 0;
    const tick = () => {
      const t = p.getCurrentTime();
      if (Date.now() < jump) return; // 飛んでいる途中
      if (parts.some(([a, b]) => t >= a - 0.3 && t < b)) return;
      const next = parts.find(([a]) => a > t);
      if (!next) p.pauseVideo();
      p.seekTo((next || parts[0])[0], true);
      jump = Date.now() + 800;
    };
    loadYT().then(() => {
      if (dead) return;
      p = new YT.Player(frame, { events: { onReady: () => p.cueVideoById({ videoId: id, startSeconds: parts[0][0] }), onStateChange: (e) => {
        clearInterval(timer);
        if (!dead && e.data === YT.PlayerState.PLAYING) timer = setInterval(tick, 50);
      } } });
    }, () => {}); // 読みこめないときは、切らずにそのまま流れる
    return () => { dead = true; clearInterval(timer); };
  }
  const ytSrc = (v) => {
    const from = v.parts ? Math.floor(v.parts[0][0]) : 0, end = v.parts ? 0 : v.end;
    return `https://www.youtube-nocookie.com/embed/${v.yt}?rel=0&playsinline=1${from ? `&start=${from}` : ''}${end ? `&end=${+end}` : ''}${v.parts ? `&enablejsapi=1&origin=${encodeURIComponent(location.origin)}` : ''}`;
  };

  // ルールと参考動画。説明の画面と、遊んでいる途中に重ねて出す画面の両方で使う
  function guideBody(g) {
    const vids = (g.videos || []).filter((v) => /^https?:\/\//.test(v.url));
    const yts = vids.filter((v) => v.yt);
    return {
      // 動画を用意して、止める関数を返す
      start(el) {
        const frames = el.querySelectorAll('iframe.video');
        const stops = yts.map((v, i) => (v.parts ? playParts(frames[i], v) : null)).filter(Boolean);
        return () => stops.forEach((f) => f());
      },
      html: `<h3 class="section-title">ルール</h3>
          <ol class="rules">${(g.rules || []).map((r) => `<li>${esc(r)}</li>`).join('') || '<li>準備中</li>'}</ol>
          ${vids.length ? '<h3 class="section-title">参考動画</h3>' : ''}
          ${yts.map((v) => `<iframe class="video" src="${esc(ytSrc(v))}" title="${esc(v.title)}" loading="lazy" allow="fullscreen; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`).join('')}
          ${vids.length ? `<div class="list">${vids.map((v) => `<a class="list-item clickable" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">▶ <span class="li-main">${esc(v.title || v.url)}</span><span class="li-side">ひらく</span></a>`).join('')}</div>` : ''}`,
    };
  }

  Screens.guideDetail = ({ gameId }) => {
    const g = gameById(gameId), body = guideBody(g);
    let stop = null;
    return {
      mount(el) { stop = body.start(el); },
      unmount() { stop(); },
      html: `${head(esc(g.title))}
        <section class="panel">
          <div class="game-hero">${gameFace(g, 'lg')}<div><p>${esc(g.summary || '')}</p>
            <div class="pills"><span class="pill">${players(g)}</span>${g.modes.map((m) => `<span class="pill">${MODE[m]}</span>`).join('')}${statusBadge(g)}</div></div></div>
          ${g.origin && g.origin !== g.title ? `<dl class="facts"><dt>元ネタ</dt><dd>${esc(g.origin)}</dd></dl>` : ''}
          ${body.html}
        </section>
        <div class="row wrap">
          <button class="btn primary" data-go="room">部屋に入って遊ぶ</button>
          <button class="btn" data-go="guide" data-params='${esc(JSON.stringify({ tab: 'feedback', gameId }))}'>改善案を書く</button>
        </div>`,
    };
  };

  /* ---------- プロフィール ---------- */
  const copyId = (a) => {
    const t = `${a.name}#${a.tag}`;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('名前とIDをコピーしたよ', 'ok'), () => toast(t));
  };
  // p.draft は、アイコンなどの画面に行ってもどってきても残る書きかけ。「保存」を押すまで公開しない
  Screens.profile = (p = {}) => {
    const me = Store.me();
    const val = Object.assign({ name: me.name, comment: me.comment, favorite: me.favorite }, p.draft);
    return {
      html: `${head('プロフィール')}
        <section class="panel narrow">
          <div class="profile-top">
            <button class="icon-btn" data-go="iconEditor" aria-label="アイコンを変える">${icon(me, 128, 'profile-icon')}<span class="icon-edit">変える</span></button>
            <div class="profile-id"><div class="profile-name">${who(me)}</div>
              <button class="btn small" data-copy-id>名前とIDをコピー</button>
              <div class="li-sub">フレンド ${me.friends.length}人 ・ ${new Date(me.createdAt).toLocaleDateString('ja-JP')} から</div></div>
          </div>
          <label class="field"><span>なまえ</span><input class="input" data-f="name" maxlength="12" value="${esc(val.name)}"></label>
          <label class="field"><span>ひとこと</span><input class="input" data-f="comment" maxlength="40" value="${esc(val.comment)}" placeholder="よろしく！"></label>
          <label class="field"><span>お気に入りのゲーム</span><select class="input" data-f="favorite"><option value="">えらばない</option>
            ${GAMES.map((g) => `<option value="${esc(g.id)}" ${g.id === val.favorite ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
          <div class="row"><button class="btn" data-go="iconEditor">アイコンを描く</button><button class="btn primary" data-save>保存</button></div>
        </section>
        <section class="panel narrow">
          <h3 class="section-title">アバター</h3>
          ${me.avatar && me.avatar.image ? `<img class="avatar-img" src="${esc(me.avatar.image)}" alt="アバター">` : '<p class="empty">まだないよ。髪や服などのパーツを重ねて作れる。パーツは自分で描いてもいい。</p>'}
          <div class="row"><button class="btn" data-go="avatarEditor">${me.avatar && me.avatar.image ? 'アバターを変える' : 'アバターを作る'}</button></div>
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
          if (await confirmBox('じこしょうかいを消す？', { ok: '消す', danger: true })) { Store.updateMe({ card: null, cardType: null }); App.replace('profile', p); }
        };
        $('[data-copy-id]', el).onclick = () => copyId(Store.me());
        $$('[data-f]', el).forEach((i) => i.addEventListener('input', () => { p.draft = Object.assign({}, p.draft, { [i.dataset.f]: i.value }); }));
        $('[data-save]', el).onclick = () => {
          const v = (k) => $(`[data-f=${k}]`, el).value.trim();
          if (!v('name')) { toast('なまえを入れてね', 'ng'); return; }
          Store.updateMe({ name: v('name'), comment: v('comment'), favorite: v('favorite') });
          p.draft = null;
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

  Screens.avatarEditor = () => ({
    html: `${head('アバター', 'パーツを重ねて作る。パーツは自分で描いたり、画像から作ったりできる')}<section class="panel wide" data-editor></section>`,
    mount(el) {
      const me = Store.me();
      AvatarMaker.mount($('[data-editor]', el), {
        avatar: me.avatar && me.avatar.pick ? me.avatar : null,
        parts: me.avatarParts || [],
        toast,
        onParts(parts) { Store.updateMe({ avatarParts: parts }); },
        onSave(avatar, iconUrl) {
          try { Store.updateMe(iconUrl ? { avatar, icon: iconUrl, iconType: 'avatar' } : { avatar }); } catch (e) { toast(e.message, 'ng'); return; }
          toast(iconUrl ? 'アバターとアイコンを変えたよ！' : 'アバターを保存したよ！', 'ok');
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
    const body = (a, full) => {
      if (!a) return '<p class="empty">見つからなかったよ。</p>';
      const fav = GAMES.find((g) => g.id === a.favorite);
      return `<div class="profile-top">${icon(a, 128, 'profile-icon')}
            <div class="profile-id"><div class="profile-name">${who(a)}</div>
              ${a.comment ? `<div class="li-sub">「${esc(a.comment)}」</div>` : ''}
              ${fav ? `<div class="li-sub">お気に入り：${esc(fav.title)}</div>` : ''}</div>
          </div>
          ${a.avatar && a.avatar.image ? `<img class="avatar-img" src="${esc(a.avatar.image)}" alt="アバター">` : ''}
          ${a.card ? `<img class="card-img" src="${esc(a.card)}" alt="じこしょうかい">` : full ? '<p class="empty">じこしょうかいはまだないみたい。</p>' : ''}`;
    };
    const cached = Store.account(id);
    return {
      html: `${head('プロフィール')}<section class="panel narrow" data-user>${cached ? body(cached, false) : '<p class="empty">読みこみ中</p>'}</section>`,
      mount(el) {
        Cloud.profile(id).then((a) => { $('[data-user]', el).innerHTML = body(a, true); })
          .catch((e) => { if (!cached) $('[data-user]', el).innerHTML = `<p class="empty">${esc(e.message)}</p>`; else toast(e.message, 'ng'); });
      },
    };
  };

  /* ---------- メール ---------- */
  /* ---------- 部屋（作る / 入る） ---------- */
  // 部屋に入って、ホストがゲームをえらぶ。ゲームが終わっても部屋はそのまま。
  Screens.room = (params) => {
    if (Room.get().code) return Screens.roomLobby(params);
    const fromUrl = new URLSearchParams(location.search).get('room') || '';
    return {
      html: `${head('部屋を作る・入る')}
        <section class="panel narrow">
          <button class="btn big primary" data-create>${Art.nav.plus}部屋を作る</button>
          <div class="or"><span>または</span></div>
          <label class="field"><span>部屋番号（4桁）</span>
            <input class="input code-input" inputmode="numeric" maxlength="4" placeholder="0000" pattern="[0-9]{4}" data-code value="${esc(fromUrl.replace(/\D/g, '').slice(0, 4))}"></label>
          <button class="btn big" data-join>番号で入る</button>
        </section>`,
      mount(el) {
        const input = $('[data-code]', el);
        const go = async (action) => {
          const controls = $$('[data-create],[data-join]', el);
          if (controls[0].disabled) return;
          controls.forEach(b => b.disabled = true);
          try {
            await action();
            if (el.isConnected) App.replace('roomLobby');
          } catch (e) { toast(e.message, 'ng'); }
          finally { controls.forEach(b => b.disabled = false); }
        };
        $('[data-create]', el).onclick = () => go(() => Room.create());
        const join = () => go(() => Room.join(input.value));
        $('[data-join]', el).onclick = join;
        input.addEventListener('input', () => { input.value = input.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4); });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
      },
    };
  };

  // 表示中の名前だけを検索する。かなと全角英数は区別しない。
  const gameText = text => text.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s!?・]/g, '');
  Screens.roomLobby = (filters = {}) => {
    let off = null;
    let category = filters.old ? 'old' : filters.category || '', preview, leaving = false;
    const fits = (g, n) => n >= g.players[0] && n <= g.players[1];
    const paint = (el) => {
      const r = Room.get(), meId = Store.me().id;
      if (!r.code) { if (!leaving) App.replace('room'); return; }
      if (preview && r.isHost !== preview.host) preview.close();
      preview?.resetCount?.(r.members.length);
      $('[data-code-big]', el).textContent = r.code;
      $('[data-status]', el).textContent = r.status === 'in' ? '' : r.status === 'error' ? 'つながらないよ。ネットを確認してね' : 'つないでる…';
      $('[data-members]', el).innerHTML = r.members.map((m, i) => `
        <li class="member${m.key === meId ? ' me' : ''}">${icon(m, 32)}<span class="m-name">${esc(m.name)}<span class="tag">#${esc(m.tag)}${i === 0 ? '<span class="host-label">ホスト</span>' : ''}</span></span></li>`).join('')
        || '<li class="muted">つないでる…</li>';
      $('[data-count]', el).textContent = `${r.members.length}人`;
      // 近く / オンライン
      const mode = $('[data-mode]', el);
      mode.innerHTML = r.isHost
        ? ['near', 'online'].map((m) => `<button class="chip${r.mode === m ? ' on' : ''}" aria-pressed="${r.mode === m}" data-set-mode="${m}">${MODE[m]}</button>`).join('')
        : `<span class="muted">${r.mode === 'near' ? 'みんな同じ場所（近く）' : 'はなれてる（オンライン）'}</span>`;
      // いま遊んでいるゲーム
      const now = $('[data-now]', el), g = r.game && gameById(r.game);
      now.hidden = !g;
      if (g) now.innerHTML = `<span><b>${esc(g.title)}</b>　プレイ中</span>
          <button class="btn small primary" data-room-play>参加する</button>
          ${r.isHost ? '<button class="btn small" data-room-end>全員を部屋に戻す</button>' : ''}`;
      drawGames(el);
    };
    const drawGames = el => {
      const r = Room.get(), n = r.members.length;
      const q = gameText(filters.text || '');
      const match = GAMES.filter(g => g.status === 'open' && g.path &&
        (!filters.fit || fits(g, n)) && (!q || gameText(g.title).includes(q)) &&
        (!category || (category === 'old' ? g.old : (g.cat || 'board') === category)));
      const fit = $('[data-fit]', el);
      fit.classList.toggle('on', !!filters.fit);
      fit.setAttribute('aria-pressed', !!filters.fit);
      fit.textContent = `${filters.fit ? '✓ ' : ''}${n}人で遊べる`;
      $('[data-pick-hint]', el).hidden = r.isHost;
      $$('[data-cat]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === category));
      const card = x => `
        <button class="card game-card${r.game === x.id ? ' on' : ''}" data-pick="${esc(x.id)}">
          ${gameFace(x)}
          <div class="gc-text"><h3>${esc(x.title)}</h3>
          <div class="pills"><span class="pill${fits(x, n) ? '' : ' warn'}">${players(x)}</span>${x.modes.includes(r.mode) ? '' : `<span class="pill warn">${r.mode === 'near' ? 'オンライン向け' : '近く向け'}</span>`}</div></div>
        </button>`;
      const cards = category && category !== 'old' ? `<div class="game-grid">${match.map(card).join('')}</div>` : byCat(match, card);
      $('[data-games]', el).innerHTML = match.length ? cards :
        '<p class="empty">該当するゲームはありません。</p><button class="btn" data-clear>絞り込みを解除</button>';
    };
    return {
      html: `<header class="room-head">
          <button class="btn small back" data-back aria-label="戻る">←</button>
          <h2 class="room-no"><span>部屋番号</span><b class="room-code" data-code-big></b></h2>
          <button class="btn small" data-invite aria-label="招待リンクをコピー">${Art.nav.link}<span>招待<span class="copy-label">リンクをコピー</span></span></button>
          <button class="btn small danger" data-room-leave>退出</button>
          <p class="hint" data-status role="status"></p>
        </header>
        <section class="room-party">
          <div class="party-top">
            <button class="roster-toggle" data-roster aria-expanded="false" aria-controls="members">メンバー <b data-count></b></button>
            <div class="chips" data-mode aria-label="遊ぶ場所"></div>
          </div>
          <ul class="members" id="members" data-members hidden></ul>
        </section>
        <div class="room-now panel" data-now hidden></div>
        <p data-pick-hint hidden>ホストがゲームを選びます</p>
        <div class="row room-filters">
          <input class="input" type="search" placeholder="ゲームを検索" aria-label="ゲーム名で検索" data-search>
          <button class="chip" data-fit></button>
        </div>
        <nav class="game-types" aria-label="ゲームの種類">
          ${[['','すべて'],['party','トーク'],['board','ボード'],['card','カード'],['dice','サイコロ'],['old',OLD]].map(([key,label]) => `<button data-cat="${key}">${label}</button>`).join('')}
        </nav>
        <div data-games></div>`,
      mount(el) {
        const search = $('[data-search]',el);
        search.value = filters.text || '';
        search.oninput = () => { filters.text = search.value; drawGames(el); };
        paint(el);
        off = Room.onChange(() => paint(el));
        el.addEventListener('click', async (e) => {
          if (e.target.closest('[data-fit]')) { filters.fit = !filters.fit; drawGames(el); return; }
          if (e.target.closest('[data-clear]')) {
            filters.fit = filters.old = false; filters.category = category = filters.text = search.value = ''; drawGames(el); return;
          }
          const roster = e.target.closest('[data-roster]');
          if (roster) {
            const members = $('[data-members]', el);
            members.hidden = !members.hidden;
            roster.setAttribute('aria-expanded', !members.hidden);
            return;
          }
          const cat = e.target.closest('[data-cat]');
          if (cat) {
            filters.category = category = cat.dataset.cat;
            filters.old = false;
            drawGames(el);
            return;
          }
          const pick = e.target.closest('[data-pick]');
          if (pick) {
            const g = gameById(pick.dataset.pick), r = Room.get();
            const m = preview = modal(`<div class="room-preview">
              ${gameMark(g)}<h3>${esc(g.title)}</h3><p class="hint">${players(g)} ・ ${g.modes.map(k => MODE[k]).join(' / ')}</p></div>
              <p>${esc(g.summary)}</p>
              <details><summary>遊び方</summary><ol class="rules">${(g.rules || []).map(rule => `<li>${esc(rule)}</li>`).join('')}</ol></details>
              <p data-mismatch role="alert" hidden></p>
              <div class="row"><button class="btn" data-close>閉じる</button>${r.isHost ? '<button class="btn primary" data-start>開始する</button>' : ''}</div>`,
            () => { preview = null; pick.focus({preventScroll: true}); });
            m.host = r.isHost;
            const close = $('[data-close]',m.el);
            close.onclick = () => m.close();
            close.focus({preventScroll:true});
            let confirmedCount = null;
            m.resetCount = n => {
              if (confirmedCount === null || confirmedCount === n) return;
              confirmedCount = null;
              $('[data-mismatch]', m.el).hidden = true;
              $('[data-start]', m.el).textContent = '開始する';
            };
            if (r.isHost) $('[data-start]',m.el).onclick = () => {
              const live = Room.get(), n = live.members.length;
              if (!fits(g, n) && confirmedCount !== n) {
                const warning = $('[data-mismatch]', m.el);
                warning.textContent = `対象は${players(g)}です。現在の${n}人で開始しますか？`;
                warning.hidden = false;
                confirmedCount = n;
                $('[data-start]', m.el).textContent = 'この人数で開始';
                return;
              }
              if (!m.el.isConnected || !live.isHost || live.code !== r.code) return;
              if (live.status !== 'in') return toast('接続を確認してね', 'ng');
              m.close();
              Room.setGame(g.id);
            };
            return;
          }
          const m = e.target.closest('[data-set-mode]');
          if (m) { Room.setMode(m.dataset.setMode); return; }
          if (e.target.closest('[data-room-play]')) { App.go('play', { gameId: Room.get().game, room: true }); return; }
          if (e.target.closest('[data-room-end]')) { Room.setGame(null); return; }
          if (e.target.closest('[data-invite]')) {
            const url = `${location.origin}${location.pathname}?room=${Room.get().code}`;
            (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('招待リンクをコピーしたよ', 'ok'), () => toast(url));
            return;
          }
          if (e.target.closest('[data-room-leave]')) {
            if (!(await confirmBox('部屋を出ますか？', {ok: '退出する', danger: true}))) return;
            leaving = true;
            await Room.leave();
            App.reset('title');
          }
        });
      },
      unmount() { if (off) off(); if (preview) preview.close(); },
    };
  };

  // ホストがゲームをえらんだら、部屋のみんなの画面でそのゲームを開く。部屋にもどしたら閉じる。
  (function followRoom() {
    let known = null, launched = 0;
    const top = () => App.stack[App.stack.length - 1] || {};
    Room.onChange((r) => {
      if (!r.code) { known = null; return; }
      if (r.code !== known) {
        if (!r.host) return;
        known = r.code; launched = r.round; // 途中から入った人は、自分で「参加する」を押す
        return;
      }
      const t = top(), inRoom = t.name === 'roomLobby' || (t.name === 'room' && !!$('[data-games]', root)) || (t.name === 'play' && t.params.room);
      if (r.game && r.round !== launched) {
        launched = r.round;
        const g = gameById(r.game);
        if (t.name === 'play' && t.params.room) App.replace('play', { gameId: r.game, room: true });
        else if (inRoom) App.go('play', { gameId: r.game, room: true });
        else toast(`部屋で ${g.title} がはじまったよ。部屋に戻って参加してね`);
        return;
      }
      if (!r.game && t.name === 'play' && t.params.room) { App.back(); toast('部屋にもどったよ'); }
    });
  })();

  /* ---------- 案箱 ---------- */
  // ゲームのお題や問題の案を入れておく場所。案箱 → どのゲームの案か → 書いて提出。
  // 〇〇 は遊ぶときに参加者の名前に入れかわる。起承転結のゲームはイラストを入れる。
  const ODAI_GAMES = () => GAMES.filter((g) => g.odai);
  const odaiNames = () => {
    const me = Store.me();
    return [me.name].concat(me.friends.map((id) => Store.account(id)).filter(Boolean).map((a) => a.name));
  };
  const odaiFill = (text, names) => esc(text).replace(/〇〇|○○/g, () => `<b class="odai-name">${esc(names[Math.floor(Math.random() * names.length)])}</b>`);
  const boxCount = (g) => (g.box === 'illust' ? Store.myIllust().length : Store.myOdai(g.id).length + ((window.ODAI && window.ODAI[g.id]) || []).length);
  const boxFields = (g) => (Array.isArray(g.box) ? g.box : [{ k: 'theme', label: 'お題', maru: true, need: true }]);

  // フレンドの案は数だけ出す（答えが先に見えないように）
  const friendBoxLine = (gameId) => {
    const l = Store.friendBoxCount(gameId);
    const unit = gameId === null ? '枚' : 'こ';
    return `${l.length ? `フレンドの案 ${l.reduce((s, x) => s + x.n, 0)}${unit}（${l.map((x) => `${esc(x.name)} ${x.n}`).join('・')}）もまざる。` : ''}${(Store.me() || { friends: [] }).friends.length ? 'ここの案は、フレンドが遊ぶときにも出る。' : ''}`;
  };

  Screens.odai = () => ({
    html: `${head('案箱', '')}
      <div class="game-grid">
        ${ODAI_GAMES().map((g) => `
          <button class="card game-card" data-go="${g.box === 'illust' ? 'illustBox' : 'odaiGame'}" data-params='${esc(JSON.stringify({ gameId: g.id }))}'>
            ${gameFace(g)}
            <div class="gc-text"><h3>${esc(g.title)}</h3><p>${g.box === 'illust' ? `イラスト ${boxCount(g)} 枚` : `案 ${boxCount(g)} こ`}</p></div>
          </button>`).join('') || '<p class="empty panel">案がいるゲームはまだないよ。</p>'}
      </div>`,
  });

  Screens.odaiGame = ({ gameId }) => {
    const g = gameById(gameId);
    const fields = boxFields(g);
    const lab = (k) => (fields.find((f) => f.k === k) || {}).label || '';
    let editing = null, filter = '', gone = null;
    const meta = (t) => {
      const bits = [];
      if (t.sub) bits.push(`<span class="pill">${esc(t.sub)}</span>`);
      if (t.low || t.high) bits.push(`<span class="odai-scale">1 ${esc(t.low || '…')} 〜 100 ${esc(t.high || '…')}</span>`);
      if (t.ret) bits.push(`<span class="odai-scale">司会「${esc(t.ret)}」</span>`);
      if (t.hint) bits.push(`<span class="odai-scale">${t.hint.split('\n').filter(Boolean).length}行</span>`);
      if (t.ans) bits.push(`<span class="odai-scale">${esc(lab('ans').replace(/（.*）/, '') || '答え')}：${esc(t.ans)}</span>`);
      return bits.join('');
    };
    const paint = (el) => {
      const names = odaiNames();
      const mine = Store.myOdai(gameId), base = (window.ODAI && window.ODAI[gameId]) || [];
      const subs = [...new Set(mine.concat(base).map((t) => t.sub).filter(Boolean))];
      if (filter && !subs.includes(filter)) filter = '';
      const ok = (t) => !filter || t.sub === filter;
      $('[data-count]', el).textContent = `${mine.length + base.length} こ`;
      $('[data-subs]', el).innerHTML = subs.length > 1 ? `<button class="chip${filter ? '' : ' on'}" data-filter="">ぜんぶ</button>${subs.map((x) => `<button class="chip${filter === x ? ' on' : ''}" data-filter="${esc(x)}">${esc(x)}</button>`).join('')}` : '';
      // 教科・ジャンルのこれまでの入力を候補に
      const dl = $('#odai-subs', el);
      if (dl) dl.innerHTML = [...new Set((Array.isArray(fields.find((f) => f.k === 'sub')?.pick) ? fields.find((f) => f.k === 'sub').pick : []).concat(subs))].map((x) => `<option value="${esc(x)}">`).join('');
      const list = mine.filter(ok).map((t) => `
          <li class="odai-item mine${editing === t.id ? ' editing' : ''}"><span class="odai-text">${odaiFill(t.theme, names)}</span>${meta(t)}
            <span class="odai-btns"><button class="btn small ghost" data-edit="${esc(t.id)}">直す</button><button class="btn small ghost" data-del="${esc(t.id)}">消す</button></span></li>`).join('')
        + base.filter(ok).map((t) => `<li class="odai-item"><span class="odai-text">${odaiFill(t.theme, names)}</span>${meta(t)}<span class="muted small">はじめから</span></li>`).join('');
      $('[data-list]', el).innerHTML = list || '<li class="empty">まだない</li>';
      $('[data-fbox]', el).innerHTML = friendBoxLine(gameId);
      const undo = $('[data-undo]', el);
      undo.hidden = !gone;
      if (gone) undo.innerHTML = `<span>「${esc(gone.item.theme)}」を消した</span><button class="btn small" data-undo-do>元に戻す</button>`;
    };
    const formHtml = fields.map((f) => `
      <label class="field${f.half ? ' half' : ''}"><span>${esc(f.label)}</span>
        ${f.lines ? `<textarea class="input" rows="5" maxlength="${f.max || 800}" data-f="${f.k}"></textarea>`
          : `<input class="input" maxlength="${f.max || 80}" data-f="${f.k}" placeholder="${esc(f.ph || '')}"${f.pick ? ' list="odai-subs"' : ''}>`}</label>`).join('');
    return {
      html: `${head(`案箱：${esc(g.title)}`, '')}
        <section class="panel">
          <h3 class="section-title" data-form-title>案を書く</h3>
          <div class="odai-form">${formHtml}</div>
          <datalist id="odai-subs"></datalist>
          ${fields.some((f) => f.maru) ? '<p class="hint">〇〇 は遊ぶ人の名前になる</p>' : ''}
          <div class="row end">${fields.some((f) => f.maru) ? '<button class="btn small" data-maru>〇〇 を入れる</button>' : ''}
            <button class="btn small ghost" data-cancel hidden>やめる</button><button class="btn primary" data-add>提出</button></div>
        </section>
        <section class="panel">
          <div class="odai-head"><h3 class="section-title">入っている案 <span class="muted small" data-count></span></h3>
            ${fields.some((f) => f.maru) ? '<button class="btn small" data-shuffle>名前を入れかえる</button>' : ''}</div>
          <p class="hint" data-fbox></p>
          <div class="chips" data-subs></div>
          <div class="undo-bar" data-undo role="status" hidden></div>
          <ul class="odai-list" data-list></ul>
        </section>`,
      mount(el) {
        paint(el);
        const inp = (k) => $(`[data-f="${k}"]`, el);
        const first = inp(fields[0].k), theme = inp('theme');
        const reset = () => {
          editing = null;
          fields.forEach((f) => { inp(f.k).value = f.k === 'sub' ? inp(f.k).value : ''; });
          $('[data-add]', el).textContent = '提出';
          $('[data-form-title]', el).textContent = '案を書く';
          $('[data-cancel]', el).hidden = true;
        };
        const startEdit = (t, values = t) => {
          editing = t.id;
          fields.forEach((x) => { inp(x.k).value = values[x.k] || ''; });
          $('[data-add]', el).textContent = '直す';
          $('[data-form-title]', el).textContent = '案を直す';
          $('[data-cancel]', el).hidden = false;
        };
        if ($('[data-maru]', el)) $('[data-maru]', el).onclick = () => {
          const at = theme.selectionStart ?? theme.value.length;
          theme.value = (theme.value.slice(0, at) + '〇〇' + theme.value.slice(theme.selectionEnd ?? at)).slice(0, 80);
          theme.focus();
        };
        const add = () => {
          const item = {};
          fields.forEach((f) => { item[f.k] = inp(f.k).value.trim(); });
          const miss = fields.find((f) => f.need && !item[f.k]);
          if (miss) { toast(`${miss.label}を書いてね`, 'ng'); inp(miss.k).focus(); return; }
          try { if (editing) Store.updateOdai(gameId, editing, item); else Store.addOdai(gameId, item); } catch (e) { toast(e.message, 'ng'); return; }
          Sound.play('pop'); toast(editing ? '直したよ' : '提出したよ', 'ok');
          reset();
          (fields.find((f) => f.k !== 'sub') ? inp(fields.find((f) => f.k !== 'sub').k) : first).focus();
        };
        $('[data-add]', el).onclick = add;
        $('[data-cancel]', el).onclick = () => { reset(); paint(el); };
        el.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input[data-f]')) return;
          const all = fields.map((f) => inp(f.k)), i = all.indexOf(e.target);
          if (all[i + 1]) all[i + 1].focus(); else add();
        });
        if ($('[data-shuffle]', el)) $('[data-shuffle]', el).onclick = () => paint(el);
        el.addEventListener('click', (e) => {
          const f = e.target.closest('[data-filter]');
          if (f) { filter = f.dataset.filter; paint(el); return; }
          const ed = e.target.closest('[data-edit]');
          if (ed) {
            const t = Store.myOdai(gameId).find((o) => o.id === ed.dataset.edit);
            if (!t) return;
            startEdit(t);
            paint(el);
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            first.focus({ preventScroll: true });
            return;
          }
          if (e.target.closest('[data-undo-do]')) {
            const { item, form } = gone;
            gone = null;
            // 直している途中で消した案なら、書きかけも元に戻す
            if (form && !editing && fields.every((f) => f.k === 'sub' || !inp(f.k).value)) startEdit(item, form);
            try { Store.restoreOdai(gameId, item); } catch (err) { toast(err.message, 'ng'); }
            paint(el);
            return;
          }
          const b = e.target.closest('[data-del]');
          if (!b) return;
          const item = Store.myOdai(gameId).find((o) => o.id === b.dataset.del);
          if (!item) return;
          gone = { item, form: null };
          if (editing === item.id) {
            gone.form = {};
            fields.forEach((f) => { gone.form[f.k] = inp(f.k).value; });
            reset();
          }
          Store.removeOdai(gameId, item.id);
          paint(el);
        });
      },
      onData: paint,
    };
  };

  Screens.illustBox = ({ gameId } = {}) => {
    const g = gameId ? gameById(gameId) : null;
    const paint = (el) => {
      const list = Store.myIllust();
      $('[data-count]', el).textContent = `${list.length} 枚`;
      $('[data-fbox]', el).innerHTML = friendBoxLine(null);
      $('[data-list]', el).innerHTML = list.map((x) => `<div class="ill-item"><img src="${esc(x.img)}" alt="" loading="lazy">
          <button class="btn small ghost" data-del="${esc(x.id)}">消す</button></div>`).join('') || '<p class="empty">まだない</p>';
    };
    const save = (img) => { try { Store.addIllust(img); return true; } catch (e) { toast(e.message, 'ng'); return false; } };
    return {
      html: `${head(`案箱：イラスト箱${g ? `（${esc(g.title)}）` : ''}`, '')}
        <section class="panel">
          <h3 class="section-title">イラストを入れる</h3>
          <div class="row"><label class="btn">画像から入れる<input type="file" accept="image/*" multiple hidden data-file></label></div>

          <details class="ill-draw"><summary class="btn">✎ その場で描く</summary><div data-pad></div></details>
        </section>
        <section class="panel">
          <div class="odai-head"><h3 class="section-title">入っているイラスト <span class="muted small" data-count></span></h3></div>
          <p class="hint" data-fbox></p>
          <div class="ill-grid" data-list></div>
        </section>`,
      mount(el) {
        paint(el);
        IllustPad.mount($('[data-pad]', el), { toast, onSave: (img) => { const ok = save(img); if (ok) { Sound.play('pop'); toast('入れたよ', 'ok'); } return ok; } });
        $('[data-file]', el).addEventListener('change', async (e) => {
          const files = [...(e.target.files || [])];
          e.target.value = '';
          let n = 0;
          for (const f of files) {
            try { if (!save(await IllustPad.fromFile(f))) break; n++; } catch (err) { toast(err.message, 'ng'); }
          }
          if (n) { Sound.play('pop'); toast(`${n}枚入れたよ`, 'ok'); }
        });
        $('[data-list]', el).addEventListener('click', async (e) => {
          const b = e.target.closest('[data-del]');
          const x = b && Store.myIllust().find((i) => i.id === b.dataset.del);
          if (x && await confirmBox('このイラストを消す？', { ok: '消す', danger: true, img: x.img })) { Store.removeIllust(x.id); toast('消したよ'); }
        });
      },
      onData: paint,
    };
  };

  Screens.news = () => {
    const render = (el) => {
      const me = Store.me();
      $('[data-list]', el).innerHTML = Store.news().map((n) => `<button class="list-item clickable ${me.readNews.includes(n.id) ? '' : 'unread'}" data-go="mailRead" data-params='${esc(JSON.stringify({ newsId: n.id }))}'>
        <span class="mail-icon news">i</span><span class="li-main"><b>${esc(n.title)}</b><span class="li-sub">${esc(n.date)}</span></span><span class="li-side">▶</span></button>`).join('')
        || '<p class="empty">お知らせはないよ。</p>';
    };
    return {
      html: `${head('お知らせ')}<section class="panel"><div class="list" data-list></div></section>`,
      mount: render,
      onData: render,
    };
  };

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
    let cur = tab, q = '', found = null, asked = '', failed = '', wait = null, poll = null;
    const row = (a, actions) => `<div class="list-item"><button class="icon-btn" data-profile="${esc(a.id)}" aria-label="${esc(a.name)}のプロフィール">${icon(a, 44)}</button><div class="li-main"><b>${who(a)}</b>${a.comment ? `<div class="li-sub">${esc(a.comment)}</div>` : ''}</div><div class="li-actions">${actions}</div></div>`;
    const results = (el) => {
      const box = $('[data-results]', el);
      if (!box) return;
      if (!q.trim()) { clearTimeout(wait); asked = failed = ''; found = null; box.innerHTML = '<p class="hint">例　あお、あお#1234</p>'; return; }
      if (asked !== q) {
        failed = '';
        const mine = asked = q;
        clearTimeout(wait);
        wait = setTimeout(() => Cloud.search(mine).then((l) => { if (asked === mine) { found = l; results(el); } })
          .catch((e) => { if (asked === mine) { failed = e.message || 'つながらなかったよ'; results(el); } }), 350);
        found = null;
      }
      if (failed) { box.innerHTML = `<p class="empty">${esc(failed)}</p><button class="btn" data-search-again>もう一度さがす</button>`; return; }
      if (!found) { box.innerHTML = '<p class="hint">さがしている</p>'; return; }
      const list = found;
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
          box.innerHTML = `<input class="input" data-q placeholder="名前または名前#1234" value="${esc(q)}" autocomplete="off"><div class="list" data-results></div>`;
          const inp = $('[data-q]', box);
          inp.addEventListener('input', () => { q = inp.value; results(el); });
          inp.focus();
        }
        results(el);
        return;
      }
      if (cur === 'requests') {
        const reqs = me.requests.map((id) => Store.account(id)).filter(Boolean);
        const sent = ((me.cloud && me.cloud.sent) || []).map((id) => Store.account(id)).filter(Boolean);
        box.innerHTML = `<div class="list">${reqs.map((a) => row(a, `<button class="btn small primary" data-accept="${esc(a.id)}">承認</button><button class="btn small" data-decline="${esc(a.id)}">ことわる</button>`)).join('') || '<p class="empty">届いている申請はないよ。</p>'}</div>
          ${sent.length ? `<h3 class="section-title">送った申請</h3><div class="list">${sent.map((a) => row(a, `<button class="btn small" data-cancel="${esc(a.id)}">取り消す</button>`)).join('')}</div>` : ''}`;
        return;
      }
      const fr = me.friends.map((id) => Store.account(id)).filter(Boolean);
      box.innerHTML = `<div class="list">${fr.map((a) => row(a, `<button class="btn small" data-remove="${esc(a.id)}">はずす</button>`)).join('')
        || '<p class="empty">「さがす」からフレンドを追加できます。</p>'}</div>`;
    };
    return {
      html: `${head('フレンド')}
        <p class="my-id"><span>自分のID　<b>${who(Store.me())}</b></span><button class="btn small" data-copy-id>コピー</button></p>
        <div class="tabs"></div><section class="panel" data-body></section>`,
      mount(el) {
        render(el);
        Cloud.run();
        poll = setInterval(() => { if (!document.hidden) Cloud.run(); }, 8000);
        el.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-tab]');
          if (t) { cur = t.dataset.tab; App.stack[App.stack.length - 1].params.tab = cur; $('[data-body]', el).innerHTML = ''; render(el); return; }
          const b = e.target.closest('button');
          if (!b) return;
          if (b.matches('[data-copy-id]')) { copyId(Store.me()); return; }
          if (b.matches('[data-search-again]')) { asked = ''; results(el); return; }
          if (b.dataset.profile) { App.go('userProfile', { id: b.dataset.profile }); return; }
          const act = async (id, what, done) => {
            b.disabled = true;
            try { const r = await Cloud.friend(id, what); if (done) toast(done(r), r === 'notfound' ? 'ng' : 'ok'); } catch (err) { toast(err.message, 'ng'); }
            if (el.isConnected) render(el);
          };
          const said = (r) => ({ accepted: 'フレンドになったよ！', friend: 'もうフレンドだよ', sent: '申請したよ' }[r] || '見つからなかったよ');
          if (b.dataset.request) act(b.dataset.request, 'request', said);
          else if (b.dataset.accept) act(b.dataset.accept, 'accept', said);
          else if (b.dataset.decline) act(b.dataset.decline, 'decline');
          else if (b.dataset.cancel) act(b.dataset.cancel, 'cancel');
          else if (b.dataset.mailto) App.go('mailCompose', { to: b.dataset.mailto });
          else if (b.dataset.remove) {
            const a = Store.account(b.dataset.remove);
            if (await confirmBox(`${a.name} さんをフレンドからはずす？`, { ok: 'はずす', danger: true })) act(a.id, 'remove');
          }
        });
      },
      unmount() { clearInterval(poll); clearTimeout(wait); },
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
          <h3 class="section-title">画面のスタイル</h3>
          <div class="ui-pick">
            <button class="card ui-opt ${s.ui !== 'launcher' ? 'on' : ''}" data-ui="note"><span class="ui-sw ui-sw-note"></span><b>ノート</b></button>
            <button class="card ui-opt ${s.ui === 'launcher' ? 'on' : ''}" data-ui="launcher"><span class="ui-sw ui-sw-launcher"><i></i><i></i><i></i></span><b>ゲームランチャー</b></button>
          </div>
          ${s.ui === 'launcher' ? '' : `<h3 class="section-title">背景</h3>
          <div class="theme-grid">${BG.themes.map(([k, t]) => {
            const img = k === 'custom' ? s.customBg : BG.preview(k);
            const on = s.bg === k || (k === 'oak' && !BG.themes.some(([x]) => x === s.bg));
            return `<button class="card theme ${on ? 'on' : ''}" data-theme="${k}"><span class="theme-sw t-${k}" ${img ? `style="background-image:url('${esc(img)}')"` : ''}></span>${t}</button>`;
          }).join('')}</div>
          <input type="file" accept="image/*" hidden data-bgfile>
          ${s.bg === 'custom' && s.customBg ? '<button class="btn small" data-bgchange>ほかの画像にする</button>' : ''}`}`;
        return;
      }
      if (cur === 'sound') {
        box.innerHTML = `
          <h3 class="section-title">音</h3>
          <label class="field"><span>効果音の大きさ</span><input type="range" class="range" min="0" max="1" step="0.05" value="${s.se}" data-se></label>
          <button class="btn small" data-test>鳴らしてみる</button>
`;
        return;
      }
      if (cur === 'account') {
        box.innerHTML = `
          <h3 class="section-title">アカウント連携</h3>
          <p class="hint">つないでおくと、ほかの端末でも「Googleではじめる」でこのアカウントに入れるよ。</p>
          <div class="list">
            <div class="list-item"><span class="g-mark">G</span><span class="li-main">Google${me.google ? `<br><span class="muted small">${esc(me.google.email)}</span>` : ''}</span>
              ${me.google || (me.cloud && me.cloud.linked) ? '<button class="btn small" data-gunlink>はずす</button>' : `<button class="btn small" data-glink ${Auth.ready ? '' : 'disabled'}>${Auth.ready ? 'つなぐ' : '準備中'}</button>`}</div>
            ${['Discord', 'LINE', 'Apple'].map((n) => `<div class="list-item"><span class="li-main">${n}</span><button class="btn small" disabled>準備中</button></div>`).join('')}
          </div>
          ${Auth.ready || me.google ? '' : `<p class="hint">Google：${esc(Auth.why())}</p>`}
          <h3 class="section-title">ほかの端末でも使う</h3>
          <p class="hint">コードを出して、ほかの端末の「引きつぎコードで入る」に入れる。10分以内、1回だけ使える。</p>
          <button class="btn" data-mkcode ${Auth.ready ? '' : 'disabled'}>引きつぎコードを出す</button>
          <p class="my-id" data-codeout hidden></p>
          <h3 class="section-title">この端末のアカウント</h3>
          <button class="btn" data-switch>アカウントを切りかえる / 新しく作る</button>
          <button class="btn danger" data-delete>このアカウントを消す</button>`;
        return;
      }
      box.innerHTML = `
        <h3 class="section-title">データ</h3>
        <p class="hint">名前・アイコン・じこしょうかい・フレンド・案箱はネットに保存。背景と音はこの端末だけ。</p>
        <p class="hint">${{ ok: `ネットに保存ずみ（${new Date(Cloud.savedAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}）`, gone: 'このアカウントは、ほかの端末で消されているよ', offline: 'ネットにつながっていない。つながったら送る', wait: '保存しているところ', off: esc(Auth.why()) }[Cloud.state]}</p>
        <p class="hint">バックアップにはアカウントの鍵も入っているので、人にわたさないでね。</p>
        <button class="btn" data-export>バックアップを保存</button>
        <label class="btn">バックアップから読みこむ<input type="file" accept="application/json,.json" hidden data-import></label>
        <button class="btn danger" data-reset>この端末の kokohouse データをぜんぶ消す</button>`;
    };
    return {
      html: `${head('設定')}${tabs([['bg', '見た目'], ['sound', '音'], ['account', 'アカウント'], ['data', 'データ']], cur)}<section class="panel" data-body></section>`,
      mount(el) {
        body(el);
        el.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-tab]');
          if (t) { cur = t.dataset.tab; body(el); return; }
          const ui = e.target.closest('[data-ui]');
          if (ui) {
            if (Store.settings().ui === ui.dataset.ui) return;
            Store.updateSettings({ ui: ui.dataset.ui });
            applySettings();
            App.show();
            toast(ui.dataset.ui === 'launcher' ? 'ゲームランチャーにしたよ' : 'ノートにもどしたよ', 'ok');
            return;
          }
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
              try { await Cloud.unlink(Store.currentId()); } catch (err) { toast(err.message, 'ng'); return; }
              await Auth.signOut(); body(el); toast('はずしたよ', 'ok');
            }
          }
          const mk = e.target.closest('[data-mkcode]');
          if (mk) {
            mk.disabled = true;
            try {
              const c = await Cloud.makeCode(), out = $('[data-codeout]', el);
              if (out) { out.hidden = false; out.innerHTML = `<b>${esc(c.slice(0, 5))}-${esc(c.slice(5))}</b>`; }
            } catch (err) { toast(err.message, 'ng'); }
            mk.disabled = false;
          }
          if (e.target.closest('[data-switch]')) { await Auth.signOut(); Store.logout(); App.reset('welcome'); }
          if (e.target.closest('[data-delete]')) {
            if (await confirmBox('このアカウントを消す？ フレンドやアイコンも消えて、元にもどせないよ。', { ok: '消す', danger: true })) {
              const id = Store.currentId();
              try { await Cloud.remove(id); } catch (err) { toast(err.message, 'ng'); return; }
              Store.deleteAccount(id);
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
            if (await confirmBox('この端末のデータをぜんぶ消す？ ネットのアカウントは残るけど、Googleとつなぐかほかの端末で入っていないと、もう入れなくなるよ。', { ok: 'ぜんぶ消す', danger: true })) {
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
  // ゲームの中で「抜ける」を押したとき用。続けて呼ばれても、部屋の画面までは閉じない
  const leaveGame = () => { if (App.stack[App.stack.length - 1].name === 'play') App.back(); };
  window.kokohouse = { App, Store, Room, Cloud, leaveGame };
  Cloud.onNotice((t) => toast(t, 'ng'));
  // 部屋に入ったまま再読みこみしたら、同じ部屋にもどる。招待リンク（?room=1234）なら部屋の画面へ
  const openInvite = () => {
    const t = App.stack[App.stack.length - 1] || {};
    if (Store.me() && new URLSearchParams(location.search).get('room') && !['room', 'roomLobby', 'play'].includes(t.name)) App.go('room');
  };
  Update.check();
  if (Store.me()) {
    // 部屋にいたまま再読みこみしたら、部屋の画面にもどる
    Room.resume().then((back) => {
      const t = App.stack[App.stack.length - 1] || {};
      if (back && t.name === 'title') App.go('roomLobby');
    });
    openInvite();
  }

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
    Cloud.run();
    openInvite(); // ログインで画面がタイトルにもどっても、招待リンクなら部屋の画面へ
  });
})();
