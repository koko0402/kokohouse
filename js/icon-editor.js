/*
 * 絵をつくる道具：「自分で描く」か「写真」の2つだけ。
 * アイコン（正方形）にも、プロフィールの「じこしょうかい」（横長）にも使う。
 *
 * IconEditor.mount(要素, {
 *   kind: 'icon' | 'card',          // 何を作るか（大きさが変わる）
 *   init: { image, type } | null,   // いまの絵（描くモードなら続きから描ける）
 *   saveLabel: 'このアイコンにする', // 保存ボタンの文字（null ならボタンを出さない）
 *   onSave(dataURL, { type }), onError(message)
 * }) → { result() }  … 保存ボタンを使わないときは result() で中身を取り出す
 */
window.IconEditor = (function () {
  'use strict';

  // 色えんぴつっぽい色
  const PALETTE = [
    '#2b2b3a', '#ffffff', '#8a8a96', '#d64541', '#f08a5d', '#f6c344', '#fff07a', '#7bbf5a',
    '#3a8f5c', '#4f86c6', '#9fd0f0', '#7b5ea7', '#e9a3c9', '#8d6e63', '#f5d6b4', '#1f4e8c',
  ];
  const SIZES = {
    icon: { w: 512, h: 512, outW: 256, outH: 256 },
    card: { w: 800, h: 560, outW: 800, outH: 560 },
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- まだ描いていない人用の、名前の一文字アイコン ---------- */
  function defaultIcon(name) {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const ch = (name || '？').trim().charAt(0) || '？';
    let h = 0;
    for (const k of name || '') h = (h * 31 + k.charCodeAt(0)) >>> 0;
    const bgs = ['#fff3b0', '#ffd6d6', '#d6ecff', '#dff5d0', '#efe0ff', '#ffe3c2'];
    x.fillStyle = bgs[h % bgs.length];
    x.fillRect(0, 0, S, S);
    // 手描きっぽい丸
    x.strokeStyle = '#2b2b3a';
    x.lineWidth = 7;
    x.lineCap = 'round';
    x.beginPath();
    for (let a = 0; a <= Math.PI * 2.08; a += 0.05) {
      const r = 92 + Math.sin(a * 3 + h) * 4;
      const px = S / 2 + Math.cos(a) * r, py = S / 2 + Math.sin(a) * r;
      if (a === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
    x.fillStyle = '#2b2b3a';
    x.font = 'bold 110px "Klee One", "Hiragino Maru Gothic ProN", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(ch, S / 2, S / 2 + 6);
    return c.toDataURL('image/png');
  }

  /* ---------- 共通パーツ ---------- */
  const swatches = (colors, current) =>
    `<div class="swatches">${colors.map((c) => `<button type="button" class="sw ${c === current ? 'on' : ''}" style="--c:${c}" data-v="${c}" aria-label="${c}"></button>`).join('')}` +
    `<label class="sw sw-custom" title="ほかの色"><input type="color" value="${current}"></label></div>`;

  function pointerPaint(canvas, onDown, onMove, onUp) {
    let down = false;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) * canvas.width) / r.width, ((e.clientY - r.top) * canvas.height) / r.height];
    };
    canvas.addEventListener('pointerdown', (e) => { down = true; canvas.setPointerCapture(e.pointerId); onDown(...pos(e)); e.preventDefault(); });
    canvas.addEventListener('pointermove', (e) => { if (down) onMove(...pos(e)); });
    const end = () => { if (down) { down = false; onUp && onUp(); } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function shrink(src, w, h, type, q) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    return c.toDataURL(type, q);
  }

  /* ---------- 自分で描く ---------- */
  function drawMode(el, opt) {
    const { w: W, h: H, outW, outH } = opt.size;
    let color = '#2b2b3a', size = opt.kind === 'card' ? 8 : 12, tool = 'pen';
    let touched = false;
    el.innerHTML = `
      <div class="ie-split k-${opt.kind}">
        <div class="ie-preview"><canvas class="paint draw-canvas k-${opt.kind}" width="${W}" height="${H}"></canvas></div>
        <div class="ie-controls">
          <div class="ie-row"><div class="ie-label">道具</div><div class="chips">
            <button type="button" class="chip on" data-tool="pen">ペン</button>
            <button type="button" class="chip" data-tool="eraser">けしゴム</button>
            <button type="button" class="chip" data-tool="fill">ぬりつぶし</button></div></div>
          <div class="ie-row"><div class="ie-label">太さ</div><input type="range" min="2" max="60" value="${size}" data-size class="range"></div>
          <div class="ie-row"><div class="ie-label">色</div>${swatches(PALETTE, color)}</div>
          <div class="ie-row"><div class="ie-label">ほか</div><div class="chips">
            <button type="button" class="chip" data-act="undo">ひとつ戻す</button>
            <button type="button" class="chip" data-act="clear">ぜんぶ消す</button></div></div>
          ${opt.kind === 'card' ? '<p class="hint">好きなもの・よく遊ぶゲーム・ひとことなど、自由に書いてね。</p>' : ''}
        </div>
      </div>`;
    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
    const undo = [];
    const snap = () => { undo.push(ctx.getImageData(0, 0, W, H)); if (undo.length > 25) undo.shift(); };
    const blank = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      if (opt.kind === 'card') { // ノートの罫線
        ctx.strokeStyle = '#cfe0f0';
        ctx.lineWidth = 2;
        for (let y = 56; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      }
    };
    blank();
    if (opt.init && opt.init.type === 'draw' && opt.init.image) {
      const im = new Image();
      im.onload = () => { ctx.drawImage(im, 0, 0, W, H); touched = true; };
      im.src = opt.init.image;
    }
    ctx.lineCap = ctx.lineJoin = 'round';
    let lx = 0, ly = 0;
    function flood(x0, y0) {
      const img = ctx.getImageData(0, 0, W, H), d = img.data;
      const i0 = (y0 * W + x0) * 4, t = [d[i0], d[i0 + 1], d[i0 + 2]];
      const c = parseInt(color.slice(1), 16), to = [c >> 16, (c >> 8) & 255, c & 255];
      if (t.every((v, k) => Math.abs(v - to[k]) < 4)) return;
      const near = (i) => Math.abs(d[i] - t[0]) + Math.abs(d[i + 1] - t[1]) + Math.abs(d[i + 2] - t[2]) < 96;
      const seen = new Uint8Array(W * H), st = [y0 * W + x0];
      while (st.length) {
        const p = st.pop();
        if (seen[p]) continue;
        seen[p] = 1;
        const i = p * 4;
        if (!near(i)) continue;
        d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; d[i + 3] = 255;
        const x = p % W;
        if (x > 0) st.push(p - 1);
        if (x < W - 1) st.push(p + 1);
        if (p >= W) st.push(p - W);
        if (p < W * (H - 1)) st.push(p + W);
      }
      ctx.putImageData(img, 0, 0);
    }
    pointerPaint(cv, (x, y) => {
      snap();
      touched = true;
      if (tool === 'fill') { flood(Math.floor(x), Math.floor(y)); return; }
      lx = x; ly = y;
      ctx.strokeStyle = ctx.fillStyle = tool === 'eraser' ? '#ffffff' : color;
      ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fill();
    }, (x, y) => {
      if (tool === 'fill') return;
      ctx.lineWidth = size;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x, y); ctx.stroke();
      lx = x; ly = y;
    });
    const setColorUI = () => el.querySelectorAll('.sw[data-v]').forEach((s) => s.classList.toggle('on', s.dataset.v === color));
    el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tool]');
      if (t) { tool = t.dataset.tool; el.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b === t)); return; }
      const s = e.target.closest('.sw[data-v]');
      if (s) {
        color = s.dataset.v; setColorUI();
        if (tool === 'eraser') { tool = 'pen'; el.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === 'pen')); }
        return;
      }
      const a = e.target.closest('[data-act]');
      if (a && a.dataset.act === 'undo' && undo.length) ctx.putImageData(undo.pop(), 0, 0);
      if (a && a.dataset.act === 'clear') { snap(); blank(); touched = false; }
    });
    el.addEventListener('input', (e) => {
      if (e.target.matches('[data-size]')) size = +e.target.value;
      if (e.target.type === 'color') { color = e.target.value; setColorUI(); }
    });
    return {
      result() {
        if (!touched) return { empty: true, error: 'まだ何も描いてないよ' };
        return { image: opt.kind === 'card' ? shrink(cv, outW, outH, 'image/jpeg', 0.88) : shrink(cv, outW, outH, 'image/png'), meta: { type: 'draw' } };
      },
    };
  }

  /* ---------- 写真 ---------- */
  function photoMode(el, opt) {
    const W = opt.kind === 'card' ? 400 : 300, H = Math.round((W * opt.size.outH) / opt.size.outW);
    let img = null, zoom = 1, ox = 0, oy = 0;
    el.innerHTML = `
      <div class="ie-split k-${opt.kind}">
        <div class="ie-preview"><canvas class="paint photo-canvas k-${opt.kind}" width="${W}" height="${H}"></canvas></div>
        <div class="ie-controls">
          <div class="ie-row"><div class="ie-label">写真</div><div class="chips">
            <label class="chip">写真をえらぶ<input type="file" accept="image/*" hidden data-file></label>
            <label class="chip">カメラで撮る<input type="file" accept="image/*" capture="user" hidden data-file></label></div></div>
          <div class="ie-row"><div class="ie-label">大きさ</div><input type="range" class="range" min="1" max="4" step="0.01" value="1" data-zoom></div>
          <p class="hint">写真をドラッグして位置を合わせてね。写真はこの端末の中だけに保存されます。</p>
        </div>
      </div>`;
    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
    const base = () => (img ? Math.max(W / img.width, H / img.height) : 1);
    function clamp() {
      if (!img) return;
      const s = base() * zoom, w = img.width * s, h = img.height * s;
      ox = Math.min(0, Math.max(W - w, ox));
      oy = Math.min(0, Math.max(H - h, oy));
    }
    function paint() {
      ctx.fillStyle = '#f3efe4';
      ctx.fillRect(0, 0, W, H);
      if (!img) {
        ctx.fillStyle = '#8a8a96';
        ctx.font = '18px "Klee One", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('写真をえらんでね', W / 2, H / 2);
        return;
      }
      const s = base() * zoom;
      ctx.drawImage(img, ox, oy, img.width * s, img.height * s);
    }
    el.querySelectorAll('[data-file]').forEach((inp) => inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const im = new Image();
      im.onload = () => {
        img = im; zoom = 1;
        el.querySelector('[data-zoom]').value = 1;
        const s = base();
        ox = (W - im.width * s) / 2; oy = (H - im.height * s) / 2;
        paint();
      };
      im.src = URL.createObjectURL(f);
    }));
    el.querySelector('[data-zoom]').addEventListener('input', (e) => {
      if (!img) return;
      const before = base() * zoom;
      zoom = +e.target.value;
      const after = base() * zoom;
      ox = W / 2 - ((W / 2 - ox) * after) / before;
      oy = H / 2 - ((H / 2 - oy) * after) / before;
      clamp(); paint();
    });
    let sx = 0, sy = 0;
    pointerPaint(cv, (x, y) => { sx = x; sy = y; }, (x, y) => { ox += x - sx; oy += y - sy; sx = x; sy = y; clamp(); paint(); });
    paint();
    return {
      result() {
        if (!img) return { empty: true, error: '写真をえらんでね' };
        return { image: shrink(cv, opt.size.outW, opt.size.outH, 'image/jpeg', 0.85), meta: { type: 'photo' } };
      },
    };
  }

  const MODES = { draw: drawMode, photo: photoMode };

  function mount(root, { kind = 'icon', init = null, saveLabel = 'このアイコンにする', onSave, onError } = {}) {
    const opt = { kind, init, size: SIZES[kind] };
    let mode = init && init.type === 'photo' ? 'photo' : 'draw';
    root.innerHTML = `
      <div class="tabs" role="tablist">
        <button type="button" class="tab" data-mode="draw">✎ 自分で描く</button>
        <button type="button" class="tab" data-mode="photo">📷 写真</button>
      </div>
      <div class="ie-body"></div>
      ${saveLabel ? `<div class="row end"><button type="button" class="btn primary" data-save>${esc(saveLabel)}</button></div>` : ''}`;
    let body = root.querySelector('.ie-body');
    let cur = null;
    function show(k) {
      mode = k;
      root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === k));
      const fresh = body.cloneNode(false); // 前の画面のイベントを捨てる
      body.replaceWith(fresh);
      body = fresh;
      cur = MODES[k](fresh, opt);
    }
    root.querySelector('.tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (b && b.dataset.mode !== mode) show(b.dataset.mode);
    });
    const save = root.querySelector('[data-save]');
    if (save) save.addEventListener('click', () => {
      const r = cur.result();
      if (r.error) { onError && onError(r.error); return; }
      onSave(r.image, r.meta);
    });
    show(mode);
    return { result: () => cur.result() };
  }

  return { mount, defaultIcon, esc };
})();
