/**
 * 描画
 * roomData に変化がなければ再描画をスキップし、
 * 入力欄の値とフォーカスを保持したまま DOM を差し替える。
 */

import { state } from "../core/state.js";
import { isLapComplete } from "../core/utils.js";
import { showCardZoom } from "./overlay.js";
import { sfx } from "./sound.js";
import {
  viewTop, viewHeader, viewLobby, viewInfo,
  viewRound, viewVote, viewResult
} from "./views.js";

/** 入力欄の値とフォーカスを維持したまま DOM を差し替える */
const patchApp = (app, html) => {
  const INPUT_IDS = ['player-name', 'room-id-input'];
  const saved = {};
  INPUT_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) saved[id] = el.value;
  });
  const activeId = document.activeElement?.id;

  app.innerHTML = html;

  INPUT_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && saved[id] !== undefined) el.value = saved[id];
  });
  if (activeId) {
    const el = document.getElementById(activeId);
    if (el && typeof el.focus === 'function') {
      el.focus();
      try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* noop */ }
    }
  }
};

/**
 * 新しく公開された暴露カードがあれば、全員の画面に大きく出す。
 * 一度出したタイムスタンプは state に記録し、再描画で繰り返し出さないようにする。
 */
const maybeShowReveal = () => {
  const rev = state.roomData?.lastReveal;
  if (!rev?.ts) return;
  if (rev.ts <= state.seenRevealTs) return;
  state.seenRevealTs = rev.ts;
  sfx.reveal();
  showCardZoom({
    title: rev.cardData?.title,
    desc: rev.cardData?.desc,
    owner: `${rev.playerName} の暴露カード`,
    headline: rev.sudden ? 'サドンデスの追加暴露！' : (rev.by ? `${rev.by} がめくった！` : 'カードが公開された！')
  });
};

/** フェーズが変わった瞬間だけ効果音を鳴らす */
const maybePlayPhaseSound = (phase) => {
  if (phase === state.lastPhase) return;
  const prev = state.lastPhase;
  state.lastPhase = phase;
  if (!prev) return;               // 入室直後は鳴らさない
  if (phase === 'SUDDEN') sfx.sudden();
  else if (phase === 'RESULT') sfx.result();
  else sfx.phase();
};

const renderApp = (force = false) => {
  const app = document.getElementById('app');
  if (!app) return;

  // 変化がなければ再描画しない（無駄な DOM 破棄と入力の巻き戻しを防ぐ）
  const key = state.currentRoomId && state.roomData
    ? `${state.currentRoomId}|${state.currentUser?.uid}|${state.pendingIcon ? 'icon' : 'noicon'}|${JSON.stringify(state.roomData)}`
    : `TOP|${state.currentUser?.uid}|${state.pendingIcon ? 'icon' : 'noicon'}`;
  if (!force && key === state.lastRenderKey) return;
  state.lastRenderKey = key;

  if (!state.currentRoomId || !state.roomData) {
    patchApp(app, viewTop());
    return;
  }

  const data = state.roomData;
  const myId = state.currentUser.uid;
  const players = data.players || [];
  const isHost = data.hostId === myId;
  const isJoined = players.some((p) => p.id === myId);

  let body = '';
  switch (data.phase) {
    case 'LOBBY':  body = viewLobby(players, data.hostId, isHost, isJoined); break;
    case 'INFO':   body = viewInfo(data, isHost); break;
    case 'ROUND':  body = viewRound(data, myId, isLapComplete(data), isHost, isJoined); break;
    case 'VOTE':
    case 'SUDDEN': body = viewVote(data, isHost, myId, isJoined); break;
    case 'RESULT': body = viewResult(data, isHost); break;
    default:       body = '<p class="muted center">読み込み中…</p>';
  }

  patchApp(app, `${viewHeader(data.phase, data.currentRound)}<div class="page">${body}</div>`);
  maybePlayPhaseSound(data.phase);
  maybeShowReveal();
};

export { renderApp };
