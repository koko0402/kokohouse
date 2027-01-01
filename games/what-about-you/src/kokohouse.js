/**
 * kokohouse の部屋から来たとき（?khroom=ABC123&khhost=1）の自動入室。
 * ホストはその部屋IDで部屋を作る。ほかの人はホストが作るのを待ってから入る。
 * そのあと kokohouse の名前とアイコンで「参加」まで進める。
 */
import { getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { state } from "./core/state.js";
import { roomDoc, transactionJoinGame } from "./core/room.js";
import { joinRoomSession } from "./core/session.js";
import { initialRoomState } from "./core/utils.js";
import { NAME_MAX, ICON_SIZE } from "./core/constants.js";
import { showNotification } from "./ui/notify.js";

const q = new URLSearchParams(location.search);
const KH_ROOM = (q.get('khroom') || '').toUpperCase();
const KH_HOST = q.get('khhost') === '1';
export const khRoomId = /^[A-Z0-9]{6}$/.test(KH_ROOM) ? KH_ROOM : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function khAutoJoin(user) {
  const id = khRoomId;
  let snap = await getDoc(roomDoc(id)).catch(() => null);
  if (!snap || !snap.exists()) {
    if (KH_HOST) {
      await setDoc(roomDoc(id), initialRoomState(user.uid));
    } else {
      const wait = document.getElementById('loading-text');
      if (wait) wait.textContent = 'ホストが入るのを待っています…';
      for (let i = 0; i < 40 && !(snap && snap.exists()); i++) {
        await sleep(1500);
        snap = await getDoc(roomDoc(id)).catch(() => null);
      }
      if (!snap || !snap.exists()) { showNotification('ホストの部屋が見つからなかったよ。', 'error'); return false; }
    }
  }
  await joinRoomSession(id);

  // 名前とアイコンを kokohouse から入れて「参加」する
  const me = window.KH ? window.KH.me() : null;
  if (!me || !me.name) return true;
  const data = (await getDoc(roomDoc(id)).catch(() => null))?.data();
  if (!data || data.phase !== 'LOBBY' || (data.players || []).some((p) => p.id === user.uid)) return true;
  const icon = state.pendingIcon || (await window.KH.smallIcon(ICON_SIZE));
  if (icon) state.pendingIcon = icon;
  const base = me.name.slice(0, NAME_MAX);
  const alt = `${me.name}#${me.tag}`.slice(0, NAME_MAX);
  try {
    await transactionJoinGame(id, user.uid, base, icon);
  } catch (e) {
    // 同じ名前の人がいたら、#タグをつけてもう一度
    try { await transactionJoinGame(id, user.uid, alt, icon); } catch (e2) { showNotification(e2.message, 'error'); }
  }
  return true;
}
