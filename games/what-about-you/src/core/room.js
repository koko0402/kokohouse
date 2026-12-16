/**
 * Firestore トランザクション層
 * 不正操作の検証は必ずここ（サーバ上の最新状態）で行う。
 */

import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from "../firebase.js";
import { MIN_PLAYERS, MAX_PLAYERS } from "./constants.js";
import { clonePlayers, resetPlayerRoles, touch } from "./utils.js";

const roomDoc = (roomId) => doc(db, 'rooms', roomId);

/**
 * ホスト専用のフェーズ操作。
 * ホスト判定とフェーズ判定を「サーバ上の最新状態」に対して行うため、
 * 画面が古いまま押された場合や、非ホストが直接呼び出した場合を弾ける。
 *
 * @param {string}   roomId
 * @param {string}   userId
 * @param {string[]|null} allowedPhases 実行を許可するフェーズ（null なら全フェーズ許可）
 * @param {(data: object) => object|null} buildUpdates
 *        最新のルームデータから更新内容を組み立てる。null を返すと書き込みを行わない。
 */
const transactionHostAction = async (roomId, userId, allowedPhases, buildUpdates) => {
  const roomRef = roomDoc(roomId);
  return runTransaction(db, async (transaction) => {
    const sfDoc = await transaction.get(roomRef);
    if (!sfDoc.exists()) throw new Error("ルームが存在しません。");
    const data = sfDoc.data();
    if (data.hostId !== userId) throw new Error("この操作はホストのみ実行できます。");
    if (allowedPhases && !allowedPhases.includes(data.phase)) throw new Error("現在この操作は行えません。");

    const updates = buildUpdates(data);
    if (updates) transaction.update(roomRef, { ...updates, ...touch() });
  });
};

/** ゲームへの参加（ロビー限定・満員判定つき） */
const transactionJoinGame = async (roomId, userId, name, iconData) => {
  const roomRef = roomDoc(roomId);
  return runTransaction(db, async (transaction) => {
    const sfDoc = await transaction.get(roomRef);
    if (!sfDoc.exists()) throw new Error("ルームが存在しません。");
    const data = sfDoc.data();
    if (data.phase !== 'LOBBY') throw new Error("ゲームは既に進行中です。");

    const players = data.players || [];
    const isAlreadyJoined = players.some((p) => p.id === userId);
    if (players.length >= MAX_PLAYERS && !isAlreadyJoined) throw new Error(`ルームは満員（最大${MAX_PLAYERS}人）です。`);
    if (players.some((p) => p.id !== userId && p.name === name)) throw new Error("その名前は既に使われています。");

    const updatedPlayers = players.filter((p) => p.id !== userId);
    updatedPlayers.push({ id: userId, name, iconData: iconData || null, character: null, trait: null, cards: [] });

    transaction.update(roomRef, {
      players: updatedPlayers,
      memberIds: updatedPlayers.map((p) => p.id),
      ...touch()
    });
  });
};

/**
 * 暴露カードをめくる。
 *
 * 手番制は廃止しており、参加者なら誰でも・いつでも他人のカードをめくれる。
 * ただし「1人1ラウンドにつき1枚まで」は維持する（= 全員に順番が回る）。
 * 自分のカードは自分ではめくれない。
 *
 * めくった内容は lastReveal に載せ、全端末で大きく表示するトリガーにする。
 */
const transactionExposeCard = async (roomId, userId, targetPlayerId, cardId) => {
  const roomRef = roomDoc(roomId);
  return runTransaction(db, async (transaction) => {
    const sfDoc = await transaction.get(roomRef);
    if (!sfDoc.exists()) throw new Error("ルームが存在しません。");
    const data = sfDoc.data();
    if (data.phase !== 'ROUND') throw new Error("今はカードをめくれません。");
    if (targetPlayerId === userId) throw new Error("自分のカードは自分ではめくれません。");
    if (!(data.players || []).some((p) => p.id === userId)) throw new Error("このゲームに参加していません。");

    const players = clonePlayers(data.players);
    const target = players.find((p) => p.id === targetPlayerId);
    if (!target) throw new Error("対象プレイヤーが見つかりません。");

    const round = data.currentRound || 1;
    if (target.cards.filter((c) => c.revealed).length >= round)
      throw new Error(`${target.name} はこのラウンドで既に暴露されています。`);

    const card = target.cards.find((c) => c.id === cardId);
    if (!card) throw new Error("カードが見つかりません。");
    if (card.revealed) throw new Error("このカードは既に公開されています。");

    card.revealed = true;
    transaction.update(roomRef, {
      players,
      lastReveal: {
        cardData: card.cardData,
        playerName: target.name,
        playerId: target.id,
        by: (data.players || []).find((p) => p.id === userId)?.name || '',
        ts: Date.now()
      },
      ...touch()
    });
  });
};

