/**
 * アプリケーション状態（単一の可変オブジェクトとして共有する）
 */

export const state = {
  currentUser: null,
  currentRoomId: null,
  roomData: null,
  unsubscribeRoom: null,
  isActionLocked: false,
  lastRenderKey: null,

  /** ロビーで選んだアイコン（data URL）。参加時に Firestore へ送る */
  pendingIcon: null,
  /** 大きく表示済みの lastReveal.ts。同じ公開で二重に出さないための記録 */
  seenRevealTs: 0,
  /** 効果音を鳴らす判定用に、直前に描画したフェーズを覚えておく */
  lastPhase: null
};

const SESSION_KEY = "sus_game_room_id";
const saveSession = (roomId) => {
  try {
    if (roomId) localStorage.setItem(SESSION_KEY, roomId);
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* プライベートモード等では無視 */ }
};
const loadSession = () => {
  try { return localStorage.getItem(SESSION_KEY); } catch (e) { return null; }
};

export { SESSION_KEY, saveSession, loadSession };
