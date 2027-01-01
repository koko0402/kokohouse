/**
 * エントリポイント
 * 認証の開始、離脱処理の登録、イベント委譲の設定を行う。
 */

import { signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { auth } from "./firebase.js";
import { state, saveSession, loadSession } from "./core/state.js";
import { roomDoc, handlePlayerLeave } from "./core/room.js";
import { joinRoomSession } from "./core/session.js";
import { secureAction, handleAction } from "./core/actions.js";
import { compressImageFile } from "./core/utils.js";
import { ICON_SIZE } from "./core/constants.js";
import { khRoomId, khAutoJoin } from "./kokohouse.js";
import { renderApp } from "./ui/render.js";
import { showNotification } from "./ui/notify.js";
import { closeOverlay, showCardZoom, showPlayerDetail, showDrawPad } from "./ui/overlay.js";
import { sfx, unlock, isMuted, setMuted } from "./ui/sound.js";

onAuthStateChanged(auth, async (user) => {
  if (user) {
    state.currentUser = user;
    // kokohouse の部屋から来たときは、その部屋に自動で入る
    if (khRoomId) {
      try { if (await khAutoJoin(user)) return; } catch (e) { console.error(e); }
      renderApp(true);
      return;
    }
    const savedRoomId = loadSession();
    if (savedRoomId) {
      const snap = await getDoc(roomDoc(savedRoomId)).catch(() => null);
      if (snap && snap.exists()) { await joinRoomSession(savedRoomId); return; }
      saveSession(null);
    }
    renderApp(true);
  } else {
    state.currentUser = null;
    try {
      await signInAnonymously(auth);
    } catch (e) {
      const el = document.getElementById('loading-text');
      if (el) el.textContent = "認証エラーが発生しました。インターネット接続を確認してください。";
    }
  }
});

// NOTE: beforeunload 中の非同期処理はブラウザが完了を待たないため、
// タブを閉じた際の離脱反映は「ベストエフォート」です。
// 確実に抜けたい場合は画面の「退出」ボタンを使ってください。
window.addEventListener("beforeunload", () => {
  if (state.currentRoomId && state.currentUser) handlePlayerLeave(state.currentRoomId, state.currentUser.uid);
});

const appRoot = document.getElementById('app');
const overlayRoot = document.getElementById('overlay');

// ブラウザは操作なしに音を鳴らせないので、最初の操作で AudioContext を起こす
['pointerdown', 'keydown'].forEach((ev) =>
  document.addEventListener(ev, unlock, { once: true, capture: true }));

/* ── オーバーレイ：どこを押しても閉じる（手書きパッドの中身は除く） ── */
overlayRoot.addEventListener('click', (e) => {
  if (overlayRoot.classList.contains('is-pad') && e.target.closest('.pad')) return;
  closeOverlay();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOverlay(); });

/* ── アプリ本体のクリック委譲 ─────────────────────── */
appRoot.addEventListener('click', (e) => {
  // カード・事件・被害者情報の拡大表示
  const zoom = e.target.closest('[data-zoom-title]');
  if (zoom) {
    showCardZoom({
      title: zoom.dataset.zoomTitle,
      desc: zoom.dataset.zoomDesc,
      owner: zoom.dataset.zoomOwner || ''
    });
    return;
  }

  // プレイヤーのキャラ設定
  const detail = e.target.closest('[data-detail-player]');
  if (detail) {
    const p = (state.roomData?.players || []).find((x) => x.id === detail.dataset.detailPlayer);
    showPlayerDetail(p);
    return;
  }

  // 効果音のオン/オフ
  if (e.target.closest('#btn-mute')) {
    const next = setMuted(!isMuted());
    const el = document.getElementById('btn-mute');
    if (el) el.textContent = next ? '🔇' : '🔊';
    if (!next) sfx.phase();
    return;
  }

  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled || !appRoot.contains(btn)) return;
  const { action, targetPlayer, cardId, voteTarget } = btn.dataset;
  if (action === 'KH_AGAIN') { location.reload(); return; }
  if (action === 'EXPOSE_CARD') sfx.flip();
  if (action === 'VOTE_FOR') sfx.vote();
  secureAction(() => handleAction(action, { targetPlayer, cardId, voteTarget }));
});

appRoot.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'room-id-input') {
    e.preventDefault();
    secureAction(() => handleAction('JOIN_EXISTING'));
  } else if (e.target.id === 'player-name') {
    e.preventDefault();
    secureAction(() => handleAction('JOIN_GAME'));
  }
});

/* ── アイコン設定（写真 / 手書き） ─────────────────── */

const applyIcon = (dataUrl) => {
  state.pendingIcon = dataUrl;
  const img = document.getElementById('icon-preview');
  const hint = document.querySelector('.setup-preview-hint');
  if (img) {
    img.src = dataUrl || '';
    img.classList.toggle('is-empty', !dataUrl);
  }
  if (hint) hint.classList.toggle('is-hidden', Boolean(dataUrl));
};

appRoot.addEventListener('click', (e) => {
  if (e.target.closest('#btn-pick-photo')) {
    document.getElementById('icon-file')?.click();
  } else if (e.target.closest('#btn-draw')) {
    showDrawPad(applyIcon);
  } else if (e.target.closest('#btn-clear-icon')) {
    applyIcon(null);
  }
});

/* ── kokohouse のアイコンを最初から入れておく ───────── */
const useKhIcon = async () => {
  if (!window.KH) return;
  const url = await window.KH.smallIcon(ICON_SIZE);
  if (url) applyIcon(url);
};
if (window.KH && window.KH.me()?.icon) useKhIcon();
appRoot.addEventListener('click', (e) => {
  if (e.target.closest('#btn-kh-icon')) useKhIcon();
});

appRoot.addEventListener('change', async (e) => {
  if (e.target.id !== 'icon-file') return;
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    applyIcon(await compressImageFile(file));
  } catch (err) {
    showNotification(err.message || "画像を読み込めませんでした。", "error");
  } finally {
    e.target.value = '';
  }
});
