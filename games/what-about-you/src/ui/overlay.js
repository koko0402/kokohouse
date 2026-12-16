/**
 * オーバーレイ（カード拡大 / キャラ詳細 / 手書きパッド）
 *
 * ・暴露カードが初めて公開された時は、全員の画面に自動で大きく出す
 * ・公開済みカード・事件・被害者情報はクリックでいつでも拡大できる
 * ・どれもクリック（または Esc）ですぐ閉じる
 */

import { esc, splitTrait, canvasToIcon } from "../core/utils.js";

const el = (id) => document.getElementById(id);

/* ── 汎用オーバーレイ ───────────────────────────────── */

const closeOverlay = () => {
  const ov = el('overlay');
  if (!ov) return;
  ov.classList.add('is-hidden');
  ov.innerHTML = '';
};

const openOverlay = (innerHtml, extraClass = '') => {
  const ov = el('overlay');
  if (!ov) return;
  ov.className = `overlay ${extraClass}`.trim();
  ov.innerHTML = innerHtml;
  ov.classList.remove('is-hidden');
};

/** 暴露カードなどを大きく表示する */
const showCardZoom = ({ title, desc, owner, headline }) => {
  openOverlay(`
    <div class="zoom">
      ${headline ? `<p class="zoom-headline">${esc(headline)}</p>` : ''}
      ${owner ? `<p class="zoom-owner">${esc(owner)}</p>` : ''}
      <p class="zoom-title">${esc(title)}</p>
      <p class="zoom-desc">${esc(desc)}</p>
      <p class="zoom-hint">タップで閉じる</p>
    </div>
  `, 'overlay is-zoom');
};

/** プレイヤーのキャラ設定を表示する */
const showPlayerDetail = (player) => {
  if (!player) return;
  const { body, phrase } = splitTrait(player.trait?.desc);
  openOverlay(`
    <div class="zoom zoom-detail">
      <p class="zoom-owner">${esc(player.name)}</p>
      <p class="zoom-title">${esc(player.character?.name || '？？？')}</p>
      <p class="zoom-meta">${esc(player.character?.desc || '')}</p>
      ${player.trait ? `
        <div class="zoom-trait">
          <p class="zoom-trait-name">${esc(player.trait.name)}</p>
          <p class="zoom-trait-body">${esc(body)}</p>
          ${phrase ? `<p class="zoom-trait-phrase">口癖：「${esc(phrase)}」</p>` : ''}
        </div>` : '<p class="zoom-desc">まだ配役されていません。</p>'}
      <p class="zoom-hint">タップで閉じる</p>
    </div>
  `, 'overlay is-zoom');
};

/* ── 手書きパッド ───────────────────────────────────── */

/**
 * 手書きでアイコンを描く。決定すると data URL を onDone に渡す。
 * ポインタイベントで統一しているので、マウスでも指でも描ける。
 */
const showDrawPad = (onDone) => {
  openOverlay(`
    <div class="pad" role="dialog" aria-label="手書きアイコン">
      <p class="pad-title">アイコンを描く</p>
      <canvas id="pad-canvas" class="pad-canvas" width="320" height="320"></canvas>
      <div class="pad-tools">
        <button type="button" id="pad-clear" class="btn btn-ghost btn-sm">消す</button>
        <button type="button" id="pad-cancel" class="btn btn-ghost btn-sm">やめる</button>
        <button type="button" id="pad-ok" class="btn btn-primary btn-sm">これにする</button>
      </div>
    </div>
  `, 'overlay is-pad');

  const canvas = el('pad-canvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#111111';

  let drawing = false;
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
    ctx.stroke();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  });
  const stop = () => { drawing = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', stop);

  el('pad-clear').addEventListener('click', () => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });
  el('pad-cancel').addEventListener('click', closeOverlay);
  el('pad-ok').addEventListener('click', () => {
    const data = canvasToIcon(canvas);
    closeOverlay();
    onDone(data);
  });
};

export { openOverlay, closeOverlay, showCardZoom, showPlayerDetail, showDrawPad };
