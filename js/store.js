/*
 * kokohouse のデータ置き場。
 * この端末の localStorage に置く。名前・アイコン・フレンド・案箱は js/cloud.js がネットとそろえる。
 * 画面側（app.js）は Store.xxx() を見る。フレンドの操作だけは Cloud.xxx()。
 *
 * アカウントの cloud … { key: 鍵, reg: ネットに登録ずみ, v / boxV: 受けとったところまでの番号,
 *   dirty: { 欄: 回数 } まだ送っていない欄, box: { 案のid: 回数 } まだ送っていない案, sent: 申請中の人 }
 * people … ほかの端末の人の名前と小さいアイコン（フレンドと申請の相手だけ）
 */
(function () {
  'use strict';

  const KEY = 'kokohouse:v1';
  const CUR = 'kokohouse:current';
  const ROOM_TTL = 6 * 60 * 60 * 1000; // 部屋は最長6時間
  const MEMBER_TIMEOUT = 150 * 1000; // 2分半反応がない人は部屋から外す（裏タブはタイマーが遅くなるので長め）

  const blank = () => ({ version: 1, accounts: {}, people: {}, mails: [], rooms: {}, feedback: [] });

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

  // フレンドの案箱の控え { me: だれのフレンドか, b: { フレンドのid: { v, odai: { ゲームのid: [案] }, illust: [絵] } } }
  // 自分のデータとは分けて置く。置く場所がたりないときは、こっちを先に捨てる
  const FBOX = 'kokohouse:friendbox';
  let fboxMax = 800000; // 絵に使っていい文字数
  function readFbox(id) {
    try {
      const d = JSON.parse(localStorage.getItem(FBOX));
      if (d && d.me === id && d.b) return d.b;
    } catch (e) { /* こわれていたら取り直す */ }
    return {};
  }
  function write() {
    try {
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {
        if (!localStorage.getItem(FBOX)) throw e;
        localStorage.removeItem(FBOX); fboxMax = 0;
        localStorage.setItem(KEY, JSON.stringify(data));
      }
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
  // 画面に関係あるところが変わったとき（fn が true を返したとき）だけ知らせる
  function quiet(fn) {
    data = read();
    const hit = fn(data);
    write();
    if (hit) emit();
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

  /* ---------- ネットに送るしるし ---------- */
  let seq = now();
  const touch = (a, keys) => { if (a && a.cloud) keys.forEach((k) => { a.cloud.dirty[k] = ++seq; }); };
  const touchBox = (a, ids) => { if (a && a.cloud) ids.forEach((k) => { a.cloud.box[k] = ++seq; }); };
  const CLOUD_KEYS = ['name', 'comment', 'favorite', 'icon', 'iconType', 'card', 'cardType', 'avatar', 'avatarParts', 'readNews'];
  const freshCloud = (key) => ({ key, reg: false, v: 0, boxV: 0, dirty: {}, box: {}, sent: [], pend: [], linked: false });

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
    account(id) { return data.accounts[id] || data.people[id] || null; },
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
    updateMe(patch) { const id = meId(); mutate((d) => { Object.assign(d.accounts[id], patch); touch(d.accounts[id], Object.keys(patch).filter((k) => CLOUD_KEYS.includes(k))); }); },
    settings() { const me = this.me(); return Object.assign(defaultSettings(), me ? me.settings : {}); },
    updateSettings(patch) {
      const id = meId();
      if (!id) return;
      mutate((d) => { d.accounts[id].settings = Object.assign(defaultSettings(), d.accounts[id].settings, patch); });
    },
    deleteAccount(id) {
      if (Object.keys(readFbox(id)).length) localStorage.removeItem(FBOX);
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
    friendState(otherId) {
      const me = this.me();
      if (!me) return 'none';
      if (me.friends.includes(otherId)) return 'friend';
      if (me.requests.includes(otherId)) return 'received';
      if (me.cloud && me.cloud.sent.includes(otherId)) return 'sent';
      return 'none';
    },

    /* ---------- ネットとそろえる（js/cloud.js が使う） ---------- */
    // はじめてネットにつなぐアカウント：いまの中身をぜんぶ「まだ送っていない」にする
    cloudInit(id, makeKey) {
      if (!data.accounts[id] || data.accounts[id].cloud) return;
      mutate((d) => {
        const a = d.accounts[id];
        if (a.cloud) return;
        a.cloud = freshCloud(makeKey());
        a.cloud.pend = a.friends.slice();
        touch(a, CLOUD_KEYS);
        touchBox(a, Object.values(a.odai || {}).flat().concat(a.illust || []).map((x) => x.id));
      });
    },
    isDirty(id) {
      const c = data.accounts[id] && data.accounts[id].cloud;
      return !!c && !c.gone && (!c.reg || Object.keys(c.dirty).length + Object.keys(c.box).length > 0);
    },
    friendBoxKnown(id) { return Object.fromEntries(Object.entries(readFbox(id)).map(([f, x]) => [f, x.v])); },
    friendBoxApply(id, r) {
      const a = data.accounts[id];
      if (!a) return;
      const b = readFbox(id), before = JSON.stringify(b);
      Object.entries(r).forEach(([f, x]) => {
        const odai = {};
        x.odai.forEach((o) => {
          try { (odai[o.game] = odai[o.game] || []).push(Object.assign({ id: `${f}:${o.id}` }, odaiFields(o.data))); } catch (e) { /* 空の案 */ }
        });
        b[f] = { v: x.v, odai, illust: x.illust };
      });
      Object.keys(b).forEach((f) => { if (!a.friends.includes(f)) delete b[f]; });
      // 絵は、みんなの新しいものから順に、入るだけ
      let left = fboxMax;
      const all = Object.keys(b).flatMap((f) => b[f].illust.map((img, i) => ({ f, i, img }))).sort((x, y) => x.i - y.i);
      Object.values(b).forEach((x) => { x.illust = []; });
      all.forEach((x) => { if (x.img.length <= left) { left -= x.img.length; b[x.f].illust.push(x.img); } });
      if (JSON.stringify(b) === before) return;
      try { localStorage.setItem(FBOX, JSON.stringify({ me: id, b })); } catch (e) { fboxMax = 0; localStorage.removeItem(FBOX); }
      emit();
    },
    // 案箱の画面に出す、フレンドごとの数（中身は遊ぶまで見せない）
    friendBoxCount(gameId) {
      const me = this.me();
      if (!me) return [];
      return Object.entries(readFbox(me.id)).filter(([f]) => me.friends.includes(f))
        .map(([f, x]) => ({ name: (this.account(f) || {}).name || '', n: gameId === null ? x.illust.length : (x.odai[gameId] || []).length }))
        .filter((x) => x.n);
    },
    known() { return Object.fromEntries(Object.values(data.people).map((p) => [p.id, p.v])); },
    boxItem(id, itemId) {
      const a = data.accounts[id];
      const ill = (a.illust || []).find((x) => x.id === itemId);
      if (ill) return { id: itemId, kind: 'illust', at: ill.at, data: { img: ill.img } };
      for (const [game, list] of Object.entries(a.odai || {})) {
        const o = list.find((x) => x.id === itemId);
        if (o) return { id: itemId, kind: 'odai', game, at: o.at, data: odaiFields(o) };
      }
      return { id: itemId, kind: itemId[0] === 'i' ? 'illust' : 'odai', at: 0, data: null }; // 消したもの
    },
    // 送っているあいだにまた変わった欄は、しるしを残す
    cloudSaved(id, snap, r, first) {
      quiet((d) => {
        const a = d.accounts[id], c = a && a.cloud;
        if (!c) return false;
        Object.keys(snap).forEach((k) => { if (c.dirty[k] === snap[k]) delete c.dirty[k]; });
        if (first) c.reg = true;
        if (first || c.v === r.prev) c.v = r.v; // 自分の変更だけなら受けとり直さなくていい
        const moved = a.tag !== r.tag && !c.dirty.name;
        if (moved) a.tag = r.tag;
        return moved;
      });
    },
    boxSaved(id, snap) {
      quiet((d) => {
        const c = d.accounts[id] && d.accounts[id].cloud;
        if (c) Object.keys(snap).forEach((k) => { if (c.box[k] === snap[k]) delete c.box[k]; });
        return false;
      });
    },
    cloudApply(id, r) {
      quiet((d) => {
        const a = d.accounts[id];
        if (!a || !a.cloud) return false;
        const c = a.cloud;
        let hit = false;
        if (r.me) {
          CLOUD_KEYS.concat('tag').forEach((k) => {
            if (r.me[k] === undefined || c.dirty[k] || (k === 'tag' && c.dirty.name)) return;
            if (k === 'icon' && !r.me.icon) return;
            if (JSON.stringify(a[k]) !== JSON.stringify(r.me[k])) { a[k] = r.me[k]; hit = true; }
          });
          a.createdAt = Math.min(a.createdAt || Infinity, r.me.createdAt);
          c.v = r.v;
        }
        [['friends', a], ['requests', a], ['sent', c]].forEach(([k, o]) => {
          if (JSON.stringify(o[k]) !== JSON.stringify(r[k])) { o[k] = r[k]; hit = true; }
        });
        r.people.forEach((p) => { d.people[p.id] = p; hit = true; });
        const keep = new Set(Object.values(d.accounts).flatMap((x) => x.friends.concat(x.requests, (x.cloud && x.cloud.sent) || [])));
        Object.keys(d.people).forEach((k) => { if (!keep.has(k)) delete d.people[k]; });
        r.box.forEach((b) => {
          if (c.box[b.id]) return;
          hit = true;
          if (b.kind === 'illust') {
            a.illust = (a.illust || []).filter((x) => x.id !== b.id);
            if (b.data) a.illust.push({ id: b.id, img: b.data.img, at: b.at });
          } else {
            a.odai = a.odai || {};
            Object.keys(a.odai).forEach((g) => { a.odai[g] = a.odai[g].filter((x) => x.id !== b.id); });
            if (b.data) (a.odai[b.game] = a.odai[b.game] || []).push(Object.assign({ id: b.id, at: b.at }, b.data));
          }
        });
        if (r.box.length) {
          const newest = (x, y) => y.at - x.at;
          if (a.illust) a.illust.sort(newest);
          Object.values(a.odai || {}).forEach((l) => l.sort(newest));
        }
        c.boxV = r.boxV;
        if (c.linked && !r.google) { a.google = null; hit = true; } // ほかの端末ではずした
        if (c.linked !== r.google) { c.linked = r.google; hit = true; }
        return hit;
      });
    },
    // ほかの端末で作ったアカウントを、この端末にも入れる（中身はこのあと cloudApply で入る）
    adopt(id, key, google) {
      quiet((d) => {
        const old = d.accounts[id];
        const a = old || {
          id, name: '', tag: '', icon: null, iconType: 'default', card: null, cardType: null, comment: '', favorite: '',
          friends: [], requests: [], readNews: [], google: null, settings: defaultSettings(), createdAt: now(), lastLogin: now(),
        };
        a.cloud = Object.assign(freshCloud(key), { reg: true });
        if (google) { a.google = { uid: google.uid, email: google.email }; a.cloud.linked = true; }
        d.accounts[id] = a;
        return false;
      });
    },
    setLinked(id, on) { mutate((d) => { const a = d.accounts[id]; if (a && a.cloud) a.cloud.linked = on; if (a && !on) a.google = null; }); },
    setGone(id) { mutate((d) => { if (d.accounts[id]) d.accounts[id].cloud.gone = true; }); },
    donePend(id, f) { quiet((d) => { const c = d.accounts[id].cloud; c.pend = c.pend.filter((x) => x !== f); return false; }); },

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
    news() { return (window.NEWS || []).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); }, // 同じ日はファイルに書いた順
    markNewsRead(newsId) {
      const id = meId();
      mutate((d) => { const a = d.accounts[id]; if (!a.readNews.includes(newsId)) { a.readNews.push(newsId); touch(a, ['readNews']); } });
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
    /* 案箱：自分で足したお題（アカウントごと） */
    myOdai(gameId) { const me = this.me(); return (me && me.odai && me.odai[gameId]) || []; },
    addOdai(gameId, item) {
      const id = meId();
      mutate((d) => {
        const a = d.accounts[id];
        a.odai = a.odai || {};
        const o = Object.assign({ id: uid('o'), at: now() }, odaiFields(item));
        a.odai[gameId] = [o].concat(a.odai[gameId] || []);
        touchBox(a, [o.id]);
      });
    },
    updateOdai(gameId, odaiId, item) {
      const id = meId();
      mutate((d) => {
        const list = (d.accounts[id].odai || {})[gameId] || [];
        const i = list.findIndex((o) => o.id === odaiId);
        if (i >= 0) { list[i] = Object.assign({ id: odaiId, at: list[i].at }, odaiFields(item)); touchBox(d.accounts[id], [odaiId]); }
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
        const x = { id: uid('i'), img, at: now() };
        a.illust.unshift(x);
        touchBox(a, [x.id]);
      });
    },
    removeIllust(illId) {
      const id = meId();
      mutate((d) => { const a = d.accounts[id]; a.illust = (a.illust || []).filter((x) => x.id !== illId); touchBox(a, [illId]); });
    },
    removeOdai(gameId, odaiId) {
      const id = meId();
      mutate((d) => {
        const a = d.accounts[id];
        if (a.odai && a.odai[gameId]) { a.odai[gameId] = a.odai[gameId].filter((o) => o.id !== odaiId); touchBox(a, [odaiId]); }
      });
    },
    // 消した案を、同じ場所に戻す
    restoreOdai(gameId, item) {
      const id = meId();
      mutate((d) => {
        const a = d.accounts[id];
        a.odai = a.odai || {};
        a.odai[gameId] = (a.odai[gameId] || []).filter((o) => o.id !== item.id).concat(item).sort((x, y) => y.at - x.at);
        touchBox(a, [item.id]);
      });
    },
    addFeedback({ kind, gameId, title, text }) {
      const id = meId();
      mutate((d) => d.feedback.push({ id: uid('f'), kind, gameId: gameId || '', title, text, author: id, at: now() }));
    },
    // この端末に保存した、自分の分だけ
    feedback() { const id = meId(); return data.feedback.filter((f) => f.author === id).sort((a, b) => b.at - a.at); },

    /* ---------- データまるごと ---------- */
    exportJSON() { return JSON.stringify(read(), null, 2); },
    importJSON(text) {
      const d = JSON.parse(text);
      if (!d || d.version !== 1 || typeof d.accounts !== 'object') throw new Error('kokohouse のバックアップではないみたい');
      data = Object.assign(blank(), d);
      write();
      emit();
    },
    resetAll() { localStorage.removeItem(KEY); localStorage.removeItem(FBOX); this.logout(); data = blank(); emit(); },
  };

  window.Store = Store;
})();
