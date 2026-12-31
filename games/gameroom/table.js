// 表示だけを端末ごとに管理。開閉状態は対戦データに含めない。
window.TableUI = (() => {
  let tools, bar, notice;
  const opened = new Set();
  const query = new URLSearchParams(location.search);
  const joining = ['khhost', 'room', 'khwatch'].some(key => query.has(key));

  function mount(box) {
    const wrap = box.parentElement;
    bar = wrap.querySelector(':scope > .bar');
    if (!bar) return;
    tools = document.createElement('details');
    tools.className = 'table-tools';
    tools.innerHTML = '<summary>対戦設定</summary>';
    bar.before(tools);
    const counts = bar.querySelector('#kcount, #players');
    if (counts) counts.setAttribute('aria-label', '人数を変更して最初から');
    const reset = bar.querySelector('#reset');
    if (reset) reset.textContent = '最初からやり直す';
    tools.append(bar);
    const rules = wrap.querySelector(':scope > .rules');
    if (rules && document.documentElement.classList.contains('kh-stage')) {
      rules.open = false;
      rules.querySelector('summary').textContent = '詳しいルール';
    }
    notice = document.createElement('div');
    notice.className = 'table-notice';
    notice.setAttribute('role', 'status');
    wrap.querySelector('.top').after(notice);
    box.classList.add('table-connection');
    wrap.addEventListener('toggle', e => {
      const key = e.target.dataset.section;
      if (key && e.target.isConnected) {
        if (e.target.open) opened.add(key);
        else opened.delete(key);
      }
    }, true);
  }

  function connection(box, active, host, watching, setup, normal) {
    if (!tools) return;
    // 参加待ち・切断・観戦の案内は常に見える位置に残す。
    const compact = !watching && (!setup || (active && normal));
    if (compact && box.parentNode !== tools) tools.append(box);
    if (!compact && box.parentNode !== notice) notice.append(box);
    bar.hidden = watching || (active && !host);
    tools.hidden = bar.hidden && !compact;
    tools.querySelector('summary').textContent = active ? (host ? 'メンバーと対戦設定' : 'メンバー') : '対戦設定';
    const root = document.documentElement;
    root.classList.toggle('table-live', active && !watching);
    root.classList.toggle('table-joining', joining && !active);
    root.classList.toggle('table-guest', active && !host);
  }

  function section(key, label, content) {
    return `<details class="table-section" data-section="${key}"${opened.has(key) ? ' open' : ''}><summary>${label}</summary>${content}</details>`;
  }

  function history(lines, escape) {
    if (!lines.length) return '';
    const last = `<p class="last-play">${escape(lines.at(-1))}</p>`;
    return last + (lines.length > 1 ? section('history', '履歴',
      `<ol class="klog">${lines.map(t => `<li>${escape(t)}</li>`).join('')}</ol>`) : '');
  }

  function turn(p) {
    return Kit.online() && Kit.me() === p ? 'あなたの番' : `${Kit.who(p)}の番`;
  }
  return { mount, connection, section, history, turn };
})();
