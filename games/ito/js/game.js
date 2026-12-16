/* ============================================================
   game.js : ゲーム進行（設定 / お題 / 回答 / カード公開 / 次の回）
   ============================================================ */

/* ------------------------------------------------------------
   ゲーム開始
   　ホストが「ゲーム開始」を押したときの入口。
   　お題の決め方が「みんなで案を出す」なら、先に proposing フェーズへ寄り道する。
   ------------------------------------------------------------ */

function startGame() {
  if (!state.isHost) return;

  const themeMode   = el('themeModeSelect').value === 'players' ? 'players' : 'host';
  const damageMode  = el('damageModeSelect').value === 'manual' ? 'manual' : 'instant';
  const maxHearts   = parseInt(el('heartSelect').value, 10) || 3;
  const clearTarget = clampClearTarget(parseInt(el('clearSelect').value, 10));

  // ホストが決めるときだけ、この場でお題が要る
  const theme = el('themeInput').value.trim();
  const low   = el('lowInput').value.trim()  || CONFIG.DEFAULT_LOW;
  const high  = el('highInput').value.trim() || CONFIG.DEFAULT_HIGH;

  roomRef().once('value').then(snap => {
    const room = snap.val() || {};
    const players = room.players || {};
    const gameData = room.gameData || {};
    if (Object.keys(players).length < CONFIG.MIN_PLAYERS) {
      alert(CONFIG.MIN_PLAYERS + '人以上必要です');
      return;
    }

    // ルールを決められるのは1回目だけ。2回目以降は前の回から持ち越す
    const isFirst = (gameData.roundNo || 0) === 0;
    const mode = isFirst ? themeMode : (gameData.themeMode || 'host');

    if (mode === 'host' && !theme) { alert('お題を入力してください'); return; }

    const settings = isFirst ? roomRef('gameData').update({
      maxHearts: maxHearts,
      currentHearts: maxHearts,
      clearTarget: clearTarget,
      themeMode: themeMode,
      damageMode: damageMode
    }) : Promise.resolve();

    return settings.then(() => {
      if (mode === 'players') return startProposing();
      return beginRound({ theme: theme, low: low, high: high });
    });
  });
}

function clampClearTarget(n) {
  if (!n || isNaN(n)) return CONFIG.CLEAR_COUNT;
  return Math.min(CONFIG.CLEAR_MAX, Math.max(CONFIG.CLEAR_MIN, n));
}

/** 連続成功の目標回数（未設定の部屋は既定の3） */
function clearTargetOf(gameData) {
  return clampClearTarget((gameData || {}).clearTarget);
}

/* ------------------------------------------------------------
   お題案（themeMode === 'players'）
   　全員がひとつ書くか、パスする。集まったらランダムで1つ採用する。
   ------------------------------------------------------------ */

/** 前の回の案を消して、案出しフェーズへ */
function startProposing() {
  if (!state.isHost) return Promise.resolve();
  return roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    const updates = { 'gameData/phase': 'proposing' };
    Object.keys(players).forEach(pid => { updates['players/' + pid + '/proposal'] = null; });
    return roomRef().update(updates);
  });
}

/** 自分のお題案を出す */
function submitProposal() {
  const theme = el('proposalInput').value.trim();
  if (!theme) { alert('お題案を入力してください（思いつかないときはパス）'); return; }
  const low  = el('proposalLow').value.trim()  || CONFIG.DEFAULT_LOW;
  const high = el('proposalHigh').value.trim() || CONFIG.DEFAULT_HIGH;
  roomRef('players/' + state.myId + '/proposal')
    .set({ theme: theme, low: low, high: high })
    .then(checkAllProposed);
}

/** 思いつかないときのパス。抽選の対象にはならない */
function passProposal() {
  roomRef('players/' + state.myId + '/proposal')
    .set({ pass: true })
    .then(checkAllProposed);
}

/** 全員そろっていたら抽選する（ホストの端末だけが書き込む） */
function checkAllProposed() {
  if (!state.isHost) return Promise.resolve();
  return roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    const list = playerArray(players);
    if (!list.length || !list.every(p => p.proposal)) return;
    return pickTheme(players);
  });
}

/** ホストのみ：まだ案を出していない人をパス扱いにして抽選へ進む */
function forceProposal() {
  if (!state.isHost) return;
  if (!confirm('まだ案を出していない人がいますが、抽選に進みますか？')) return;

  roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    const updates = {};
    Object.keys(players).forEach(pid => {
      if (!players[pid].proposal) {
        updates['players/' + pid + '/proposal'] = { pass: true };
        players[pid].proposal = { pass: true };
      }
    });
    const done = Object.keys(updates).length ? roomRef().update(updates) : Promise.resolve();
    return done.then(() => pickTheme(players));
  });
}

