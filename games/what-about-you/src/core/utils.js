/**
 * 汎用ユーティリティ
 */

import { Timestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { ICON_SIZE, ICON_QUALITY, ROOM_TTL_MS, PLAYER_COLORS } from "./constants.js";

/**
 * 書き込みのたびに付ける更新時刻と失効時刻。
 * expiresAt は Firestore の TTL ポリシー（フィールド指定の自動削除）用。
 * Timestamp 型でないと TTL は効かないため、ここで必ず Timestamp に変換する。
 */
const touch = () => ({
  updatedAt: Date.now(),
  expiresAt: Timestamp.fromMillis(Date.now() + ROOM_TTL_MS)
});

/** HTMLエスケープ（innerHTML へ差し込む全ての動的値に適用する） */
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);

/** Fisher-Yates シャッフル（非破壊） */
const shuffleArray = (array) => {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

/** players 配列のディープコピー（Firestore へ書き戻す前に必ず通す） */
const clonePlayers = (players) => (players || []).map((p) => ({
  ...p,
  character: p.character ? { ...p.character } : null,
  trait: p.trait ? { ...p.trait } : null,
  cards: (p.cards || []).map((c) => ({ ...c, cardData: c.cardData ? { ...c.cardData } : null }))
}));

/** プレイヤーを未配役状態へ戻す（名前とアイコンは残す） */
const resetPlayerRoles = (players) => (players || []).map((p) => ({
  id: p.id, name: p.name, iconData: p.iconData || null, character: null, trait: null, cards: []
}));

/** ルーム初期状態（全フィールドをここで一元定義し、undefined 混入を防ぐ） */
const initialRoomState = (hostId) => ({
  phase: 'LOBBY',
  hostId,
  players: [],
  memberIds: [],
  incident: null,
  currentRound: 0,
  votes: {},
  result: null,
  revealedVictimInfo: [],
  lastReveal: null,
  suddenIds: [],
  suddenRound: 0,
  // 袋引きの残り。ゲームをまたいで引き継ぐことで、同じ内容が続けて出るのを防ぐ
  bags: { chars: [], victims: [], traits: [], cards: [], incidents: [], victimInfo: [] },
  ...touch()
});

/**
 * 得票を集計する。
 * @param {object[]} players    集計対象に含めるプレイヤー
 * @param {object}   votes      { 投票者id: 投票先id }
 * @param {string[]|null} candidateIds 候補を絞る場合の id 配列（サドンデス用）
 * @returns {{ counts: object, max: number, top: string[] }}
 */
const tallyVotes = (players, votes, candidateIds = null) => {
  const pool = candidateIds
    ? (players || []).filter((p) => candidateIds.includes(p.id))
    : (players || []);

  const counts = {};
  pool.forEach((p) => { counts[p.id] = 0; });
  Object.values(votes || {}).forEach((id) => { if (counts[id] !== undefined) counts[id]++; });

  let max = 0;
  let top = [];
  Object.entries(counts).forEach(([id, c]) => {
    if (c > max) { max = c; top = [id]; }
    else if (c === max && c > 0) top.push(id);
  });
  return { counts, max, top };
};

const generateRoomId = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 紛らわしい I/O/0/1 を除外
  let id = "";
  for (let i = 0; i < 6; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
};

/** players 配列の並び順で配色を割り当てる */
const colorOf = (index) => PLAYER_COLORS[index % PLAYER_COLORS.length];

/**
 * 「袋引き」方式の抽選。
 *
 * 毎回ゼロからランダムに選ぶと、直前と同じものを何度も引いてしまう。
 * そこで中身をシャッフルした袋を用意し、引いたぶんは袋から取り除く。
 * 袋が空になるまで同じものは再登場しないので、体感の偏りが大きく減る。
 * 残りはルームに保存し、次のゲームへ引き継ぐ。
 *
 * @param {object[]} pool  抽選対象の全データ
 * @param {string[]} bag   前回までの残り（キーの配列）
 * @param {number}   count 引く数
 * @param {(x:object)=>string} keyOf 同一性を判定するキー
 * @returns {{ picked: object[], bag: string[] }}
 */
const drawFromBag = (pool, bag, count, keyOf = (x) => x.name ?? x.title) => {
  const keys = pool.map(keyOf);
  const need = Math.min(count, pool.length);
  let remaining = (Array.isArray(bag) ? bag : []).filter((k) => keys.includes(k));

  const picked = [];
  const taken = new Set();

  while (picked.length < need) {
    if (remaining.length === 0) {
      // 袋が空になったら詰め直す。ただし今回すでに引いたものは入れない
      // （1ゲーム内で同じキャラ・同じカードが2回出ないようにするため）
      const refill = pool.filter((x) => !taken.has(keyOf(x)));
      if (refill.length === 0) break;
      remaining = shuffleArray(refill).map(keyOf);
    }
    const key = remaining.shift();
    if (taken.has(key)) continue;
    const item = pool.find((x) => keyOf(x) === key);
    if (!item) continue;
    taken.add(key);
    picked.push(item);
  }

  return { picked, bag: remaining };
};

/**
 * その巡で全員が暴露され終わったか。
 * ラウンド N では「各プレイヤーの公開済みカードが N 枚以上」で1周完了とみなす。
 */
const isLapComplete = (data) => {
  const players = data?.players || [];
  const round = data?.currentRound || 1;
  return players.length > 0 && players.every((p) => (p.cards || []).filter((c) => c.revealed).length >= round);
};

/**
 * 特徴テキストを本文と口癖に分解する。
 * データ側は「…説明文…　｛口癖｝「セリフ」」という形式で1フィールドに入っている。
 * @returns {{ body: string, phrase: string }}
 */
const splitTrait = (desc) => {
  const text = String(desc ?? '');
  const m = text.match(/[｛{]\s*口癖\s*[｝}]\s*[「『]?([^」』]*)[」』]?\s*$/);
  if (!m) return { body: text.trim(), phrase: '' };
  return { body: text.slice(0, m.index).trim(), phrase: (m[1] || '').trim() };
};

/**
 * エンディング文中の相対表現を実際のプレイヤー名へ置き換える。
 *
 *   あなた             → 拘束されたプレイヤー
 *   （右隣のプレイヤー）→ players 配列で拘束者の次の人
 *   （左隣のプレイヤー）→ players 配列で拘束者の前の人
 *
 * 拘束者が複数（同票）の場合は先頭を基準にする。
 */
const replaceEndingNames = (text, players, arrestedIds) => {
  const src = String(text ?? '');
  const list = players || [];
  if (!src || list.length === 0) return src;

  const baseId = (arrestedIds || [])[0];
  const idx = list.findIndex((p) => p.id === baseId);
  const arrested = list.find((p) => p.id === baseId)?.name || '容疑者';

  const neighbor = (offset) => {
    if (idx < 0 || list.length < 2) return arrested;
    return list[(idx + offset + list.length) % list.length].name;
  };

  return src
    .replace(/[（(]\s*右隣のプレイヤー\s*[）)]/g, neighbor(1))
    .replace(/[（(]\s*左隣のプレイヤー\s*[）)]/g, neighbor(-1))
    .replace(/あなた/g, arrested);
};

/**
 * 画像ファイルを正方形に切り抜いて縮小し、data URL で返す。
 * Firestore は1ドキュメント1MiB上限のため、アイコンは必ずここを通して小さくする。
 */
const compressImageFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("画像を読み込めませんでした。"));
  reader.onload = (e) => {
    const img = new Image();
    img.onerror = () => reject(new Error("画像を解析できませんでした。"));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = ICON_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, ICON_SIZE, ICON_SIZE);
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, ICON_SIZE, ICON_SIZE);
      resolve(canvas.toDataURL('image/jpeg', ICON_QUALITY));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
});

/** 手書きキャンバスを白背景の正方形 JPEG に変換する */
const canvasToIcon = (sourceCanvas) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ICON_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ICON_SIZE, ICON_SIZE);
  ctx.drawImage(sourceCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height, 0, 0, ICON_SIZE, ICON_SIZE);
  return canvas.toDataURL('image/jpeg', ICON_QUALITY);
};

export {
  esc,
  touch,
  shuffleArray,
  clonePlayers,
  resetPlayerRoles,
  initialRoomState,
  tallyVotes,
  generateRoomId,
  colorOf,
  drawFromBag,
  isLapComplete,
  splitTrait,
  replaceEndingNames,
  compressImageFile,
  canvasToIcon
};
