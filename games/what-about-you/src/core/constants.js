/**
 * ゲーム定数
 */

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 6;
const CARDS_PER_PLAYER = 2;   // 暴露カードは1人2枚（ラウンドごとに1枚ずつ暴かれる）
const TOTAL_ROUNDS = 2;
const NAME_MAX = 10;

/** アイコン画像の保存サイズ（Firestore は1ドキュメント1MiB上限のため小さく保つ） */
const ICON_SIZE = 96;
const ICON_QUALITY = 0.7;

const PHASE_LABEL = {
  LOBBY: 'ロビー',
  INFO:  '事件ファイル',
  ROUND: '暴露',
  VOTE:  '投票',
  SUDDEN:'サドンデス',
  RESULT:'結末'
};

/** ルームの自動削除までの時間（Firestore の TTL ポリシーで使う） */
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * プレイヤーごとの配色（参考画像のパステル配色）。
 * players 配列の並び順で割り当てる。
 */
const PLAYER_COLORS = [
  { bg: '#ef6b83', ink: '#2b0d13', soft: 'rgba(255,255,255,.72)' },
  { bg: '#4ecdc4', ink: '#04241f', soft: 'rgba(255,255,255,.72)' },
  { bg: '#ffc94d', ink: '#3a2600', soft: 'rgba(255,255,255,.72)' },
  { bg: '#6bc5e8', ink: '#04202e', soft: 'rgba(255,255,255,.72)' },
  { bg: '#b39ddb', ink: '#1e1233', soft: 'rgba(255,255,255,.72)' },
  { bg: '#a5d66f', ink: '#16290a', soft: 'rgba(255,255,255,.72)' }
];

export {
  MIN_PLAYERS,
  MAX_PLAYERS,
  CARDS_PER_PLAYER,
  TOTAL_ROUNDS,
  NAME_MAX,
  ICON_SIZE,
  ICON_QUALITY,
  ROOM_TTL_MS,
  PHASE_LABEL,
  PLAYER_COLORS
};
