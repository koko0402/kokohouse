// 手札を持つ4作品の対戦画面。対戦データには表示状態を追加しない。
const Desk = (() => {
  const symbols = {
    board: 'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v5H3z M14 15h7v5h-7z',
    cards: 'M8 4h12v17H8z M5 18 2 5l3-.7 M14 9l2 3-2 3-2-3z',
    history: 'M4 5v5h5 M4 10a8.5 8.5 0 1 1 2 8 M12 7v5l3 2',
    tools: 'M3 7h5m4 0h9M3 17h10m4 0h4 M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    rules: 'M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14',
    count: 'M7 4h12v16H7z M4 17 2 6l2-.5'
  };
  const icon = key => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[key]}"/></svg>`;
  // 相手の札は枚数だけ使う。公開された札は各ゲームの場で表示する。
  function opponents(S, me, badge = () => '') {
    const people = Kit.range(S.n).filter(i => i !== me);
    return `<div class="opponents">${people.map(i => {
      const active = S.pick ? S.pick[i] === null : S.p === i;
      const count = S.hand[i].length;
      return `<div class="rival${active ? ' playing' : ''}">
        <div class="rival-label">${Kit.who(i)}${badge(i)}</div>
        ${S.out?.[i] ? '<span>脱落</span>' : `<span class="held" aria-label="手札${count}枚">${icon('count')}${count}</span>`}
      </div>`;
    }).join('')}</div>`;
  }
  function stack(card, count) {
    return `<div class="stack"><div class="pile">${count ? card : ''}</div><span>山札 <b>${count}</b></span></div>`;
  }
  function record(lines, escape) {
    return lines.length ? TableUI.section('history', '履歴', `<ol class="klog">${lines.map(t => `<li>${escape(t)}</li>`).join('')}</ol>`) : '';
  }
  function last(lines, escape) {
    return lines.length ? `<p class="desk-event">${escape(lines.at(-1))}</p>` : '';
  }

  // 詳細は既存の開閉要素を使い、一度に一つだけ開く。
  function mount() {
    const wrap = document.querySelector('.wrap'), game = wrap?.querySelector('#game');
    if (!game) return;
    const nav = document.createElement('nav');
    nav.className = 'desk-nav';
    nav.setAttribute('aria-label', '対戦メニュー');
    wrap.append(nav);
    const labels = { board: '場の札', cards: '札一覧', history: '履歴', tools: '設定', rules: '遊び方' };
    function sections() {
      return {
        board: game.querySelector(':scope > [data-section="board"]'),
        cards: game.querySelector(':scope > details.rules'),
        history: game.querySelector(':scope > [data-section="history"]'),
        tools: wrap.querySelector(':scope > .table-tools:not([hidden])'),
        rules: wrap.querySelector(':scope > .rules:not([style*="display: none"])')
      };
    }
    const buttons = {};
    for (const key of Object.keys(labels)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.panel = key;
      button.innerHTML = icon(key) + '<span></span>';
      buttons[key] = button;
      nav.append(button);
    }
    // 配信で手札を描き直しても、開いている一覧を閉じない。
    const initial = sections();
    let expanded = Object.keys(labels).find(key => initial[key]?.open);
    function update() {
      const panels = sections();
      if (!panels[expanded]) expanded = undefined;
      for (const [key, panel] of Object.entries(panels)) {
        const button = buttons[key];
        button.hidden = !panel;
        if (!panel) continue;
        if (panel.open !== (expanded === key)) panel.open = expanded === key;
        if (!panel.id) panel.id = 'desk-' + key;
        panel.classList.add('desk-panel');
        const label = key === 'rules' && document.documentElement.classList.contains('kh-stage') ? labels.cards : key === 'tools' && document.documentElement.classList.contains('table-guest') ? 'メンバー' : labels[key];
        if (button.lastElementChild.textContent !== label) button.lastElementChild.textContent = label;
        button.setAttribute('aria-controls', panel.id);
        button.setAttribute('aria-expanded', String(panel.open));
      }
    }
    nav.addEventListener('click', e => {
      const button = e.target.closest('[data-panel]');
      if (!button) return;
      const panels = sections(), panel = panels[button.dataset.panel];
      if (!panel) return;
      const show = !panel.open;
      expanded = show ? button.dataset.panel : undefined;
      update();
      if (show) nav.scrollIntoView({block: 'start'});
    });
    // 自分の選択で増えた操作だけを画面内へ。相手の操作や履歴の更新では動かさない。
    let follow = false;
    game.addEventListener('click', e => {
      follow = !!e.target.closest('[data-a^="sel:"],[data-a^="tgt:"],[data-hide],[data-card],[data-slot],[data-pick],[data-with]');
    }, true);
    const observer = new MutationObserver(changes => {
      update();
      if (!follow || !changes.some(c => c.target === game)) return;
      follow = false;
      const choices = game.querySelectorAll('.personal-hand > :is(.choices,.guess), .panel > [data-act]');
      const last = choices[choices.length - 1];
      if (!last) return;
      const delta = Math.ceil(last.getBoundingClientRect().bottom + 10 - innerHeight);
      if (delta > 0) window.scrollBy({top:delta, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    });
    observer.observe(game, {childList:true});
    const tools = wrap.querySelector('.table-tools');
    if (tools) observer.observe(tools, {attributes:true, attributeFilter:['hidden']});
    wrap.addEventListener('toggle', e => { if (e.target.classList.contains('desk-panel')) update(); }, true);
    update();
  }
  document.addEventListener('DOMContentLoaded', mount);
  return { opponents, stack, last, record };
})();
