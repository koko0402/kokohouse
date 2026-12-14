/* 効果音（音ファイルなしで WebAudio で鳴らす）。ノートに合わせてやわらかい音 */
window.Sound = (function () {
  'use strict';
  let ctx = null;
  const SEQ = {
    click: [[880, 0.035]],
    ok: [[523, 0.08], [659, 0.08], [784, 0.14]],
    ng: [[330, 0.1], [247, 0.16]],
    pop: [[988, 0.06]],
  };
  const audio = () => (ctx = ctx || new (window.AudioContext || window.webkitAudioContext)());

  // 紙をめくる「ぱさっ」：ノイズを帯域フィルタに通して、すっと上げて下げる
  function page() {
    const c = audio(), at = c.currentTime, len = 0.32;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(900, at);
    f.frequency.exponentialRampToValueAtTime(3200, at + 0.12);
    f.frequency.exponentialRampToValueAtTime(1400, at + len);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.22 * S.vol, at + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(f).connect(g).connect(c.destination);
    src.start(at);
  }

  const S = {
    vol: 0.5,
    play(type = 'click') {
      if (!S.vol) return;
      try {
        if (type === 'page') { page(); return; }
        const c = audio();
        let at = c.currentTime;
        for (const [fq, d] of SEQ[type] || SEQ.click) {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(fq, at);
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(0.12 * S.vol, at + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, at + d);
          o.connect(g).connect(c.destination);
          o.start(at);
          o.stop(at + d + 0.02);
          at += d * 0.9;
        }
      } catch (e) { /* 音が鳴らせない環境は無視 */ }
    },
  };
  return S;
})();
