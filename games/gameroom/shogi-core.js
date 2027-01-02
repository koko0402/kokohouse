// 将棋と5五将棋で使う中身。Shogi.start({ id, title, size, setup, zone }) で始める。
// こまは { o: 0先手/1後手, k: 'K','R','B','G','S','N','L','P', pr: 成ってる }
const Shogi = (() => {
  const KANJI = { K: ['玉', '王'], R: '飛', B: '角', G: '金', S: '銀', N: '桂', L: '香', P: '歩' };
  const PROM = { R: '龍', B: '馬', S: '全', N: '圭', L: '杏', P: 'と' };
  const CAN_PROM = ['R', 'B', 'S', 'N', 'L', 'P'];
  const GOLD = [[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1]];
  const KING = [[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1],[-1,1],[1,1]];
  // 先手から見た動き（上が前）
  function steps(pc) {
    if (pc.pr && pc.k !== 'R' && pc.k !== 'B') return { one: GOLD, run: [] };
    switch (pc.k) {
      case 'K': return { one: KING, run: [] };
      case 'G': return { one: GOLD, run: [] };
      case 'S': return { one: [[0,-1],[-1,-1],[1,-1],[-1,1],[1,1]], run: [] };
      case 'N': return { one: [[-1,-2],[1,-2]], run: [] };
      case 'L': return { one: [], run: [[0,-1]] };
      case 'P': return { one: [[0,-1]], run: [] };
      case 'R': return { one: pc.pr ? [[-1,-1],[1,-1],[-1,1],[1,1]] : [], run: [[0,-1],[0,1],[-1,0],[1,0]] };
      case 'B': return { one: pc.pr ? [[0,-1],[0,1],[-1,0],[1,0]] : [], run: [[-1,-1],[1,-1],[-1,1],[1,1]] };
    }
  }
  function start(cfg) {
    const N = cfg.size, ZONE = cfg.zone;
    const at = (x, y) => (x >= 0 && x < N && y >= 0 && y < N ? y * N + x : -1);
    const xy = i => [i % N, Math.floor(i / N)];
    const inZone = (o, y) => (o === 0 ? y < ZONE : y >= N - ZONE);
    // この先動けなくなる場所（成らないといけない）
    const dead = (pc, y) => !pc.pr && ((pc.k === 'P' || pc.k === 'L') && (pc.o ? y === N - 1 : y === 0) || pc.k === 'N' && (pc.o ? y >= N - 2 : y <= 1));
    function targets(b, i) {
      const pc = b[i], [x, y] = xy(i), f = pc.o ? -1 : 1, st = steps(pc), out = [];
      st.one.forEach(([dx, dy]) => { const j = at(x + dx * f, y + dy * f); if (j >= 0 && (!b[j] || b[j].o !== pc.o)) out.push(j); });
      st.run.forEach(([dx, dy]) => { let k = 1, j = at(x + dx * f, y + dy * f); while (j >= 0) { if (b[j]) { if (b[j].o !== pc.o) out.push(j); break; } out.push(j); k++; j = at(x + dx * f * k, y + dy * f * k); } });
      return out;
    }
    const kingOf = (b, o) => b.findIndex(c => c && c.o === o && c.k === 'K');
    const checked = (b, o) => { const k = kingOf(b, o); return k >= 0 && b.some((c, i) => c && c.o !== o && targets(b, i).includes(k)); };
    function apply(S, m) {
      const b = S.b.slice(), hand = S.hand.map(h => ({ ...h }));
      if (m.drop) { b[m.t] = { o: S.p, k: m.drop, pr: false }; hand[S.p][m.drop]--; }
      else {
        const pc = { ...b[m.f] };
        if (b[m.t]) { const k = b[m.t].k; hand[S.p][k] = (hand[S.p][k] || 0) + 1; }
        if (m.pr) pc.pr = true;
        b[m.t] = pc; b[m.f] = null;
      }
      return { b, hand };
    }
    function moves(S, o, noMateCheck) {
      const out = [], b = S.b;
      b.forEach((c, i) => {
        if (!c || c.o !== o) return;
        const [, fy] = xy(i);
        targets(b, i).forEach(t => {
          const [, ty] = xy(t), can = !c.pr && CAN_PROM.includes(c.k) && (inZone(o, fy) || inZone(o, ty));
          if (!dead(c, ty)) out.push({ f: i, t, pr: false });
          if (can) out.push({ f: i, t, pr: true });
        });
      });
      Object.entries(S.hand[o]).forEach(([k, n]) => {
        if (!n) return;
        for (let t = 0; t < N * N; t++) {
          if (b[t]) continue;
          const [x, y] = xy(t);
          if (dead({ o, k, pr: false }, y)) continue;
          if (k === 'P' && b.some((c, j) => c && c.o === o && c.k === 'P' && !c.pr && j % N === x)) continue; // 二歩
          out.push({ drop: k, t });
        }
      });
      return out.filter(m => {
        const T = apply({ ...S, p: o }, m);
        if (checked(T.b, o)) return false;
        // 打ち歩詰め
        if (!noMateCheck && m.drop === 'P') {
          const k = kingOf(T.b, 1 - o), [kx, ky] = xy(k), [x, y] = xy(m.t);
          if (kx === x && ky === y + (o ? 1 : -1) && !moves({ b: T.b, hand: T.hand, p: 1 - o }, 1 - o, true).length) return false;
        }
        return true;
      });
    }
    const piece = (pc, x, y, s, flip) => {
      const up = pc.o === (flip ? 1 : 0), cx = x * s + s / 2, cy = y * s + s / 2, w = s * .4, h = s * .45;
      const pts = up ? [[cx, cy - h], [cx + w * .78, cy - h * .62], [cx + w, cy + h], [cx - w, cy + h], [cx - w * .78, cy - h * .62]] : [[cx, cy + h], [cx + w * .78, cy + h * .62], [cx + w, cy - h], [cx - w, cy - h], [cx - w * .78, cy + h * .62]];
      const ch = pc.pr ? PROM[pc.k] : pc.k === 'K' ? KANJI.K[pc.o] : KANJI[pc.k];
      return `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="#f4d79b" stroke="#8a6431" stroke-width="1.5"/>
        <text x="${cx}" y="${cy + s * .14}" text-anchor="middle" font-size="${s * .42}" font-weight="700" fill="${pc.pr ? '#c0281c' : '#1b1208'}" font-family="'Yuji Syuku','Hiragino Mincho ProN','Yu Mincho',serif"${up ? '' : ` transform="rotate(180 ${cx} ${cy})"`}>${ch}</text>`;
    };
    const ORDER = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
    Kit.start({
      id: cfg.id, title: cfg.title, min: 2, max: 2,
      names: () => ['先手', '後手'], colors: ['#c0281c', '#1b1208'],
      setup: () => ({ b: cfg.setup(), hand: [{}, {}], p: 0, sel: null, ask: null, last: [], end: null }),
      actor: S => (S.end ? null : S.p),
      move(S, p, a) {
        if (a.t === 'pr' && S.ask) { const m = S.ask.find(m => m.pr === !!a.v); S.ask = null; if (m) return play(S, m); }
        if (S.ask) S.ask = null;
        if (a.t === 'hand') { S.sel = S.sel === 'h' + a.v ? null : 'h' + a.v; return; }
        if (a.t !== 'pt') return;
        const c = S.b[a.v];
        if (c && c.o === p) { S.sel = S.sel === a.v ? null : a.v; return; }
        const L = moves(S, p).filter(m => (typeof S.sel === 'string' ? m.drop === S.sel.slice(1) : m.f === S.sel) && m.t === a.v);
        if (!L.length) return;
        if (L.length > 1) { S.ask = L; return; }
        play(S, L[0]);
      },
      view(S) {
        const me = !S.end && Kit.mine(S.p), L = me ? moves(S, S.p) : [];
        const flip = Online.active && Online.me === 1, pos = i => (flip ? N * N - 1 - i : i), s = 400 / N;
        const sel = S.sel, tgt = new Set(L.filter(m => (typeof sel === 'string' ? m.drop === sel.slice(1) : m.f === sel)).map(m => m.t));
        const from = new Set(L.filter(m => !m.drop).map(m => m.f));
        const ck = checked(S.b, S.p) ? kingOf(S.b, S.p) : -1;
        let g = `<rect width="400" height="400" fill="#e2b866"/>`;
        for (let k = 0; k <= N; k++) g += `<line x1="0" y1="${k*s}" x2="400" y2="${k*s}" stroke="#5a3d14" stroke-width="1.4"/><line x1="${k*s}" y1="0" x2="${k*s}" y2="400" stroke="#5a3d14" stroke-width="1.4"/>`;
        if (N === 9) for (const [x, y] of [[3,3],[6,3],[3,6],[6,6]]) g += `<circle cx="${x*s}" cy="${y*s}" r="3.5" fill="#5a3d14"/>`;
        for (let i = 0; i < N * N; i++) {
          const [x, y] = xy(pos(i)), c = S.b[i];
          if (S.last.includes(i)) g += `<rect x="${x*s+1}" y="${y*s+1}" width="${s-2}" height="${s-2}" fill="#f6dc8e"/>`;
          if (i === ck) g += `<rect x="${x*s+1}" y="${y*s+1}" width="${s-2}" height="${s-2}" fill="#e4572e" opacity=".5"/>`;
          if (c) g += piece(c, x, y, s, flip);
          if (i === sel) g += `<rect x="${x*s+2}" y="${y*s+2}" width="${s-4}" height="${s-4}" fill="none" stroke="#c0281c" stroke-width="3.5"/>`;
          if (tgt.has(i)) g += `<circle cx="${x*s+s/2}" cy="${y*s+s/2}" r="${s*(c ? .43 : .15)}" fill="${c ? 'none' : '#9f2117'}" stroke="${c ? '#9f2117' : '#fff'}" stroke-width="${c ? 3 : 1.6}"/>`;
          if (from.has(i) || tgt.has(i)) g += `<rect x="${x*s}" y="${y*s}" width="${s}" height="${s}" fill="transparent" data-a="pt:${i}"/>`;
        }
        const hand = o => {
          const can = me && S.p === o;
          const items = ORDER.filter(k => S.hand[o][k]).map(k => `<button class="koma${sel === 'h' + k ? ' on' : ''}" ${can && L.some(m => m.drop === k) ? `data-a="hand:${k}"` : 'disabled'}>${KANJI[k]}${S.hand[o][k] > 1 ? `<small>${S.hand[o][k]}</small>` : ''}</button>`).join('');
          return `<div class="hand${S.p === o && !S.end ? ' now' : ''}">${Kit.who(o)}<span class="sub">持ち駒</span>${items || '<span class="sub">なし</span>'}</div>`;
        };
        const ask = S.ask && Kit.mine(S.p) ? `<div class="zone"><p class="say">成る？</p><div class="choices"><button class="choice on" data-a="pr:1">成る</button><button class="choice" data-a="pr:0">成らない</button></div></div>` : '';
        return `${ask}${hand(flip ? 0 : 1)}<div class="bd"><svg viewBox="0 0 400 400">${g}</svg></div>${hand(flip ? 1 : 0)}
          ${S.end ? `<div class="choices" style="justify-content:center"><button class="choice" data-a="__new">もう一回</button></div>` : ''}`;
      },
      status: S => (S.end ? `${Kit.who(S.end.w)}の勝ち<span class="sub">（${S.end.why}）</span>` : `${Kit.who(S.p)}の番${checked(S.b, S.p) ? '<span class="sub" style="color:#ffb199">（王手！）</span>' : ''}`),
      rules: cfg.rules,
    });
    function play(S, m) {
      const T = apply(S, m);
      S.b = T.b; S.hand = T.hand; S.sel = null; S.last = m.drop ? [m.t] : [m.f, m.t];
      S.p = 1 - S.p;
      if (!moves(S, S.p).length) S.end = { w: 1 - S.p, why: checked(S.b, S.p) ? '詰み' : '指せる手がない' };
    }
  }
  return { start };
})();