/**
 * 投票（自票・二重投票を禁止）。
 * サドンデス中は、同票だった候補者以外には投票できない。
 */
const transactionVoteFor = async (roomId, userId, targetId) => {
  const roomRef = roomDoc(roomId);
  return runTransaction(db, async (transaction) => {
    const sfDoc = await transaction.get(roomRef);
    if (!sfDoc.exists()) throw new Error("ルームが存在しません。");
    const data = sfDoc.data();
    if (data.phase !== 'VOTE' && data.phase !== 'SUDDEN') throw new Error("現在、投票時間ではありません。");
    if (userId === targetId) throw new Error("自分には投票できません。");
    if (!(data.players || []).some((p) => p.id === userId)) throw new Error("このゲームに参加していません。");
    if (!(data.players || []).some((p) => p.id === targetId)) throw new Error("対象プレイヤーが見つかりません。");
    if (data.phase === 'SUDDEN' && !(data.suddenIds || []).includes(targetId))
      throw new Error("サドンデスでは、同票だった2人のどちらかにしか投票できません。");

    const votes = { ...(data.votes || {}) };
    if (votes[userId]) throw new Error("既に投票済みです。");

    votes[userId] = targetId;
    transaction.update(roomRef, { votes, ...touch() });
  });
};

/**
 * 離脱処理。
 * ホストが抜けた場合もルームは削除せず、残った先頭プレイヤーへホストを移譲する。
 * 全員いなくなった場合のみルームを削除する。
 */
const handlePlayerLeave = async (roomId, userId) => {
  if (!roomId || !userId) return;
  const roomRef = roomDoc(roomId);
  try {
    await runTransaction(db, async (transaction) => {
      const sfDoc = await transaction.get(roomRef);
      if (!sfDoc.exists()) return;
      const data = sfDoc.data();

      const players = data.players || [];
      const wasMember = players.some((p) => p.id === userId);
      const isHostLeaving = data.hostId === userId;

      // 観戦者（ゲーム未参加かつ非ホスト）は書き込む必要がない
      if (!wasMember && !isHostLeaving) return;

      const newPlayers = players.filter((p) => p.id !== userId);

      // ホストが抜けて参加者も残らない場合のみルームごと削除
      // （削除権限はセキュリティルール上ホストのみ）
      if (isHostLeaving && newPlayers.length === 0) {
        transaction.delete(roomRef);
        return;
      }

      const updates = {
        players: newPlayers,
        memberIds: newPlayers.map((p) => p.id),
        ...touch()
      };

      // ホスト移譲（残った先頭プレイヤーへ）
      if (isHostLeaving && newPlayers.length > 0) updates.hostId = newPlayers[0].id;

      if (data.phase !== 'LOBBY' && wasMember) {
        if (newPlayers.length < MIN_PLAYERS) {
          // 人数不足はロビーへ差し戻し
          Object.assign(updates, {
            phase: 'LOBBY',
            incident: null,
            result: null,
            currentRound: 0,
            votes: {},
            revealedVictimInfo: [],
            lastReveal: null,
            suddenIds: [],
            suddenRound: 0,
            players: resetPlayerRoles(newPlayers)
          });
        } else if (data.phase === 'VOTE' || data.phase === 'SUDDEN') {
          // 投票中なら離脱者の票と、離脱者宛の票を除去
          const newVotes = { ...(data.votes || {}) };
          delete newVotes[userId];
          Object.keys(newVotes).forEach((k) => {
            if (!newPlayers.some((p) => p.id === newVotes[k])) delete newVotes[k];
          });
          updates.votes = newVotes;

          // サドンデスの候補が抜けた場合、残り1人ならその人で確定できるよう通常投票へ戻す
          if (data.phase === 'SUDDEN') {
            const remain = (data.suddenIds || []).filter((id) => newPlayers.some((p) => p.id === id));
            if (remain.length < 2) {
              Object.assign(updates, { phase: 'VOTE', suddenIds: [], votes: {} });
            } else {
              updates.suddenIds = remain;
            }
          }
        }
      }
      transaction.update(roomRef, updates);
    });
  } catch (error) {
    console.error("離脱処理エラー:", error);
  }
};

export {
  roomDoc,
  transactionHostAction,
  transactionJoinGame,
  transactionExposeCard,
  transactionVoteFor,
  handlePlayerLeave
};
