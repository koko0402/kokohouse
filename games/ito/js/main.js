/* ============================================================
   main.js : イベントの配線（HTMLの data-action と関数をつなぐ）
   ============================================================ */

const ACTIONS = {
  /* 入室・部屋 */
  enterRoom: enterRoom,
  setName: setName,
  goToTitle: goToTitle,
  startGame: startGame,
  showReturnDialog: showReturnDialog,
  closeReturnDialog: closeReturnDialog,
  backToTitle: () => { closeReturnDialog(); backToTitle(); },
  backToWaiting: () => { closeReturnDialog(); backToWaiting(); },
  leaveRoom: leaveRoom,

  /* お題案 */
  submitProposal: submitProposal,
  passProposal: passProposal,
  forceProposal: forceProposal,

  /* 回答 */
  submitAnswer: submitAnswer,
  editAnswer: editAnswer,
  forceAnswer: forceAnswer,

  /* カード公開 */
  openMyCard: openMyCard,

  /* アイコン */
  pickPhoto: pickPhoto,
  openDraw: openDraw,
  resetAvatar: resetAvatar,
  editAvatar: editAvatar,

  /* お絵かきモーダル */
  drawUndo: drawUndo,
  drawClear: drawClear,
  drawCancel: drawCancel,
  drawDone: drawDone
};

(function init() {
  // data-action を持つ要素のクリックを1か所で受ける
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const fn = ACTIONS[target.dataset.action];
    if (!fn) return;
    e.preventDefault();
    fn();
  });

  // 見た目の切り替え（木目 / 桜）
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-theme-set]');
    if (!btn) return;
    applyTheme(btn.getAttribute('data-theme-set'));
  });
  initTheme();

  // 部屋IDは数字だけ
  const roomInput = el('roomIdInput');
  roomInput.addEventListener('input', () => {
    roomInput.value = roomInput.value.replace(/[^0-9]/g, '').slice(0, 4);
  });

  // Enter で次へ
  roomInput.addEventListener('keydown', e => { if (e.key === 'Enter') enterRoom(); });
  el('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') setName(); });
  el('themeInput').addEventListener('keydown', e => { if (e.key === 'Enter') el('lowInput').focus(); });
  el('proposalInput').addEventListener('keydown', e => { if (e.key === 'Enter') el('proposalLow').focus(); });

  // お題の決め方に合わせて、ホストのお題入力を出し入れする
  el('themeModeSelect').addEventListener('change', () => {
    const players = el('themeModeSelect').value === 'players';
    el('themeHostInputs').hidden = players;
    el('themePlayersNote').hidden = !players;
  });

  // 連続成功の回数を変えたら、上のチップもすぐに合わせる
  el('clearSelect').addEventListener('change', () => {
    el('clearTargetTitle').textContent = clampClearTarget(parseInt(el('clearSelect').value, 10));
  });

  // 写真選択
  el('photoInput').addEventListener('change', onPhotoSelected);

  // お題の例を薄く出しておく（画面に入るたびに引き直す）
  shuffleThemeExamples();

  // お絵かきキャンバスの準備
  initDrawTools();
  refreshAvatarPreview();
  initPetals();

  // 匿名ログインを先に始めておく（入室ボタンを押すまでに終わらせる）
  startAuth();

  // 回線が落ちた・閉じてしまった場合に備えて、同じ席へ戻れるか試す
  resumeSession();
})();

/** 桜の花びらを降らせる（動きを減らす設定の人には出さない） */
function initPetals() {
  const layer = el('petals');
  if (!layer) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const COLORS = ['#ffb3d1', '#ffc9de', '#ff9dc2', '#ffffff'];
  for (let i = 0; i < 16; i++) {
    const petal = document.createElement('div');
    petal.className = 'petal';
    petal.style.left = (Math.random() * 100).toFixed(1) + 'vw';
    petal.style.animationDuration = (9 + Math.random() * 10).toFixed(1) + 's';
    // 最初から画面のあちこちに散らばっているように、開始を過去にずらす
    petal.style.animationDelay = (-Math.random() * 19).toFixed(1) + 's';

    const inner = document.createElement('i');
    const size = 0.7 + Math.random() * 0.8;
    inner.style.width = Math.round(13 * size) + 'px';
    inner.style.height = Math.round(11 * size) + 'px';
    inner.style.background = COLORS[i % COLORS.length];
    inner.style.animationDuration = (2.2 + Math.random() * 2).toFixed(1) + 's';

    petal.appendChild(inner);
    layer.appendChild(petal);
  }
}
