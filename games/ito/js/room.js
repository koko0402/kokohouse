/* ============================================================
   room.js : 入室 / 名前確定 / 在席管理 / 復帰 / 追放 / 画面移動
   ============================================================ */

/** 新しく入れるフェーズ（ゲーム中の乱入は防ぐ。復帰は別扱いで常に通す） */
const JOINABLE_PHASES = ['waiting', 'title'];

/* ------------------------------------------------------------
   在席（オンライン / 離席中）の判定
   　切断してもすぐには席を消さない。調べもの程度で抜けてしまわないように、
   　onDisconnect では削除ではなく「離席中」の印だけを付ける。
   ------------------------------------------------------------ */

/** online が未設定の古いデータは在席扱いにする */
function isOnline(p) { return !!p && p.online !== false; }

/** 離席してからの経過ミリ秒（在席中は0） */
function offlineFor(p, now) {
  if (isOnline(p)) return 0;
  return Math.max(0, (now || Date.now()) - (p.leftAt || 0));
}

/* ------------------------------------------------------------
   入室・部屋作成
   ------------------------------------------------------------ */

function enterRoom() {
  const input = el('roomIdInput').value.trim();
  if (!/^[0-9]{4}$/.test(input)) { alert('4桁の数字で部屋IDを入力してください'); return; }

  state.roomId = input;
  state.myId = makePlayerId();
  state.isHost = false;

  // DBは匿名ログイン済みでないと触れないので、ここで待つ
  waitForAuth().then(() => roomRef().once('value')).then(snap => {
    if (!snap.exists()) { createRoom(); return; }

    const data = snap.val() || {};
    const gameData = data.gameData || {};
    const players = data.players || {};
    const hostId = gameData.hostId;
    const hostAlive = hostId && players[hostId];

    // 放置された残骸の部屋は作り直す（部屋IDが二度と使えなくなるのを防ぐ）
    if (isStaleRoom(gameData, players, hostAlive)) {
      roomRef().remove().then(createRoom);
      return;
    }

    if (!hostAlive) {
      alert(document.body.classList.contains('from-room')
        ? 'ホストがまだ入っていません。少し待ってから「もう一度入る」を押してください。'
        : 'この部屋はホストが居ないため入室できません。\n別の部屋IDを使ってください。');
      state.roomId = null;
      return;
    }

    if (JOINABLE_PHASES.indexOf(gameData.phase || 'waiting') === -1) {
      alert('この部屋は今ゲーム中です。\n終わってから入ってください。');
      state.roomId = null;
      return;
    }

    if (Object.keys(players).length >= CONFIG.MAX_PLAYERS) {
      alert('この部屋は満員です（' + CONFIG.MAX_PLAYERS + '人）');
      state.roomId = null;
      return;
    }

    state.isHost = false;
    goToNameScreen();
  }).catch(err => {
    state.roomId = null;
    console.error(err);
    if (err && err.code === 'PERMISSION_DENIED') alert(permissionDeniedMessage());
    else alert('通信に失敗しました。電波を確認してもう一度お試しください。');
  });
}

/**
 * 部屋が「残骸」かどうか。
 * ホストが切れただけでは部屋を消さない運用にしたので、
 * 「もう誰も戻ってこない部屋」だけをここで見分けて作り直せるようにする。
 */
function isStaleRoom(gameData, players, hostAlive) {
  const createdAt = gameData.createdAt || 0;
  const now = Date.now();
  const age = now - createdAt;
  const list = playerArray(players);

  if (!createdAt) return true;                          // 作成時刻すら無い＝古い版の残骸
  if (age > CONFIG.STALE_ROOM_MS) return true;          // 半日以上前の部屋は遊び終わっている
  if (!hostAlive && list.length === 0 && age > CONFIG.EMPTY_ROOM_MS) return true;

  // 全員が猶予を超えて離席したまま＝解散済みとみなす
  if (list.length && list.every(p => offlineFor(p, now) > CONFIG.OFFLINE_GRACE_MS)) return true;
  return false;
}

function createRoom() {
  roomRef().set({
    gameData: {
      phase: 'waiting',
      theme: '',
      themeLow: '',
      themeHigh: '',
      themeBy: '',
      maxHearts: 3,
      currentHearts: 3,
      clearCount: 0,
      clearTarget: CONFIG.CLEAR_COUNT,
      themeMode: 'host',
      damageMode: 'instant',
      roundNo: 0,
      hostId: state.myId,
      createdAt: firebase.database.ServerValue.TIMESTAMP
    },
    players: {}
  }).then(() => {
    state.isHost = true;
    // 名前を入れる前に閉じられても、空の部屋が残らないようにしておく
    roomRef().onDisconnect().remove();
    state.disconnectRefs = [roomRef()];
    goToNameScreen();
  });
}

