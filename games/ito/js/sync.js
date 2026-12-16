/* ============================================================
   sync.js : rooms/{roomId} を購読して、フェーズごとに画面を更新する
   ============================================================ */

function startSync() {
  state.syncRef = roomRef();
  state.syncRef.on('value', snap => applyRoom(snap.val()));

  // 「離席してから何分たったか」は時間で変わるので、定期的にも見直す
  if (state.presenceTimer) clearInterval(state.presenceTimer);
  state.presenceTimer = setInterval(() => {
    if (state.lastRoom) applyRoom(state.lastRoom, true);
  }, CONFIG.PRESENCE_TICK_MS);
}

/** 直近のスナップショットで描き直す（回答の書き直しなど、画面だけ変えたいとき） */
function renderFromLastRoom() {
  if (state.lastRoom) applyRoom(state.lastRoom, true);
}

function applyRoom(room, isTick) {
  /* ---- 部屋が無くなった / 追放された などの検知 ---- */
  if (!room) {
    alert('ホストが退出したため部屋は解散しました');
    leaveRoomCompletely();
    return;
  }
  if (!room.players || !room.players[state.myId]) {
    alert('部屋から退出しました（追放されたか、部屋が解散しました）');
    leaveRoomCompletely();
    return;
  }
  state.lastRoom = room;

  const gameData = room.gameData || {};
  const players = room.players || {};

  if (Object.keys(players).length === 0) {
    roomRef().remove();
    return;
  }

  const phase = gameData.phase || 'waiting';
  const isNewPhase = (state.currentPhase !== phase) && !isTick;
  const iAmHost = (gameData.hostId === state.myId);
  state.isHost = iAmHost;

  // ホストが戻らないときは引き継ぐ。離席が長すぎる席は待機室で片付ける
  maybeTakeOverHost(room);
  cleanupOfflinePlayers(room);

  /* ---- 画面の更新 ---- */

  if (phase !== 'opening') state.finishingRound = false;
  if (phase !== 'answering') state.editingAnswer = false;
  if (isNewPhase && phase !== 'opening' && phase !== 'result') state.openedIds.clear();

  el('displayRoomId2').textContent = state.roomId;
  showScreen(phase);
  renderHostAway(players, gameData, iAmHost);

  if (phase === 'waiting')   renderWaiting(players, gameData, iAmHost);
  if (phase === 'title')     renderTitle(gameData, iAmHost, isNewPhase);
  if (phase === 'proposing') renderProposing(players, gameData, iAmHost, isNewPhase);
  if (phase === 'answering') renderAnswering(players, gameData, iAmHost, isNewPhase);
  if (phase === 'opening')   renderOpening(players, gameData, isNewPhase);
  if (phase === 'result')    renderResult(players, gameData, iAmHost);

  el('backBtn').hidden  = !iAmHost || phase === 'waiting';
  el('leaveBtn').hidden = false;
}

/* ------------------------------------------------------------
   ホスト離席中の帯
   ------------------------------------------------------------ */
function renderHostAway(players, gameData, iAmHost) {
  const bar = el('hostAwayBar');
  const host = players[gameData.hostId];
  const away = !iAmHost && !isOnline(host);
  bar.hidden = !away;
  if (away) {
    bar.textContent = 'ホスト（' + ((host && host.name) || '？') + '）が離席中です…'
      + ' 戻らないときは自動でホストが交代します';
  }
}

/* ------------------------------------------------------------
   waiting
   ------------------------------------------------------------ */
function renderWaiting(players, gameData, iAmHost) {
  renderPlayerList(players, gameData.hostId);
  el('waitingHostBtn').hidden = !iAmHost;
  clearCardCache('cardList');
  clearCardCache('resultCards');
}

/* ------------------------------------------------------------
   title
   ------------------------------------------------------------ */
