/**
 * ルームの購読ライフサイクル
 */

import { onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { state, saveSession } from "./state.js";
import { roomDoc } from "./room.js";
import { showNotification } from "../ui/notify.js";
import { renderApp } from "../ui/render.js";

/** ルームの購読開始 */
const joinRoomSession = async (roomId) => {
  state.currentRoomId = String(roomId).toUpperCase();
  saveSession(state.currentRoomId);
  if (state.unsubscribeRoom) { state.unsubscribeRoom(); state.unsubscribeRoom = null; }

  state.unsubscribeRoom = onSnapshot(roomDoc(state.currentRoomId), (snap) => {
    if (snap.exists()) {
      state.roomData = snap.data();
      renderApp();
    } else if (state.currentRoomId) {
      showNotification("ルームが終了しました。");
      leaveLocally();
    }
  }, () => {
    showNotification("データ同期エラーが発生しました。アクセス権限を確認してください。", "error");
  });
};

/** ローカル状態のみクリアしてトップへ戻る */
const leaveLocally = () => {
  if (state.unsubscribeRoom) { state.unsubscribeRoom(); state.unsubscribeRoom = null; }
  state.currentRoomId = null;
  state.roomData = null;
  saveSession(null);
  renderApp(true);
};

export { joinRoomSession, leaveLocally };