function goToNameScreen() {
  showScreen('name');
  el('displayRoomId1').textContent = state.roomId;
  refreshAvatarPreview();
}

/* ------------------------------------------------------------
   名前確定
   ------------------------------------------------------------ */

function setName() {
  const name = el('nameInput').value.trim();
  if (!name) { alert('名前を入力してください'); return; }

  roomRef().once('value').then(snap => {
    const data = snap.val();
    if (!data) { alert('部屋がなくなりました'); location.reload(); return; }

    const players = data.players || {};
    const gameData = data.gameData || {};

    if (Object.keys(players).length >= CONFIG.MAX_PLAYERS) { alert('満員です'); return; }
    if (!state.isHost && JOINABLE_PHASES.indexOf(gameData.phase || 'waiting') === -1) {
      alert('ゲームが始まってしまいました。少し待ってね。');
      return;
    }

    // 未使用の動物アイコンを割り当てる（写真・お絵かきを使わない場合の見た目）
    const used = Object.keys(players).map(k => players[k].icon);
    const free = ICONS.filter(i => used.indexOf(i) === -1);
    const icon = free.length ? free[Math.floor(Math.random() * free.length)] : ICONS[0];

    roomRef('players/' + state.myId).set({
      id: state.myId,
      name: name,
      icon: icon,
      avatar: state.pendingAvatar || null,
      number: null,
      answer: '',
      answerEdits: 0,
      isOpen: false,
      failCount: 0,
      online: true,
      lastSeen: firebase.database.ServerValue.TIMESTAMP
    }).then(() => {
      state.joined = true;
      saveSession();                 // 回線が落ちても同じ席に戻れるように控える
      setupDisconnectHandlers();
      watchConnection();
      startSync();
    });
  }).catch(err => {
    console.error(err);
    if (err && err.code === 'PERMISSION_DENIED') alert(permissionDeniedMessage());
    else alert('通信に失敗しました。もう一度お試しください。');
  });
}

/* ------------------------------------------------------------
   復帰（再読み込み・回線落ち・アプリを閉じた後）
   ------------------------------------------------------------ */

/**
 * 端末に残した控えを使って、前と同じ席に戻る。
 * ゲームの途中でも戻れる（席は残したままなので、新規入室とは扱いが違う）。
 * @returns {Promise<boolean>} 戻れたら true
 */
function resumeSession() {
  const s = loadSession();
  if (!s) return Promise.resolve(false);

  state.roomId = s.roomId;
  state.myId = s.myId;

  return waitForAuth().then(() => roomRef().once('value')).then(snap => {
    const room = snap.val();
    const me = room && room.players && room.players[state.myId];
    if (!room || !me) { forgetSession(); return false; }

    state.isHost = (room.gameData || {}).hostId === state.myId;
    state.joined = true;
    return markOnline().then(() => {
      setupDisconnectHandlers();
      watchConnection();
      startSync();
      return true;
    });
  }).catch(err => {
    console.error(err);
    forgetSession();
    return false;
  });
}

function forgetSession() {
  clearSession();
  state.roomId = null;
  state.myId = null;
  state.isHost = false;
  state.joined = false;
}

/* ------------------------------------------------------------
   在席の記録・切断予約
   ------------------------------------------------------------ */

/** 自分を「在席中」にする */
function markOnline() {
  if (!state.roomId || !state.myId) return Promise.resolve();
  return roomRef('players/' + state.myId).update({
    online: true,
    leftAt: null,
    lastSeen: firebase.database.ServerValue.TIMESTAMP
  }).catch(() => {});
}

/**
 * 切断時の予約。
 * 席は消さず「離席中」にするだけ。片付けは猶予（5分）を過ぎてから待機室で行う。
 */
function setupDisconnectHandlers() {
  if (!state.roomId || !state.myId) return;
  // 部屋を作った直後に張った「部屋ごと消す」予約は、席ができた時点で外す
  roomRef().onDisconnect().cancel().catch(() => {});

  const ref = roomRef('players/' + state.myId);
  state.disconnectRefs = [ref];
  ref.onDisconnect().update({
    online: false,
    leftAt: firebase.database.ServerValue.TIMESTAMP
  });
}

function cancelDisconnectHandlers() {
  const refs = state.disconnectRefs || [];
  state.disconnectRefs = [];
  return Promise.all(refs.map(r => r.onDisconnect().cancel().catch(() => {})));
}

/**
 * 回線の状態を見張る。
 * onDisconnect の予約は接続ごとに消えるので、つながり直すたびに張り直す。
 */
