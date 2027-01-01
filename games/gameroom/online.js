// オンライン対戦用の共通部品。PeerJS でブラウザ同士を直接つなぐ(サーバーは PeerJS の無料の仲介だけ使う)
// 使い方(各ゲーム側):
//   Online.init({ game, names, getState, setState, turn })
//   クリック処理の最初で if (!Online.canAct()) return;
//   draw() の最後で Online.sync();
// kit.js のゲームは、入った人は操作だけ送り（Online.act）、部屋を作った人が動かして盤面を配る。
// 部屋を作った人が 0 番(先の色)、入った人が 1 番、2 番…（max 人まで。max をわたさなければ2人）。
// 3人以上のときは、部屋を作った人がまとめ役になって、みんなに盤面を配る。
const Online = (() => {
  const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  let cfg, peer, conn, last = '', code = '', status = '', applying = false;
  let fresh = false;   // 席が変わったので、次にとどく盤面は前と同じでも描き直す
  let seats = [];      // 部屋を作った人だけが使う：seats[n] = n 番の人との接続
  let watchers = [];   // 席がいっぱいのときに入ってきた人（見てるだけ）
  // 絵など大きいもの。盤面とは別に1回だけ送り、盤面にはキーだけ入れる
  const blobs = {};
  const api = { active: false, me: null, people: [null, null] };
  // kokohouse の部屋から来たとき。コードは自動で決まるので、画面には出さない
  const fromRoom = ['khhost', 'kh', 'khwatch'].some(k => new URLSearchParams(location.search).has(k));
  // kokohouse の「ローカル」から来たとき。1台で遊ぶので、つなぐための欄は出さない
  const framed = document.documentElement.classList.contains('kh-stage');
  const solo = framed && !fromRoom && new URLSearchParams(location.search).get('mode') === 'near';
  const max = () => cfg.max || 2;
  // いま座れる人数。始まったあとに席をふやさないゲームは、cfg.seats でその数を返す
  const limit = () => (cfg.seats ? cfg.seats() : max());
  // 読み直して入り直した人を、元の席にもどすための印（このタブだけ）
  const tabId = () => {
    try {
      let v = sessionStorage.getItem('kokogr:tab');
      if (!v) sessionStorage.setItem('kokogr:tab', v = Math.random().toString(36).slice(2, 12));
      return v;
    } catch (e) { return ''; }
  };
  const idOf = c => (c && c.metadata && c.metadata.id) || '';
  const openConns = () => seats.concat(watchers).filter(c => c && c.open);
  api.count = () => api.me === 0 ? 1 + seats.filter(c => c && c.open).length : api.people.filter(Boolean).length || 2;

  // kokohouse の名前とアイコン（kh-bridge.js）。つながったらおたがいに送り合う
  let mine = null;
  function myProfile() {
    if (mine) return mine;
    const k = window.KH && KH.me();
    mine = k ? Promise.all([KH.smallIcon(64), KH.smallAvatar ? KH.smallAvatar(96) : null]).then(([icon, av]) => ({ name: k.name, icon, av })) : Promise.resolve(null);
    return mine;
  }
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function person(p) {
    const x = api.people[p];
    const face = x && x.icon
      ? `<img src="${esc(x.icon)}" alt="" style="width:30px;height:30px;border-radius:50%;object-fit:cover;vertical-align:middle;border:2px solid currentColor">`
      : `<span style="display:inline-block;width:30px;height:30px;border-radius:50%;border:2px dashed currentColor;vertical-align:middle"></span>`;
    const name = x && x.name ? esc(x.name) : (p === api.me ? 'あなた' : max() > 2 ? `${p + 1}番の人` : '相手');
    return `<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${face}<b>${name}</b><span style="opacity:.7">（${esc(cfg.names[p])}）</span></span>`;
  }

  function load() {
    return new Promise((ok, ng) => {
      if (window.Peer) return ok();
      const s = document.createElement('script');
      s.src = PEERJS; s.onload = ok; s.onerror = () => ng(new Error('load'));
      document.head.appendChild(s);
    });
  }
  const peerId = c => `kokogr-${cfg.game}-${c}`.toLowerCase();
  const newCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');

  // 部屋を作った人はみんなへ、入った人は部屋を作った人へ送る
  function send(except) {
    last = JSON.stringify(cfg.getState());
    if (api.me === 0) openConns().forEach(c => { if (c !== except) c.send({ t: 'state', s: last }); });
    else if (conn && conn.open) conn.send({ t: 'state', s: last });
  }
  const okImg = (u, max) => typeof u === 'string' && u.length < max && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : null;
  const cleanPerson = p => p && typeof p.name === 'string' ? { name: p.name.slice(0, 12), icon: okImg(p.icon, 60000), av: okImg(p.av, 60000) } : null;
  function sharePeople() {
    if (api.me !== 0) return;
    openConns().forEach(c => c.send({ t: 'people', list: api.people }));
    if (cfg.onPeople) cfg.onPeople(api.people);
  }
  function applyState(str) {
    if (str === last && !fresh) return false;
    fresh = false;
    last = str; applying = true;
    try { cfg.setState(JSON.parse(str)); } finally { applying = false; }
    return true;
  }

  // 部屋を作った人の側：入ってきた人に席をわりあてる
  function seatFor(c) {
    if (max() === 2) { if (seats[1]) seats[1].close(); return 1; } // 2人用は入り直しを優先（前と同じ動き）
    const back = idOf(c) ? seats.findIndex(x => idOf(x) === idOf(c)) : -1;
    if (back > 0) { if (seats[back].open) seats[back].close(); return back; }
    for (let n = 1; n < limit(); n++) if (!seats[n] || !seats[n].open) return n;
    return null;
  }
  function hostWire(c) {
    const at = () => { const i = seats.indexOf(c); return i > 0 ? i : null; };
    c.on('open', () => {
      const n = seatFor(c);
      if (n === null) watchers.push(c); else seats[n] = c;
      c.send({ t: 'seat', n });
      Object.keys(blobs).forEach(k => c.send({ t: 'blob', k, d: blobs[k] }));
      api.active = true;
      if (cfg.onConnect) cfg.onConnect(n);
      set(max() === 2 ? `つながった。あなたは「${cfg.names[0]}」` : `${api.count()}人そろった。あなたは「${cfg.names[0]}」`, true);
      send();
      myProfile().then(pr => { api.people[0] = pr; sharePeople(); refresh(); });
      sharePeople();
      refresh();
    });
    c.on('data', d => {
      const n = at();
      if (d.t === 'hi') {
        c.who = cleanPerson(d.p); // 見てるだけの人も、あとで席に入るかもしれないので覚えておく
        if (n !== null) { api.people[n] = c.who; sharePeople(); refresh(); }
        return;
      }
      if (d.t === 'act' && n !== null && cfg.onAction) { cfg.onAction(d.a, n); return; }
      if (d.t === 'state' && n !== null) {
        if (applyState(d.s)) { send(c); refresh(); }
      }
    });
    c.on('close', () => {
      const n = at();
      if (n !== null) { api.people[n] = null; sharePeople(); }
      watchers = watchers.filter(x => x !== c);
      api.active = openConns().length > 0;
      const back = fromRoom ? 'もどってくれば' : max() === 2 ? '相手が同じコードで入り直せば' : '同じコードで入り直せば';
      set(`${max() === 2 ? '相手との' : 'だれかの'}接続が切れた。${back}続きから遊べる`);
    });
    c.on('error', () => set('通信エラー'));
  }

  // 入った人の側
  function wire(c) {
    conn = c;
    conn.on('open', () => {
      if (conn !== c) return;
      api.active = true;
      if (cfg.onConnect) cfg.onConnect();
      myProfile().then(pr => {
        if (pr && conn === c && c.open) c.send({ t: 'hi', p: pr });
        refresh();
      });
      refresh();
    });
    conn.on('data', d => {
      if (conn !== c) return;
      if (d.t === 'seat') {
        api.me = d.n === null ? null : d.n;
        watching = false; fresh = true;
        if (api.me === null) { watching = true; set('席がいっぱいなので、見てるだけになるよ'); }
        else { myProfile().then(pr => { api.people[api.me] = pr; refresh(); }); set(`つながった。あなたは「${cfg.names[api.me]}」`, true); }
        return;
      }
      if (d.t === 'people') {
        const mine = api.me !== null ? api.people[api.me] : null;
        api.people = (d.list || []).map(cleanPerson);
        if (api.me !== null && !api.people[api.me]) api.people[api.me] = mine;
        if (cfg.onPeople) cfg.onPeople(api.people);
        refresh();
        return;
      }
      if (d.t === 'hi') { // 古い版の部屋（2人用）とも話せるように
        api.people[0] = cleanPerson(d.p);
        if (cfg.onPeople) cfg.onPeople(api.people);
        refresh();
        return;
      }
      if (d.t === 'blob') {
        const v = okImg(d.d, 80000);
        if (v && typeof d.k === 'string' && d.k.length < 40) { blobs[d.k] = v; if (cfg.onBlob) cfg.onBlob(d.k); }
        return;
      }
      if (d.t === 'state' && applyState(d.s)) refresh();
    });
    conn.on('close', () => {
      if (conn !== c) return;
      api.active = false;
      if (fromRoom) { set('接続が切れた。つなぎ直してる…'); retry(0); return; }
      set('接続が切れた。同じコードで入り直せば続きから遊べる(部屋を作った人がページを閉じたら作り直し)');
    });
    conn.on('error', () => set('通信エラー'));
  }

  async function host(fixed, n = 0) {
    set('準備中…');
    try { await load(); } catch (e) { return set('部品を読み込めなかった。ネットにつながってるか確認して'); }
    code = fixed || newCode(); api.me = 0;
    peer = new Peer(peerId(code));
    peer.on('open', () => { set(fromRoom ? 'みんながつながるのを待ってる…' : '友達を待ってる…'); refresh(); });
    // 入り直してきたときは古い接続を捨てて、新しい方をつなぐ
    peer.on('connection', c => hostWire(c));
    peer.on('error', e => {
      // 部屋にもどってすぐ開き直すと、前の自分のコードがまだ残っていることがある
      if (fromRoom && e.type === 'unavailable-id' && n < 15) {
        const old = peer;
        setTimeout(() => { try { old.destroy(); } catch (x) {} host(fixed, n + 1); }, 2000);
        return;
      }
      set(e.type === 'unavailable-id' ? 'そのコードは使われてる。もう一度「部屋を作る」を押して' : '接続できなかった(' + e.type + ')');
    });
  }

  // kokohouse の部屋から来たときは、ホストの準備が遅れても何回か入り直す
  let watching = false;
  async function joinRetry(c, n = 0) {
    stuck = false;
    await join(c);
    if (!peer) { stuck = fromRoom; refresh(); return; }
    const now = peer;
    now.on('error', e => {
      if (peer !== now) return;
      if (e.type === 'peer-unavailable' && n < (fromRoom ? 15 : 8)) {
        set(fromRoom ? 'ホストの画面が開くのを待ってる…' : `相手の準備を待ってる…（${n + 1}）`);
        setTimeout(() => { if (peer === now) retry(n + 1, c); }, 1500);
      } else if (fromRoom) {
        stuck = true;
        set('ホストにつながらない。ホストがこのゲームを開いているか確認してね');
      }
    });
  }
  function retry(n, c = code) {
    const old = peer;
    peer = null; conn = null;
    try { if (old) old.destroy(); } catch (x) {}
    joinRetry(c, n);
  }

  async function join(c) {
    c = (c || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(c)) return set('コードは4文字');
    set('つないでる…');
    try { await load(); } catch (e) { return set('部品を読み込めなかった。ネットにつながってるか確認して'); }
    code = c; api.me = 1;
    peer = new Peer();
    peer.on('open', () => {
      const x = peer.connect(peerId(c), { reliable: true, metadata: { id: tabId() } });
      wire(x);
      setTimeout(() => {
        if (api.active || conn !== x) return;
        if (fromRoom) stuck = true;
        set(fromRoom ? 'ホストにつながらない。ホストがこのゲームを開いているか確認してね' : 'つながらない。コードが合ってるか、相手が部屋を開いたままか確認して');
      }, 10000);
    });
    peer.on('error', e => set(e.type === 'peer-unavailable' ? 'その部屋が見つからない。コードを確認して' : '接続できなかった(' + e.type + ')'));
  }

  // 画面上の小さなパネル
  // スマホで盤が下に押し出されないように、使うまでは1行に畳んでおく
  let box, opened = false, stuck = false;
  let normal = false;
  function set(t, connected = false) { status = t; normal = connected; opened = true; refresh(); }
  function refresh() {
    if (!box) return;
    const link = code ? `${location.origin}${location.pathname}?room=${code}` : '';
    box.dataset.link = link;
    window.TableUI?.connection(box, api.active, api.me === 0, watching, opened, normal);
    if (solo) { box.style.display = 'none'; return; }
    if (!opened) {
      box.style.borderStyle = 'none'; box.style.padding = '0';
      box.innerHTML = `<button class="btn" data-o="open" style="font-size:14px;padding:4px 14px">友達とオンラインで遊ぶ</button>`;
      return;
    }
    box.style.borderStyle = 'dashed'; box.style.padding = '10px 12px';
    if (watching) { box.innerHTML = `<div class="note" style="margin:0"><b>見てるだけ</b>　${status}</div>`; return; }
    if (api.active) {
      const list = Array.from({ length: max() }, (_, i) => i).filter(i => i < 2 || api.people[i] || (api.me === 0 && seats[i] && seats[i].open));
      const room = !fromRoom && api.me === 0 && max() > 2 && api.count() < limit() ? `<div class="note" style="margin:0 0 4px">部屋のコード <b style="letter-spacing:.15em">${code}</b>（あと${limit() - api.count()}人入れる）</div>` : '';
      box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-bottom:6px">${list.map(person).join('<span style="opacity:.6">vs</span>')}</div>
        ${room}<div class="note" style="margin:0"><b>オンライン中</b>　${status}</div>`;
      return;
    }
    let h;
    if (fromRoom) {
      h = stuck ? '<button class="btn" data-o="again">もう一度つなぐ</button>' : '';
    } else if (!peer) {
      h = `<button class="btn" data-o="host">部屋を作る</button>
        <input id="o-code" maxlength="4" placeholder="コード" style="width:6em;font:inherit;font-size:16px;padding:5px 8px;border-radius:8px;border:2px solid currentColor;background:transparent;color:inherit;text-transform:uppercase">
        <button class="btn" data-o="join">入る</button>`;
    } else if (api.me === 0 && !api.active) {
      h = `<span>部屋のコード <b style="font-size:22px;letter-spacing:.15em">${code}</b></span>
        <button class="btn" data-o="copy">招待リンクをコピー</button>`;
    } else h = '';
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
      <b>オンライン</b>${h}</div>
      <div class="note" style="margin-top:4px">${status}</div>`;
  }

  api.init = c => {
    cfg = c;
    box = document.createElement('div');
    box.style.cssText = 'margin:0 0 12px;padding:10px 12px;border-radius:12px;border:2px dashed currentColor;opacity:.95;font-size:15px';
    const top = document.querySelector('.top');
    top.after(box);
    // kokohouse の中では、上の「← 部屋」でもどる。ゲームの中のリンクは部屋ごと閉じてしまうので出さない
    if (window.parent !== window) { const out = top.querySelector('a[target="_top"]'); if (out) out.style.visibility = 'hidden'; }
    window.TableUI?.mount(box);
    // ルールは kokohouse の「ルール」ボタンが出すので、ゲームの中では畳まずに消す。札の一覧が入っているものは、それだけ残す
    const rules = document.querySelector('.wrap > details.rules, details.rules');
    if (rules) {
      rules.dataset.mainRules = '';
      if (framed) {
        if (rules.querySelector('.rulecards')) {
          rules.querySelector('summary').textContent = '札の一覧';
          rules.querySelector('ul:not(.rulecards)').style.display = 'none';
        } else rules.style.display = 'none';
      }
    }
    box.addEventListener('click', e => {
      const a = e.target.closest('[data-o]')?.dataset.o;
      if (a === 'open') { opened = true; refresh(); }
      if (a === 'host') host();
      if (a === 'again') retry(0);
      if (a === 'join') join(document.getElementById('o-code').value);
      if (a === 'copy') {
        const t = box.dataset.link;
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => set('リンクをコピーした。友達に送って'), () => set('このリンクを友達に送って: ' + t));
      }
    });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'o-code') join(e.target.value); });
    refresh();
    // kokohouse の部屋から来たとき：?khhost=コード ならそのコードで部屋を作る、?room=コード なら入る
    const sp = new URLSearchParams(location.search);
    const kh = (sp.get('khhost') || '').toUpperCase();
    if (sp.get('khwatch')) {
      set(max() === 2 ? 'このゲームは2人用。部屋の最初の2人（ホストと2番目に入った人）が対戦してるよ' : `このゲームは${max()}人まで。部屋に入った順に${max()}人が遊んでるよ`);
      watching = true; refresh();
      return;
    }
    if (/^[A-Z0-9]{4}$/.test(kh)) { host(kh); return; }
    const q = sp.get('room');
    if (q) joinRetry(q);
  };

  // 今この端末で操作していいか。turn() が null なら誰でも操作できる
  api.canAct = () => {
    if (watching) return false;
    if (!api.active) return !peer || api.me === 0 && !openConns().length; // 相手を待ってる間は1台モードのまま
    const t = cfg.turn();
    return t === null || t === api.me;
  };
  // 状態が変わっていたら相手に送る
  api.sync = () => {
    if (!api.active || applying || api.me === null) return;
    if (JSON.stringify(cfg.getState()) !== last) send();
  };
  // ぬけた人の席をつめて、あいた席には見てるだけの人を入れる（部屋を作った人が、新しく始めるときに使う）
  api.compact = () => {
    if (api.me !== 0) return;
    const live = seats.map((c, i) => ({ c, p: api.people[i], i })).filter(x => x.c && x.c.open);
    const gap = live.some((x, k) => x.i !== k + 1);
    watchers = watchers.filter(c => c.open);
    const more = watchers.splice(0, Math.max(0, max() - 1 - live.length)).map(c => ({ c, p: c.who || null }));
    if (!gap && !more.length) return;
    live.push(...more);
    last = ''; // 盤面が前と同じでも、席が変わったのでもう一度配る
    seats = []; api.people = [api.people[0], null];
    live.forEach((x, k) => { seats[k + 1] = x.c; api.people[k + 1] = x.p; x.c.send({ t: 'seat', n: k + 1 }); });
    sharePeople();
  };
  api.isMine = p => !api.active || p === api.me;
  // 操作だけを部屋を作った人に送る（kit.js のゲーム用。盤面は部屋を作った人が決めて配る）
  api.act = a => { if (api.active && api.me !== 0 && api.me !== null && conn && conn.open) { conn.send({ t: 'act', a }); return true; } return false; };
  api.isHost = () => !api.active || api.me === 0;
  // 部屋を作った人が、絵をみんなに1回だけ配る。blobOf(キー) で取り出す
  api.blob = (k, d) => {
    if (api.me !== null && api.me !== 0 && api.active) return;
    if (blobs[k] === d) return;
    blobs[k] = d;
    openConns().forEach(c => c.send({ t: 'blob', k, d }));
  };
  api.blobOf = k => blobs[k] || null;
  api.watching = () => watching;
  return api;
})();
