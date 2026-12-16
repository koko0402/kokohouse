/* ============================================================
   config.js : Firebase の初期化とゲーム定数
   ============================================================ */

const firebaseConfig = {
  apiKey: "AIzaSyDwQilDL5jqQkXi05r7A85erZxqBo0SSSA",
  authDomain: "ito-fee6d.firebaseapp.com",
  databaseURL: "https://ito-fee6d-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ito-fee6d",
  storageBucket: "ito-fee6d.firebasestorage.app",
  messagingSenderId: "891719168888",
  appId: "1:891719168888:web:905c7e956ed71a6aa78e8d",
  measurementId: "G-NWKRHQGGJV"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const CONFIG = {
  MIN_PLAYERS: 3,        // ゲーム設定へ進むのに必要な人数
  MAX_PLAYERS: 8,        // 定員
  CLEAR_COUNT: 3,        // 連続成功の既定値（ホストが変えられる）
  CLEAR_MIN: 1,
  CLEAR_MAX: 10,
  NUMBER_MIN: 1,
  NUMBER_MAX: 100,
  ANSWER_EDIT_MAX: 1,    // 回答を書き直せる回数（1度だけ）
  AVATAR_SIZE: 160,      // アイコンの保存サイズ（px 正方形）
  AVATAR_MAX_BYTES: 60 * 1024,  // dataURL の上限（超えたら再圧縮）
  STALE_ROOM_MS: 12 * 60 * 60 * 1000,  // これより古い部屋は残骸とみなす
  EMPTY_ROOM_MS: 30 * 1000,            // 無人の部屋を残骸とみなすまでの猶予

  /* ---- 離席・切断まわり ----
     切断してもすぐには席を消さない。調べもの程度で抜けてしまうのを防ぐ。 */
  OFFLINE_GRACE_MS: 5 * 60 * 1000,  // これを過ぎた離席者は待機室で片付ける
  HOST_GRACE_MS:    5 * 60 * 1000,  // ホストがこれ以上戻らなければ引き継ぐ
  PRESENCE_TICK_MS: 5 * 1000,       // 時間経過を見張る間隔

  DEFAULT_LOW: "小さい",
  DEFAULT_HIGH: "大きい",

  SESSION_KEY: 'ito-session'  // 再入室用に端末へ残す { roomId, myId }
};

/* お題の決め方 */
const THEME_MODES = {
  host:    'ホストが決める',
  players: 'みんなで案を出す'
};

/* ダメージの入り方（ゲーム開始時にホストが選ぶ） */
const DAMAGE_MODES = {
  instant: '開けた人がまとめて受ける',
  manual:  'ドボンの人が開けた時に受ける'
};

/* お題の例。お題とお題案の入力欄に、薄い文字（プレースホルダ）で
   毎回ランダムに1つ出す。ここが唯一の置き場所で、サクラもこれを使う。 */
const THEME_EXAMPLES = [
  { theme: '生き物の大きさ',           low: '小さい',   high: '大きい' },
  { theme: 'ありそうなカバオ君の死因', low: 'なさそう', high: 'ありそう' },
  { theme: '子供の頃に欲しかった能力', low: 'いらない', high: 'ほしい' },
  { theme: '家にあったら困るもの',     low: '平気',     high: '困る' },
  { theme: '朝やったらえらいこと',     low: '普通',     high: 'えらい' }
];

/* 写真も絵も無いときのデフォルトアイコン（部屋内で重複しない） */
const ICONS = ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯'];