function renderTitle(gameData, iAmHost, isNewPhase) {
  const target = clearTargetOf(gameData);
  el('clearCountTitle').textContent = gameData.clearCount || 0;
  el('titleHostForm').hidden = !iAmHost;
  el('titleWait').hidden = iAmHost;

  // ルールを決められるのは1回目だけ。2回目以降は残りHPを見せる
  const isFirstRound = (gameData.roundNo || 0) === 0;
  el('ruleSetting').hidden = !isFirstRound;
  el('heartStatus').hidden = isFirstRound;
  if (!isFirstRound) {
    renderHearts('heartsTitle', gameData.currentHearts, gameData.maxHearts, false);
  }

  // 次の回に入るたびに前のお題を消して、例も引き直す
  if (isNewPhase && iAmHost) {
    shuffleThemeExamples(['themeInput']);
    el('themeInput').value = '';
    el('lowInput').value = '';
    el('highInput').value = '';
    if (isFirstRound) {
      el('heartSelect').value = String(gameData.maxHearts || 3);
      el('clearSelect').value = String(target);
      el('themeModeSelect').value = gameData.themeMode || 'host';
      el('damageModeSelect').value = gameData.damageMode || 'instant';
    }
  }

  // 設定中のホストには、今選んでいる回数をそのまま見せる（チップとプルダウンが食い違わないように）
  syncClearTargetChip(iAmHost && isFirstRound, target);

  // 2回目以降はお題の決め方が固定なので、お題入力の出し方もそれに合わせる
  const themeMode = isFirstRound ? el('themeModeSelect').value : (gameData.themeMode || 'host');
  el('themeHostInputs').hidden = (themeMode === 'players');
  el('themePlayersNote').hidden = (themeMode !== 'players');
}

/** 連続成功のチップの分母を更新する。設定中はプルダウンの値を優先する */
function syncClearTargetChip(editable, stored) {
  const shown = editable ? clampClearTarget(parseInt(el('clearSelect').value, 10)) : stored;
  el('clearTargetTitle').textContent = shown;
}

/* ------------------------------------------------------------
   proposing : みんなでお題案を出す
   ------------------------------------------------------------ */
function renderProposing(players, gameData, iAmHost, isNewPhase) {
  const list = playerArray(players);
  const me = players[state.myId] || {};
  const done = !!me.proposal;

  if (isNewPhase) {
    shuffleThemeExamples(['proposalInput']);
    el('proposalInput').value = '';
    el('proposalLow').value = '';
    el('proposalHigh').value = '';
  }

  el('proposalForm').hidden = done;
  el('proposalWait').hidden = !done;
  el('proposalEcho').textContent = done
    ? (me.proposal.pass ? 'パスしました' : me.proposal.theme)
    : '';

  const readyCount = list.filter(p => p.proposal).length;
  el('proposalCount').textContent = readyCount + ' / ' + list.length;
  el('forceProposalBtn').hidden = !iAmHost || readyCount >= list.length;

  // 全員の案がすろったら抽選する（ホストの端末だけが書き込む）
  if (iAmHost && list.length && readyCount >= list.length) pickTheme(players);
}

/* ------------------------------------------------------------
   answering
   ------------------------------------------------------------ */
function renderAnswering(players, gameData, iAmHost, isNewPhase) {
  setTheme('themeAnswering', 'scaleAnswering', gameData, 'byAnswering');

  const me = players[state.myId] || {};
  setSecret('myNumber', (me.number === null || me.number === undefined) ? '??' : me.number);

  if (isNewPhase) { el('answerInput').value = ''; state.editingAnswer = false; }

  const answered = !!(me.answer && me.answer !== '');
  const editing = answered && state.editingAnswer;
  el('answerSection').hidden = answered && !editing;
  el('answerWait').hidden = !answered || editing;
  el('myAnswerEcho').textContent = me.answer || '';
  el('answerSubmitBtn').textContent = editing ? '書き直して送信' : '送信';

  // 書き直せるのは1度だけ
  const canEdit = answered && !editing && (me.answerEdits || 0) < CONFIG.ANSWER_EDIT_MAX;
  el('editAnswerBtn').hidden = !canEdit;
  el('editUsedNote').hidden = !answered || editing || canEdit;

  const allAnswered = playerArray(players).every(p => p.answer && p.answer !== '');
  el('forceAnswerBtn').hidden = !iAmHost || allAnswered;
}

/* ------------------------------------------------------------
   opening
   ------------------------------------------------------------ */
