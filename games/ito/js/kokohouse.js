/* ============================================================
   kokohouse.js : kokohouse の中で遊ぶときの追加
   　・数字をかくす（となりの人にうっかり見られないように）
   　・お題箱からお題をひく（〇〇 は部屋にいる人の名前になる）
   　・kokohouse のアイコンと名前をそのまま使う
   　kokohouse のデータは ../../js/kh-bridge.js（KH）から読む。
   ============================================================ */

/* ---------- 数字をかくす ----------
   ON のあいだ、自分の数字は ●● になる。数字のところを押しているあいだだけ見える。
   一度えらんだら端末に残す。まだえらんでいなければ、kokohouse の「近く」から来たときだけ ON。 */
const HIDE_KEY = 'ito-hide-number';
const secrets = {};

function hideNumber() {
  try {
    const v = localStorage.getItem(HIDE_KEY);
    if (v !== null) return v === '1';
  } catch (e) { /* 読めなくても遊べる */ }
  return new URLSearchParams(location.search).get('mode') === 'near';
}

/** sync.js から呼ぶ。数字は覚えておいて、かくすかどうかはここで決める */
function setSecret(id, value) {
  secrets[id] = String(value);
  paintSecrets();
}

function paintSecrets() {
  const on = hideNumber();
  Object.keys(secrets).forEach(id => {
    const e = el(id);
    if (!e) return;
    const v = secrets[id];
    const box = e.closest('[data-secret-box]');
    const peek = box && box.classList.contains('is-peek');
    const masked = on && v !== '??' && !peek;
    e.textContent = masked ? '●●' : v;
    e.classList.toggle('is-masked', masked);
  });
  document.querySelectorAll('[data-secret-box]').forEach(b => b.classList.toggle('is-hiding', on));
  document.querySelectorAll('[data-hide-label]').forEach(b => {
    b.textContent = on ? '🙈 数字をかくす：ON' : '👁 数字をかくす：OFF';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('[data-secret-note]').forEach(n => {
    n.textContent = on ? '押しているあいだだけ見えるよ' : '他の人には見せないでね';
  });
}

function toggleHideNumber() {
  try { localStorage.setItem(HIDE_KEY, hideNumber() ? '0' : '1'); } catch (e) {}
  paintSecrets();
}

function stopPeek() {
  const on = document.querySelectorAll('.is-peek');
  if (!on.length) return;
  on.forEach(b => b.classList.remove('is-peek'));
  paintSecrets();
}

document.addEventListener('pointerdown', e => {
  const box = e.target.closest('[data-secret-box]');
  if (!box || !hideNumber() || e.target.closest('button')) return;
  box.classList.add('is-peek');
  paintSecrets();
});
['pointerup', 'pointercancel', 'blur'].forEach(t => window.addEventListener(t, stopPeek));
document.addEventListener('visibilitychange', stopPeek);
// 長押しで出るメニュー（コピーなど）を出さない
document.addEventListener('contextmenu', e => {
  if (e.target.closest('[data-secret-box]')) e.preventDefault();
});

/* ---------- お題箱 ---------- */
function roomNames() {
  const players = (state.lastRoom && state.lastRoom.players) || {};
  return playerArray(players).map(p => p.name).filter(Boolean);
}

function drawOdai(ids) {
  if (!window.KH) return;
  const t = KH.pick('ito', roomNames(), el(ids[0]).value);
  if (!t) { alert('お題箱が空っぽです'); return; }
  el(ids[0]).value = t.theme.slice(0, 40);
  el(ids[1]).value = t.low.slice(0, 12);
  el(ids[2]).value = t.high.slice(0, 12);
}

/* ---------- kokohouse のアイコンと名前 ---------- */
function useKhIcon() {
  if (!window.KH) return;
  KH.smallIcon(CONFIG.AVATAR_SIZE).then(url => { if (url) setAvatar(url); });
}

function khPrefill() {
  const me = window.KH && KH.me();
  if (!me) return Promise.resolve(false);
  const name = el('nameInput');
  if (!name.value) name.value = me.name.slice(0, 12);
  el('khIconBtn').hidden = !me.icon;
  if (state.pendingAvatar || !me.icon) return Promise.resolve(true);
  return KH.smallIcon(CONFIG.AVATAR_SIZE).then(url => { if (url) setAvatar(url); return true; });
}

// 名前の画面に来たら、kokohouse の名前とアイコンを先に入れておく。
// kokohouse の部屋から来たときは、そのまま「決定」まで進める
let khAuto = false;
const goToNameScreenOriginal = goToNameScreen;
goToNameScreen = function () {
  goToNameScreenOriginal();
  khPrefill().then(ok => {
    if (khAuto && ok && el('nameInput').value.trim()) { khAuto = false; setName(); }
  });
};

/* ---------- kokohouse の部屋から来たとき（?khroom=1234&khhost=1） ----------
   ホストは部屋を作って入る。ほかの人は、ホストが入るのを待ってから入る。 */
function khAutoJoin() {
  const q = new URLSearchParams(location.search);
  const id = q.get('khroom');
  if (!/^[0-9]{4}$/.test(id || '')) return;
  const host = q.get('khhost') === '1';
  el('roomIdInput').value = id;
  const hint = document.querySelector('#screen-enter .hint');
  const say = t => { if (hint) hint.textContent = t; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  waitForAuth().then(async () => {
    // 再読みこみで同じ部屋にもどれたなら、何もしない
    for (let i = 0; i < 25 && state.roomId && !state.joined; i++) await sleep(200);
    if (state.joined) return;
    khAuto = true;
    if (host) { say('部屋を作ってるよ…'); enterRoom(); return; }
    say('ホストが部屋に入るのを待ってるよ…');
    for (let i = 0; i < 40; i++) {
      const snap = await db.ref('rooms/' + id).once('value').catch(() => null);
      const data = snap && snap.val();
      const g = data && data.gameData;
      if (g && data.players && data.players[g.hostId]) { enterRoom(); return; }
      await sleep(1500);
    }
    khAuto = false;
    say('ホストが見つからなかったよ。「入室する」を押して入ってね');
  });
}

Object.assign(ACTIONS, {
  toggleHideNumber: toggleHideNumber,
  useKhIcon: useKhIcon,
  drawOdaiHost: () => drawOdai(['themeInput', 'lowInput', 'highInput']),
  drawOdaiProposal: () => drawOdai(['proposalInput', 'proposalLow', 'proposalHigh'])
});

// kokohouse のデータが読めるときだけ、お題箱のボタンを出す
if (window.KH && KH.odai('ito').length) {
  document.querySelectorAll('[data-kh-only]').forEach(b => { b.hidden = false; });
}
paintSecrets();
khAutoJoin();
