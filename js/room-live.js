/*
 * kokohouse の「部屋」。
 * 部屋を作る → みんなが番号で入る → ホストがゲームをえらぶ → みんなの画面でそのゲームが始まる。
 * ゲームが終わっても部屋はそのまま。ホストが次のゲームをえらべば、みんなそっちに移る。
 *
 * しくみ：Supabase の Realtime（チャンネルの presence）だけを使う。データベースの表はいらない。
 *  - 部屋 = チャンネル kh-room-<番号>。入っている人がいるあいだだけある。
 *  - みんな自分の名前・アイコンを presence に出す。
 *  - いちばん先に入った人がホスト。ホストは「いまのゲーム」も presence に出す。
 *    ホストがぬけたら、次に古い人がホストになって続きを持つ。
 *
 *   Room.create() / Room.join(code) / Room.leave()
 *   Room.get()        … { code, status, members, host, isHost, game, round, mode }
 *   Room.setGame(id)  … ホストだけ。みんなのゲームが変わる（id が null なら部屋にもどす）
 *   Room.setMode(m)   … ホストだけ。'near'（同じ場所） / 'online'
 *   Room.onChange(f)
 *   Room.gameRoomId(kind) … いまのゲーム用の部屋ID（ゲームごとの形に合わせる）
 */
