/*
 * アカウント・フレンド・案箱を、ネット（Supabase）とそろえる。
 *
 * 画面は Store（この端末の控え）だけを見る。ここは裏で
 *   1. 端末で変わったところ（cloud.dirty / cloud.box）を送る
 *   2. ほかの端末やフレンドの変更を受けとって Store に入れる
 * をくり返す。電波がないときは送らずに残しておいて、つながったら送る。
 *
 * サーバーの表は直接さわれない。端末ごとの鍵（cloud.key）を持っている人だけが、
 * kh_ で始まる関数を通して自分のぶんを読み書きできる。鍵は人に見せない。
 */
window.Cloud = (function () {
  'use strict';
  const client = Auth.client;
  const FIELDS = ['name', 'tag', 'comment', 'favorite', 'icon', 'iconType', 'card', 'cardType', 'avatar', 'avatarParts', 'readNews'];
  let state = client ? 'wait' : 'off'; // off / wait / ok / offline / gone
  let savedAt = 0, running = null, again = false, timer = null;
  const notices = new Set();
  const notice = (t) => notices.forEach((f) => f(t));

  const MSG = {
    kh_auth: 'このアカウントに入る鍵が合わないよ',
    kh_bad: '送れない内容だったよ',
    kh_full: 'いまは新しいアカウントを作れないよ',
    kh_many: '返事待ちの申請が多すぎるよ',
  };
  async function rpc(name, args) {
    if (!client) throw new Error(Auth.why() || 'ネットにつながっていないよ');
    let r;
    try { r = await client.rpc(name, args); } catch (e) { r = { error: e }; }
    if (r.error) {
      const code = (String(r.error.message || '').match(/kh_\w+/) || [])[0];
      const known = code && MSG[code];
      const e = new Error(known || 'ネットにつながらなかったよ');
      e.code = known ? code : 'net';
      if (!known) console.warn(name, r.error);
      throw e;
    }
    return r.data;
  }
  const newKey = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const auth = (id) => ({ p_id: id, p_key: Store.account(id).cloud.key });

  // 一覧に出す小さいアイコン
  function thumb(src) {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 96;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 96, 96);
        const s = Math.min(img.width, img.height);
        x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96);
        ok(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => ok(null);
      img.src = src;
    });
  }
  async function pack(a, keys) {
    const p = {};
    keys.forEach((k) => { p[k] = a[k] === undefined ? null : a[k]; });
    ['avatarParts', 'readNews'].forEach((k) => { if (k in p && !p[k]) p[k] = []; });
    if (p.icon) { const t = await thumb(p.icon); if (t) p.thumb = t; } else delete p.icon;
    return p;
  }

  /* ---------- 送る ---------- */
  async function push(id) {
    let a = Store.account(id), c = a.cloud;
    if (!c.reg) {
      const snap = Object.assign({}, c.dirty);
      const r = await rpc('kh_register', Object.assign(auth(id), { p_profile: await pack(a, FIELDS) }));
      Store.cloudSaved(id, snap, r, true);
    } else if (Object.keys(c.dirty).length) {
      const snap = Object.assign({}, c.dirty);
      const r = await rpc('kh_save', Object.assign(auth(id), { p_patch: await pack(a, Object.keys(snap)) }));
      Store.cloudSaved(id, snap, r, false);
    }
    for (;;) {
      a = Store.account(id);
      const ids = a ? Object.keys(a.cloud.box).slice(0, 20) : [];
      if (!ids.length) break;
      const snap = {};
      ids.forEach((k) => { snap[k] = a.cloud.box[k]; });
      const r = await rpc('kh_box', Object.assign(auth(id), { p_items: ids.map((k) => Store.boxItem(id, k)) }));
      Store.boxSaved(id, snap);
      if (r.bad && r.bad.length) notice('案箱がいっぱいで、ネットに保存できないものがあったよ');
    }
  }

  // この端末のアカウントを Google とつなぐ
  async function linkIfNeeded(id) {
    const a = Store.account(id), u = Auth.user;
    if (!a || !a.google || a.cloud.linked || !u || u.uid !== a.google.uid) return;
    const r = await rpc('kh_link', auth(id));
    if (r === 'ok') Store.setLinked(id, true);
    if (r === 'taken') {
      Store.unlinkGoogle(id);
      await Auth.signOut();
      notice('そのGoogleは、ほかの端末で作ったアカウントにつながっているよ');
    }
  }

  // 前からこの端末どうしでフレンドだった人に、ネットでも申請する（おたがいにそろったらフレンドになる）
  async function oldFriends(id) {
    for (const f of (Store.account(id).cloud.pend || []).slice()) {
      const r = await rpc('kh_friend', Object.assign(auth(id), { p_other: f, p_act: 'request' }));
      if (r !== 'notfound') Store.donePend(id, f);
    }
  }

  // フレンドの案箱（遊ぶときにまぜる）。フレンドが変わったときか、1分に1回くらい
  let fbAt = 0, fbFor = '';
  async function friendBox(id) {
    const a = Store.account(id);
    if (!a) return;
    const who = id + a.friends.join();
    if (who === fbFor && Date.now() - fbAt < 50000) return;
    Store.friendBoxApply(id, a.friends.length ? await rpc('kh_friend_box', Object.assign(auth(id), { p_known: Store.friendBoxKnown(id) })) : {});
    fbFor = who; fbAt = Date.now();
  }

  /* ---------- そろえる ---------- */
  async function once() {
    const id = Store.currentId();
    if (id) Store.cloudInit(id, newKey);
    // いま入っていないアカウントも、送り残しがあれば送る
    for (const x of Store.accounts()) {
      if (x.id === id || !x.cloud || !x.cloud.reg || x.cloud.gone || !Store.isDirty(x.id)) continue;
      await push(x.id);
    }
    if (!id) return;
    if (Store.account(id).cloud.gone) { state = 'gone'; return; }
    try {
      await push(id);
      if (!Store.account(id)) return;
      await linkIfNeeded(id);
      await oldFriends(id);
      const c = Store.account(id).cloud;
      const r = await rpc('kh_sync', Object.assign(auth(id), { p_v: c.v || 0, p_box: c.boxV || 0, p_known: Store.known() }));
      Store.cloudApply(id, r);
      await friendBox(id);
    } catch (e) {
      // 鍵が合わない＝ほかの端末でアカウントを消した
      if (e.code === 'kh_auth' && Store.account(id) && Store.account(id).cloud.reg) { Store.setGone(id); state = 'gone'; return; }
      throw e;
    }
    state = 'ok'; savedAt = Date.now();
  }
  function run() {
    if (!client) return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      do {
        again = false;
        try { await once(); } catch (e) { state = 'offline'; if (e.code !== 'net') console.warn(e); }
      } while (again);
    })().finally(() => { running = null; });
    return running;
  }
  const soon = (ms = 1000) => { clearTimeout(timer); timer = setTimeout(run, ms); };

  // 送るものがあるとき、作ったばかりのとき、ほかのアカウントに入ったとき
  let last = null;
  Store.onChange(() => {
    const id = Store.currentId();
    if (!id) { last = null; return; }
    if (id !== last || !Store.account(id).cloud || Store.isDirty(id)) soon(id === last ? 1000 : 200);
    last = id;
  });
  if (client) {
    setInterval(() => { if (!document.hidden) run(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(200); });
    window.addEventListener('online', () => soon(200));
  }

  /* ---------- 画面から呼ぶもの ---------- */
  // 自分がネットにいることをたしかめてから呼ぶ
  async function ready(id) {
    Store.cloudInit(id, newKey);
    if (!Store.account(id).cloud.reg) await push(id);
    return auth(id);
  }
  const me = () => ready(Store.currentId());

  async function adopt(id, key, google) {
    const r = await rpc('kh_sync', { p_id: id, p_key: key, p_v: 0, p_box: 0, p_known: {} });
    Store.adopt(id, key, google);
    Store.cloudApply(id, r);
    return id;
  }

  return {
    get state() { return state; },
    get savedAt() { return savedAt; },
    run, soon,
    onNotice(f) { notices.add(f); },
    async search(q) { return rpc('kh_search', Object.assign(await me(), { p_q: q })); },
    async profile(other) { return rpc('kh_profile', Object.assign(await me(), { p_other: other })); },
    async friend(other, act) {
      const r = await rpc('kh_friend', Object.assign(await me(), { p_other: other, p_act: act }));
      await run();
      return r;
    },
    async link(id) { const r = await rpc('kh_link', await ready(id)); if (r === 'ok') Store.setLinked(id, true); return r; },
    async unlink(id) { if (Store.account(id).cloud && Store.account(id).cloud.reg) await rpc('kh_unlink', auth(id)); Store.setLinked(id, false); },
    async remove(id) {
      const c = Store.account(id).cloud;
      if (!c || !c.reg || c.gone) return;
      if (running) await running;
      try { await rpc('kh_delete', auth(id)); } catch (e) { if (e.code !== 'kh_auth') throw e; }
    },
    async googleLogin(google) {
      const key = newKey(), id = await rpc('kh_google_login', { p_newkey: key });
      return id ? adopt(id, key, google) : null;
    },
    async makeCode() { const a = await me(); await run(); return rpc('kh_transfer_make', a); },
    async useCode(code) {
      const key = newKey(), id = await rpc('kh_transfer_use', { p_code: code, p_newkey: key });
      if (!id) throw new Error('コードがちがうか、時間切れだよ');
      return adopt(id, key, null);
    },
  };
})();