function renderOpening(players, gameData, isNewPhase) {
  // 前の回から持ち越したハートを基準にして、減った分だけ演出する
  if (isNewPhase) { state.openedIds.clear(); state.prevHearts = gameData.currentHearts; }

  setTheme('themeOpening', 'scaleOpening', gameData, 'byOpening');
  renderHearts('heartsOpening', gameData.currentHearts, gameData.maxHearts, true);
  state.prevHearts = gameData.currentHearts;

  const list = playerArray(players);
  renderCards('cardList', list, { onOpen: openCard, canOpen: canOpenCard, showTags: true });

  const me = players[state.myId] || {};
  const mine = (me.number === null || me.number === undefined) ? '??' : me.number;
  setSecret('myNumberOpening', mine);

  // 自分のカードを公開するボタン
  const myOpen = !!me.isOpen;
  el('revealMyBtn').hidden = myOpen;
  el('myOpenedNote').hidden = !myOpen;

  // ドボン（自分より大きい数字が先に開かれた）なら本人にだけ知らせる
  const manual = (gameData.damageMode === 'manual');
  const iAmDobon = !!me.settled && !myOpen;
  el('dobonNotice').hidden = !iAmDobon;
  if (iAmDobon) {
    el('dobonText').textContent = manual
      ? 'ドボンです！あなたが公開すると HP が 1 減ります。公開してください。'
      : 'ドボンです！ダメージは計上済みなので、あなたのカードを公開してください。';
  }

  // 全部めくれたら結果へ（ホストの端末だけが書き込む）
  if (list.length > 0 && list.every(p => p.isOpen)) finishRound(gameData);
}

/* ------------------------------------------------------------
   result
   ------------------------------------------------------------ */
function renderResult(players, gameData, iAmHost) {
  const hearts = (typeof gameData.currentHearts === 'number') ? gameData.currentHearts : 0;
  const clearCount = gameData.clearCount || 0;
  const target = clearTargetOf(gameData);
  // 判定は全員の開示後にここで見るだけ。ハートが0以下ならゲームオーバー
  const isGameOver = hearts <= 0;
  const isClear = !isGameOver && clearCount >= target;

  const msg = el('resultMsg');
  msg.className = 'result-message outline';
  if (isGameOver)   { msg.textContent = 'ゲームオーバー'; msg.classList.add('is-over'); }
  else if (isClear) { msg.textContent = 'クリア！🎉';     msg.classList.add('is-clear'); }
  else              { msg.textContent = '成功！';         msg.classList.add('is-success'); }

  document.body.classList.toggle('is-gameover', isGameOver);

  setTheme('resultTheme', 'scaleResult', gameData, 'byResult');
  renderHearts('heartsResult', hearts, gameData.maxHearts, false);
  el('clearCountResult').textContent = clearCount;
  el('clearTargetResult').textContent = target;

  // 数字の小さい順に並べて答え合わせ。
  // この画面に来るのは全員が開いてからだが、万が一開いていないカードが
  // 残っていたら数字は出さず、並び順からも推測されないよう最後に回す
  const sorted = playerArray(players).slice().sort((a, b) => {
    if (!a.isOpen !== !b.isOpen) return a.isOpen ? -1 : 1;
    return (a.number || 0) - (b.number || 0);
  });
  renderCards('resultCards', sorted, { showTags: true });

  const btns = el('resultBtns');
  btns.innerHTML = '';
  if (!iAmHost) {
    const note = document.createElement('div');
    note.className = 'result-note';
    note.textContent = 'ホストの操作を待っています…';
    btns.appendChild(note);
    return;
  }
  if (isGameOver) {
    const note = document.createElement('div');
    note.className = 'result-note';
    note.textContent = 'ハートが尽きました（' + clearCount + '回連続成功まで）';
    btns.appendChild(note);
    btns.appendChild(makeBtn('タイトルへ', 'btn-primary', backToTitle));
  } else if (isClear) {
    const note = document.createElement('div');
    note.className = 'result-note';
    note.textContent = target + '回連続成功！おめでとう！';
    btns.appendChild(note);
    btns.appendChild(makeBtn('タイトルへ', 'btn-primary', backToTitle));
  } else {
    btns.appendChild(makeBtn('次の回へ', 'btn-primary', nextRound));
    btns.appendChild(makeBtn('やめてタイトルへ', 'btn-ghost btn-mini', backToTitle));
  }
}

function makeBtn(label, cls, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + cls;
  b.textContent = label;
  b.onclick = fn;
  return b;
}