/** 集まった案からランダムで1つ選んで、その回を始める */
function pickTheme(players) {
  if (!state.isHost || state.pickingTheme) return Promise.resolve();
  const cands = playerArray(players).filter(p => p.proposal && !p.proposal.pass && p.proposal.theme);

  if (!cands.length) {
    // 全員パスだと選びようがないので、もう一度出してもらう
    const updates = {};
    Object.keys(players).forEach(pid => { updates[pid + '/proposal'] = null; });
    alert('全員パスでした。もう一度お題案を出してください。');
    return roomRef('players').update(updates);
  }

  state.pickingTheme = true;
  const win = cands[Math.floor(Math.random() * cands.length)];
  const done = () => { state.pickingTheme = false; };
  return beginRound({
    theme: win.proposal.theme,
    low:   win.proposal.low  || CONFIG.DEFAULT_LOW,
    high:  win.proposal.high || CONFIG.DEFAULT_HIGH,
    by:    win.name || ''
  }).then(done, done);
}

/* ------------------------------------------------------------
   その回を始める：お題を確定し、1〜100の重複しない数字を配る
   ------------------------------------------------------------ */

function beginRound(themeData) {
  return roomRef().once('value').then(snap => {
    const room = snap.val() || {};
    const players = room.players || {};
    const gameData = room.gameData || {};
    const ids = Object.keys(players);
    if (ids.length < CONFIG.MIN_PLAYERS) { alert(CONFIG.MIN_PLAYERS + '人以上必要です'); return; }

    const updates = {
      'gameData/theme':     themeData.theme,
      'gameData/themeLow':  themeData.low,
      'gameData/themeHigh': themeData.high,
      'gameData/themeBy':   themeData.by || '',
      'gameData/phase':     'answering',
      'gameData/roundNo':   (gameData.roundNo || 0) + 1
    };

    // 1〜100 から重複なしで配る
    const used = new Set();
    ids.forEach(pid => {
      let num;
      do {
        num = Math.floor(Math.random() * (CONFIG.NUMBER_MAX - CONFIG.NUMBER_MIN + 1)) + CONFIG.NUMBER_MIN;
      } while (used.has(num));
      used.add(num);
      updates['players/' + pid + '/number'] = num;
      updates['players/' + pid + '/answer'] = '';
      updates['players/' + pid + '/answerEdits'] = 0;
      updates['players/' + pid + '/isOpen'] = false;
      updates['players/' + pid + '/failCount'] = 0;
      updates['players/' + pid + '/settled'] = null;
    });

    return roomRef().update(updates);
  });
}

/* ------------------------------------------------------------
   回答（1度だけ書き直せる）
   ------------------------------------------------------------ */

function submitAnswer() {
  const answer = el('answerInput').value.trim();
  if (!answer) { alert('回答を入力してください'); return; }

  roomRef('players/' + state.myId).once('value').then(snap => {
    const me = snap.val() || {};
    const edits = me.answerEdits || 0;
    const isRewrite = !!(me.answer && me.answer !== '');
    if (isRewrite && edits >= CONFIG.ANSWER_EDIT_MAX) {
      alert('書き直せるのは1度だけです');
      state.editingAnswer = false;
      return;
    }
    const updates = { answer: answer };
    if (isRewrite) updates.answerEdits = edits + 1;
    return roomRef('players/' + state.myId).update(updates).then(() => {
      state.editingAnswer = false;
      checkAllAnswered();
    });
  });
}

/** 回答をもう一度書く（1度だけ・まだ全員そろっていないうちだけ） */
function editAnswer() {
  const players = (state.lastRoom && state.lastRoom.players) || {};
  const me = players[state.myId] || {};
  if ((me.answerEdits || 0) >= CONFIG.ANSWER_EDIT_MAX) { alert('書き直せるのは1度だけです'); return; }

  state.editingAnswer = true;
  el('answerInput').value = me.answer || '';
  renderFromLastRoom();
  el('answerInput').focus();
}

/** 全員の回答がそろっていたらカード公開へ */
function checkAllAnswered() {
  roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    const all = playerArray(players).every(p => p.answer && p.answer !== '');
    if (all) roomRef('gameData/phase').set('opening');
  });
}

/** ホストのみ：未回答の人を「(未回答)」にして先に進める */
function forceAnswer() {
  if (!state.isHost) return;
  if (!confirm('まだ回答していない人がいますが、次に進みますか？')) return;

  roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    const updates = {};
    Object.keys(players).forEach(pid => {
      if (!players[pid].answer) updates['players/' + pid + '/answer'] = '(未回答)';
    });
    updates['gameData/phase'] = 'opening';
    roomRef().update(updates);
  });
}

/* ------------------------------------------------------------
   カード公開（最重要：ダメージ判定）
   ------------------------------------------------------------ */

/** そのカードを開けるのは本人とホストだけ */
function canOpenCard(pid) {
  return state.isHost || pid === state.myId;
}

