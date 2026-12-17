// お題でワイワイするゲームの共通部品。kit.js のあとに読む。
//
//   お題箱   Party.newBox(id) / Party.boxMove(S, p, a) / Party.draw(S, 条件) / Party.left(S, 条件)
//            みんなでお題を入れて、そこからランダムにひく。いちど出たお題は、箱がからになるまで出ない。
//            最初から入っているお題（js/data/odai.js）と、ホームの「お題箱」で自分が入れたお題も使える。
//   答える欄 Party.answer({...}) / Party.addForm({...}) を Party.show() にわたす
//            #game の外に置くので、ほかの人が操作して画面が書きかわっても、書きかけが消えない。
//            文字でも、手描きの絵でも答えられる。
//   見た目   Party.face(p) アバター（なければアイコン） / Party.ans(x) 答え / Party.reacts(S)
const Party = (() => {
  const P = {};
  const esc = t => Kit.esc(t);
  const IMG = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
  const MAXIMG = 90000;

  /* ---------- お題箱 ---------- */
  // 1つのお題 = { t: お題, a: 答え, s: 教科, by: 入れた人, src: 'base' | 'mine' | 'add', u: もう出た }
  P.item = (o, by, src) => {
    if (!o || typeof o !== 'object') return null;
    const t = String(o.theme ?? o.t ?? '').trim().slice(0, 80);
    if (!t) return null;
    return { t, a: String(o.ans ?? o.a ?? '').trim().slice(0, 30), s: String(o.sub ?? o.s ?? '').trim().slice(0, 8), by: String(by || '').slice(0, 12), src, u: false };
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
  P.newBox = id => {
    const box = [], me = window.KH && KH.me();
    put(box, P.mine(id).map(o => P.item(o, me ? me.name : '', 'mine')));
    put(box, ((window.ODAI && window.ODAI[id]) || []).map(o => P.item(o, '', 'base')));
    return box;
  };
  const usable = (S, x, ok) => !x.u && (S.base !== false || x.src !== 'base') && (!ok || ok(x));
  P.left = (S, ok) => S.box.filter(x => usable(S, x, ok)).length;
  P.total = (S, ok) => S.box.filter(x => (S.base !== false || x.src !== 'base') && (!ok || ok(x))).length;
  // 〇〇 を遊んでいる人の名前に
  P.fill = (t, S) => String(t).replace(/〇〇|○○/g, () => Kit.name(Kit.rnd(S.n)));
  P.draw = (S, ok) => {
    const list = S.box.filter(x => usable(S, x, ok));
    if (!list.length) return null;
    const x = list[Kit.rnd(list.length)];
    x.u = true;
    return { t: P.fill(x.t, S), a: x.a, s: x.s, by: x.by };
  };
  const byName = p => (Online.active ? Kit.name(p) : '');
  // お題箱の操作。あつかったら true
  P.boxMove = (S, p, a) => {
    if (a.t === 'odai') {
      const it = P.item(a.x, byName(p), 'add');
      if (it && put(S.box, [it])) Kit.log(S, `お題箱にお題が入った（${P.left(S)}こ）`);
      return true;
    }
    if (a.t === 'mine') {
      const list = Array.isArray(a.x) ? a.x.slice(0, 300) : [];
      const n = put(S.box, list.map(o => P.item(o, byName(p), 'mine')));
      Kit.log(S, `${Online.active ? Kit.name(p) + 'の' : ''}お題箱から ${n}こ入った`);
      return true;
    }
    if (a.t === 'base') { if (p === 0 || !Online.active) S.base = S.base === false; return true; }
    if (a.t === 'refill') { S.box.forEach(x => { x.u = false; }); Kit.log(S, 'お題箱のお題を、もう一度ぜんぶ使えるようにした'); return true; }
    if (a.t === 're') { S.re = S.re || [0, 0, 0, 0]; if (a.v >= 0 && a.v < 4) S.re[a.v]++; return true; }
    return false;
  };
  P.boxInfo = (S, ok) => {
    const left = P.left(S, ok), all = P.total(S, ok);
    const base = ((window.ODAI && window.ODAI[G().id]) || []).length;
    return `<div class="pkbox"><div class="pkbig">🎁</div><div><b>お題箱</b>　のこり <b class="pknum">${left}</b> こ <span class="sub">（ぜんぶで ${all}こ）</span>
      ${base ? `<div class="row" style="margin-top:4px"><button class="choice${S.base !== false ? ' on' : ''}" data-a="base"${Online.active && Kit.me() !== 0 ? ' disabled' : ''}>最初から入っているお題も使う</button></div>` : ''}
      ${!left && all ? '<div class="row" style="margin-top:4px"><button class="btn" data-a="refill">出たお題をもう一度使う</button></div>' : ''}</div></div>`;
  };
  let game = null;
  const G = () => game || { id: '' };
  P.use = id => { game = { id }; };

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

  // お題を入れるらん
  P.addForm = ({ open = true, ans = false, ansPh = '答え（なくてもいい）', subs = null, ph = '例）〇〇が言いそうなこと', id }) => ({
    key: 'add:' + (open ? 1 : 0),
    build(el) {
      const mine = P.mine(id);
      el.innerHTML = `<details class="zone pkadd"${open ? ' open' : ''}><summary>お題箱にお題を入れる</summary>
        <input class="pkin" data-k="t" maxlength="60" placeholder="${esc(ph)}">
        ${ans ? `<input class="pkin" data-k="a" maxlength="30" placeholder="${esc(ansPh)}">` : ''}
        ${subs ? `<select class="pkin" data-k="s">${subs.map(s => `<option>${esc(s)}</option>`).join('')}</select>` : ''}
        <div class="row"><button class="btn" data-pk="maru">〇〇 を入れる</button><button class="btn on" data-pk="put">入れる</button>
          ${mine.length ? `<button class="btn" data-pk="mine">ホームのお題箱から入れる（${mine.length}こ）</button>` : ''}</div>
        <p class="sub">入れたお題は、ひくまでだれにも見えないよ。〇〇 は遊んでいる人のだれかの名前になる。</p></details>`;
      const f = k => el.querySelector(`[data-k="${k}"]`);
      const send = () => {
        const t = f('t').value.trim();
        if (!t) { f('t').focus(); return; }
        Kit.act({ t: 'odai', x: { t, a: f('a') ? f('a').value.trim() : '', s: f('s') ? f('s').value : '' } });
        f('t').value = ''; if (f('a')) f('a').value = '';
        flash(el, '入れたよ');
      };
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-pk]');
        if (!b) return;
        if (b.dataset.pk === 'put') send();
        if (b.dataset.pk === 'maru') { const i = f('t'), at = i.selectionStart ?? i.value.length; i.value = (i.value.slice(0, at) + '〇〇' + i.value.slice(i.selectionEnd ?? at)).slice(0, 60); i.focus(); }
        if (b.dataset.pk === 'mine') { Kit.act({ t: 'mine', x: mine.map(o => ({ t: o.theme, a: o.ans || '', s: o.sub || '' })) }); b.disabled = true; b.textContent = '入れたよ'; }
      });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.pkin') && !e.isComposing) send(); });
    },
  });
  function flash(el, t) {
    let n = el.querySelector('.pkflash');
    if (!n) { n = document.createElement('p'); n.className = 'pkflash'; el.querySelector('.zone').append(n); }
    n.textContent = t; clearTimeout(n._t); n._t = setTimeout(() => { n.textContent = ''; }, 1600);
  }

  // 答えるらん。fields = [{ label, max, pad: [幅, 高さ], ph, short }]
  P.answer = ({ key, title = '', fields, send = 'これで出す', note = '' }) => ({
    key: 'ans:' + key,
    build(el) {
      el.innerHTML = `<div class="zone pkform"><h2>${title}</h2>${fields.map((f, i) => `
        <div class="pkf" data-i="${i}">
          ${f.label ? `<div class="pkl">${f.label}</div>` : ''}
          <div class="row"><input class="pkin${f.short ? ' short' : ''}" data-txt maxlength="${f.max || 60}" placeholder="${esc(f.ph || '文字で答える')}">
            <button class="btn" data-pk="pen">✎ 絵で描く</button></div>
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
          if (miss >= 0) { el.querySelectorAll('[data-txt]')[miss].focus(); flash(el, 'まだ書いてないところがあるよ'); return; }
          b.disabled = true; b.textContent = '送ったよ';
          Kit.act({ t: 'ans', x: out });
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
