// 麻雀の中身（牌・向聴・和了の形・役・符・点数）。画面からは window.MJ で使う。
// 牌の種類 k は 0〜33：0〜8 萬子、9〜17 筒子、18〜26 索子、27〜30 東南西北、31〜33 白發中。
// 1枚ずつの牌 id は 0〜135（k = id >> 2）。各5の id&3===0 は赤。
(function (root) {
  const M = {};
  const HON = 27;
  M.kind = id => id >> 2;
  M.red = id => (id & 3) === 0 && [4, 13, 22].includes(id >> 2);
  M.isHonor = k => k >= HON;
  M.isTerm = k => k < HON && (k % 9 === 0 || k % 9 === 8);
  M.yao = k => M.isHonor(k) || M.isTerm(k);
  M.suit = k => (k < HON ? Math.floor(k / 9) : 3);
  M.num = k => (k < HON ? (k % 9) + 1 : 0);
  M.NAMES = ['東', '南', '西', '北', '白', '發', '中'];
  M.SUITN = ['萬', '筒', '索'];
  M.name = k => (k >= HON ? M.NAMES[k - HON] : M.num(k) + M.SUITN[M.suit(k)]);
  // 表示牌から次の牌がドラ
  M.doraOf = i => (i < HON ? (i % 9 === 8 ? i - 8 : i + 1) : i <= 30 ? (i === 30 ? 27 : i + 1) : i === 33 ? 31 : i + 1);
  M.counts = kinds => { const c = Array(34).fill(0); for (const k of kinds) c[k]++; return c; };
  M.sortIds = ids => ids.slice().sort((a, b) => (a >> 2) - (b >> 2) || a - b);

  // ---- 向聴数 ----
  function stdShanten(c, m) {
    let best = 8;
    const rec = (i, s, t, p) => {
      while (i < 34 && !c[i]) i++;
      if (i >= 34) {
        const ss = s + m, tt = Math.min(t, 4 - ss);
        const v = 8 - 2 * ss - tt - p;
        if (v < best) best = v;
        return;
      }
      if (c[i] >= 3) { c[i] -= 3; rec(i, s + 1, t, p); c[i] += 3; }
      if (i < HON && i % 9 <= 6 && c[i + 1] && c[i + 2]) { c[i]--; c[i + 1]--; c[i + 2]--; rec(i, s + 1, t, p); c[i]++; c[i + 1]++; c[i + 2]++; }
      if (s + m + t < 4) {
        if (c[i] >= 2) { c[i] -= 2; rec(i, s, t + 1, p); c[i] += 2; }
        if (i < HON && i % 9 <= 7 && c[i + 1]) { c[i]--; c[i + 1]--; rec(i, s, t + 1, p); c[i]++; c[i + 1]++; }
        if (i < HON && i % 9 <= 6 && c[i + 2]) { c[i]--; c[i + 2]--; rec(i, s, t + 1, p); c[i]++; c[i + 2]++; }
      }
      if (!p && c[i] >= 2) { c[i] -= 2; rec(i, s, t, 1); c[i] += 2; }
      c[i]--; rec(i + (c[i + 0] ? 0 : 1), s, t, p); c[i]++;
    };
    rec(0, 0, 0, 0);
    return best;
  }
  function chiitoiShanten(c) {
    let pairs = 0, kinds = 0;
    for (let k = 0; k < 34; k++) if (c[k]) { kinds++; if (c[k] >= 2) pairs++; }
    return 6 - pairs + Math.max(0, 7 - kinds);
  }
  function kokushiShanten(c) {
    let n = 0, pair = 0;
    for (let k = 0; k < 34; k++) if (M.yao(k) && c[k]) { n++; if (c[k] >= 2) pair = 1; }
    return 13 - n - pair;
  }
  // c = 手の中の牌の数（鳴いた面子はのぞく）、m = 鳴いた面子の数
  M.shanten = (c, m = 0) => {
    let s = stdShanten(c.slice(), m);
    if (m === 0) s = Math.min(s, chiitoiShanten(c), kokushiShanten(c));
    return s;
  };

  // ---- 和了の形 ----
  // 手の中の牌（和了牌こみ）を 雀頭+面子 に分ける方法をぜんぶ
  function decompose(c) {
    const out = [];
    const rec = (i, sets) => {
      while (i < 34 && !c[i]) i++;
      if (i >= 34) { out.push(sets.slice()); return; }
      if (c[i] >= 3) { c[i] -= 3; sets.push({ t: 'tri', k: i }); rec(i, sets); sets.pop(); c[i] += 3; }
      if (i < HON && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ t: 'seq', k: i }); rec(i, sets); sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
      }
    };
    for (let k = 0; k < 34; k++) {
      if (c[k] < 2) continue;
      c[k] -= 2;
      const before = out.length;
      rec(0, []);
      for (let j = before; j < out.length; j++) out[j] = { pair: k, sets: out[j] };
      c[k] += 2;
    }
    return out;
  }
  const isChiitoi = c => c.filter(x => x === 2).length === 7;
  const isKokushi = c => { let pair = false; for (let k = 0; k < 34; k++) { if (M.yao(k)) { if (!c[k]) return false; if (c[k] === 2) pair = true; } else if (c[k]) return false; } return pair; };
  M.isAgari = (c, m = 0) => {
    const n = c.reduce((a, b) => a + b, 0);
    if (n !== 14 - 3 * m) return false;
    if (m === 0 && (isChiitoi(c) || isKokushi(c))) return true;
    return decompose(c.slice()).some(d => d.sets.length === 4 - m);
  };
  // 待ち：あと1枚でそろう牌の種類（全部じぶんで持っている牌はのぞく）
  M.waits = (c, m = 0, have = c) => {
    const w = [];
    for (let k = 0; k < 34; k++) {
      if (have[k] >= 4) continue;
      c[k]++;
      if (M.isAgari(c, m)) w.push(k);
      c[k]--;
    }
    return w;
  };

  // ---- 役と符 ----
  const GREEN = new Set([19, 20, 21, 23, 25, 32]);
  // x: { hand: 手の中の牌の種類（和了牌こみ）, melds: [{t:'chi'|'pon'|'minkan'|'ankan'|'kakan', k}], win: 和了牌の種類,
  //      tsumo, riichi, double, ippatsu, seat, round（風の種類）, haitei, houtei, rinshan, chankan, tenhou, chiihou,
  //      dora: [ドラの種類…], ura: [裏ドラの種類…], red: 赤の枚数 }
  M.evaluate = x => {
    const c = M.counts(x.hand);
    const melds = x.melds || [];
    const menzen = melds.every(md => md.t === 'ankan');
    const all = x.hand.slice();
    for (const md of melds) {
      if (md.t === 'chi') all.push(md.k, md.k + 1, md.k + 2);
      else if (md.t === 'pon') all.push(md.k, md.k, md.k);
      else all.push(md.k, md.k, md.k, md.k);
    }
    const ac = M.counts(all);
    const dragonK = k => k >= 31;
    const windVal = k => (k === x.seat ? 1 : 0) + (k === x.round ? 1 : 0);
    const yakuhaiK = k => dragonK(k) || windVal(k) > 0;
    const allK = all;
    const onlySuit = () => { const ss = new Set(allK.filter(k => k < HON).map(M.suit)); return ss.size === 1 ? [...ss][0] : -1; };
    const hasHonor = allK.some(M.isHonor);
    const doraHan = () => {
      let d = 0;
      for (const k of x.dora || []) d += ac[k];
      let u = 0;
      if (x.riichi) for (const k of x.ura || []) u += ac[k];
      return { dora: d, ura: u, red: x.red || 0 };
    };
    const situ = []; // 状況の役
    if (x.double) situ.push(['ダブル立直', 2]); else if (x.riichi) situ.push(['立直', 1]);
    if (x.ippatsu && x.riichi) situ.push(['一発', 1]);
    if (menzen && x.tsumo) situ.push(['門前清自摸和', 1]);
    if (x.rinshan) situ.push(['嶺上開花', 1]);
    if (x.chankan) situ.push(['槍槓', 1]);
    if (x.haitei) situ.push(['海底摸月', 1]);
    if (x.houtei) situ.push(['河底撈魚', 1]);
    const situYakuman = [];
    if (x.tenhou) situYakuman.push('天和');
    if (x.chiihou) situYakuman.push('地和');

    const cands = [];
    const finish = (yaku, yakuman, fu, form) => {
      if (yakuman.length) { cands.push({ yakuman: yakuman.length, yaku: yakuman.map(n => [n, 13]), han: 0, fu: 0, form }); return; }
      const han = yaku.reduce((a, y) => a + y[1], 0);
      if (!han) return;
      const d = doraHan();
      const yk = yaku.slice();
      if (d.dora) yk.push(['ドラ', d.dora]);
      if (d.red) yk.push(['赤ドラ', d.red]);
      if (d.ura) yk.push(['裏ドラ', d.ura]);
      cands.push({ yakuman: 0, yaku: yk, han: han + d.dora + d.red + d.ura, fu, form });
    };

    // 国士無双
    if (menzen && melds.length === 0 && isKokushi(c)) finish([], [...situYakuman, '国士無双'], 0, 'kokushi');
    // 七対子
    if (melds.length === 0 && isChiitoi(c)) {
      const ym = [...situYakuman];
      if (allK.every(M.isHonor)) ym.push('字一色');
      if (ym.length) finish([], ym, 25, 'chiitoi');
      else {
        const y = [...situ, ['七対子', 2]];
        if (allK.every(k => !M.yao(k))) y.push(['断幺九', 1]);
        if (allK.every(M.yao)) y.push(['混老頭', 2]);
        const os = onlySuit();
        if (os >= 0) y.push(hasHonor ? ['混一色', 3] : ['清一色', 6]);
        finish(y, [], 25, 'chiitoi');
      }
    }
    // ふつうの形
    for (const d of decompose(c.slice())) {
      if (d.sets.length !== 4 - melds.length) continue;
      // 和了牌がどの面子・雀頭に入ったか
      const spots = [];
      if (d.pair === x.win) spots.push({ at: 'pair' });
      d.sets.forEach((s, i) => {
        if (s.t === 'tri' && s.k === x.win) spots.push({ at: i, wait: 'shanpon' });
        if (s.t === 'seq' && x.win >= s.k && x.win <= s.k + 2) {
          const pos = x.win - s.k, n = M.num(s.k);
          const wait = pos === 1 ? 'kanchan' : (pos === 0 && n === 7) || (pos === 2 && n === 1) ? 'penchan' : 'ryanmen';
          spots.push({ at: i, wait });
        }
      });
      for (const sp of spots) {
        // 面子をまとめる（open=鳴き、conc=暗刻あつかい）
        const sets = d.sets.map((s, i) => ({ t: s.t, k: s.k, open: s.t === 'tri' && sp.at === i && !x.tsumo, kan: false, closed: true }));
        for (const md of melds) {
          if (md.t === 'chi') sets.push({ t: 'seq', k: md.k, open: true });
          else sets.push({ t: 'tri', k: md.k, open: md.t !== 'ankan', kan: md.t !== 'pon' });
        }
        const wait = sp.at === 'pair' ? 'tanki' : sp.wait;
        const tris = sets.filter(s => s.t === 'tri'), seqs = sets.filter(s => s.t === 'seq');
        const anko = tris.filter(s => !s.open).length;
        const kans = sets.filter(s => s.kan).length;
        const pair = d.pair;
        // 役満
        const ym = [...situYakuman];
        const dragTri = tris.filter(s => dragonK(s.k)).length;
        const windTri = tris.filter(s => s.k >= 27 && s.k <= 30).length;
        if (anko === 4) ym.push('四暗刻');
        if (dragTri === 3) ym.push('大三元');
        if (allK.every(M.isHonor)) ym.push('字一色');
        if (allK.every(k => GREEN.has(k))) ym.push('緑一色');
        if (allK.every(M.isTerm)) ym.push('清老頭');
        if (windTri === 4) ym.push('大四喜');
        else if (windTri === 3 && pair >= 27 && pair <= 30) ym.push('小四喜');
        if (kans === 4) ym.push('四槓子');
        if (menzen && melds.length === 0 && onlySuit() >= 0 && !hasHonor) {
          const base = M.suit(allK[0]) * 9, cc = c.slice(base, base + 9);
          const need = [3, 1, 1, 1, 1, 1, 1, 1, 3];
          if (cc.every((v, i) => v >= need[i])) ym.push('九蓮宝燈');
        }
        if (ym.length) { finish([], ym, 0, 'std'); continue; }
        const y = [...situ];
        const pinfu = menzen && seqs.length === 4 && !yakuhaiK(pair) && wait === 'ryanmen';
        if (pinfu) y.push(['平和', 1]);
        if (allK.every(k => !M.yao(k))) y.push(['断幺九', 1]);
        if (menzen) {
          const ks = seqs.map(s => s.k).sort((a, b) => a - b);
          let same = 0;
          const used = Array(ks.length).fill(false);
          for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (!used[i] && !used[j] && ks[i] === ks[j]) { used[i] = used[j] = true; same++; }
          if (same === 2) y.push(['二盃口', 3]); else if (same === 1) y.push(['一盃口', 1]);
        }
        for (const s of tris) {
          if (dragonK(s.k)) y.push([['白', '發', '中'][s.k - 31], 1]);
          if (s.k === x.seat) y.push(['自風 ' + M.name(s.k), 1]);
          if (s.k === x.round) y.push(['場風 ' + M.name(s.k), 1]);
        }
        for (let n = 0; n < 7; n++) if ([0, 1, 2].every(su => seqs.some(s => s.k === su * 9 + n))) { y.push(['三色同順', menzen ? 2 : 1]); break; }
        for (let su = 0; su < 3; su++) if ([0, 3, 6].every(o => seqs.some(s => s.k === su * 9 + o))) { y.push(['一気通貫', menzen ? 2 : 1]); break; }
        const setHasYao = s => (s.t === 'seq' ? M.yao(s.k) || M.yao(s.k + 2) : M.yao(s.k));
        const setHasTerm = s => (s.t === 'seq' ? M.isTerm(s.k) || M.isTerm(s.k + 2) : M.isTerm(s.k));
        if (seqs.length && sets.every(setHasTerm) && M.isTerm(pair)) y.push(['純全帯幺九', menzen ? 3 : 2]);
        else if (seqs.length && sets.every(setHasYao) && M.yao(pair) && hasHonor) y.push(['混全帯幺九', menzen ? 2 : 1]);
        if (tris.length === 4) y.push(['対々和', 2]);
        if (anko === 3) y.push(['三暗刻', 2]);
        for (let n = 0; n < 9; n++) if ([0, 1, 2].every(su => tris.some(s => s.k === su * 9 + n))) { y.push(['三色同刻', 2]); break; }
        if (kans === 3) y.push(['三槓子', 2]);
        if (dragTri === 2 && dragonK(pair)) y.push(['小三元', 2]);
        if (allK.every(M.yao) && hasHonor && !seqs.length) y.push(['混老頭', 2]);
        const os = onlySuit();
        if (os >= 0) y.push(hasHonor ? ['混一色', menzen ? 3 : 2] : ['清一色', menzen ? 6 : 5]);
        // 符
        let fu;
        if (pinfu) fu = x.tsumo ? 20 : 30;
        else {
          fu = 20;
          if (menzen && !x.tsumo) fu += 10;
          if (x.tsumo) fu += 2;
          for (const s of tris) {
            let f = M.yao(s.k) ? 4 : 2;
            if (!s.open) f *= 2;
            if (s.kan) f *= 4;
            fu += f;
          }
          if (dragonK(pair)) fu += 2;
          fu += 2 * windVal(pair);
          if (wait === 'kanchan' || wait === 'penchan' || wait === 'tanki') fu += 2;
          fu = Math.ceil(fu / 10) * 10;
          if (fu === 20) fu = 30;
        }
        finish(y, [], fu, 'std');
      }
    }
    if (!cands.length) return null;
    for (const cd of cands) Object.assign(cd, M.points(cd));
    cands.sort((a, b) => b.base - a.base || b.han - a.han || b.fu - a.fu);
    return cands[0];
  };

  // 基本点と呼び名
  M.points = r => {
    if (r.yakuman) return { base: 8000 * r.yakuman, label: r.yakuman > 1 ? `${r.yakuman}倍役満` : '役満' };
    const h = r.han;
    if (h >= 13) return { base: 8000, label: '数え役満' };
    if (h >= 11) return { base: 6000, label: '三倍満' };
    if (h >= 8) return { base: 4000, label: '倍満' };
    if (h >= 6) return { base: 3000, label: '跳満' };
    const b = r.fu * Math.pow(2, h + 2);
    if (h >= 5 || b > 2000) return { base: 2000, label: '満貫' };
    return { base: b, label: '' };
  };
  const up = v => Math.ceil(v / 100) * 100;
  // 払う点。dealer=和了った人が親か
  M.pay = (base, dealer, tsumo, honba) => {
    if (!tsumo) return { ron: up(base * (dealer ? 6 : 4)) + 300 * honba };
    if (dealer) return { all: up(base * 2) + 100 * honba };
    return { oya: up(base * 2) + 100 * honba, ko: up(base) + 100 * honba };
  };

  if (typeof module !== 'undefined') module.exports = M; else root.MJ = M;
})(this);
