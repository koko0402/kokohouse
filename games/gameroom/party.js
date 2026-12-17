// お題でワイワイするゲームの共通部品。kit.js のあとに読む。
//
//   司会決め Party.lobbyMove(S, p, a) / Party.lobby(S, {...})
//            ゲームの前に司会（先生）を選ぶか、ランダムで決める。司会も答えるかどうかも選べる。
//   案箱     Party.newBox(id) / Party.draw(S, 条件) / Party.left(S, 条件)
//            ホームの「案箱」に入れた案を、遊ぶ人みんなのぶん集めて、かぶらずにひく。
//            オンラインのときは、入った人の案箱も自動で部屋に入る。
//   イラスト Party.ills(S) / Party.img(キー)   案箱のイラスト箱の絵を、みんなのぶん集める
//   答える欄 Party.answer({...}) を Party.show() にわたす
//            #game の外に置くので、ほかの人が操作して画面が書きかわっても、書きかけが消えない。
//   見た目   Party.face(p) アバター（なければアイコン） / Party.ans(x) 答え / Party.reacts(S)
const Party = (() => {
  const P = {};
  const esc = t => Kit.esc(t);
  const IMG = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
  const MAXIMG = 90000;
  let game = { id: '', ill: false };
  // id: ゲームのid、ill: イラスト箱を使うか
  P.use = (id, o = {}) => { game = { id, ill: !!o.ill }; };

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
  const myName = () => { const me = window.KH && KH.me(); return me ? me.name : ''; };
  P.newBox = id => {
    const box = [];
    put(box, P.mine(id).map(o => P.item(o, myName())));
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
      pool[p] = (Array.isArray(a.x) ? a.x : []).filter(okImg).slice(0, 60);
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
    if (game.ill && Kit.host()) { pool[0] = P.illsMine(); S.ic = { 0: pool[0].length }; }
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
      ${boss ? '' : `<p class="sub">${esc(role)}は部屋を作った人が決めるよ</p>`}</div>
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
