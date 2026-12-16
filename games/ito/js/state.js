/* ============================================================
   state.js : クライアント側の状態と、DB参照のヘルパ
   ============================================================ */

const state = {
  roomId: null,          // 4桁の部屋ID
  uid: null,             // 匿名ログインのUID（DBのルール用。表示には使わない）
  myId: null,            // 内部ID p_{timestamp}_{random}
  isHost: false,
  joined: false,         // players/{myId} を書き込み済みか
  isOpeningCard: false,  // openCard() の多重実行防止
  finishingRound: false, // 結果フェーズへの二重書き込み防止
  pickingTheme: false,   // お題抽選の二重実行防止
  disconnectRefs: [],    // onDisconnect を登録した参照
  syncRef: null,         // on('value') を張っている参照
  connRef: null,         // .info/connected を見張る参照
  presenceTimer: null,   // 離席の時間切れを見張るタイマー
  lastRoom: null,        // 直近に受け取った部屋のスナップショット
  pendingAvatar: null,   // 入室前に作ったアイコン（dataURL）
  currentPhase: null,    // 直前に描画したフェーズ
  editingAnswer: false,  // 回答の書き直し中か（1度だけ）
  openedIds: new Set(),  // 公開アニメを1回だけ流すための記録
  prevHearts: null       // ハートが減った瞬間の演出用
};

/** rooms/{roomId}/... への参照を作る */
function roomRef(path) {
  return db.ref('rooms/' + state.roomId + (path ? '/' + path : ''));
}

/** 内部IDを新規発行 */
function makePlayerId() {
  return 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11);
}

/** players オブジェクトを常に同じ並び（＝参加順）で配列にする */
function playerArray(players) {
  return Object.keys(players || {}).sort().map(k => players[k]);
}

/* ------------------------------------------------------------
   端末に残す入室の控え（再読み込み・回線落ちからの復帰用）
   ------------------------------------------------------------ */

function saveSession() {
  try {
    localStorage.setItem(CONFIG.SESSION_KEY, JSON.stringify({
      roomId: state.roomId, myId: state.myId, at: Date.now()
    }));
  } catch (e) { /* 保存できなくても遊べる */ }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(CONFIG.SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !s.roomId || !s.myId) return null;
    // 半日以上前の控えは使わない（別の部屋に化けるのを防ぐ）
    if (s.at && Date.now() - s.at > CONFIG.STALE_ROOM_MS) return null;
    return s;
  } catch (e) { return null; }
}

function clearSession() {
  try { localStorage.removeItem(CONFIG.SESSION_KEY); } catch (e) {}
}