/**
 * カードをめくる。
 *
 * ■ 公開は必ず手動
 *   小さい数字が残っていても勝手には開かない。
 *   「実は自分もドボンなんだよね」というやり取りを楽しむため、1枚ずつ人がめくる。
 *   開けられるのは自分のカードとホストだけ（勝手にめくられないように）。
 *
 * ■ 「抜かされたカード」＝ドボン（settled）
 *   自分より大きい数字が先に開かれた時点で、そのカードは settled になる。
 *   どちらのモードでも settled が付く枚数は同じなので、
 *   1回で受けるダメージの合計もモードによって変わらない。
 *
 * ■ ダメージの入り方は2通り（ホストがゲーム開始時に選ぶ）
 *   instant : 開けた人が、巻き込んだ枚数ぶんまとめて受ける（従来の方式）
 *   manual  : 開けた瞬間には減らない。ドボンにされた人が自分で開けたとき −1
 */
function openCard(pid) {
  if (state.isOpeningCard) return;
  if (!canOpenCard(pid)) { alert('このカードを開けられるのは本人とホストだけです'); return; }
  state.isOpeningCard = true;

  roomRef().once('value').then(snap => {
    const room = snap.val() || {};
    const players = room.players || {};
    const mode = ((room.gameData || {}).damageMode === 'manual') ? 'manual' : 'instant';
    const target = players[pid];
    if (!target || target.isOpen) return;

    // このカードより小さくて、まだ開いていない・まだドボンになっていないカード
    const busted = playerArray(players).filter(p =>
      p.id !== pid && !p.isOpen && !p.settled &&
      typeof p.number === 'number' && p.number < target.number
    );
    // instant は巻き込んだ枚数ぶん、manual は自分がドボンなら1
    const deduction = (mode === 'manual') ? (target.settled ? 1 : 0) : busted.length;

    // 同時押しで二重にダメージが入らないよう、公開フラグはトランザクションで立てる
    return roomRef('players/' + pid + '/isOpen').transaction(cur => {
      if (cur) return;                         // 既に公開済み → undefined を返して中止
      return true;
    }).then(res => {
      if (!res.committed) return;

      const updates = {};
      updates['players/' + pid + '/failCount'] = deduction;
      // 抜かされたカードには印をつける（開くのは本人の手で）
      busted.forEach(p => { updates['players/' + p.id + '/settled'] = true; });

      return roomRef().update(updates).then(() => {
        if (deduction <= 0) return;
        // 0で止めない。マイナスまで減らして、そのまま黒いハートで表示する
        return roomRef('gameData/currentHearts').transaction(h => (typeof h === 'number' ? h : 0) - deduction);
      });
    });
  }).catch(err => {
    console.error(err);
  }).then(() => {
    state.isOpeningCard = false;
  });
}

/** 自分のカードを公開する（公開ボタン用） */
function openMyCard() {
  if (state.myId) openCard(state.myId);
}

/**
 * 全部めくり終わったので結果へ。ホストの端末だけが実行する。
 * 判定はここ（全員の開示後）で1回だけ行う。
 * ハートが0以下ならゲームオーバー。残っていれば成功として連続成功回数を +1。
 */
function finishRound(gameData) {
  if (!state.isHost || state.finishingRound) return;
  state.finishingRound = true;

  const isGameOver = (gameData.currentHearts || 0) <= 0;
  roomRef('gameData').update({
    phase: 'result',
    // ゲームオーバーのときは「何回まで続いたか」を見せたいので加算しない
    clearCount: isGameOver ? (gameData.clearCount || 0) : (gameData.clearCount || 0) + 1
  });
}

/* ------------------------------------------------------------
   次の回 / タイトルへ
   ------------------------------------------------------------ */

/** 次の回へ。ハートは減ったまま持ち越す（roundNo も進んだまま） */
function nextRound() {
  if (!state.isHost) return;
  roomRef('gameData').update({
    phase: 'title',
    theme: '',
    themeLow: '',
    themeHigh: '',
    themeBy: ''
  });
  resetAllPlayers();
}

/** ゲームを終えてタイトルへ。次のゲームではルールを決め直せる */
function backToTitle() {
  if (!state.isHost) return;
  roomRef('gameData').update({
    phase: 'title',
    theme: '',
    themeLow: '',
    themeHigh: '',
    themeBy: '',
    clearCount: 0,
    roundNo: 0,
    currentHearts: 3,
    maxHearts: 3
  });
  resetAllPlayers();
}

/** 全員の数字・回答・公開状態をリセットする */
function resetAllPlayers() {
  roomRef('players').once('value').then(snap => {
    const players = snap.val() || {};
    const updates = {};
    Object.keys(players).forEach(pid => {
      updates[pid + '/number'] = null;
      updates[pid + '/answer'] = '';
      updates[pid + '/answerEdits'] = 0;
      updates[pid + '/isOpen'] = false;
      updates[pid + '/failCount'] = 0;
      updates[pid + '/settled'] = null;
      updates[pid + '/proposal'] = null;
    });
    if (Object.keys(updates).length) roomRef('players').update(updates);
  });
}
