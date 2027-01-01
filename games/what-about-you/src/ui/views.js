/**
 * フェーズ別ビュー
 * 文字列を返すだけの純粋な関数。DOM 操作は render.js が担当する。
 * innerHTML へ差し込む動的値は必ず esc() を通すこと。
 *
 * レイアウトは参考画像に準拠：
 *   上部に「被害者情報 / 事件」の黒帯、その下にプレイヤーを色分けしたグリッドで並べる。
 *   各セルは アイコン・キャラ名（年齢性別）・特徴カード（口癖つき）・裏向きの暴露カード2枚。
 */

import { esc, colorOf, splitTrait, replaceEndingNames } from "../core/utils.js";
import { state } from "../core/state.js";
import { isMuted } from "./sound.js";
import { MIN_PLAYERS, MAX_PLAYERS, NAME_MAX, PHASE_LABEL } from "../core/constants.js";

/* ─────────────────────────────────────────────────────────
   部品
   ───────────────────────────────────────────────────────── */

/** プレイヤーアイコン。未設定なら名前の頭文字を出す */
/** kokohouse でログインしている人（kokohouse の外で開いたときは null） */
const khMe = () => (window.KH ? window.KH.me() : null);

const iconTag = (p, cls = 'pc-icon') => {
  if (p?.iconData) return `<img src="${esc(p.iconData)}" alt="" class="${cls}">`;
  const initial = [...String(p?.name || '?')][0] || '?';
  return `<div class="${cls} pc-icon-fallback">${esc(initial)}</div>`;
};

/** 特徴カード（参考画像の古紙風カード） */
const traitCard = (trait) => {
  if (!trait) return '';
  const { body, phrase } = splitTrait(trait.desc);
  return `
    <div class="trait-card">
      <div class="trait-name">${esc(trait.name)}</div>
      <div class="trait-body">${esc(body)}</div>
      ${phrase ? `
        <div class="trait-phrase">
          <span class="trait-phrase-label">口癖</span>
          <span class="trait-phrase-text">「${esc(phrase)}」</span>
        </div>` : ''}
    </div>`;
};

/**
 * 暴露カード1枚。
 * 未公開は本人にも中身が見えない（裏向き）。公開済みは内容を表示し、クリックで拡大できる。
 */
const exposeCard = (card, owner, canExpose) => {
  if (card.revealed) {
    return `
      <button type="button" class="ex-card ex-card-open"
              data-zoom-title="${esc(card.cardData?.title)}"
              data-zoom-desc="${esc(card.cardData?.desc)}"
              data-zoom-owner="${esc(owner.name)}">
        <span class="ex-open-title">${esc(card.cardData?.title)}</span>
        <span class="ex-open-desc">${esc(card.cardData?.desc)}</span>
      </button>`;
  }
  return `
    <button type="button"
            class="ex-card ex-card-back${canExpose ? ' is-actionable' : ''}"
            ${canExpose ? `data-action="EXPOSE_CARD" data-target-player="${esc(owner.id)}" data-card-id="${esc(card.id)}"` : 'disabled'}
            aria-label="${esc(owner.name)}の暴露カード">
      <span class="ex-back-title">そういう<br>お前は<br>どうなんだ？</span>
      <span class="ex-back-label">暴露カード</span>
    </button>`;
};

/**
 * プレイヤー1人ぶんのパネル。
 * mirrored=true で参考画像の右列のようにアイコンを右側へ寄せる。
 */
const playerPanel = (p, index, opts = {}) => {
  const { myId, phase, currentRound, isPlayer = true } = opts;
  const c = colorOf(index);
  const isMe = p.id === myId;
  const mirrored = index % 2 === 1;

  const revealedCount = (p.cards || []).filter((x) => x.revealed).length;
  const done = revealedCount >= (currentRound || 1);
  // 自分以外・このラウンドでまだ暴かれていない相手だけめくれる。
  // 観戦者（players に入っていない人）はサーバー側で弾かれるので、UI でも押せなくする。
  const canExpose = phase === 'ROUND' && isPlayer && !isMe && !done;

  const cards = (p.cards || []).map((card) => exposeCard(card, p, canExpose && !card.revealed)).join('');

  return `
    <section class="pc${mirrored ? ' pc-mirror' : ''}${done ? ' pc-done' : ''}"
             style="--pc-bg:${c.bg};--pc-ink:${c.ink};--pc-soft:${c.soft}">
      <button type="button" class="pc-head" data-detail-player="${esc(p.id)}" aria-label="${esc(p.name)}の詳細">
        ${iconTag(p)}
        <span class="pc-names">
          <span class="pc-charname">${esc(p.character?.name || '？？？')}</span>
          <span class="pc-charmeta">${esc(p.character?.desc || '')}</span>
          <span class="pc-playername">${esc(p.name)}${isMe ? '<em>（あなた）</em>' : ''}</span>
        </span>
      </button>

      <div class="pc-body">
        ${traitCard(p.trait)}
        <div class="ex-cards">${cards}</div>
      </div>

      ${done && phase === 'ROUND' ? '<span class="pc-badge">暴露済み</span>' : ''}
    </section>`;
};

