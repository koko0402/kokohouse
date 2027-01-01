/*
 * 絵の部品（SVG）。外から画像を持ってこないで、ここで描く。
 *  Art.nav[name]   … アイコン（ランチャー風の画面で使う）
 *  Art.house       … ロゴの家
 *  Art.hero        … ホームの大きな絵
 *  Art.thumb(game) … ゲームのカードの絵（icon の画像。ないゲームは文字1つ）
 */
window.Art = (function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const nav = {
    book: line('<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>'),
    idea: line('<path d="M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8zM10 21h4M10 10l2 2 2-2M12 12v5"/>'),
    link: line('<path d="M9 15l6-6M8 9l-3 3a5 5 0 0 0 7 7l3-3M16 15l3-3a5 5 0 0 0-7-7L9 8"/>'),
    title: line('<path d="M3.5 11 12 3.8l8.5 7.2"/><path d="M5.5 9.6V20h4.8v-5.6h3.4V20h4.8V9.6"/>'),
    games: line('<path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.5 2.5a2.8 2.8 0 0 1-4.9 1.2L14.4 15H9.6L8 17.1a2.8 2.8 0 0 1-4.9-1.2l-.5-2.5A4.5 4.5 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3"/><circle cx="15.6" cy="11.2" r=".6" fill="currentColor"/><circle cx="17.4" cy="13" r=".6" fill="currentColor"/>'),
    friends: line('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.4-3.4 2.8-5.4 6-5.4s5.6 2 6 5.4"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.2 14.3c2.6-.2 4.5 1.5 4.8 4.4"/>'),
    settings: line('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>'),
    bell: line('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4z"/><path d="M10 20.5a2.1 2.1 0 0 0 4 0"/>'),
    plus: line('<path d="M12 5v14M5 12h14"/>'),
    online: line('<path d="M2.5 9.5a14 14 0 0 1 19 0M5.8 13a9 9 0 0 1 12.4 0M9 16.4a4.4 4.4 0 0 1 6 0"/><circle cx="12" cy="19.6" r=".8" fill="currentColor"/>'),
    phone: line('<rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18.6h3"/>'),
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
  function thumb(g, cls = '') {
    if (g.icon) return `<div class="thumb ${cls}"><img src="${esc(g.icon.wide)}" alt="" loading="lazy"></div>`;
    const inner = `<rect width="160" height="100" fill="${esc(g.color || '#8a8478')}"/>
      <text x="80" y="64" font-family="Zen Maru Gothic, sans-serif" font-size="40" font-weight="700" text-anchor="middle" fill="#fff">${esc(g.mark || g.title[0])}</text>`;
    return `<div class="thumb ${cls}"><svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg></div>`;
  }

  return { nav, house, hero, thumb };
})();
