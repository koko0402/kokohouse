/* ============================================================
   avatar.js : アイコン作成（写真を選ぶ / 自分で描く）
   　作ったアイコンは 160x160 の JPEG dataURL にして
   　players/{playerId}/avatar に保存する。
   ============================================================ */

/* ---------- 共通 ---------- */

/**
 * アイコンを差し替える。入室前は state に保持し、入室後は DB にも書く。
 * @param {string|null} dataUrl null ならデフォルトの動物アイコンに戻す
 */
function setAvatar(dataUrl) {
  state.pendingAvatar = dataUrl;
  refreshAvatarPreview();
  // まだ players に自分を書き込んでいない間に書くと、
  // 名前もアイコンも無い中途半端なプレイヤーができてしまう
  if (state.joined) {
    roomRef('players/' + state.myId + '/avatar').set(dataUrl || null);
  }
}

function resetAvatar() { setAvatar(null); }

function refreshAvatarPreview() {
  const box = el('avatarPreview');
  if (!box) return;
  box.innerHTML = '';
  if (state.pendingAvatar) {
    const img = document.createElement('img');
    img.src = state.pendingAvatar;
    img.alt = '';
    box.appendChild(img);
  } else {
    const span = document.createElement('span');
    span.className = 'avatar-emoji';
    span.textContent = '🙂';
    box.appendChild(span);
  }
}

/** 待機室からアイコンを変更する（写真 or お絵かきを選ぶ） */
function editAvatar() {
  if (confirm('写真を使いますか？\n\nOK → 写真を選ぶ\nキャンセル → 自分で描く')) {
    pickPhoto();
  } else {
    openDraw();
  }
}

/* ---------- 写真から作る ---------- */

function pickPhoto() {
  const input = el('photoInput');
  input.value = '';   // 同じファイルを続けて選んでも change が発火するように
  input.click();
}

function onPhotoSelected(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (!/^image\//.test(file.type)) { alert('画像ファイルを選んでください'); return; }

  loadImage(file)
    .then(img => setAvatar(toSquareDataUrl(img)))
    .catch(() => alert('この画像は読み込めませんでした'));
}

/** File → ImageBitmap or HTMLImageElement */
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const useObjectUrl = () => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load error')); };
      img.src = url;
    };
    if (window.createImageBitmap) {
      // 写真の回転情報（EXIF）を反映させる
      createImageBitmap(file, { imageOrientation: 'from-image' })
        .then(resolve)
        .catch(useObjectUrl);
    } else {
      useObjectUrl();
    }
  });
}

/** 中央を正方形に切り取って CONFIG.AVATAR_SIZE に縮小し dataURL にする */
function toSquareDataUrl(img) {
  const size = CONFIG.AVATAR_SIZE;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const w = img.width, h = img.height;
  const side = Math.min(w, h);
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  return encodeJpeg(cv);
}

/** DBに載せるので、大きすぎたら画質を落として詰める */
function encodeJpeg(canvas) {
  let quality = 0.82;
  let url = canvas.toDataURL('image/jpeg', quality);
  while (url.length > CONFIG.AVATAR_MAX_BYTES && quality > 0.35) {
    quality -= 0.12;
    url = canvas.toDataURL('image/jpeg', quality);
  }
  return url;
}

/* ---------- 自分で描く ---------- */

const draw = {
  ctx: null,
  color: '#17130f',
  size: 14,
  drawing: false,
  history: [],
  HISTORY_MAX: 10,
  COLORS: ['#17130f', '#ffffff', '#e5202b', '#ff8a3d', '#ffd24a',
           '#3fbf5f', '#3d9bff', '#8b5cf6', '#ff8fc8', '#8b5a2b'],
  SIZES: [6, 14, 30]
};

function initDrawTools() {
  const canvas = el('drawCanvas');
  draw.ctx = canvas.getContext('2d');
  draw.ctx.lineCap = 'round';
  draw.ctx.lineJoin = 'round';

  // 色パレット
  const palette = el('drawPalette');
  draw.COLORS.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (c === draw.color ? ' is-active' : '');
    b.style.background = c;
    b.title = (c === '#ffffff') ? '白（消しゴム代わり）' : '';
    b.onclick = () => {
      draw.color = c;
      palette.querySelectorAll('.swatch').forEach(s => s.classList.remove('is-active'));
      b.classList.add('is-active');
    };
    palette.appendChild(b);
  });

  // 太さ
  const sizes = el('drawSizes');
  draw.SIZES.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'size-btn' + (s === draw.size ? ' is-active' : '');
    const dot = document.createElement('i');
    const d = Math.max(4, Math.round(s * 0.6));
    dot.style.width = d + 'px';
    dot.style.height = d + 'px';
    b.appendChild(dot);
    b.onclick = () => {
      draw.size = s;
      sizes.querySelectorAll('.size-btn').forEach(x => x.classList.remove('is-active'));
      b.classList.add('is-active');
    };
    sizes.appendChild(b);
  });

  // 描画（マウス・指・ペン共通）
  canvas.addEventListener('pointerdown', onDrawStart);
  canvas.addEventListener('pointermove', onDrawMove);
  canvas.addEventListener('pointerup', onDrawEnd);
  canvas.addEventListener('pointercancel', onDrawEnd);
  canvas.addEventListener('pointerleave', onDrawEnd);
}

function canvasPos(e) {
  const canvas = el('drawCanvas');
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * canvas.width / r.width,
    y: (e.clientY - r.top) * canvas.height / r.height
  };
}

function onDrawStart(e) {
  e.preventDefault();
  pushHistory();
  draw.drawing = true;
  el('drawCanvas').setPointerCapture(e.pointerId);
  const p = canvasPos(e);
  const ctx = draw.ctx;
  ctx.strokeStyle = draw.color;
  ctx.fillStyle = draw.color;
  ctx.lineWidth = draw.size;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  // 点を打っただけでも描けるように
  ctx.arc(p.x, p.y, draw.size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
}

function onDrawMove(e) {
  if (!draw.drawing) return;
  e.preventDefault();
  const p = canvasPos(e);
  draw.ctx.lineTo(p.x, p.y);
  draw.ctx.stroke();
}

function onDrawEnd(e) {
  if (!draw.drawing) return;
  draw.drawing = false;
  draw.ctx.closePath();
  const canvas = el('drawCanvas');
  if (e.pointerId !== undefined && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
}

function pushHistory() {
  const canvas = el('drawCanvas');
  draw.history.push(draw.ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (draw.history.length > draw.HISTORY_MAX) draw.history.shift();
}

function drawUndo() {
  const img = draw.history.pop();
  if (img) draw.ctx.putImageData(img, 0, 0);
}

function drawClear() {
  pushHistory();
  const canvas = el('drawCanvas');
  draw.ctx.fillStyle = '#ffffff';
  draw.ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function openDraw() {
  const canvas = el('drawCanvas');
  draw.history = [];
  draw.ctx.fillStyle = '#ffffff';
  draw.ctx.fillRect(0, 0, canvas.width, canvas.height);
  // 前のアイコンがあれば下敷きにする（描き直しやすい）
  if (state.pendingAvatar) {
    const img = new Image();
    img.onload = () => draw.ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = state.pendingAvatar;
  }
  el('drawModal').hidden = false;
}

function drawCancel() { el('drawModal').hidden = true; }

function drawDone() {
  const src = el('drawCanvas');
  const size = CONFIG.AVATAR_SIZE;
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(src, 0, 0, size, size);
  setAvatar(encodeJpeg(out));
  el('drawModal').hidden = true;
}