/** 上部の黒帯（被害者情報 / 事件） */
const caseStrip = (data) => {
  const inc = data.incident || {};
  const infos = data.revealedVictimInfo || [];
  const victimLine = `被害者：${inc.victim?.name || '？'}（${inc.victim?.desc || ''}）`;
  const situation = infos.length
    ? infos.map((i) => `${i.title}／${i.desc}`).join('　')
    : '状況：調査中';
  return `
    <div class="case-strip">
      <button type="button" class="case-cell case-victim" data-zoom-title="${esc(victimLine)}" data-zoom-desc="${esc(situation)}">
        <span class="case-line">${esc(victimLine)}</span>
        <span class="case-line case-sub">${esc(situation)}</span>
      </button>
      <button type="button" class="case-cell case-incident" data-zoom-title="${esc(inc.title)}" data-zoom-desc="${esc(inc.desc)}">
        <span class="case-line">${esc(inc.title || '')}</span>
        <span class="case-line case-sub">${esc(inc.desc || '')}</span>
      </button>
    </div>`;
};

/* ─────────────────────────────────────────────────────────
   フェーズ別ビュー
   ───────────────────────────────────────────────────────── */

// kokohouse の部屋から来たとき。部屋IDは自動で決まるので、画面には出さない
const FROM_ROOM = new URLSearchParams(location.search).has('khroom');

const viewTop = () => FROM_ROOM ? `
  <div class="top-wrap">
    <h1 class="top-title">そういうお前は<br>どうなんだ？</h1>
    <div class="top-card">
      <button type="button" data-action="KH_AGAIN" class="btn btn-primary btn-lg">もう一度入る</button>
    </div>
  </div>
` : `
  <div class="top-wrap">
    <h1 class="top-title">そういうお前は<br>どうなんだ？</h1>
    <p class="top-sub">全員容疑者の言い訳ミステリー</p>
    <div class="top-card">
      <button type="button" data-action="CREATE_ROOM" class="btn btn-primary btn-lg">新しく部屋を作る</button>
      <div class="top-divider"></div>
      <label for="room-id-input" class="top-label">ルームIDを入力して参加</label>
      <div class="top-join">
        <input id="room-id-input" type="text" autocomplete="off" class="input input-code"
               maxlength="6" placeholder="A1B2C3">
        <button type="button" data-action="JOIN_EXISTING" class="btn btn-ghost">参加</button>
      </div>
    </div>
  </div>
`;

const viewHeader = (phase, round) => `
  <div class="room-bar">
    <div class="room-bar-left">
      ${FROM_ROOM ? '' : `<span class="room-bar-label">ROOM</span>
      <span class="room-bar-id">${esc(state.currentRoomId)}</span>`}
    </div>
    <div class="room-bar-right">
      <span class="room-bar-phase">${esc(PHASE_LABEL[phase] || phase)}${round ? ` ${round}巡目` : ''}</span>
      <button type="button" id="btn-mute" class="btn btn-icon" aria-label="効果音の切り替え"
              title="効果音の切り替え">${isMuted() ? '🔇' : '🔊'}</button>
      <button type="button" data-action="LEAVE_ROOM" class="btn btn-leave">退出</button>
    </div>
  </div>
`;

/**
 * ロビー。名前とアイコン（写真 or 手書き）をここで決める。
 */