window.Room = (function () {
  'use strict';
  const SAVE = 'kokohouse:room';
  const cfg = window.KOKO_CONFIG || {};
  const listeners = new Set();
  let client = null, ch = null;
  let code = null, status = 'off', members = [], joinedAt = 0;
  let room = { game: null, round: 0, mode: 'near' }; // いまの部屋の様子（ホストが決める）
  let myIcon = null;

  const emit = () => { if (code) writeSave(); listeners.forEach((f) => { try { f(get()); } catch (e) { console.error(e); } }); };
  function readSave() {
    try { const v = JSON.parse(sessionStorage.getItem(SAVE)); return v && v.code ? v : null; } catch (e) { return null; }
  }
  function writeSave() {
    try { sessionStorage.setItem(SAVE, JSON.stringify({ code, at: joinedAt, room })); } catch (e) { /* 保存できなくても遊べる */ }
  }
  const ready = () => !!(window.supabase && window.supabase.createClient && cfg.supabaseUrl && cfg.supabaseKey && /^https?:$/.test(location.protocol));

  function sb() {
    if (!client) {
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'kokohouse-room' },
      });
    }
    return client;
  }

  // 先に入った人が前。同じ時刻なら id の順
  const order = (a, b) => (a.at - b.at) || (a.id < b.id ? -1 : 1);
  const hostOf = () => members[0] || null;
  const isHost = () => { const h = hostOf(); return !!(h && h.key === myKey()); };
  const myKey = () => { const me = Store.me(); return me ? me.id : null; };

  function get() {
    const h = hostOf();
    return { code, status, members: members.slice(), host: h, isHost: isHost(), game: room.game, round: room.round, mode: room.mode };
  }

  function readPresence() {
    if (!ch) return; // 部屋を出たあとに届いた知らせは無視
    const st = ch.presenceState();
    const list = [];
    Object.keys(st).forEach((key) => {
      // 同じ人が2つ出ていたら新しいほうだけ
      const m = st[key].slice().sort((a, b) => (b.seen || 0) - (a.seen || 0))[0];
      if (m) list.push({ key, id: m.id, name: m.name, tag: m.tag, icon: m.icon || null, at: m.at || 0, room: m.room || null });
    });
    list.sort(order);
    members = list;
    const h = hostOf();
    if (h && h.room && h.key !== myKey()) room = Object.assign({}, room, h.room);
    // ホストがぬけて自分がホストになったら、知っている続きを出し直す
    if (isHost() && !(members[0].room && members[0].room.round === room.round && members[0].room.game === room.game)) publish();
    emit();
  }

  function meta() {
    const me = Store.me();
    const m = { id: me.id, name: me.name, tag: me.tag, icon: myIcon, at: joinedAt, seen: Date.now() };
    if (isHost() || members.length === 0) m.room = room;
    return m;
  }
  function publish() { if (ch && status === 'in') ch.track(meta()); }

  // presence に載せるので、アイコンは小さくしておく
  function smallIcon(src) {
    if (!src) return Promise.resolve(null);
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 56;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 56, 56);
        const s = Math.min(img.width, img.height);
        x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 56, 56);
        ok(c.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => ok(null);
      img.src = src;
    });
  }

  async function join(c) {
    c = String(c || '').replace(/\D/g, '').slice(0, 4);
    if (c.length !== 4) throw new Error('部屋の番号は4けたの数字だよ');
    if (!ready()) throw new Error('部屋はネットにつながったサイトでだけ使えるよ');
    if (!Store.me()) throw new Error('先にアカウントを作ってね');
    if (code === c && ch) return;
    await leave(true);
    code = c; status = 'connecting'; members = []; room = { game: null, round: 0, mode: 'near' };
    // 再読みこみでもどってきたときは、最初に入った時刻を使う（ホストがホストのままでいられるように）
    const saved = readSave();
    joinedAt = saved && saved.code === c ? saved.at : Date.now();
    if (saved && saved.code === c && saved.room) room = saved.room;
    myIcon = await smallIcon(Store.me().icon);
    writeSave();
    emit();
    const me = Store.me();
    ch = sb().channel(`kh-room-${c}`, { config: { presence: { key: me.id } } });
    ch.on('presence', { event: 'sync' }, readPresence);
    ch.subscribe((s) => {
      if (s === 'SUBSCRIBED') { status = 'in'; publish(); emit(); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { status = 'error'; emit(); }
      else if (s === 'CLOSED' && code === c) { status = 'off'; emit(); }
    });
  }

  function create() {
    const c = String(1000 + Math.floor(Math.random() * 9000));
    return join(c);
  }

  async function leave(keepSave) {
    const old = ch;
    ch = null; code = null; status = 'off'; members = [];
    if (!keepSave) sessionStorage.removeItem(SAVE);
    if (old) { try { await old.untrack(); } catch (e) { /* もう切れていてもいい */ } try { await sb().removeChannel(old); } catch (e) {} }
    emit();
  }

  function setGame(gameId) {
    if (!isHost()) return;
    room = Object.assign({}, room, { game: gameId || null, round: gameId ? room.round + 1 : room.round });
    publish(); emit();
  }
  function setMode(mode) {
    if (!isHost()) return;
    room = Object.assign({}, room, { mode });
    publish(); emit();
  }

  /* ---------- ゲームごとの部屋ID ----------
     番号・何回目・ゲームから決めるので、みんな同じIDになる。ゲームを変えるたびに新しい部屋になる。 */
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function gameRoomId(kind) {
    const h = hash(`${code}:${room.round}:${room.game}`);
    if (kind === 'digits4') return String(1000 + (h % 9000));
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const len = kind === 'chars6' ? 6 : 4;
    let out = '', x = h;
    for (let i = 0; i < len; i++) { out += A[x % A.length]; x = Math.floor(x / A.length) || hash(out + x); }
    return out;
  }

  // 何番目に入ったか（0 がホスト）
  const seat = () => members.findIndex((m) => m.key === myKey());

  function resume() {
    const v = readSave();
    if (!v || code || !Store.me()) return Promise.resolve(false);
    return join(v.code).then(() => true, () => { sessionStorage.removeItem(SAVE); return false; });
  }

  // アカウントの名前やアイコンが変わったら出し直す
  Store.onChange(() => {
    if (!ch || status !== 'in') return;
    const me = Store.me();
    if (!me) { leave(); return; }
    smallIcon(me.icon).then((i) => { myIcon = i; publish(); });
  });

  return { ready, create, join, leave, get, setGame, setMode, gameRoomId, seat, resume, onChange(f) { listeners.add(f); return () => listeners.delete(f); } };
})();
