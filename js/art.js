/*
 * 絵の部品（SVG）。外から画像を持ってこないで、ここで描く。
 *  Art.nav[name]   … アイコン（ランチャー風の画面で使う）
 *  Art.house       … ロゴの家
 *  Art.hero        … ホームの大きな絵
 *  Art.thumb(game) … ゲームのカードの絵（ゲームごとに描き分け。知らないゲームは文字1つ）
 */
window.Art = (function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const nav = {
    title: line('<path d="M3.5 11 12 3.8l8.5 7.2"/><path d="M5.5 9.6V20h4.8v-5.6h3.4V20h4.8V9.6"/>'),
    games: line('<path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.5 2.5a2.8 2.8 0 0 1-4.9 1.2L14.4 15H9.6L8 17.1a2.8 2.8 0 0 1-4.9-1.2l-.5-2.5A4.5 4.5 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3"/><circle cx="15.6" cy="11.2" r=".6" fill="currentColor"/><circle cx="17.4" cy="13" r=".6" fill="currentColor"/>'),
    friends: line('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.4-3.4 2.8-5.4 6-5.4s5.6 2 6 5.4"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.2 14.3c2.6-.2 4.5 1.5 4.8 4.4"/>'),
    settings: line('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>'),
    bell: line('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4z"/><path d="M10 20.5a2.1 2.1 0 0 0 4 0"/>'),
    plus: line('<path d="M12 5v14M5 12h14"/>'),
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    profile: line('<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c.6-4 3.6-6.2 7.5-6.2s6.9 2.2 7.5 6.2"/>'),
  };

  const house = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 23 24 7l19 16"/><path d="M10 19v21h28V19"/><path d="M20 40V29h8v11"/><path d="M33 13V8h4v8.5"/></svg>`;

  // 夕方の丘の上の小さな家（オリジナルの絵）
  const hero = `<svg class="hero-art" viewBox="0 0 800 260" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="hs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9db5d3"/><stop offset=".55" stop-color="#e9c3a8"/><stop offset="1" stop-color="#f6dcb6"/></linearGradient>
      <linearGradient id="hshade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2d3a4d" stop-opacity=".55"/><stop offset=".55" stop-color="#2d3a4d" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="800" height="260" fill="url(#hs)"/>
    <circle cx="590" cy="150" r="52" fill="#fbe6bd" opacity=".9"/>
    <g fill="#fff" opacity=".55"><ellipse cx="180" cy="60" rx="60" ry="14"/><ellipse cx="225" cy="50" rx="38" ry="12"/><ellipse cx="660" cy="52" rx="50" ry="11"/><ellipse cx="420" cy="38" rx="34" ry="8"/></g>
    <path d="M0 190 C120 150 230 160 330 182 S560 150 800 170 V260 H0Z" fill="#a9bd9a"/>
    <path d="M0 215 C160 185 300 196 430 210 S640 186 800 200 V260 H0Z" fill="#8eab82"/>
    <path d="M0 240 C200 222 420 232 800 226 V260 H0Z" fill="#7d9b72"/>
    <g fill="#6c8c66"><circle cx="455" cy="168" r="20"/><circle cx="478" cy="160" r="24"/><circle cx="742" cy="170" r="22"/><circle cx="765" cy="178" r="16"/></g>
    <g fill="#5f7f5a"><circle cx="420" cy="182" r="15"/><circle cx="715" cy="186" r="14"/></g>
    <g>
      <path d="M548 128 L610 84 L672 128 Z" fill="#8c5d42"/>
      <rect x="558" y="126" width="104" height="70" fill="#d4a679"/>
      <rect x="558" y="126" width="104" height="6" fill="#b98a61"/>
      <rect x="644" y="92" width="12" height="24" fill="#8c5d42"/>
      <rect x="600" y="160" width="22" height="36" rx="2" fill="#7a5138"/>
      <rect x="570" y="144" width="20" height="18" rx="2" fill="#fbe3ae"/>
      <rect x="632" y="144" width="20" height="18" rx="2" fill="#fbe3ae"/>
      <path d="M580 144v18M570 153h20M642 144v18M632 153h20" stroke="#b98a61" stroke-width="2"/>
      <path d="M611 196 C600 215 585 228 560 244" stroke="#e8d2a8" stroke-width="9" fill="none" stroke-linecap="round"/>
    </g>
    <rect width="800" height="260" fill="url(#hshade)"/>
  </svg>`;

  // ゲームごとの小さな絵
  const T = {
    ito: `<rect width="160" height="100" fill="#f4dfe4"/>
      <g font-family="Zen Maru Gothic, sans-serif" font-weight="700" font-size="20" text-anchor="middle" fill="#c0566f">
        <g transform="rotate(-14 80 120)"><rect x="40" y="24" width="34" height="50" rx="5" fill="#fff" stroke="#d98a9e" stroke-width="2"/><text x="57" y="56">12</text></g>
        <g><rect x="63" y="20" width="34" height="50" rx="5" fill="#fff" stroke="#d98a9e" stroke-width="2"/><text x="80" y="52">57</text></g>
        <g transform="rotate(14 80 120)"><rect x="86" y="24" width="34" height="50" rx="5" fill="#fff" stroke="#d98a9e" stroke-width="2"/><text x="103" y="56">93</text></g>
      </g>
      <path d="M44 86 C70 92 92 92 116 86" stroke="#c0566f" stroke-width="2" fill="none" stroke-dasharray="3 4"/>`,
    barricade: (() => {
      let s = '<rect width="160" height="100" fill="#f2e4d4"/>';
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) s += `<rect x="${41 + x * 16}" y="${11 + y * 16}" width="13" height="13" rx="2" fill="${y === 0 ? '#ecc3bd' : y === 4 ? '#c7d5e6' : '#e6d2bb'}"/>`;
      return s + '<rect x="56" y="40" width="29" height="3" rx="1.5" fill="#8c5d42"/><rect x="102" y="43" width="3" height="29" rx="1.5" fill="#8c5d42"/><rect x="40" y="56" width="29" height="3" rx="1.5" fill="#8c5d42"/>'
        + '<circle cx="79.5" cy="17.5" r="5" fill="#5a7fa8"/><circle cx="79.5" cy="81.5" r="5" fill="#d0645a"/>';
    })(),
    connections: (() => {
      let s = '<rect width="160" height="100" fill="#dfe8f1"/>';
      const R = '#d0645a', W = '#ffffff';
      s += `<path d="M56 22V46M88 46V70M72 34H104M40 58H72" stroke="${R}" stroke-width="5" stroke-linecap="round"/>`;
      s += `<path d="M56 34H88M104 58H120M72 70V82" stroke="${W}" stroke-width="5" stroke-linecap="round"/>`;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) {
        const cx = 40 + x * 16, cy = 22 + y * 12 * 1.0;
        s += `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${(x + y) % 2 ? W : R}" stroke="#9aaec4" stroke-width="${(x + y) % 2 ? 1 : 0}"/>`;
      }
      return s;
    })(),
    'kieru-sanmoku': `<rect width="160" height="100" fill="#e2eedb"/>
      <path d="M68 16v68M92 16v68M44 40h72M44 64h72" stroke="#55604f" stroke-width="3" stroke-linecap="round"/>
      <g fill="none" stroke="#5a7fa8" stroke-width="4"><circle cx="56" cy="28" r="7" opacity=".28"/><circle cx="80" cy="52" r="7"/><circle cx="104" cy="76" r="7"/></g>
      <g stroke="#d0645a" stroke-width="4" stroke-linecap="round"><path d="M98 22l12 12M110 22 98 34"/><path d="M50 70l12 12M62 70 50 82"/></g>`,
    wakka: (() => {
      let s = '<rect width="160" height="100" fill="#2f4a3a"/><rect x="44" y="6" width="88" height="88" rx="10" fill="#c09160"/>';
      const ring = (x, y, r, c, w) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
      for (let i = 0; i < 9; i++) s += `<circle cx="${59 + (i % 3) * 29}" cy="${21 + Math.floor(i / 3) * 29}" r="12.5" fill="#8a5c30"/>`;
      s += ring(59, 21, 4, '#e4572e', 3) + ring(88, 50, 7.5, '#e4572e', 2.6) + ring(117, 79, 11, '#e4572e', 2.4);
      s += ring(88, 21, 11, '#2f6fde', 2.4) + ring(59, 79, 7.5, '#e8b10e', 2.6) + ring(117, 21, 4, '#3a9d5d', 3) + ring(117, 21, 11, '#3a9d5d', 2.4);
      return s;
    })(),
    kakushi: `<rect width="160" height="100" fill="#2b2340"/>
      <g transform="rotate(-8 60 50)"><rect x="40" y="22" width="34" height="50" rx="5" fill="#f7f1e3" stroke="#c99a3a" stroke-width="2"/><text x="57" y="56" font-family="Zen Maru Gothic, sans-serif" font-size="26" font-weight="700" text-anchor="middle" fill="#3a2d1c">4</text></g>
      <g transform="rotate(7 100 50)"><rect x="84" y="24" width="34" height="50" rx="5" fill="#5b4a8a" stroke="#8f7fc4" stroke-width="2"/><text x="101" y="58" font-family="Zen Maru Gothic, sans-serif" font-size="24" font-weight="700" text-anchor="middle" fill="#e8e0ff">?</text></g>`,
    'what-about-you': `<rect width="160" height="100" fill="#2e2d35"/>
      <g opacity=".22" fill="#e8dccb"><rect x="14" y="16" width="26" height="34" rx="3"/><rect x="120" y="50" width="26" height="34" rx="3"/></g>
      <circle cx="74" cy="46" r="22" fill="#3c3b45" stroke="#e8dccb" stroke-width="5"/>
      <path d="M90 62 112 84" stroke="#e8dccb" stroke-width="8" stroke-linecap="round"/>
      <text x="74" y="56" font-family="Zen Maru Gothic, sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#e0675d">?</text>`,
  };

  function thumb(g, cls = '') {
    const inner = T[g.id] || `<rect width="160" height="100" fill="${esc(g.color || '#8a8478')}"/>
      <text x="80" y="64" font-family="Zen Maru Gothic, sans-serif" font-size="40" font-weight="700" text-anchor="middle" fill="#fff">${esc(g.mark || g.title[0])}</text>`;
    return `<div class="thumb ${cls}"><svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg></div>`;
  }

  return { nav, house, hero, thumb };
})();
