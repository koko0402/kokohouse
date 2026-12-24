// お題でワイワイするゲームの共通部品。kit.js のあとに読む。
//
//   司会決め Party.lobbyMove(S, p, a) / Party.lobby(S, {...})
//            ゲームの前に司会（先生）を選ぶか、ランダムで決める。司会も答えるかどうかも選べる。
//   案箱     Party.newBox(id) / Party.draw(S, 条件) / Party.left(S, 条件)
//            ホームの「案箱」に入れた案を、遊ぶ人みんなのぶん集めて、かぶらずにひく。
//            部屋を作った人（1台ならその人）のフレンドの案もまざる。
//            オンラインのときは、入った人の案箱も自動で部屋に入る。
//   イラスト Party.ills(S) / Party.img(キー)   案箱のイラスト箱の絵を、みんなのぶん集める
//   答える欄 Party.answer({...}) を Party.show() にわたす
//            #game の外に置くので、ほかの人が操作して画面が書きかわっても、書きかけが消えない。
//   罰ゲーム Party.rlMove(S, p, a, できるか) / Party.rlView(S, {...}) / Party.rlAfter(S)
//            ホームの案箱の「罰ゲームルーレット」に入れた罰ゲームから、ルーレットで1つ決める。
//   見た目   Party.face(p) アバター（なければアイコン） / Party.ans(x) 答え / Party.reacts(S)
const Party = (() => {
  const P = {};
  const esc = t => Kit.esc(t);
  const IMG = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
  const MAXIMG = 90000;
  let game = { id: '', ill: false, batsu: false };
  // id: ゲームのid、ill: イラスト箱を使うか、batsu: 罰ゲームルーレットを使うか
  P.use = (id, o = {}) => { game = { id, ill: !!o.ill, batsu: !!o.batsu || id === 'batsu' }; };

  /* ---------- だれが何をしていいか ---------- */
  // 部屋を作った人（1台なら誰でも）
  P.boss = p => !Online.active || p === 0;
  // 司会（1台なら誰でも）
  P.isMc = (S, p) => !Online.active || p === S.mc;
  // 答える人
  P.players = S => Kit.range(S.n).filter(p => p !== S.mc || S.mcAns);

  /* ---------- 案箱 ---------- */
  // 1つの案 = { t: お題・問題, a: 答え, s: 教科・ジャンル, r: 司会の返し, by: 入れた人, u: もう出た }
  P.item = (o, by) => {
    if (!o || typeof o !== 'object') return null;
    const t = String(o.theme ?? o.t ?? '').trim().slice(0, 80);
    if (!t) return null;
    const cut = (v, n) => String(v ?? '').trim().slice(0, n);
    return { t, a: cut(o.ans ?? o.a, 40), s: cut(o.sub ?? o.s, 10), r: cut(o.ret ?? o.r, 30), by: cut(by, 12), u: false };
  };
  function put(box, items) {
    let n = 0;
    for (const it of items) {
      if (!it || box.length >= 600 || box.some(x => x.t === it.t && x.a === it.a)) continue;
      box.push(it); n++;
    }
    return n;
  }
  P.mine = id => (window.KH && KH.odaiMine ? KH.odaiMine(id) : []);
  // フレンドの案。ほかの人のぶんが入らなくならないように max こまで
  P.friends = (id, max = 200) => (window.KH && KH.odaiFriends ? Kit.shuffle(KH.odaiFriends(id)).slice(0, max) : []);
  const myName = () => { const me = window.KH && KH.me(); return me ? me.name : ''; };
  P.newBox = id => {
    const box = [];
    put(box, P.mine(id).map(o => P.item(o, myName())));
    put(box, P.friends(id).map(o => P.item(o, o.by)));
    put(box, ((window.ODAI && window.ODAI[id]) || []).map(o => P.item(o, '')));
    return box;
  };
  const usable = (x, ok) => !x.u && (!ok || ok(x));
  P.left = (S, ok) => S.box.filter(x => usable(x, ok)).length;
  P.total = (S, ok) => S.box.filter(x => !ok || ok(x)).length;
  // 〇〇 を遊んでいる人の名前に
  P.fill = (t, S) => String(t).replace(/〇〇|○○/g, () => Kit.name(Kit.rnd(S.n)));
  P.draw = (S, ok) => {
    const list = S.box.filter(x => usable(x, ok));
    if (!list.length) return null;
    const x = list[Kit.rnd(list.length)];
    x.u = true;
    return { t: P.fill(x.t, S), a: x.a, s: x.s, r: x.r, by: x.by };
  };
  P.refill = S => S.box.forEach(x => { x.u = false; });

  /* ---------- イラスト（部屋を作った人の手もとにだけ置く） ---------- */
  const pool = {};
  const okImg = u => typeof u === 'string' && u.length < 60000 && IMG.test(u);
  P.illsMine = () => (window.KH && KH.illust ? KH.illust().filter(okImg).slice(0, 60) : []);
  const illsFriends = () => (window.KH && KH.illustFriends ? KH.illustFriends().filter(okImg).slice(0, 40) : []);
  // 集まっている絵 [{ k, img }]（部屋を作った人だけが持っている）
  P.illList = () => Object.keys(pool).sort().flatMap(p => pool[p].map((img, i) => ({ k: `${p}-${i}`, img })));
  P.ills = S => Object.values(S.ic || {}).reduce((a, b) => a + b, 0);
  // 絵をみんなに配って、キーを返す
  P.giveImg = k => { const x = P.illList().find(o => o.k === k); if (x) Online.blob(k, x.img); return k; };
  P.img = k => Online.blobOf(k);
  P.imgTag = (k, cls = '') => { const u = P.img(k); return u ? `<img class="pkill ${cls}" src="${esc(u)}" alt="">` : `<span class="pkill ${cls} wait">…</span>`; };

  /* ---------- 箱の操作（あつかったら true） ---------- */
  const byName = p => (Online.active ? Kit.name(p) : myName());
  P.boxMove = (S, p, a) => {
    if (a.t === 'mine') {
      const list = Array.isArray(a.x) ? a.x.slice(0, 300) : [];
      const n = put(S.box, list.map(o => P.item(o, byName(p))));
      S.got = S.got || {}; S.got[p] = n;
      if (n) Kit.log(S, `${Kit.name(p)}の案箱から ${n}こ入った`);
      return true;
    }
    if (a.t === 'ills') {
      if (!Kit.host()) return true;
      // 部屋を作った人がフレンドの絵としてもう持っているものは、2回入れない
      const have = new Set(Object.keys(pool).filter(k => +k !== p).flatMap(k => pool[k]));
      pool[p] = [...new Set((Array.isArray(a.x) ? a.x : []).filter(okImg))].filter(u => !have.has(u)).slice(0, 60);
      S.ic = S.ic || {}; S.ic[p] = pool[p].length;
      return true;
    }
    if (a.t === 'refill') { if (P.boss(p) || P.isMc(S, p)) { P.refill(S); Kit.log(S, '出た案を、もう一度ぜんぶ使えるようにした'); } return true; }
    if (a.t === 're') { S.re = S.re || [0, 0, 0, 0]; if (a.v >= 0 && a.v < 4) S.re[a.v]++; return true; }
    return false;
  };
  // 新しいゲームの状態に入れる共通のもの
  P.base = (n, extra) => {
    const S = Object.assign({ ph: 'lobby', mc: null, mcAns: false, box: P.newBox(game.id), got: {}, ic: {}, gid: Math.random().toString(36).slice(2, 9), re: [0, 0, 0, 0], log: [] }, extra);
    if (game.ill && Kit.host()) { Object.keys(pool).forEach(k => delete pool[k]); pool[0] = [...new Set(P.illsMine().concat(illsFriends()))]; S.ic = { 0: pool[0].length }; }
    if (game.batsu) S.rl = P.rlNew();
    return S;
  };
  // 入った人は、自分の案箱とイラストを部屋に送る（ゲームごとに1回）
  let sentGid = null;
  P.sendMine = S => {
    if (!Online.active || Online.watching() || !Online.me || !S.gid || sentGid === S.gid) return;
    sentGid = S.gid;
    const mine = P.mine(game.id);
    if (mine.length) Kit.act({ t: 'mine', x: mine.map(o => ({ t: o.theme, a: o.ans || '', s: o.sub || '', r: o.ret || '' })) });
    if (game.ill) Kit.act({ t: 'ills', x: P.illsMine() });
    if (game.batsu) { const b = P.mine('batsu'); if (b.length) Kit.act({ t: 'bmine', x: b.map(o => ({ t: o.theme })) }); }
  };

  /* ---------- 司会決め ---------- */
  P.lobbyMove = (S, p, a) => {
    if (S.ph !== 'lobby') return false;
    if (a.t === 'mc') { if (P.boss(p) && a.v >= 0 && a.v < S.n) S.mc = a.v; return true; }
    if (a.t === 'mcr') { if (P.boss(p)) S.mc = Kit.rnd(S.n); return true; }
    if (a.t === 'mca') { if (P.boss(p)) S.mcAns = !S.mcAns; return true; }
    return false;
  };
  // o = { role: '司会', canAns: 司会も答えられるか, need: 'はじめられないわけ' | '', info: html }
  P.lobby = (S, o = {}) => {
    const role = o.role || '司会', boss = P.boss(Kit.me() ?? 0);
    const dis = boss ? '' : ' disabled';
    return `<div class="zone pklobby"><h2>${esc(role)}を決める</h2>
      <div class="pkpick">${Kit.range(S.n).map(p => `<button class="pkwho${S.mc === p ? ' on' : ''}" data-a="mc:${p}"${dis}>${P.face(p, 34)}<span>${esc(Kit.name(p))}</span>${S.mc === p ? `<i>${esc(role)}</i>` : ''}</button>`).join('')}</div>
      <div class="row"><button class="btn" data-a="mcr"${dis}>ランダムで決める</button>
        ${o.canAns !== false ? `<button class="choice${S.mcAns ? ' on' : ''}" data-a="mca"${dis}>${esc(role)}も答える</button>` : ''}</div>
      ${boss ? '' : `<p class="sub">部屋を作った人が決める</p>`}</div>
      ${o.info || ''}
      ${o.need ? `<p class="pkneed">${o.need}</p>` : ''}
      <div class="pkacts"><button class="btn on big" data-a="go"${S.mc === null || o.need || !boss ? ' disabled' : ''}>はじめる</button></div>`;
  };
  // 案箱が空・使いきったときのことば（なければ ''）
  P.boxNeed = (S, ok, title, what = 'お題') => !P.total(S, ok) ? `案箱に${what}がないよ。ホームの「案箱」→「${esc(title)}」で入れてね`
    : !P.left(S, ok) ? `案箱の${what}をぜんぶ使ったよ。「出た案をもう一度使う」でまた使える` : '';
  // 案箱にいくつ入っているか
  P.boxInfo = (S, ok, unit = 'こ') => {
    const left = P.left(S, ok), all = P.total(S, ok);
    const who = Object.keys(S.got || {}).length;
    return `<div class="pkbox"><div><b>案箱</b>　のこり <b class="pknum">${left}</b> ${unit} <span class="sub">（ぜんぶで ${all}${unit}${Online.active ? `・${who + 1}人ぶん` : ''}）</span>
      ${!left && all ? '<div class="row" style="margin-top:4px"><button class="btn" data-a="refill">出た案をもう一度使う</button></div>' : ''}</div></div>`;
  };

  /* ---------- 罰ゲームルーレット ---------- */
  const RLMAX = 40; // ルーレットに一度にのせる数
  const RLCOL = ['#e4572e', '#f3a712', '#2e9e6a', '#2f6fde', '#8e5bd6', '#e05fa0', '#16a3b5', '#c2410c'];
  const rlItem = (o, by) => { const t = String((o && (o.theme ?? o.t)) || '').trim().slice(0, 60); return t ? { t, by: String(by || '').slice(0, 12), u: false } : null; };
  function rlPut(R, list) {
    let n = 0;
    for (const x of list) { if (!x || R.items.length >= 300 || R.items.some(y => y.t === x.t)) continue; R.items.push(x); n++; }
    return n;
  }
  P.rlNew = () => { const R = { items: [], spin: null, norep: true, who: null, seq: 0 }; rlPut(R, P.mine('batsu').map(o => rlItem(o, myName()))); rlPut(R, P.friends('batsu', 100).map(o => rlItem(o, o.by))); return R; };
  P.rlAvail = R => R.items.filter(x => !R.norep || !x.u);
  // can: p がルーレットを回したり中身を変えたりしていいか
  P.rlMove = (S, p, a, can = true) => {
    const R = S.rl;
    if (!R) return false;
    if (a.t === 'bmine') { rlPut(R, (Array.isArray(a.x) ? a.x.slice(0, 300) : []).map(o => rlItem(o, byName(p)))); return true; }
    if (!['rlspin', 'rladd', 'rlrm', 'rlnorep', 'rlreset', 'rlwho'].includes(a.t)) return false;
    if (!can) return true;
    if (a.t === 'rladd') { rlPut(R, [rlItem({ t: a.x }, byName(p))]); return true; }
    if (a.t === 'rlrm') { if (a.v >= 0 && a.v < R.items.length) R.items.splice(a.v, 1); return true; }
    if (a.t === 'rlnorep') { R.norep = !R.norep; return true; }
    if (a.t === 'rlreset') { R.items.forEach(x => { x.u = false; }); return true; }
    if (a.t === 'rlwho') { R.who = a.v >= 0 && a.v < S.n && R.who !== a.v ? a.v : null; return true; }
    if (a.t === 'rlspin') {
      const av = P.rlAvail(R);
      if (!av.length) return true;
      const x = av[Kit.rnd(av.length)];
      x.u = true;
      // のせきれないときは、当たりをふくめて RLMAX こだけのせる
      const list = av.length <= RLMAX ? av.slice() : Kit.shuffle(av.filter(y => y !== x)).slice(0, RLMAX - 1).concat([x]);
      if (av.length > RLMAX) Kit.shuffle(list);
      R.seq++;
      R.spin = { id: `${S.gid}-${R.seq}`, list: list.map(y => y.t), i: list.indexOf(x), text: P.fill(x.t, S), who: R.who, j: Math.random(), turns: 5 + Kit.rnd(3), at: Date.now() };
      return true;
    }
    return true;
  };
  // ルーレットの角度（上の三角が当たりのまん中あたりをさす）
  const SPIN_MS = 4500;
  const rlFinal = sp => { const seg = 360 / sp.list.length; return 360 * sp.turns - (sp.i + 0.15 + sp.j * 0.7) * seg; };
  const seen = {}, running = {};
  // はじめて見たまわしは、いまからまわす（ずっと前のまわしは止まった形で見せる）
  const track = sp => { if (seen[sp.id] === undefined) seen[sp.id] = Date.now() - (sp.at || 0) > SPIN_MS + 3000 ? 'done' : performance.now(); };
  const rlProg = sp => { track(sp); const st = seen[sp.id]; if (st === 'done') return 1; return Math.min(1, (performance.now() - st) / SPIN_MS); };
  const rlAngle = sp => { const t = rlProg(sp); return rlFinal(sp) * (1 - Math.pow(1 - t, 3)); };
  function wheel(list, sp) {
    const n = Math.max(1, list.length), seg = 360 / n;
    const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`; };
    const label = n <= 16;
    const fs = n <= 6 ? 10 : n <= 10 ? 8.5 : 7;
    const cut = t => { const c = Array.from(t); return c.length > 7 ? c.slice(0, 6).join('') + '…' : t; };
    const segs = list.length ? list.map((t, i) => {
      const a0 = i * seg, a1 = (i + 1) * seg, col = RLCOL[i % RLCOL.length];
      const path = n === 1 ? '<circle r="96" fill="' + col + '"/>' : `<path d="M0 0 L${pt(a0, 96)} A96 96 0 ${seg > 180 ? 1 : 0} 1 ${pt(a1, 96)} Z" fill="${i === n - 1 && n % RLCOL.length === 1 ? RLCOL[2] : col}"/>`;
      const mid = a0 + seg / 2;
      const txt = label ? `<text transform="rotate(${mid.toFixed(2)}) translate(0 -${n <= 2 ? 52 : 60}) rotate(${(mid % 360) < 180 ? -90 : 90})" font-size="${fs}" text-anchor="middle" dominant-baseline="middle">${esc(cut(t))}</text>` : '';
      return path + txt;
    }).join('') : '<circle r="96" fill="#888"/>';
    return `<svg class="rlwheel" viewBox="-100 -100 200 200" data-rl="${sp ? esc(sp.id) : ''}" style="transform:rotate(${sp ? rlAngle(sp).toFixed(2) : 0}deg)">
      <circle r="99" fill="#fff"/>${segs}<circle r="14" fill="#fff"/><circle r="9" fill="#2b2b3a"/></svg>`;
  }
  // o = { can: 回していいか, who: だれの罰ゲームか選べるようにするか, note: 回せないときのことば }
  P.rlView = (S, o = {}) => {
    const R = S.rl;
    if (!R) return '';
    const sp = R.spin, av = P.rlAvail(R), spinning = sp && rlProg(sp) < 1;
    const list = sp ? sp.list : av.length ? av.slice(0, RLMAX).map(x => x.t) : ['1', '2', '3'];
    const res = sp ? `<p class="rlres${spinning ? '' : ' show'}" data-rlres="${esc(sp.id)}">${sp.who !== null && sp.who !== undefined ? `${esc(Kit.name(sp.who))}の罰ゲーム` : '罰ゲーム'}<b>${esc(sp.text)}</b></p>` : '';
    const dis = o.can ? '' : ' disabled';
    return `<div class="zone rl"><h2 class="rlh">罰ゲームルーレット</h2>
      ${o.who ? `<div class="pkchips rlwho">${Kit.range(S.n).map(p => `<button class="choice${R.who === p ? ' on' : ''}" data-a="rlwho:${p}"${dis}>${esc(Kit.name(p))}</button>`).join('')}</div>` : ''}
      <div class="rlwrap"><div class="rlptr"></div>${wheel(list, sp)}</div>${res}
      <div class="pkacts">${o.can ? `<button class="btn on big" data-a="rlspin"${av.length ? '' : ' disabled'} data-rlbtn>${sp ? 'もう一回まわす' : 'まわす'}</button>` : `<p class="sub">${o.note || ''}</p>`}</div>
      <div class="row rlopt"><span class="sub">のこり ${av.length} / ${R.items.length}こ</span>
        <button class="choice${R.norep ? ' on' : ''}" data-a="rlnorep"${dis}>一度出たのは出さない</button>
        ${R.norep && !av.length && R.items.length ? `<button class="btn" data-a="rlreset"${dis}>出たのをもどす</button>` : ''}</div>
      ${!R.items.length ? '<p class="pkneed">罰ゲームがまだない</p>' : ''}</div>`;
  };
  // ルーレットを回す（どの画面でも、まわりはじめを見た人だけ動く）
  P.rlAfter = S => {
    const sp = S.rl && S.rl.spin;
    if (!sp) return;
    const btns = d => document.querySelectorAll('[data-rlbtn]').forEach(b => { b.disabled = d || !P.rlAvail(Kit.state().rl).length; });
    if (rlProg(sp) >= 1) return;
    btns(true);
    if (running[sp.id]) return;
    running[sp.id] = true;
    const step = () => {
      const el = document.querySelector(`.rlwheel[data-rl="${CSS.escape(sp.id)}"]`);
      if (el) el.style.transform = `rotate(${rlAngle(sp).toFixed(2)}deg)`;
      if (rlProg(sp) < 1) { requestAnimationFrame(step); return; }
      if (!running[sp.id]) return;
      running[sp.id] = false; seen[sp.id] = 'done';
      document.querySelectorAll(`[data-rlres="${CSS.escape(sp.id)}"]`).forEach(x => x.classList.add('show'));
      btns(false);
    };
    requestAnimationFrame(step);
    // 画面が裏にいて動かないときも、時間がたったら止める
    setTimeout(step, SPIN_MS + 50);
  };
  P.rlDone = S => { const sp = S.rl && S.rl.spin; return !!sp && rlProg(sp) >= 1; };
  // その場で罰ゲームを足すらん
  P.rlForm = (key, can = true) => ({
    key: 'rl:' + key + (can ? 1 : 0),
    build(el) {
      if (!can) return;
      el.innerHTML = `<div class="zone pkform"><h2>罰ゲームを足す</h2>
        <div class="row"><input class="pkin" data-rl maxlength="60" style="flex:1;margin:0"><button class="btn" data-rlmaru>〇〇</button><button class="btn on" data-rladd>足す</button></div>
        <p class="sub">この部屋だけ。ずっと使うなら案箱へ</p></div>`;
      const i = el.querySelector('[data-rl]');
      const add = () => { const v = i.value.trim(); if (!v) { i.focus(); return; } Kit.act({ t: 'rladd', x: v }); i.value = ''; flash(el, '足したよ'); };
      el.querySelector('[data-rladd]').onclick = add;
      el.querySelector('[data-rlmaru]').onclick = () => { const at = i.selectionStart ?? i.value.length; i.value = (i.value.slice(0, at) + '〇〇' + i.value.slice(i.selectionEnd ?? at)).slice(0, 60); i.focus(); };
      i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) add(); });
    },
  });

  function flash(el, t) {
    let n = el.querySelector('.pkflash');
    if (!n) { n = document.createElement('p'); n.className = 'pkflash'; el.querySelector('.zone').append(n); }
    n.textContent = t; clearTimeout(n._t); n._t = setTimeout(() => { n.textContent = ''; }, 1600);
  }
  P.flash = flash;

  /* ---------- 答え ---------- */
  // 送られてきた答えをたしかめる。fields 個そろっていなければ null
  P.clean = (list, fields, max = 60) => {
    if (!Array.isArray(list) || list.length !== fields) return null;
    const out = list.map(o => ({
      txt: String((o && o.txt) || '').trim().slice(0, max),
      img: o && typeof o.img === 'string' && o.img.length < MAXIMG && IMG.test(o.img) ? o.img : null,
    }));
    return out.every(x => x.txt || x.img) ? out : null;
  };
  // 空でもいい欄があるとき
  P.cleanAny = (list, fields, max = 60) => {
    if (!Array.isArray(list) || list.length !== fields) return null;
    return list.map(o => ({
      txt: String((o && o.txt) || '').trim().slice(0, max),
      img: o && typeof o.img === 'string' && o.img.length < MAXIMG && IMG.test(o.img) ? o.img : null,
    }));
  };
  P.ans = (x, cls = '') => !x ? '<div class="pkans empty">…</div>'
    : `<div class="pkans ${cls}">${x.img ? `<img src="${esc(x.img)}" alt="">` : ''}${x.txt ? `<span>${esc(x.txt)}</span>` : ''}</div>`;
  // くらべるための形（ひらがな・カタカナ、全角・半角、空白のちがいは同じとみなす）
  P.norm = s => String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s、。・,.!?！？「」『』()（）〜~]/g, '');

  /* ---------- 顔 ---------- */
  P.face = (p, size = 40) => {
    const x = Online.active && Online.people[p];
    if (x && x.av) return `<img class="pkav" src="${esc(x.av)}" alt="" style="height:${Math.round(size * 1.33)}px">`;
    return Kit.face(p, size);
  };
  P.chips = (S, done, list) => `<div class="pkchips">${(list || Kit.range(S.n)).map(p =>
    `<span class="pkchip${done(p) ? ' ok' : ''}">${Kit.face(p, 20)}${esc(Kit.name(p))}<i>${done(p) ? '✓' : '…'}</i></span>`).join('')}</div>`;

  /* ---------- 盛りあがりボタン ---------- */
  const RE = ['😂', '👏', '😱', '💯'];
  P.reacts = S => `<div class="pkre">${RE.map((e, i) => `<button class="choice" data-a="re:${i}">${e}<b>${(S.re && S.re[i]) || ''}</b></button>`).join('')}</div>`;

  /* ---------- #game の下のらん（書きかけが消えない） ---------- */
  let panel = null, curKey = null;
  function ensure() {
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'pk';
    document.getElementById('game').after(panel);
    return panel;
  }
  // spec = { key, build(el) } または null。key が同じあいだは作りなおさない
  P.show = spec => {
    ensure();
    const key = spec ? spec.key : null;
    if (key === curKey) return;
    curKey = key;
    panel.innerHTML = '';
    // 毎回新しい箱に作る（前のらんのイベントを残さない）
    if (spec) { const el = document.createElement('div'); panel.append(el); spec.build(el); }
  };

  // 答えるらん。fields = [{ label, max, pad: [幅, 高さ], ph, short }]
  P.answer = ({ key, title = '', fields, send = 'これで出す', note = '', act = 'ans', keep = false, who = null }) => ({
    key: 'ans:' + key,
    build(el) {
      el.innerHTML = `<div class="zone pkform"><h2>${title}</h2>${fields.map((f, i) => `
        <div class="pkf" data-i="${i}">
          ${f.label ? `<div class="pkl">${f.label}</div>` : ''}
          <div class="row"><input class="pkin${f.short ? ' short' : ''}" data-txt maxlength="${f.max || 60}" placeholder="${esc(f.ph || '文字で答える')}">
            ${f.pen === false ? '' : '<button class="btn" data-pk="pen">✎ 絵で描く</button>'}</div>
          <div class="pkpad" hidden></div>
        </div>`).join('')}
        <div class="row"><button class="btn on" data-pk="send">${esc(send)}</button></div>
        ${note ? `<p class="sub">${note}</p>` : ''}</div>`;
      const pads = [];
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-pk]');
        if (!b) return;
        if (b.dataset.pk === 'pen') {
          const box = b.closest('.pkf'), i = +box.dataset.i, holder = box.querySelector('.pkpad');
          if (!pads[i]) { const [w, h] = fields[i].pad || [320, 240]; pads[i] = pad(holder, w, h); }
          holder.hidden = !holder.hidden;
          b.textContent = holder.hidden ? '✎ 絵で描く' : '絵をとじる';
          return;
        }
        if (b.dataset.pk === 'send') {
          const out = fields.map((f, i) => {
            const box = el.querySelector(`.pkf[data-i="${i}"]`);
            const txt = box.querySelector('[data-txt]').value.trim();
            const img = pads[i] && !box.querySelector('.pkpad').hidden && pads[i].touched() ? pads[i].data() : null;
            return { txt, img };
          });
          const miss = out.findIndex(x => !x.txt && !x.img);
          if (miss >= 0 && !fields[miss].empty) { el.querySelectorAll('[data-txt]')[miss].focus(); flash(el, 'まだ書いてないところがあるよ'); return; }
          if (keep) {
            el.querySelectorAll('[data-txt]').forEach(i => { i.value = ''; });
            el.querySelectorAll('.pkpad').forEach(h => { h.hidden = true; h.innerHTML = ''; });
            pads.length = 0;
            el.querySelectorAll('[data-pk="pen"]').forEach(x => { x.textContent = '✎ 絵で描く'; });
            flash(el, '出したよ');
          } else { b.disabled = true; b.textContent = '送ったよ'; }
          const w = who ? who() : undefined;
          Kit.act(w === undefined ? { t: act, x: out } : { t: act, x: out, p: w });
        }
      });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target.matches('[data-txt]') && !e.isComposing) {
          const all = [...el.querySelectorAll('[data-txt]')], i = all.indexOf(e.target);
          if (all[i + 1]) all[i + 1].focus(); else el.querySelector('[data-pk="send"]').click();
        }
      });
      const first = el.querySelector('[data-txt]');
      if (first && !matchMedia('(pointer: coarse)').matches) first.focus({ preventScroll: true });
    },
  });

  /* ---------- 手描き ---------- */
  const INKS = ['#2b2b3a', '#d64541', '#f08a5d', '#f6c344', '#3a8f5c', '#4f86c6', '#7b5ea7', '#8d6e63'];
  function pad(holder, W, H) {
    holder.innerHTML = `<canvas width="${W}" height="${H}" class="pkcv" style="aspect-ratio:${W}/${H}"></canvas>
      <div class="pktools">${INKS.map((c, i) => `<button class="pksw${i ? '' : ' on'}" style="--c:${c}" data-c="${c}" aria-label="色"></button>`).join('')}
        <button class="pkt" data-s="4">細</button><button class="pkt on" data-s="9">中</button><button class="pkt" data-s="18">太</button>
        <button class="pkt" data-e>けす</button><button class="pkt" data-u>もどす</button><button class="pkt" data-x>ぜんぶ消す</button></div>`;
    const cv = holder.querySelector('canvas'), ctx = cv.getContext('2d');
    let color = INKS[0], size = 9, erase = false, touched = false, down = false, lx = 0, ly = 0;
    const undo = [];
    const clear = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); };
    clear();
    ctx.lineCap = ctx.lineJoin = 'round';
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    cv.addEventListener('pointerdown', e => {
      down = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault();
      undo.push(ctx.getImageData(0, 0, W, H)); if (undo.length > 20) undo.shift();
      [lx, ly] = pos(e); touched = true;
      ctx.fillStyle = erase ? '#fff' : color;
      ctx.beginPath(); ctx.arc(lx, ly, (erase ? size * 2 : size) / 2, 0, Math.PI * 2); ctx.fill();
    });
    cv.addEventListener('pointermove', e => {
      if (!down) return;
      const [x, y] = pos(e);
      ctx.strokeStyle = erase ? '#fff' : color; ctx.lineWidth = erase ? size * 2 : size;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x, y); ctx.stroke();
      lx = x; ly = y;
    });
    const up = () => { down = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    holder.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.c) { color = b.dataset.c; erase = false; holder.querySelectorAll('.pksw').forEach(x => x.classList.toggle('on', x === b)); holder.querySelector('[data-e]').classList.remove('on'); }
      if (b.dataset.s) { size = +b.dataset.s; holder.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.e !== undefined) { erase = !erase; b.classList.toggle('on', erase); }
      if (b.dataset.u !== undefined && undo.length) ctx.putImageData(undo.pop(), 0, 0);
      if (b.dataset.x !== undefined) { undo.push(ctx.getImageData(0, 0, W, H)); clear(); touched = false; }
    });
    return {
      touched: () => touched,
      data() {
        let q = 0.7, d = cv.toDataURL('image/jpeg', q);
        while (d.length > MAXIMG - 2000 && q > 0.2) { q -= 0.15; d = cv.toDataURL('image/jpeg', q); }
        return d;
      },
    };
  }

  return P;
})();