const viewLobby = (players, hostId, isHost, isJoined) => `
  <div class="lobby">
    <h2 class="lobby-title">容疑者リスト（${players.length}人 / 最大${MAX_PLAYERS}人）</h2>

    <div class="lobby-players">
      ${players.map((p, i) => {
        const c = colorOf(i);
        return `
          <div class="lobby-chip" style="--pc-bg:${c.bg};--pc-ink:${c.ink}">
            ${p.id === hostId ? '<span class="lobby-host">HOST</span>' : ''}
            ${iconTag(p, 'lobby-icon')}
            <span class="lobby-name">${esc(p.name)}</span>
          </div>`;
      }).join('')}
      ${players.length === 0 ? '<p class="muted">参加者はまだいません…</p>' : ''}
    </div>

    ${!isJoined ? `
      <div class="setup">
        <p class="setup-heading">あなたのアイコンと名前を決めてください</p>

        <div class="setup-row">
          <div class="setup-preview">
            <img id="icon-preview" class="setup-preview-img${state.pendingIcon ? '' : ' is-empty'}"
                 src="${state.pendingIcon ? esc(state.pendingIcon) : ''}" alt="">
            <span class="setup-preview-hint${state.pendingIcon ? ' is-hidden' : ''}">アイコン<br>未設定</span>
          </div>

          <div class="setup-tools">
            ${khMe()?.icon ? '<button type="button" id="btn-kh-icon" class="btn btn-ghost btn-sm">🏠 kokohouse のアイコン</button>' : ''}
            <button type="button" id="btn-pick-photo" class="btn btn-ghost btn-sm">📷 写真を選ぶ</button>
            <button type="button" id="btn-draw" class="btn btn-ghost btn-sm">✏️ 手書きで描く</button>
            <button type="button" id="btn-clear-icon" class="btn btn-ghost btn-sm">アイコンを消す</button>
            <input id="icon-file" type="file" accept="image/*" hidden>
          </div>
        </div>

        <div class="setup-row">
          <input id="player-name" type="text" autocomplete="off" class="input"
                 placeholder="あなたの名前" maxlength="${NAME_MAX}" aria-label="あなたの名前"
                 value="${esc((khMe()?.name || '').slice(0, NAME_MAX))}">
          <button type="button" data-action="JOIN_GAME" class="btn btn-primary">参加</button>
        </div>
      </div>
    ` : '<p class="lobby-wait">メンバーが揃うのを待っています…</p>'}

    ${isHost ? `
      <div class="lobby-start">
        <button type="button" data-action="START_GAME" ${players.length < MIN_PLAYERS ? 'disabled' : ''}
                class="btn btn-primary btn-lg${players.length < MIN_PLAYERS ? ' is-disabled' : ''}">
          ${players.length < MIN_PLAYERS ? `開始には${MIN_PLAYERS}人以上必要です` : 'ゲームスタート'}
        </button>
      </div>` : ''}
  </div>
`;

/**
 * 事件ファイル。ゲーム開始直後と、1周終わって被害者設定カードが増えた時に出る。
 */
const viewInfo = (data, isHost) => {
  const inc = data.incident || {};
  const infos = data.revealedVictimInfo || [];
  const latest = infos[infos.length - 1];
  const round = data.currentRound || 1;

  return `
    <div class="info-wrap">
      ${round > 1 && latest ? `
        <div class="info-new">
          <p class="info-new-label">被害者設定カード 公開</p>
          <p class="info-new-title">${esc(latest.title)}</p>
          <p class="info-new-desc">${esc(latest.desc)}</p>
        </div>` : ''}

      <div class="info-card">
        <p class="info-label">事件</p>
        <h2 class="info-title">${esc(inc.title)}</h2>
        <p class="info-desc">${esc(inc.desc)}</p>
      </div>

      <div class="info-card info-victim">
        <p class="info-label">被害者</p>
        <h2 class="info-title">${esc(inc.victim?.name)}</h2>
        <p class="info-meta">${esc(inc.victim?.desc)}</p>
        ${infos.length ? `
          <ul class="info-list">
            ${infos.map((i) => `<li><b>${esc(i.title)}</b>：${esc(i.desc)}</li>`).join('')}
          </ul>` : '<p class="info-meta muted">被害者の詳しい設定は、全員が1周暴露されたあとに公開されます。</p>'}
      </div>

      ${isHost
        ? `<button type="button" data-action="START_ROUND" class="btn btn-primary btn-lg btn-block">${round}巡目をはじめる</button>`
        : '<p class="muted center">ホストの進行待ち…</p>'}
    </div>
  `;
};

/**
 * 暴露フェーズ。手番はなく、誰でも他人のカードをめくれる。
 * 全員が1枚ずつ暴かれたらホストに「完了」ボタンが出る。
 */