function watchConnection() {
  if (state.connRef) return;
  state.connRef = db.ref('.info/connected');
  state.connRef.on('value', snap => {
    if (!snap.val()) return;              // 切れた側の後始末はサーバの予約に任せる
    if (!state.joined || !state.roomId) return;
    setupDisconnectHandlers();
    markOnline();
  });
}

/* ------------------------------------------------------------
   ホストの引き継ぎ・離席者の片付け
   ------------------------------------------------------------ */

/**
 * ホストが猶予を過ぎても戻らないとき、いちばん先に入っていた在席者が引き継ぐ。
 * 全員が同じ判断をするので、実際に書き込むのは相続人の端末だけにする。
 */
function maybeTakeOverHost(room) {
  const gameData = room.gameData || {};
  const players = room.players || {};
  const host = players[gameData.hostId];
  if (isOnline(host)) return;

  // 席ごと消えている場合は待たずに引き継ぐ
  const goneFor = host ? offlineFor(host, Date.now()) : CONFIG.HOST_GRACE_MS + 1;
  if (goneFor < CONFIG.HOST_GRACE_MS) return;

  const heir = playerArray(players).filter(isOnline)[0];
  if (!heir || heir.id !== state.myId) return;

  roomRef('gameData/hostId').transaction(cur => {
    // 本人が戻ってきた／他の人が先に引き継いだ場合は何もしない
    if (cur && isOnline(players[cur])) return;
    return state.myId;
  });
}

/**
 * 猶予を過ぎた離席者の席を片付ける（ホストのみ）。
 * ゲーム中は席を消すと進行が壊れるので、待機室とタイトルでだけ行う。
 */
function cleanupOfflinePlayers(room) {
  if (!state.isHost) return;
  const gameData = room.gameData || {};
  const phase = gameData.phase || 'waiting';
  if (phase !== 'waiting' && phase !== 'title') return;

  const now = Date.now();
  const updates = {};
  playerArray(room.players).forEach(p => {
    if (p.id === state.myId || p.id === gameData.hostId) return;
    if (offlineFor(p, now) > CONFIG.OFFLINE_GRACE_MS) updates[p.id] = null;
  });
  if (Object.keys(updates).length) roomRef('players').update(updates);
}

/* ------------------------------------------------------------
   離脱
   ------------------------------------------------------------ */

function leaveRoom() {
  if (state.isHost) {
    if (!confirm('ホストが退出すると部屋は解散します。よろしいですか？')) return;
    cancelDisconnectHandlers()
      .then(() => roomRef().remove())
      .then(leaveRoomCompletely);
  } else {
    if (!confirm('部屋を抜けますか？')) return;
    cancelDisconnectHandlers()
      .then(() => roomRef('players/' + state.myId).remove())
      .then(() => roomRef('players').once('value'))
      .then(snap => { if (!snap.exists()) return roomRef().remove(); })
      .then(leaveRoomCompletely);
  }
}

/** 購読を切って最初の画面に戻す */
function leaveRoomCompletely() {
  if (state.syncRef) { state.syncRef.off(); state.syncRef = null; }
  if (state.connRef) { state.connRef.off(); state.connRef = null; }
  if (state.presenceTimer) { clearInterval(state.presenceTimer); state.presenceTimer = null; }
  cancelDisconnectHandlers();
  forgetSession();
  location.reload();
}

/* ------------------------------------------------------------
   ホスト操作
   ------------------------------------------------------------ */

function kickPlayer(pid, pname) {
  if (!state.isHost) return;
  if (confirm(pname + ' を追放しますか？')) {
    roomRef('players/' + pid).remove();
  }
}

function goToTitle() {
  if (!state.isHost) return;
  roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    if (Object.keys(players).length < CONFIG.MIN_PLAYERS) {
      alert(CONFIG.MIN_PLAYERS + '人以上必要です');
      return;
    }
    roomRef('gameData/phase').set('title');
  });
}

function backToWaiting() {
  if (!state.isHost) return;
  roomRef('gameData').update({
    phase: 'waiting',
    theme: '',
    themeLow: '',
    themeHigh: '',
    themeBy: '',
    clearCount: 0,
    roundNo: 0,          // 0に戻すと、次のゲームでルールを決め直せる
    currentHearts: 3,
    maxHearts: 3
  });
  resetAllPlayers();
}

/**
 * 戻り先を選ばせる。
 * prompt() はブラウザに抑制されると何も起きず「押しても無反応」になるので、
 * アプリ内のダイアログでやる。
 */
function showReturnDialog() {
  if (!state.isHost) { alert('ホストのみ操作できます'); return; }
  const m = el('returnModal');
  if (m) m.hidden = false;
}
