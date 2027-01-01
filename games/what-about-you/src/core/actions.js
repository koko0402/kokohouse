/**
 * ユーザー操作のディスパッチ
 */

import { setDoc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { state } from "./state.js";
import { roomDoc, transactionHostAction, transactionJoinGame, transactionExposeCard, transactionVoteFor, handlePlayerLeave } from "./room.js";
import { joinRoomSession, leaveLocally } from "./session.js";
import { initialRoomState, generateRoomId, clonePlayers, resetPlayerRoles, isLapComplete, tallyVotes, drawFromBag } from "./utils.js";
import { MIN_PLAYERS, CARDS_PER_PLAYER, TOTAL_ROUNDS, NAME_MAX } from "./constants.js";
import { CHARACTERS, TRAITS, INCIDENTS, VICTIM_INFO, EXPOSE_CARDS, ENDINGS } from "../data/cards.js";
import { showNotification } from "../ui/notify.js";

/** 二重送信防止つきアクション実行 */
const secureAction = async (callback) => {
  if (state.isActionLocked) return;
  state.isActionLocked = true;
  document.body.classList.add('is-busy');
  try {
    await callback();
  } catch (error) {
    showNotification(error?.message || "エラーが発生しました。", "error");
  } finally {
    state.isActionLocked = false;
    document.body.classList.remove('is-busy');
  }
};

/**
 * 集計結果から次の状態を決める。
 *
 * 同票が2人以上いた場合は決着せず、サドンデスへ入る：
 *   同票だった全員に山札から新しい暴露カードを1枚配り、その場で公開する。
 *   その後、候補者だけを対象に投票をやり直す。
 *
 * 通常プレイでカードを使い切っている（1人2枚 × 2巡）ため、
 * サドンデス用のカードはここで新しく配る。
 */
const resolveTally = (data, candidateIds) => {
  const players = data.players || [];
  const { counts, max, top } = tallyVotes(players, data.votes || {}, candidateIds);

  // 決着（単独最多、または誰も票を得ていない）
  if (top.length <= 1) {
    return {
      phase: 'RESULT',
      result: {
        arrestedIds: top,
        maxVotes: max,
        voteCounts: counts,
        voteDetail: { ...(data.votes || {}) },
        endingData: ENDINGS[Math.floor(Math.random() * ENDINGS.length)],
        suddenRound: data.suddenRound || 0
      }
    };
  }

  // 同票 → サドンデス。候補者に新しいカードを配って即公開する。
  // このゲームで既に出ているカードは除外したうえで、袋引きから配る。
  const used = new Set();
  players.forEach((p) => (p.cards || []).forEach((c) => { if (c.cardData?.title) used.add(c.cardData.title); }));
  const pool = EXPOSE_CARDS.filter((c) => !used.has(c.title));
  const bags = data.bags || {};
  const draw = drawFromBag(pool, bags.cards, top.length, (x) => x.title);

  const nextPlayers = clonePlayers(players);
  const suddenRound = (data.suddenRound || 0) + 1;
  let lastCard = null;
  let lastName = '';

  top.forEach((id, i) => {
    const p = nextPlayers.find((x) => x.id === id);
    const cardData = draw.picked[i];
    if (!p || !cardData) return;
    p.cards.push({ id: `${p.id}-sd${suddenRound}`, cardData, revealed: true, sudden: true });
    lastCard = cardData;
    lastName = p.name;
  });

  return {
    phase: 'SUDDEN',
    suddenIds: top,
    suddenRound,
    players: nextPlayers,
    votes: {},
    result: null,
    bags: { ...bags, cards: draw.bag },
    lastReveal: lastCard
      ? { cardData: lastCard, playerName: lastName, playerId: top[top.length - 1], by: '', ts: Date.now(), sudden: true }
      : null
  };
};

const handleAction = async (actionType, payload = {}) => {
  if (!state.currentUser) throw new Error("認証が完了していません。少し待ってからお試しください。");
  const myId = state.currentUser.uid;

  /** ホスト専用操作を、サーバ上の最新状態で検証しつつ実行する */
  const hostAction = (allowedPhases, buildUpdates) =>
    transactionHostAction(state.currentRoomId, myId, allowedPhases, buildUpdates);

  switch (actionType) {

    case 'CREATE_ROOM': {
      let newRoomId = null;
      for (let i = 0; i < 5; i++) {
        const candidate = generateRoomId();
        const exists = await getDoc(roomDoc(candidate));
        if (!exists.exists()) { newRoomId = candidate; break; }
      }
      if (!newRoomId) throw new Error("ルームIDの発行に失敗しました。もう一度お試しください。");
      await setDoc(roomDoc(newRoomId), initialRoomState(myId));
      await joinRoomSession(newRoomId);
      break;
    }

    case 'JOIN_EXISTING': {
      const input = document.getElementById('room-id-input');
      const targetId = (input?.value || '').trim().toUpperCase();
      if (!targetId) throw new Error("ルームIDを入力してください。");
      const snap = await getDoc(roomDoc(targetId));
      if (!snap.exists()) throw new Error("指定されたルームが存在しません。");
      await joinRoomSession(targetId);
      break;
    }

    case 'LEAVE_ROOM': {
      const roomId = state.currentRoomId;
      leaveLocally();
      await handlePlayerLeave(roomId, myId);
      // kokohouse の部屋から来ていたら、その部屋の画面にもどる
      if (new URLSearchParams(location.search).has('khroom') && window.parent !== window) window.parent.kokohouse?.leaveGame?.();
      break;
    }

    case 'JOIN_GAME': {
      const input = document.getElementById('player-name');
      const name = (input?.value || '').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
      if (!name) throw new Error("名前を入力してください。");
      await transactionJoinGame(state.currentRoomId, myId, name, state.pendingIcon);
      break;
    }

    case 'START_GAME':
      await hostAction(['LOBBY'], (data) => {
        const players = clonePlayers(data.players);
        if (players.length < MIN_PLAYERS) throw new Error(`開始には${MIN_PLAYERS}人以上必要です。`);

        // 配役・カード・事件はすべて袋引き。
        // 袋の残りをルームに持ち越すので、続けて遊んでも同じ内容が出にくい。
        const bags = data.bags || {};

        // プレイヤーの配役と被害者は別々の袋から引く。
        // 同じ袋から引くと被害者役が偏るため、被害者は専用の袋で一巡させる。
        const charDraw = drawFromBag(CHARACTERS, bags.chars, players.length);
        const selectedChars = charDraw.picked;
        const takenNames = new Set(selectedChars.map((c) => c.name));
        const victimDraw = drawFromBag(
          CHARACTERS.filter((c) => !takenNames.has(c.name)), bags.victims, 1
        );
        const victimChar = victimDraw.picked[0] || selectedChars[0];

        const traitDraw = drawFromBag(TRAITS, bags.traits, players.length);
        const cardDraw = drawFromBag(EXPOSE_CARDS, bags.cards, players.length * CARDS_PER_PLAYER, (x) => x.title);
        const incidentDraw = drawFromBag(INCIDENTS, bags.incidents, 1, (x) => x.title);

        let cardIdx = 0;
        players.forEach((p, i) => {
          p.character = selectedChars[i];
          p.trait = traitDraw.picked[i];
          p.cards = [];
          for (let j = 0; j < CARDS_PER_PLAYER; j++) {
            p.cards.push({
              id: `${p.id}-${j}`,
              cardData: cardDraw.picked[cardIdx++],
              revealed: false
            });
          }
        });

        return {
          phase: 'INFO',
          // 開始時は「事件」と「被害者が誰か」だけ。被害者設定カードは1周後に公開する。
          incident: { ...incidentDraw.picked[0], victim: victimChar },
          players,
          memberIds: players.map((p) => p.id),
          votes: {},
          result: null,
          currentRound: 1,
          revealedVictimInfo: [],
          lastReveal: null,
          suddenIds: [],
          suddenRound: 0,
          bags: {
            ...bags,
            chars: charDraw.bag,
            victims: victimDraw.bag,
            traits: traitDraw.bag,
            cards: cardDraw.bag,
            incidents: incidentDraw.bag
          }
        };
      });
      break;

    case 'START_ROUND':
      await hostAction(['INFO'], () => ({ phase: 'ROUND' }));
      break;

    case 'EXPOSE_CARD':
      await transactionExposeCard(state.currentRoomId, myId, payload.targetPlayer, payload.cardId);
      break;

    /**
     * 1周ぶんの暴露が終わったあとの「完了」。
     * 最終ラウンドでなければ被害者設定カードを1枚公開して次ラウンドへ、
     * 最終ラウンドなら投票フェーズへ進む。
     */
    case 'COMPLETE_LAP':
      await hostAction(['ROUND'], (data) => {
        if (!isLapComplete(data)) throw new Error("まだ全員の暴露カードが公開されていません。");

        const round = data.currentRound || 1;
        if (round >= TOTAL_ROUNDS) return { phase: 'VOTE', votes: {}, lastReveal: null };

        // 被害者設定カードも袋引き。このゲームで既に出たものは除いてから引く
        const bags = data.bags || {};
        const revealed = data.revealedVictimInfo || [];
        const usedTitles = new Set(revealed.map((i) => i.title));
        const pool = VICTIM_INFO.filter((info) => !usedTitles.has(info.title));
        const draw = drawFromBag(pool, bags.victimInfo, 1, (x) => x.title);

        return {
          phase: 'INFO',
          currentRound: round + 1,
          revealedVictimInfo: [...revealed, draw.picked[0]],
          lastReveal: null,
          bags: { ...bags, victimInfo: draw.bag }
        };
      });
      break;

    case 'VOTE_FOR':
      await transactionVoteFor(state.currentRoomId, myId, payload.voteTarget);
      break;

    /**
     * 集計。全員投票済みのときだけ押せる。
     * payload.force が true なら、投票済みのぶんだけで集計する
     * （通信が切れた人がいると永久に進めなくなるため、その脱出口）。
     */
    case 'CALC_RESULT':
    case 'FORCE_RESULT':
      if (actionType === 'FORCE_RESULT') payload = { ...payload, force: true };
      await hostAction(['VOTE', 'SUDDEN'], (data) => {
        const players = data.players || [];
        const votes = data.votes || {};
        const isSudden = data.phase === 'SUDDEN';
        const candidates = isSudden ? (data.suddenIds || []) : null;

        if (!payload.force && Object.keys(votes).length < players.length)
          throw new Error("まだ全員が投票していません。");
        if (Object.keys(votes).length === 0)
          throw new Error("まだ誰も投票していません。");

        return resolveTally(data, candidates);
      });
      break;

    case 'RESET_ROOM':
      // 進行が詰まった時の脱出口も兼ねるため、フェーズは限定しない
      await hostAction(null, (data) => ({
        phase: 'LOBBY',
        incident: null,
        currentRound: 0,
        votes: {},
        result: null,
        revealedVictimInfo: [],
        lastReveal: null,
        suddenIds: [],
        suddenRound: 0,
        players: resetPlayerRoles(data.players)
      }));
      break;

    default:
      throw new Error("不明な操作です。");
  }
};

export { secureAction, handleAction };