const viewRound = (data, myId, lapDone, isHost, isPlayer) => {
  const players = data.players || [];
  const round = data.currentRound || 1;
  const doneCount = players.filter((p) => (p.cards || []).filter((c) => c.revealed).length >= round).length;

  return `
    ${caseStrip(data)}

    <div class="round-note">
      <p class="round-note-main">${lapDone
        ? 'この巡は全員の暴露が終わりました。'
        : isPlayer
          ? '好きなタイミングで、他の人の暴露カードをめくってください。'
          : '観戦中です。カードをめくることはできません。'}</p>
      <p class="round-note-sub">暴露済み ${doneCount} / ${players.length} 人　（1人につきこの巡で1枚）</p>
    </div>

    <div class="pc-grid">
      ${players.map((p, i) => playerPanel(p, i, { myId, phase: 'ROUND', currentRound: round, isPlayer })).join('')}
    </div>

    ${lapDone ? (isHost
      ? `<button type="button" data-action="COMPLETE_LAP" class="btn btn-primary btn-lg btn-block">完了 → 次へ進む</button>`
      : '<p class="muted center">ホストが次に進めるのを待っています…</p>')
      : ''}
  `;
};

/**
 * 投票フェーズ。サドンデス中も同じビューを使い、候補と文言だけ差し替える。
 */
const viewVote = (data, isHost, myId, isJoined) => {
  const votes = data.votes || {};
  const players = data.players || [];
  const isSudden = data.phase === 'SUDDEN';
  const suddenIds = data.suddenIds || [];

  const candidates = isSudden
    ? players.filter((p) => suddenIds.includes(p.id) && p.id !== myId)
    : players.filter((p) => p.id !== myId);

  const hasVoted = Boolean(votes[myId]);
  const votedCount = Object.keys(votes).length;
  const allVoted = votedCount >= players.length && players.length > 0;
  const pending = players.filter((p) => !votes[p.id]);

  const suddenCards = isSudden ? players
    .filter((p) => suddenIds.includes(p.id))
    .map((p) => {
      const i = players.findIndex((x) => x.id === p.id);
      const c = colorOf(i);
      const card = [...(p.cards || [])].reverse().find((x) => x.sudden);
      return `
        <button type="button" class="sd-card" style="--pc-bg:${c.bg};--pc-ink:${c.ink}"
                data-zoom-title="${esc(card?.cardData?.title)}"
                data-zoom-desc="${esc(card?.cardData?.desc)}"
                data-zoom-owner="${esc(p.name)} の追加暴露">
          <span class="sd-card-who">${iconTag(p, 'sd-icon')}<span>${esc(p.name)}</span></span>
          <span class="sd-card-title">${esc(card?.cardData?.title || '')}</span>
          <span class="sd-card-desc">${esc(card?.cardData?.desc || '')}</span>
        </button>`;
    }).join('') : '';

  return `
    ${caseStrip(data)}
    <div class="vote-wrap">
      ${isSudden ? `
        <div class="sd-head">
          <p class="sd-label">同 票 決 着 戦</p>
          <h2 class="sd-title">サドンデス${data.suddenRound > 1 ? ` ${data.suddenRound}回目` : ''}</h2>
          <p class="sd-lead">票が割れました。2人に新たな暴露カードが1枚ずつ配られます。</p>
        </div>
        <div class="sd-cards">${suddenCards}</div>
      ` : `<h2 class="vote-title">犯人投票</h2>`}

      ${isJoined && !hasVoted ? `
        <p class="vote-lead">${isSudden
          ? 'この2人のどちらが犯人か、もう一度選んでください。'
          : '全ての暴露を踏まえ、最も怪しい人物を1人選んでください。'}</p>
        <div class="vote-list">
          ${candidates.map((p) => {
            const i = players.findIndex((x) => x.id === p.id);
            const c = colorOf(i);
            return `
              <button type="button" data-action="VOTE_FOR" data-vote-target="${esc(p.id)}"
                      class="vote-item" style="--pc-bg:${c.bg};--pc-ink:${c.ink}">
                ${iconTag(p, 'vote-icon')}
                <span class="vote-item-text">
                  <span class="vote-item-name">${esc(p.name)}</span>
                  <span class="vote-item-sub">${esc(p.character?.name || '')}／${esc(p.trait?.name || '')}</span>
                </span>
                <span class="vote-item-cta">拘束</span>
              </button>`;
          }).join('')}
          ${candidates.length === 0 ? '<p class="muted center">あなたは候補者なので、結果を待ってください。</p>' : ''}
        </div>
      ` : `
        <div class="vote-done">
          <p class="vote-done-title">${isJoined ? '投票完了' : '観戦中'}</p>
          <p class="muted">全員の決断を待っています…（${votedCount} / ${players.length}）</p>
          ${pending.length ? `<p class="muted vote-pending">未投票：${pending.map((p) => esc(p.name)).join('、')}</p>` : ''}
        </div>
      `}

      ${isHost ? (allVoted
        ? `<button type="button" data-action="CALC_RESULT" class="btn btn-primary btn-lg btn-block">運命の結末を見る</button>`
        : (votedCount > 0 ? `
          <div class="force-box">
            <p class="force-note">
              ${pending.length}人が未投票です。通信が切れた人がいて進めない場合は、
              投票済みの${votedCount}票だけで集計できます。
            </p>
            <button type="button" data-action="FORCE_RESULT" class="btn btn-ghost btn-block">
              ${votedCount}票で強制的に集計する
            </button>
          </div>` : '')
      ) : ''}
    </div>
  `;
};

