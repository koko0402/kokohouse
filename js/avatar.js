/*
 * アバターをつくる道具。パーツを重ねて1枚の絵にする。
 *
 *   パーツは3しゅるい
 *     ・最初からあるパーツ（ここで描いている、かんたんな形）
 *     ・外のデータ：img/avatar/parts.json に書いた画像（サイトに置いたパーツ）や、
 *       ほかの人が書き出したパーツのファイル（.json）を読みこんだもの
 *     ・自分で描いたパーツ / 自分の画像から作ったパーツ
 *   どのパーツも 300×400 の透明な絵。重ねる順番はカテゴリで決まる（CATS の上から順に下から重なる）。
 *
 *   AvatarMaker.mount(要素, { avatar, parts, onSave(avatar), onParts(parts), toast })
 *     avatar = { pick: { カテゴリ: パーツID | [パーツID...] }, image }
 *     parts  = 自分のパーツ [{ id, cat, name, image }]
 */
window.AvatarMaker = (function () {
  'use strict';
  const W = 300, H = 400;
  const CATS = [
    { id: 'bg', name: 'はいけい' },
    { id: 'back', name: 'うしろ髪' },
    { id: 'body', name: 'からだ' },
    { id: 'cloth', name: 'ふく' },
    { id: 'eyes', name: 'め' },
    { id: 'mouth', name: 'くち' },
    { id: 'front', name: 'まえ髪' },
    { id: 'acc', name: 'かざり', multi: 3 },
  ];
  const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
  const MAX_PARTS = 40;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const PNG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

  /* ---------- 最初からあるパーツ ---------- */
  const LINE = '#4a3a32';
  function paint(fn) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.lineJoin = x.lineCap = 'round';
    x.lineWidth = 4;
    x.strokeStyle = LINE;
    fn(x);
    return c.toDataURL('image/png');
  }
  const blob = (x, pts) => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 6) x.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]); x.closePath(); };
  const oval = (x, cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
  function shoulders(x) { blob(x, [30, 400, 34, 330, 80, 296, 150, 296, 220, 296, 266, 330, 270, 400]); }

  const BUILTIN = [];
  const add = (cat, name, fn) => BUILTIN.push({ id: `b-${cat}-${BUILTIN.length}`, cat, name, src: 'base', draw: fn });

  [['#fde3cf', 'うすい'], ['#f3c9a5', 'ふつう'], ['#d9a477', 'こんがり'], ['#9c6b48', 'こい']].forEach(([skin, nm]) => add('body', nm, (x) => {
    x.fillStyle = skin;
    shoulders(x); x.fill(); x.stroke();
    x.fillRect(128, 220, 44, 80); x.beginPath(); x.moveTo(128, 222); x.lineTo(128, 292); x.moveTo(172, 222); x.lineTo(172, 292); x.stroke();
    oval(x, 72, 165, 13, 18); x.fill(); x.stroke();
    oval(x, 228, 165, 13, 18); x.fill(); x.stroke();
    oval(x, 150, 155, 78, 86); x.fill(); x.stroke();
  }));
  [['#f4f1ea', 'しろ'], ['#e56b6f', 'あか'], ['#5b8bd6', 'あお'], ['#6bb37a', 'みどり'], ['#3b3b48', 'くろ']].forEach(([c, nm]) => add('cloth', `Tシャツ ${nm}`, (x) => {
    x.fillStyle = c;
    shoulders(x); x.fill(); x.stroke();
    x.fillStyle = '#00000000';
    x.beginPath(); x.moveTo(122, 298); x.quadraticCurveTo(150, 330, 178, 298); x.stroke();
  }));
  add('cloth', 'パーカー', (x) => {
    x.fillStyle = '#c9a8e0'; shoulders(x); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(110, 300); x.quadraticCurveTo(150, 352, 190, 300); x.stroke();
    x.beginPath(); x.moveTo(140, 330); x.lineTo(138, 372); x.moveTo(160, 330); x.lineTo(162, 372); x.stroke();
  });
  add('eyes', 'てん', (x) => {
    x.fillStyle = LINE;
    oval(x, 122, 162, 7, 10); x.fill(); oval(x, 178, 162, 7, 10); x.fill();
    x.fillStyle = '#fff'; oval(x, 124, 158, 2.5, 3); x.fill(); oval(x, 180, 158, 2.5, 3); x.fill();
  });
  add('eyes', 'にっこり', (x) => {
    x.beginPath(); x.arc(122, 168, 11, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    x.beginPath(); x.arc(178, 168, 11, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
  });
  add('eyes', 'まんまる', (x) => {
    x.fillStyle = '#fff'; x.lineWidth = 3;
    oval(x, 122, 160, 15, 17); x.fill(); x.stroke(); oval(x, 178, 160, 15, 17); x.fill(); x.stroke();
    x.fillStyle = '#5a3d2b'; oval(x, 124, 162, 9, 11); x.fill(); oval(x, 176, 162, 9, 11); x.fill();
    x.fillStyle = '#fff'; oval(x, 127, 157, 3, 3); x.fill(); oval(x, 179, 157, 3, 3); x.fill();
  });
  add('eyes', 'じとっ', (x) => {
    x.beginPath(); x.moveTo(108, 160); x.lineTo(136, 160); x.moveTo(164, 160); x.lineTo(192, 160); x.stroke();
    x.fillStyle = LINE; oval(x, 124, 166, 5, 5); x.fill(); oval(x, 180, 166, 5, 5); x.fill();
  });
  add('mouth', 'にこっ', (x) => { x.beginPath(); x.arc(150, 196, 16, Math.PI * 0.15, Math.PI * 0.85); x.stroke(); });
  add('mouth', 'あーん', (x) => {
    x.fillStyle = '#c94f4f'; x.beginPath(); x.moveTo(132, 200); x.quadraticCurveTo(150, 232, 168, 200); x.closePath(); x.fill(); x.stroke();
  });
  add('mouth', 'むすっ', (x) => { x.beginPath(); x.moveTo(138, 208); x.lineTo(162, 208); x.stroke(); });
  add('mouth', 'ω', (x) => { x.beginPath(); x.arc(142, 202, 8, 0, Math.PI); x.arc(158, 202, 8, 0, Math.PI); x.stroke(); });

  // 髪のふちは、黒い線ではなく髪の色を暗くした線（重ねたときに境目がめだたないように）
  const shade = (hex, k = 0.62) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  const HAIR = [['#3a2c28', 'くろ'], ['#7a4b2a', 'ちゃ'], ['#e6c169', 'きん'], ['#d77ea6', 'ピンク'], ['#6f8fd8', 'あお']];
  HAIR.forEach(([c, nm]) => add('back', `ロング ${nm}`, (x) => {
    x.fillStyle = c; x.strokeStyle = shade(c);
    blob(x, [58, 160, 50, 14, 250, 14, 242, 160, 250, 250, 262, 320, 236, 346, 170, 352, 130, 352, 64, 346, 38, 320, 50, 250, 58, 160]); x.fill(); x.stroke();
  }));
  HAIR.slice(0, 3).forEach(([c, nm]) => add('back', `ふんわり ${nm}`, (x) => {
    x.fillStyle = c; x.strokeStyle = shade(c); oval(x, 150, 140, 96, 98); x.fill(); x.stroke();
  }));
  HAIR.forEach(([c, nm]) => add('front', `ぱっつん ${nm}`, (x) => {
    x.fillStyle = c; x.strokeStyle = shade(c);
    blob(x, [70, 170, 60, 22, 240, 22, 230, 170, 226, 156, 218, 138, 208, 136, 188, 142, 172, 132, 150, 138, 128, 132, 112, 142, 92, 136, 84, 138, 74, 156, 70, 170]); x.fill(); x.stroke();
  }));
  HAIR.forEach(([c, nm]) => add('front', `ななめ ${nm}`, (x) => {
    x.fillStyle = c; x.strokeStyle = shade(c);
    blob(x, [70, 170, 56, 18, 244, 18, 232, 168, 226, 140, 214, 118, 196, 108, 160, 124, 122, 128, 96, 140, 84, 150, 76, 160, 70, 170]); x.fill(); x.stroke();
  }));
  add('front', 'つんつん', (x) => {
    x.fillStyle = '#3a2c28'; x.strokeStyle = '#1e1614';
    x.beginPath(); x.moveTo(72, 150);
    [[78, 70], [104, 112], [118, 52], [140, 104], [156, 44], [172, 102], [190, 54], [200, 108], [224, 68], [228, 150]].forEach(([a, b]) => x.lineTo(a, b));
    x.quadraticCurveTo(150, 112, 72, 150); x.fill(); x.stroke();
  });
  ['#fff3b0', '#ffd6d6', '#d6ecff', '#dff5d0', '#efe0ff', '#f3efe4'].forEach((c, i) => add('bg', `いろ ${i + 1}`, (x) => { x.fillStyle = c; x.fillRect(0, 0, W, H); }));
  add('bg', 'ドット', (x) => {
    x.fillStyle = '#fff7e6'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffd39a';
    for (let y = 10; y < H; y += 30) for (let i = (y / 30) % 2 ? 25 : 10; i < W; i += 30) { oval(x, i, y, 5, 5); x.fill(); }
  });
  add('acc', 'ほっぺ', (x) => { x.fillStyle = '#ff9a9a88'; oval(x, 104, 190, 15, 9); x.fill(); oval(x, 196, 190, 15, 9); x.fill(); });
  add('acc', 'まるめがね', (x) => { x.lineWidth = 4; oval(x, 122, 162, 22, 20); x.stroke(); oval(x, 178, 162, 22, 20); x.stroke(); x.beginPath(); x.moveTo(144, 160); x.lineTo(156, 160); x.stroke(); });
  add('acc', 'リボン', (x) => {
    x.fillStyle = '#e5576b';
    blob(x, [200, 86, 210, 50, 250, 60, 240, 96, 236, 112, 214, 104, 200, 86]); x.fill(); x.stroke();
    blob(x, [200, 86, 178, 70, 160, 104, 186, 112, 196, 114, 204, 100, 200, 86]); x.fill(); x.stroke();
    oval(x, 200, 90, 8, 8); x.fill(); x.stroke();
  });
  add('acc', 'ほし', (x) => {
    x.fillStyle = '#ffd34d'; x.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 9 : 20, a = -Math.PI / 2 + (i * Math.PI) / 5; x.lineTo(232 + Math.cos(a) * r, 92 + Math.sin(a) * r); }
    x.closePath(); x.fill(); x.stroke();
  });
  let built = false;
  function builtins() {
    if (!built) { BUILTIN.forEach((p) => { p.image = paint(p.draw); }); built = true; }
    return BUILTIN;
  }

  /* ---------- 外のパーツ（img/avatar/parts.json） ---------- */
  let external = null;
  function loadExternal() {
    if (external) return Promise.resolve(external);
    return fetch('img/avatar/parts.json?t=' + Date.now()).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((list) => {
      external = (Array.isArray(list) ? list : []).filter((p) => p && CAT[p.cat] && typeof p.src === 'string' && !/^[a-z]+:/i.test(p.src) && !p.src.includes('..'))
        .slice(0, 300).map((p, i) => ({ id: 'x-' + i + '-' + p.src, cat: p.cat, name: String(p.name || p.src).slice(0, 20), image: 'img/avatar/' + p.src.replace(/^\/+/, ''), src: 'site' }));
      return external;
    });
  }

  /* ---------- かさねる ---------- */
  const imgCache = new Map();
  function img(src) {
    if (!imgCache.has(src)) imgCache.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return imgCache.get(src);
  }
  const picks = (pick, cat) => [].concat(pick[cat] || []);
  async function compose(ctx, pick, all, skip) {
    ctx.clearRect(0, 0, W, H);
    for (const c of CATS) {
      for (const id of picks(pick, c.id)) {
        if (skip && skip(c.id)) continue;
        const p = all.find((q) => q.id === id);
        const im = p && (await img(p.image));
        if (im) ctx.drawImage(im, 0, 0, W, H);
      }
    }
  }

  /* ---------- 画面 ---------- */
  function mount(root, opt) {
    const toast = opt.toast || (() => {});
    let mine = (opt.parts || []).filter((p) => p && CAT[p.cat] && PNG.test(p.image));
    const known = opt.avatar && opt.avatar.pick && typeof opt.avatar.pick === 'object';
    let pick = Object.assign({}, known ? opt.avatar.pick : {});
    let cat = 'body';
    const all = () => builtins().concat(external || [], mine);
    // 最初からあるパーツのIDを、場所ではなく名前で引き直す（並びが変わっても選んだものが残るように）
    if (!known) {
      const by = (c, n) => (builtins().find((p) => p.cat === c && p.name === n) || {}).id;
      pick = { bg: by('bg', 'いろ 1'), body: by('body', 'ふつう'), cloth: by('cloth', 'Tシャツ あお'), eyes: by('eyes', 'てん'), mouth: by('mouth', 'にこっ'), front: by('front', 'ぱっつん ちゃ'), back: by('back', 'ふんわり ちゃ') };
    }

    root.innerHTML = `
      <div class="av-split">
        <div class="av-left"><canvas class="av-canvas" width="${W}" height="${H}"></canvas>
          <div class="row"><button class="btn primary" data-av="save">このアバターにする</button></div>
          <div class="row"><button class="btn small" data-av="random">おまかせ</button><button class="btn small" data-av="icon">アイコンにも使う</button></div></div>
        <div class="av-right">
          <div class="chips av-cats">${CATS.map((c) => `<button type="button" class="chip" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
          <p class="hint" data-hint></p>
          <div class="av-grid" data-grid></div>
          <div class="row wrap">
            <button class="btn small" data-av="draw">✎ このカテゴリのパーツを描く</button>
            <label class="btn small">画像からパーツを作る<input type="file" accept="image/*" hidden data-file></label>
          </div>
          <div class="row wrap">
            <button class="btn small ghost" data-av="export">自分のパーツを書き出す</button>
            <label class="btn small ghost">パーツのファイルを読みこむ<input type="file" accept=".json,application/json" hidden data-import></label>
          </div>
          <p class="hint">パーツは 300×400 の透明な絵。サイトに置くパーツは img/avatar/parts.json に書くと、ここに出るよ。</p>
        </div>
      </div>
      <div class="av-editor" data-editor hidden></div>`;
    const cv = root.querySelector('.av-canvas'), ctx = cv.getContext('2d');
    const grid = root.querySelector('[data-grid]');
    const redraw = () => compose(ctx, pick, all());
    function paintGrid() {
      root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
      const c = CAT[cat];
      root.querySelector('[data-hint]').textContent = c.multi ? `${c.multi}つまで重ねられるよ` : '';
      const list = all().filter((p) => p.cat === cat), on = picks(pick, cat);
      grid.innerHTML = `${c.multi ? '' : `<button type="button" class="av-part${on.length ? '' : ' on'}" data-part=""><span class="av-none">なし</span><b>なし</b></button>`}`
        + list.map((p) => `<button type="button" class="av-part${on.includes(p.id) ? ' on' : ''}" data-part="${esc(p.id)}">
            <img src="${esc(p.image)}" alt="" loading="lazy"><b>${esc(p.name)}</b>${p.src ? '' : `<span class="av-del" data-del="${esc(p.id)}" title="消す">×</span>`}</button>`).join('');
    }
    function choose(id) {
      const c = CAT[cat];
      if (c.multi) {
        const cur = picks(pick, cat);
        pick[cat] = cur.includes(id) ? cur.filter((x) => x !== id) : cur.concat(id).slice(-c.multi);
      } else pick[cat] = id || null;
      paintGrid(); redraw();
    }
    function saveParts(next) {
      try { opt.onParts && opt.onParts(next); mine = next; return true; } catch (e) { toast(e.message || '保存できなかった', 'ng'); return false; }
    }
    function addPart(p) {
      if (mine.length >= MAX_PARTS) { toast(`自分のパーツは${MAX_PARTS}こまで。いらないのを消してね`, 'ng'); return false; }
      if (!saveParts(mine.concat(p))) return false;
      cat = p.cat; choose(p.id);
      return true;
    }

    root.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        const id = del.dataset.del;
        if (!saveParts(mine.filter((p) => p.id !== id))) return;
        Object.keys(pick).forEach((k) => { pick[k] = Array.isArray(pick[k]) ? pick[k].filter((x) => x !== id) : pick[k] === id ? null : pick[k]; });
        paintGrid(); redraw(); return;
      }
      const c = e.target.closest('[data-cat]');
      if (c) { cat = c.dataset.cat; paintGrid(); return; }
      const p = e.target.closest('[data-part]');
      if (p) { choose(p.dataset.part); return; }
      const a = e.target.closest('[data-av]');
      if (!a) return;
      const act = a.dataset.av;
      if (act === 'random') {
        CATS.forEach((k) => {
          const list = all().filter((q) => q.cat === k.id);
          if (!list.length) return;
          pick[k.id] = k.multi ? (Math.random() < 0.5 ? [list[Math.floor(Math.random() * list.length)].id] : []) : list[Math.floor(Math.random() * list.length)].id;
        });
        paintGrid(); redraw();
      }
      if (act === 'save' || act === 'icon') {
        await redraw();
        const image = cv.toDataURL('image/png');
        let icon = null;
        if (act === 'icon') { // 顔のあたりを切りぬいてアイコンに
          const c2 = document.createElement('canvas'); c2.width = c2.height = 256;
          const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, 256, 256);
          x2.drawImage(cv, 40, 40, 220, 220, 0, 0, 256, 256);
          icon = c2.toDataURL('image/png');
        }
        opt.onSave({ pick: Object.assign({}, pick), image }, icon);
      }
      if (act === 'draw') openEditor(null);
      if (act === 'export') {
        if (!mine.length) { toast('自分のパーツがまだないよ'); return; }
        const url = URL.createObjectURL(new Blob([JSON.stringify({ kokohouseAvatarParts: 1, parts: mine.map(({ cat, name, image }) => ({ cat, name, image })) })], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'avatar-parts.json'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    });
    root.querySelector('[data-file]').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) openEditor(URL.createObjectURL(f));
    });
    root.querySelector('[data-import]').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      f.text().then((t) => {
        const d = JSON.parse(t);
        const list = (d && Array.isArray(d.parts) ? d.parts : []).filter((p) => p && CAT[p.cat] && typeof p.image === 'string' && PNG.test(p.image) && p.image.length < 400000);
        if (!list.length) throw new Error('none');
        const room = MAX_PARTS - mine.length;
        const got = list.slice(0, room).map((p) => ({ id: uid(), cat: p.cat, name: String(p.name || 'パーツ').slice(0, 20), image: p.image }));
        if (!got.length) { toast(`自分のパーツは${MAX_PARTS}こまで`, 'ng'); return; }
        if (saveParts(mine.concat(got))) { paintGrid(); toast(`${got.length}このパーツを入れたよ`, 'ok'); }
      }).catch(() => toast('パーツのファイルじゃないみたい', 'ng'));
    });

    /* パーツを描く / 画像から作る */
    function openEditor(photo) {
      const ed = root.querySelector('[data-editor]');
      ed.hidden = false;
      ed.innerHTML = `<div class="av-ed">
        <h3 class="section-title">${photo ? '画像からパーツを作る' : 'パーツを描く'}</h3>
        <div class="av-stack"><canvas class="av-guide" width="${W}" height="${H}"></canvas><canvas class="av-draw" width="${W}" height="${H}"></canvas></div>
        <div class="controls">
          ${photo ? `<div class="row"><span class="ie-label">大きさ</span><input type="range" class="range" min="0.1" max="3" step="0.01" value="1" data-zoom></div><p class="hint">画像をドラッグして位置を合わせてね。透明な部分がある画像（PNG）だと、重ねやすいよ。</p>` : `
          <div class="chips"><button type="button" class="chip on" data-tool="pen">ペン</button><button type="button" class="chip" data-tool="eraser">けしゴム</button>
            <button type="button" class="chip" data-tool="undo">ひとつ戻す</button><button type="button" class="chip" data-tool="clear">ぜんぶ消す</button></div>
          <div class="row"><span class="ie-label">太さ</span><input type="range" class="range" min="2" max="40" value="8" data-size></div>
          <div class="swatches">${['#4a3a32', '#2b2b3a', '#ffffff', '#fde3cf', '#f3c9a5', '#d64541', '#f08a5d', '#f6c344', '#7bbf5a', '#4f86c6', '#7b5ea7', '#e9a3c9', '#8d6e63'].map((c, i) => `<button type="button" class="sw${i ? '' : ' on'}" style="--c:${c}" data-c="${c}"></button>`).join('')}
            <label class="sw sw-custom"><input type="color" value="#4a3a32" data-color></label></div>`}
          <label class="check"><input type="checkbox" checked data-guide> 今のアバターをうすく表示する</label>
          <div class="row"><span class="ie-label">カテゴリ</span><select class="input" data-pcat>${CATS.map((c) => `<option value="${c.id}"${c.id === cat ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
          <label class="field"><span>パーツの名前</span><input class="input" maxlength="20" data-pname placeholder="例）くせっ毛"></label>
          <div class="row"><button class="btn primary" data-ed="ok">パーツにする</button><button class="btn" data-ed="cancel">やめる</button></div>
        </div></div>`;
      ed.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const guide = ed.querySelector('.av-guide'), gx = guide.getContext('2d');
      const dc = ed.querySelector('.av-draw'), dx = dc.getContext('2d');
      const pcat = ed.querySelector('[data-pcat]');
      const paintGuide = () => compose(gx, pick, all(), (c) => c === pcat.value);
      paintGuide();
      pcat.addEventListener('change', paintGuide);
      ed.querySelector('[data-guide]').addEventListener('change', (e) => { guide.style.opacity = e.target.checked ? '' : '0'; });
      const pos = (e) => { const r = dc.getBoundingClientRect(); return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]; };
      let touched = false;
      if (photo) {
        let im = null, s = 1, ox = 0, oy = 0, base = 1, sx = 0, sy = 0, down = false;
        const show = () => { dx.clearRect(0, 0, W, H); if (im) dx.drawImage(im, ox, oy, im.width * base * s, im.height * base * s); };
        img(photo).then((i) => {
          if (!i) { toast('画像を読めなかった', 'ng'); return; }
          im = i; base = Math.min(W / i.width, H / i.height); ox = (W - i.width * base) / 2; oy = (H - i.height * base) / 2; touched = true; show();
        });
        ed.querySelector('[data-zoom]').addEventListener('input', (e) => {
          if (!im) return;
          const before = base * s; s = +e.target.value; const after = base * s;
          ox = W / 2 - ((W / 2 - ox) * after) / before; oy = H / 2 - ((H / 2 - oy) * after) / before; show();
        });
        dc.addEventListener('pointerdown', (e) => { down = true; try { dc.setPointerCapture(e.pointerId); } catch (x) {} [sx, sy] = pos(e); e.preventDefault(); });
        dc.addEventListener('pointermove', (e) => { if (!down) return; const [x, y] = pos(e); ox += x - sx; oy += y - sy; sx = x; sy = y; show(); });
        dc.addEventListener('pointerup', () => { down = false; });
      } else {
        let color = '#4a3a32', size = 8, tool = 'pen', down = false, lx = 0, ly = 0;
        const undo = [];
        dx.lineCap = dx.lineJoin = 'round';
        const stroke = (x0, y0, x1, y1) => {
          dx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
          dx.strokeStyle = dx.fillStyle = color; dx.lineWidth = size;
          dx.beginPath(); dx.moveTo(x0, y0); dx.lineTo(x1, y1); dx.stroke();
        };
        dc.addEventListener('pointerdown', (e) => {
          down = true; try { dc.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault();
          undo.push(dx.getImageData(0, 0, W, H)); if (undo.length > 25) undo.shift();
          [lx, ly] = pos(e); touched = true;
          dx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
          dx.fillStyle = color; dx.beginPath(); dx.arc(lx, ly, size / 2, 0, Math.PI * 2); dx.fill();
        });
        dc.addEventListener('pointermove', (e) => { if (!down) return; const [x, y] = pos(e); stroke(lx, ly, x, y); lx = x; ly = y; });
        dc.addEventListener('pointerup', () => { down = false; });
        dc.addEventListener('pointercancel', () => { down = false; });
        ed.addEventListener('click', (e) => {
          const t = e.target.closest('[data-tool]');
          if (t) {
            if (t.dataset.tool === 'undo') { if (undo.length) { dx.globalCompositeOperation = 'source-over'; dx.putImageData(undo.pop(), 0, 0); } return; }
            if (t.dataset.tool === 'clear') { undo.push(dx.getImageData(0, 0, W, H)); dx.clearRect(0, 0, W, H); touched = false; return; }
            tool = t.dataset.tool; ed.querySelectorAll('[data-tool="pen"],[data-tool="eraser"]').forEach((b) => b.classList.toggle('on', b === t));
          }
          const sw = e.target.closest('[data-c]');
          if (sw) { color = sw.dataset.c; ed.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', b === sw)); }
        });
        ed.querySelector('[data-size]').addEventListener('input', (e) => { size = +e.target.value; });
        ed.querySelector('[data-color]').addEventListener('input', (e) => { color = e.target.value; });
      }
      ed.querySelector('[data-ed="cancel"]').onclick = () => { ed.hidden = true; ed.innerHTML = ''; };
      ed.querySelector('[data-ed="ok"]').onclick = () => {
        if (!touched) { toast(photo ? '画像を読みこんでね' : 'まだ何も描いてないよ', 'ng'); return; }
        const name = ed.querySelector('[data-pname]').value.trim() || `${CAT[pcat.value].name}のパーツ`;
        if (addPart({ id: uid(), cat: pcat.value, name, image: dc.toDataURL('image/png') })) { ed.hidden = true; ed.innerHTML = ''; toast('パーツができたよ', 'ok'); }
      };
    }

    paintGrid();
    redraw();
    loadExternal().then(() => { paintGrid(); redraw(); });
    return { redraw };
  }

  return { mount, CATS, W, H };
})();
