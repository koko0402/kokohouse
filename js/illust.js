/*
 * イラスト箱に入れる絵を描く道具。4:3（400×300）の白い紙。
 *
 *   IllustPad.mount(要素, { onSave(dataURL) })   描くらん
 *   IllustPad.fromFile(file) → Promise<dataURL>   写真や画像を 4:3 に切りぬいて小さくする
 *
 * オンラインで送るので、1枚 30KB くらいまでの JPEG にする。
 */
window.IllustPad = (function () {
  'use strict';
  const W = 400, H = 300, MAX = 30000;
  const INKS = ['#2b2b3a', '#ffffff', '#d64541', '#f08a5d', '#f6c344', '#7bbf5a', '#3a8f5c', '#4f86c6', '#7b5ea7', '#e9a3c9', '#8d6e63', '#fde3cf'];

  function shrink(cv) {
    let q = 0.75, d = cv.toDataURL('image/jpeg', q);
    while (d.length > MAX && q > 0.25) { q -= 0.1; d = cv.toDataURL('image/jpeg', q); }
    return d;
  }

  function fromFile(file) {
    return new Promise((ok, ng) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
        // まんなかを 4:3 で切りぬく
        const r = W / H;
        let sw = img.width, sh = img.height;
        if (sw / sh > r) sw = sh * r; else sh = sw / r;
        x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
        URL.revokeObjectURL(url);
        ok(shrink(c));
      };
      img.onerror = () => { URL.revokeObjectURL(url); ng(new Error('画像を読めなかった')); };
      img.src = url;
    });
  }

  function mount(root, opt) {
    root.innerHTML = `
      <div class="ill-pad">
        <canvas class="ill-cv" width="${W}" height="${H}"></canvas>
        <div class="ill-tools">
          <div class="swatches">${INKS.map((c, i) => `<button type="button" class="sw${i ? '' : ' on'}" style="--c:${c}" data-c="${c}" aria-label="色"></button>`).join('')}
            <label class="sw sw-custom" aria-label="ほかの色"><input type="color" value="#2b2b3a" data-color></label></div>
          <div class="chips">
            <button type="button" class="chip" data-s="3">細</button><button type="button" class="chip on" data-s="7">中</button><button type="button" class="chip" data-s="16">太</button>
            <button type="button" class="chip" data-tool="eraser">けしゴム</button><button type="button" class="chip" data-tool="undo">ひとつ戻す</button><button type="button" class="chip" data-tool="clear">ぜんぶ消す</button>
          </div>
          <div class="row"><button type="button" class="btn primary" data-save>イラスト箱に入れる</button></div>
        </div>
      </div>`;
    const cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
    let color = INKS[0], size = 7, erase = false, down = false, lx = 0, ly = 0, touched = false;
    const undo = [];
    const blank = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); touched = false; };
    blank();
    ctx.lineCap = ctx.lineJoin = 'round';
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]; };
    cv.addEventListener('pointerdown', (e) => {
      down = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault();
      undo.push(ctx.getImageData(0, 0, W, H)); if (undo.length > 25) undo.shift();
      [lx, ly] = pos(e); touched = true;
      ctx.fillStyle = erase ? '#fff' : color;
      ctx.beginPath(); ctx.arc(lx, ly, (erase ? size * 2.5 : size) / 2, 0, Math.PI * 2); ctx.fill();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!down) return;
      const [x, y] = pos(e);
      ctx.strokeStyle = erase ? '#fff' : color; ctx.lineWidth = erase ? size * 2.5 : size;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x, y); ctx.stroke();
      lx = x; ly = y;
    });
    const up = () => { down = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.c) { color = b.dataset.c; erase = false; root.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); root.querySelector('[data-tool="eraser"]').classList.remove('on'); }
      if (b.dataset.s) { size = +b.dataset.s; root.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); }
      if (b.dataset.tool === 'eraser') { erase = !erase; b.classList.toggle('on', erase); }
      if (b.dataset.tool === 'undo' && undo.length) ctx.putImageData(undo.pop(), 0, 0);
      if (b.dataset.tool === 'clear') { undo.push(ctx.getImageData(0, 0, W, H)); blank(); }
      if (b.dataset.save !== undefined) {
        if (!touched) { opt.toast && opt.toast('まだ何も描いてないよ', 'ng'); return; }
        if (opt.onSave(shrink(cv)) !== false) { undo.length = 0; blank(); }
      }
    });
    root.querySelector('[data-color]').addEventListener('input', (e) => { color = e.target.value; erase = false; });
  }

  return { mount, fromFile, W, H };
})();
