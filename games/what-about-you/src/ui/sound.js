/**
 * 効果音
 *
 * 音声ファイルは持たず、WebAudio のオシレーターで合成する。
 * 読み込みゼロ・外部リクエストなしで鳴らせるため、
 * Hosting 側に何も置かなくてよい。
 *
 * ブラウザはユーザー操作なしに音を鳴らせないので、
 * 最初のクリック/タップで unlock() を呼んで AudioContext を起こす。
 */

const MUTE_KEY = 'sus_game_muted';

let ctx = null;
let muted = (() => {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
})();

const isMuted = () => muted;

const setMuted = (value) => {
  muted = Boolean(value);
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* noop */ }
  return muted;
};

/** 最初のユーザー操作で呼ぶ。以降 play() が鳴らせるようになる */
const unlock = () => {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { /* 音が出せない環境は黙って諦める */ }
};

/**
 * 単音を鳴らす。
 * @param {object} o
 * @param {number} o.freq   開始周波数
 * @param {number} [o.to]   終了周波数（指定するとスライドする）
 * @param {number} o.dur    長さ（秒）
 * @param {string} [o.type] 波形
 * @param {number} [o.gain] 音量
 * @param {number} [o.at]   何秒後に鳴らすか
 */
const tone = ({ freq, to, dur = 0.15, type = 'sine', gain = 0.18, at = 0 }) => {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t0 + dur);

  // 立ち上がりと減衰を付けて、プツッというクリックノイズを避ける
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
};

/** ホワイトノイズ（紙をめくる音・衝撃音の芯に使う） */
const noise = ({ dur = 0.12, gain = 0.1, at = 0, hp = 900 }) => {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + at;
  const frames = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / frames);

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = hp;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
};

const sfx = {
  /** カードをめくった瞬間の紙の音 */
  flip() { noise({ dur: 0.1, gain: 0.09, hp: 1400 }); tone({ freq: 520, to: 300, dur: 0.09, type: 'triangle', gain: 0.07 }); },

  /** 暴露カードが大きく出た時のスティング */
  reveal() {
    noise({ dur: 0.22, gain: 0.13, hp: 500 });
    tone({ freq: 150, to: 70, dur: 0.42, type: 'sawtooth', gain: 0.16 });
    tone({ freq: 300, to: 150, dur: 0.34, type: 'triangle', gain: 0.09, at: 0.02 });
  },

  /** 投票した時の確定音 */
  vote() { tone({ freq: 620, dur: 0.09, type: 'square', gain: 0.07 }); tone({ freq: 930, dur: 0.12, type: 'square', gain: 0.06, at: 0.08 }); },

  /** サドンデス突入 */
  sudden() {
    tone({ freq: 220, to: 440, dur: 0.28, type: 'sawtooth', gain: 0.14 });
    tone({ freq: 233, to: 466, dur: 0.28, type: 'sawtooth', gain: 0.12, at: 0.03 });
    noise({ dur: 0.3, gain: 0.1, hp: 300, at: 0.24 });
  },

  /** 結果発表 */
  result() {
    tone({ freq: 130, to: 65, dur: 0.7, type: 'sawtooth', gain: 0.18 });
    noise({ dur: 0.5, gain: 0.12, hp: 200 });
    tone({ freq: 196, dur: 0.5, type: 'triangle', gain: 0.08, at: 0.1 });
  },

  /** フェーズが進んだ時の軽い合図 */
  phase() { tone({ freq: 440, dur: 0.1, type: 'triangle', gain: 0.07 }); tone({ freq: 660, dur: 0.14, type: 'triangle', gain: 0.06, at: 0.09 }); }
};

export { sfx, unlock, isMuted, setMuted };
