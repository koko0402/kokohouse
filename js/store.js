/*
 * kokohouse のデータ置き場。
 * いまはこの端末の localStorage に保存している（おためし版）。
 * オンライン対応するときは、このファイルの中身をサーバー（例: Supabase）向けに差し替える。
 * 画面側（app.js）は Store.xxx() だけを使うので、差し替えても画面は変えなくてよい。
 */
(function () {
  'use strict';

  const KEY = 'kokohouse:v1';
  const CUR = 'kokohouse:current';
  const ROOM_TTL = 6 * 60 * 60 * 1000; // 部屋は最長6時間
  const MEMBER_TIMEOUT = 150 * 1000; // 2分半反応がない人は部屋から外す（裏タブはタイマーが遅くなるので長め）

  const blank = () => ({ version: 1, accounts: {}, mails: [], rooms: {}, feedback: [] });

  function read() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.version === 1) return Object.assign(blank(), d);
    } catch (e) { /* 壊れていたら作り直す */ }
    return blank();
  }

  let data = read();
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

  // 案箱の1つの案に入れていい欄
  const ODAI_KEYS = { theme: 80, sub: 30, ans: 40, ret: 30, low: 12, high: 12, hint: 800 };
  const odaiFields = (item) => {
    const o = {};
    Object.keys(ODAI_KEYS).forEach((k) => { const v = String((item && item[k]) || '').trim().slice(0, ODAI_KEYS[k]); if (v) o[k] = v; });
    if (!o.theme) throw new Error('お題を書いてね');
    return o;
  };
  const ILLUST_MAX = 60;
  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      console.error(e);
      throw new Error('保存できませんでした（容量がいっぱいかも）');
    }
  }
  // いつも最新を読み直してから書きかえる（別タブとのぶつかりを減らす）
  function mutate(fn) {
    data = read();
    const r = fn(data);
    write();
    emit();
    return r;
  }
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { data = read(); emit(); }
  });

  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const now = () => Date.now();
  const defaultSettings = () => ({
    bg: 'oak',
    customBg: null,
    se: 0.5,
    ui: 'note',   // 画面のスタイル：note（ノート） / launcher（ゲームランチャー風）
  });
  const meId = () => Store.currentId();

  function linkFriends(a, b) {
    if (!a.friends.includes(b.id)) a.friends.push(b.id);
    if (!b.friends.includes(a.id)) b.friends.push(a.id);
    a.requests = a.requests.filter((x) => x !== b.id);
    b.requests = b.requests.filter((x) => x !== a.id);
  }

  function pruneRooms(d) {
    const t = now();
    for (const [id, r] of Object.entries(d.rooms)) {
      r.members = r.members.filter((m) => t - m.seen < MEMBER_TIMEOUT);
      if (!r.members.length || t - r.createdAt > ROOM_TTL) delete d.rooms[id];
      else if (!r.members.some((m) => m.id === r.hostId)) r.hostId = r.members[0].id;
    }
  }

  const Store = {
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },

    /* ---------- アカウント ---------- */
    accounts() { return Object.values(data.accounts).sort((a, b) => b.lastLogin - a.lastLogin); },
    account(id) { return data.accounts[id] || null; },
    currentId() {
      // タブごとに別アカウントで入れるように sessionStorage を優先
      const id = sessionStorage.getItem(CUR) || localStorage.getItem(CUR);
      return id && data.accounts[id] ? id : null;
    },
    me() { const id = this.currentId(); return id ? data.accounts[id] : null; },
    login(id) {
      sessionStorage.setItem(CUR, id);
      localStorage.setItem(CUR, id);
      mutate((d) => { if (d.accounts[id]) d.accounts[id].lastLogin = now(); });
    },
    logout() { sessionStorage.removeItem(CUR); localStorage.removeItem(CUR); },
    createAccount({ name, icon, iconType = 'default', google }) {
      const id = uid('u');
      mutate((d) => {
        const used = new Set(Object.values(d.accounts).filter((a) => a.name === name).map((a) => a.tag));
        let tag;
        do { tag = String(1000 + Math.floor(Math.random() * 9000)); } while (used.has(tag));
        d.accounts[id] = {
          id, name, tag, icon,
          iconType, card: null, cardType: null,
          comment: '', favorite: '',
          friends: [], requests: [], readNews: [],
          google: google ? { uid: google.uid, email: google.email } : null,
          settings: defaultSettings(),
          createdAt: now(), lastLogin: now(),
        };
      });
      this.login(id);
      return id;
    },
    accountByGoogle(uid) { return Object.values(data.accounts).find((a) => a.google && a.google.uid === uid) || null; },
    linkGoogle(id, g) { mutate((d) => { if (d.accounts[id]) d.accounts[id].google = { uid: g.uid, email: g.email }; }); },
    unlinkGoogle(id) { mutate((d) => { if (d.accounts[id]) d.accounts[id].google = null; }); },
    updateMe(patch) { const id = meId(); mutate((d) => Object.assign(d.accounts[id], patch)); },
    settings() { const me = this.me(); return Object.assign(defaultSettings(), me ? me.settings : {}); },
    updateSettings(patch) {
      const id = meId();
      if (!id) return;
      mutate((d) => { d.accounts[id].settings = Object.assign(defaultSettings(), d.accounts[id].settings, patch); });
    },
    deleteAccount(id) {
      mutate((d) => {
        delete d.accounts[id];
        for (const a of Object.values(d.accounts)) {
          a.friends = a.friends.filter((x) => x !== id);
          a.requests = a.requests.filter((x) => x !== id);
        }
        for (const r of Object.values(d.rooms)) r.members = r.members.filter((m) => m.id !== id);
        pruneRooms(d);
      });
      if (sessionStorage.getItem(CUR) === id || localStorage.getItem(CUR) === id) this.logout();
    },

    /* ---------- フレンド ---------- */
    searchAccounts(q) {
      q = q.trim().toLowerCase();
      if (!q) return [];
      const [n, t] = q.split('#');
      const me = meId();
      return Object.values(data.accounts)
        .filter((a) => a.id !== me && a.name.toLowerCase().includes(n) && (!t || a.tag.startsWith(t)))
        .slice(0, 30);
    },
    friendState(otherId) {
      const me = this.me();
      const o = data.accounts[otherId];
      if (!me || !o) return 'none';
      if (me.friends.includes(otherId)) return 'friend';
      if (me.requests.includes(otherId)) return 'received';
      if (o.requests.includes(me.id)) return 'sent';
      return 'none';
    },
    sendRequest(toId) {
      const id = meId();
      return mutate((d) => {
        const me = d.accounts[id], o = d.accounts[toId];
        if (!o) return 'notfound';
        if (me.friends.includes(toId)) return 'friend';
        if (me.requests.includes(toId)) { linkFriends(me, o); return 'accepted'; }
        if (!o.requests.includes(id)) o.requests.push(id);
        return 'sent';
      });
    },
    acceptRequest(fromId) {
      const id = meId();
      mutate((d) => { const o = d.accounts[fromId]; if (o) linkFriends(d.accounts[id], o); });
    },
    declineRequest(fromId) {
      const id = meId();
      mutate((d) => { d.accounts[id].requests = d.accounts[id].requests.filter((x) => x !== fromId); });
    },
    removeFriend(otherId) {
      const id = meId();
      mutate((d) => {
        const me = d.accounts[id], o = d.accounts[otherId];
        me.friends = me.friends.filter((x) => x !== otherId);
        if (o) o.friends = o.friends.filter((x) => x !== id);
      });
    },

    /* ---------- メール ---------- */
    sendMail(toId, subject, body, extra = {}) {
      const id = meId();
      mutate((d) => d.mails.push(Object.assign({
        id: uid('m'), from: id, to: toId, subject, body, at: now(), read: false, hiddenFor: [],
      }, extra)));
    },
    inbox() {
      const id = meId();
      return data.mails.filter((m) => m.to === id && !m.hiddenFor.includes(id)).sort((a, b) => b.at - a.at);
    },
    sent() {
      const id = meId();
      return data.mails.filter((m) => m.from === id && !m.hiddenFor.includes(id)).sort((a, b) => b.at - a.at);
    },
    mail(id) { return data.mails.find((m) => m.id === id) || null; },
    markRead(mailId) {
      const id = meId();
      mutate((d) => { const m = d.mails.find((x) => x.id === mailId); if (m && m.to === id) m.read = true; });
    },
    hideMail(mailId) {
      const id = meId();
      mutate((d) => {
        const m = d.mails.find((x) => x.id === mailId);
        if (m && !m.hiddenFor.includes(id)) m.hiddenFor.push(id);
        d.mails = d.mails.filter((x) => !(x.hiddenFor.includes(x.from) && x.hiddenFor.includes(x.to)));
      });
    },
    news() { return (window.NEWS || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)); },
    markNewsRead(newsId) {
      const id = meId();
      mutate((d) => { const a = d.accounts[id]; if (!a.readNews.includes(newsId)) a.readNews.push(newsId); });
    },
    unread() {
      const me = this.me();
      if (!me) return { mail: 0, news: 0, friend: 0 };
      return {
        mail: this.inbox().filter((m) => !m.read).length,
        news: (window.NEWS || []).filter((n) => !me.readNews.includes(n.id)).length,
        friend: me.requests.filter((x) => data.accounts[x]).length,
      };
    },

    /* ---------- 部屋 ---------- */
    rooms({ gameId, mode } = {}) {
      const t = now();
      return Object.values(data.rooms)
        .filter((r) => (!gameId || r.gameId === gameId) && (!mode || r.mode === mode))
        .filter((r) => r.members.some((m) => t - m.seen < MEMBER_TIMEOUT) && t - r.createdAt < ROOM_TTL)
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    room(id) { return data.rooms[id] || null; },
    findRoomByCode(code) { return this.rooms().find((r) => r.code === code) || null; },
    createRoom({ gameId, mode, name, max, password, visibility }) {
      const id = meId();
      return mutate((d) => {
        pruneRooms(d);
        const codes = new Set(Object.values(d.rooms).map((r) => r.code));
        let code;
        do { code = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); } while (codes.has(code));
        const rid = uid('r');
        d.rooms[rid] = {
          id: rid, code, gameId, mode, name, max,
          password: password || '', visibility: visibility || 'public',
          hostId: id, members: [{ id, ready: false, seen: now() }],
          status: 'waiting', createdAt: now(),
        };
        return rid;
      });
    },
    joinRoom(roomId, password = '') {
      const id = meId();
      return mutate((d) => {
        pruneRooms(d);
        const r = d.rooms[roomId];
        if (!r) return 'notfound';
        const mine = r.members.find((m) => m.id === id);
        if (mine) { mine.seen = now(); return 'ok'; }
        if (r.status === 'playing') return 'playing';
        if (r.members.length >= r.max) return 'full';
        if (r.visibility === 'friends') {
          const host = d.accounts[r.hostId];
          if (!host || !host.friends.includes(id)) return 'friendsOnly';
        }
        if (r.password && r.password !== password) return 'password';
        r.members.push({ id, ready: false, seen: now() });
        return 'ok';
      });
    },
    leaveRoom(roomId) {
      const id = meId();
      mutate((d) => {
        const r = d.rooms[roomId];
        if (!r) return;
        r.members = r.members.filter((m) => m.id !== id);
        pruneRooms(d);
      });
    },
    heartbeat(roomId) {
      const id = meId();
      mutate((d) => {
        const r = d.rooms[roomId];
        if (r) { const m = r.members.find((x) => x.id === id); if (m) m.seen = now(); }
        pruneRooms(d);
      });
    },
    setReady(roomId, ready) {
      const id = meId();
      mutate((d) => { const m = d.rooms[roomId] && d.rooms[roomId].members.find((x) => x.id === id); if (m) m.ready = ready; });
    },
    startRoom(roomId) {
      const id = meId();
      mutate((d) => { const r = d.rooms[roomId]; if (r && r.hostId === id) { r.status = 'playing'; r.startedAt = now(); } });
    },
    backToLobby(roomId) {
      const id = meId();
      mutate((d) => {
        const r = d.rooms[roomId];
        if (r && r.hostId === id) { r.status = 'waiting'; r.members.forEach((m) => { m.ready = false; }); }
      });
    },

    /* ---------- フィードバック ---------- */
    /* お題箱：自分で足したお題（アカウントごと） */
    myOdai(gameId) { const me = this.me(); return (me && me.odai && me.odai[gameId]) || []; },
    addOdai(gameId, item) {
      const id = meId();
      mutate((d) => {
        const a = d.accounts[id];
        a.odai = a.odai || {};
        a.odai[gameId] = [Object.assign({ id: uid('o'), at: now() }, odaiFields(item))].concat(a.odai[gameId] || []);
      });
    },
    updateOdai(gameId, odaiId, item) {
      const id = meId();
      mutate((d) => {
        const list = (d.accounts[id].odai || {})[gameId] || [];
        const i = list.findIndex((o) => o.id === odaiId);
        if (i >= 0) list[i] = Object.assign({ id: odaiId, at: list[i].at }, odaiFields(item));
      });
    },
    /* イラスト箱：起承転結などで使う絵（アカウントごと） */
    myIllust() { const me = this.me(); return (me && me.illust) || []; },
    addIllust(img) {
      const id = meId();
      mutate((d) => {
        const a = d.accounts[id];
        a.illust = a.illust || [];
        if (a.illust.length >= ILLUST_MAX) throw new Error(`イラストは${ILLUST_MAX}枚まで。いらないのを消してね`);
        a.illust.unshift({ id: uid('i'), img, at: now() });
      });
    },
    removeIllust(illId) {
      const id = meId();
      mutate((d) => { const a = d.accounts[id]; a.illust = (a.illust || []).filter((x) => x.id !== illId); });
    },
    removeOdai(gameId, odaiId) {
      const id = meId();
      mutate((d) => {
        const a = d.accounts[id];
        if (a.odai && a.odai[gameId]) a.odai[gameId] = a.odai[gameId].filter((o) => o.id !== odaiId);
      });
    },
    addFeedback({ kind, gameId, title, text }) {
      const id = meId();
      mutate((d) => d.feedback.push({ id: uid('f'), kind, gameId: gameId || '', title, text, author: id, at: now() }));
    },
    feedback() { return data.feedback.slice().sort((a, b) => b.at - a.at); },

    /* ---------- データまるごと ---------- */
    exportJSON() { return JSON.stringify(read(), null, 2); },
    importJSON(text) {
      const d = JSON.parse(text);
      if (!d || d.version !== 1 || typeof d.accounts !== 'object') throw new Error('kokohouse のバックアップではないみたい');
      data = Object.assign(blank(), d);
      write();
      emit();
    },
    resetAll() { localStorage.removeItem(KEY); this.logout(); data = blank(); emit(); },
  };

  window.Store = Store;
})();