const viewResult = (data, isHost) => {
  const result = data.result || {};
  const players = data.players || [];
  const counts = result.voteCounts || {};
  const arrested = result.arrestedIds || [];
  const endingText = replaceEndingNames(result.endingData?.desc, players, arrested);

  return `
    <div class="result-wrap">
      <div class="result-head">
        <p class="result-label">投票結果</p>
        ${result.suddenRound > 0
          ? `<p class="result-sudden">サドンデス${result.suddenRound > 1 ? ` ${result.suddenRound}回` : ''}の末に決着</p>` : ''}
        <p class="muted">${arrested.length ? '多数決により、犯人として拘束されたのは…' : '票が入らず、誰も拘束されませんでした。'}</p>
        <div class="result-arrested">
          ${arrested.map((id) => {
            const i = players.findIndex((p) => p.id === id);
            const p = players[i];
            const c = colorOf(i < 0 ? 0 : i);
            return `
              <div class="result-person" style="--pc-bg:${c.bg};--pc-ink:${c.ink}">
                ${iconTag(p, 'result-icon')}
                <span class="result-name">${esc(p?.name || '(退出済み)')}</span>
                <span class="result-sub">${esc(p?.character?.name || '')}／${esc(p?.trait?.name || '')}</span>
              </div>`;
          }).join('')}
        </div>
      </div>

      ${(() => {
        const detail = result.voteDetail || {};
        const rows = players
          .filter((p) => detail[p.id])
          .map((voter) => {
            const vi = players.findIndex((x) => x.id === voter.id);
            const target = players.find((x) => x.id === detail[voter.id]);
            const ti = players.findIndex((x) => x.id === detail[voter.id]);
            const vc = colorOf(vi < 0 ? 0 : vi);
            const tc = colorOf(ti < 0 ? 0 : ti);
            return `
              <div class="flow-row">
                <span class="flow-side" style="--pc-bg:${vc.bg};--pc-ink:${vc.ink}">
                  ${iconTag(voter, 'flow-icon')}<span>${esc(voter.name)}</span>
                </span>
                <span class="flow-arrow">が疑ったのは</span>
                <span class="flow-side" style="--pc-bg:${tc.bg};--pc-ink:${tc.ink}">
                  ${iconTag(target, 'flow-icon')}<span>${esc(target?.name || '(退出済み)')}</span>
                </span>
              </div>`;
          }).join('');
        return rows ? `
          <div class="flow">
            <h4 class="tally-title">誰が誰を疑ったか</h4>
            ${rows}
          </div>` : '';
      })()}

      <div class="ending">
        <p class="ending-label">エンディング：${esc(result.endingData?.title)}</p>
        <p class="ending-text">${esc(endingText)}</p>
      </div>

      <div class="tally">
        <h4 class="tally-title">得票詳細</h4>
        ${players.map((p, i) => {
          const c = colorOf(i);
          return `
            <div class="tally-row" style="--pc-bg:${c.bg};--pc-ink:${c.ink}">
              ${iconTag(p, 'tally-icon')}
              <span class="tally-name">${esc(p.name)}</span>
              <span class="tally-count">${esc(counts[p.id] ?? 0)}<small>票</small></span>
            </div>`;
        }).join('')}
      </div>

      <div class="reveal-all">
        <h4 class="tally-title">全員の暴露カード</h4>
        <div class="pc-grid">
          ${players.map((p, i) => playerPanel(p, i, { myId: null, phase: 'RESULT', currentRound: 99, isPlayer: false })).join('')}
        </div>
      </div>

      ${isHost
        ? `<button type="button" data-action="RESET_ROOM" class="btn btn-ghost btn-lg btn-block">次の事件へ（ロビーに戻る）</button>`
        : '<p class="muted center">ホストがロビーに戻るのを待っています…</p>'}
    </div>
  `;
};

export {
  viewTop,
  viewHeader,
  viewLobby,
  viewInfo,
  viewRound,
  viewVote,
  viewResult,
  iconTag,
  traitCard
};
