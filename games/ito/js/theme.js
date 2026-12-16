/* ============================================================
   theme.js : 見た目の切り替え
   　部屋で共有せず、端末ごとに localStorage へ保存する。既定は木目（1）。
   　※ちらつき防止のため、最初のクラス付与だけは index.html の
   　　<head> にあるインラインスクリプトが担当する（THEMES と同じ並びにすること）。
   ============================================================ */

const THEME_KEY = 'ito-theme';

/* ボタンには並び順の番号（1〜5）だけを出す。
   name は押したときの吹き出しと読み上げ用、color はスマホのブラウザ枠の色。 */
const THEMES = {
  wood:      { name: '木目',     color: '#c99b62' },
  sakura:    { name: '桜',       color: '#ffb7d3' },
  komorebi:  { name: '木漏れ日', color: '#cdc3ad' },
  stage:     { name: '舞台',     color: '#8f170a' },
  ichimatsu: { name: '市松',     color: '#f4d5bc' }
};

/** 1始まりの番号。THEMES の並び順がそのまま見た目の番号になる */
function themeNumber(name) {
  return Object.keys(THEMES).indexOf(name) + 1;
}

/** 保存されている見た目（未設定・読めない場合は木目） */
function currentTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES[saved] ? saved : 'wood';
  } catch (e) {
    return 'wood';   // プライベートモード等で localStorage が使えない場合
  }
}

/** 見た目を適用して保存する */
function applyTheme(name) {
  const theme = THEMES[name] ? name : 'wood';
  const root = document.documentElement;
  Object.keys(THEMES).forEach(k => root.classList.toggle('theme-' + k, k === theme));

  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* 保存できなくても見た目は変わる */ }

  // 選択中のボタンに印をつける（画面ごとに複数置いてあるので全部更新する）
  document.querySelectorAll('[data-theme-set]').forEach(btn => {
    btn.classList.toggle('is-active', btn.getAttribute('data-theme-set') === theme);
  });

  // スマホのブラウザ枠の色も合わせる
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEMES[theme].color);
}

/** ボタンの文字を THEMES の並び順から作る（HTMLと二重管理にしない） */
function labelThemeButtons() {
  document.querySelectorAll('[data-theme-set]').forEach(btn => {
    const key = btn.getAttribute('data-theme-set');
    if (!THEMES[key]) return;
    const no = themeNumber(key);
    btn.textContent = String(no);
    btn.title = '見た目' + no + '（' + THEMES[key].name + '）';
    btn.setAttribute('aria-label', btn.title);
  });
}

function initTheme() {
  labelThemeButtons();
  applyTheme(currentTheme());
}
