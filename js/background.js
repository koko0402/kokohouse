/*
 * 背景 ― テーブルのような木目。
 * 板の模様をその場で描く（画像ファイルはいらない）。画面サイズが変わったときと、
 * 木の種類を変えたときだけ描き直す。
 */
window.BG = (function () {
  'use strict';
  const cv = document.getElementById('bg');
  const ctx = cv.getContext('2d');
  const custom = document.getElementById('bg-custom');

  // 木の種類：base=地の色, dark=木目の色, light=明るいところ
  const WOODS = {
    oak:    { base: [214, 172, 118], dark: [158, 108, 62], light: [232, 196, 146] },
    maple:  { base: [232, 206, 160], dark: [190, 150, 98], light: [244, 226, 190] },
    walnut: { base: [118, 80, 54], dark: [66, 40, 24], light: [146, 104, 72] },
    white:  { base: [232, 222, 204], dark: [190, 172, 146], light: [244, 238, 226] },
  };
  const DEFAULT = 'oak';

  let wood = DEFAULT;
  let customUrl = null;
  let usingCustom = false;

  // ---- ノイズ（なめらかな乱数） ----
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y, s) => noise(x, y, s) * 0.65 + noise(x * 2.1, y * 2.1, s + 7) * 0.35;

  /** 木目を w×h で描いた ImageData を返す。scale は板の大きさの倍率。 */
  function render(w, h, key, scale) {
    const p = WOODS[key] || WOODS[DEFAULT];
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const plankH = Math.max(24, Math.round(150 * scale)); // 板の幅（縦方向）
    const rows = Math.ceil(h / plankH) + 1;

    // 板ごとの設定（明るさ・継ぎ目・節）
    const planks = [];
    for (let r = 0; r < rows; r++) {
      const len = (620 + hash(r, 1, 3) * 520) * scale;
      const knots = [];
      const nk = hash(r, 2, 3) < 0.55 ? 1 : 0;
      for (let k = 0; k < nk; k++) {
        knots.push({ x: hash(r, 10 + k, 3) * w, y: plankH * (0.3 + hash(r, 20 + k, 3) * 0.4), r: (7 + hash(r, 30 + k, 3) * 9) * scale });
      }
      planks.push({
        tone: 0.9 + hash(r, 4, 3) * 0.2,
        seamOff: hash(r, 5, 3) * len,
        len,
        seed: r * 13 + 5,
        knots,
      });
    }

    const fx = 0.0035 / scale, fy = 0.03 / scale;
    let i = 0;
    for (let y = 0; y < h; y++) {
      const r = Math.floor(y / plankH);
      const pl = planks[r];
      const v = y - r * plankH; // 板の中での位置
      for (let x = 0; x < w; x++, i += 4) {
        // 節のまわりでは木目がよけて流れる
        let vv = v, core = 0;
        for (const k of pl.knots) {
          const dx = (x - k.x) / 2.6, dy = v - k.y;
          const d2 = dx * dx + dy * dy;
          vv += (dy >= 0 ? 1 : -1) * k.r * 1.6 * Math.exp(-d2 / (k.r * k.r * 5));
          core = Math.max(core, Math.exp(-d2 / (k.r * k.r * 0.35)));
        }
        // 年輪っぽい縞（横に流れる）
        const n = fbm(x * fx, vv * fy, pl.seed);
        const phase = (vv / scale + n * 70) * 0.32 + pl.seed;
        const ring = 0.5 + 0.5 * Math.sin(phase);
        const line = ring * ring * ring; // 濃い線を細めに
        const fiber = noise(x * 0.06 / scale, v * 1.1 / scale, pl.seed + 3); // 細かい繊維
        let t = line * 0.55 + fiber * 0.18;
        t = t * (1 - core) + 0.85 * core; // 節の芯は濃く

        // 継ぎ目（板と板のあいだ・板の端）
        let seam = 1;
        if (v < 1.5 * scale) seam = 0.62;
        else if (v < 3 * scale) seam = 0.86;
        else if (v > plankH - 1.5 * scale) seam = 0.8;
        const sx = (x + pl.seamOff) % pl.len;
        if (sx < 1.5 * scale) seam = Math.min(seam, 0.6);
        else if (sx < 3 * scale) seam = Math.min(seam, 0.85);

        const hi = Math.max(0, 1 - t * 2.2) * 0.25; // 明るいところ
        const tone = pl.tone * seam;
        d[i] = (p.base[0] + (p.dark[0] - p.base[0]) * t + (p.light[0] - p.base[0]) * hi) * tone;
        d[i + 1] = (p.base[1] + (p.dark[1] - p.base[1]) * t + (p.light[1] - p.base[1]) * hi) * tone;
        d[i + 2] = (p.base[2] + (p.dark[2] - p.base[2]) * t + (p.light[2] - p.base[2]) * hi) * tone;
        d[i + 3] = 255;
      }
    }
    return img;
  }

  // 画面全体：処理を軽くするため半分の解像度で描いて、CSS で引きのばす
  function draw() {
    if (usingCustom) return;
    const w = Math.max(1, Math.ceil(window.innerWidth / 2));
    const h = Math.max(1, Math.ceil(window.innerHeight / 2));
    cv.width = w;
    cv.height = h;
    ctx.putImageData(render(w, h, wood, 0.5), 0, 0);
  }

  let timer = 0;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(draw, 150); });

  // 設定画面の見本用（小さい画像を作って dataURL で返す）
  const previews = {};
  function preview(key) {
    if (previews[key]) return previews[key];
    const c = document.createElement('canvas');
    c.width = 160; c.height = 64;
    const x = c.getContext('2d');
    const img = render(160, 64, key, 0.25);
    x.putImageData(img, 0, 0);
    return (previews[key] = c.toDataURL('image/png'));
  }

  draw();

  return {
    themes: [
      ['oak', 'オーク（ふつうの木）'],
      ['maple', 'メープル（明るい木）'],
      ['walnut', 'ウォールナット（こげ茶）'],
      ['white', 'しろ木'],
      ['custom', '好きな画像'],
    ],
    preview,
    set({ bg, customBg }) {
      const useCustom = bg === 'custom' && !!customBg;
      if (useCustom) {
        if (customUrl !== customBg) { custom.style.backgroundImage = `url("${customBg}")`; customUrl = customBg; }
        custom.style.display = 'block';
        cv.style.display = 'none';
        usingCustom = true;
        return;
      }
      custom.style.display = 'none';
      cv.style.display = 'block';
      const next = WOODS[bg] ? bg : DEFAULT;
      const wasCustom = usingCustom;
      usingCustom = false;
      if (next !== wood || wasCustom) { wood = next; draw(); }
    },
  };
})();
