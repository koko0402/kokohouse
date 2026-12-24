/*
 * Google ログイン（Supabase Auth）。
 * ログインで「だれか」を確かめる。アカウントの中身をネットとそろえるのは js/cloud.js。
 *
 * 流れ：
 *  - はじめての人：Googleでログイン → 名前を決めてアカウントを作る（Googleとつながった状態）
 *  - 2回目から：Googleでログイン → つながっているアカウントにそのまま入る（ほかの端末で作ったアカウントでも）
 *  - いまのアカウントをつなぐ：設定 > アカウント > Google「つなぐ」
 */
window.Auth = (function () {
  'use strict';
  const cfg = window.KOKO_CONFIG || {};
  const LINKING = 'kokohouse:linking'; // 「つなぐ」を押したアカウントのid（Googleから戻ってくるまで覚えておく）

  const onWeb = location.protocol === 'http:' || location.protocol === 'https:';
  const hasLib = !!(window.supabase && window.supabase.createClient);
  const configured = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const ready = onWeb && hasLib && configured;

  const client = ready ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;
  let user = null;

  /** 使えない理由（使えるなら空文字） */
  function why() {
    if (!configured) return 'サーバーの設定がまだだよ（js/config.js）';
    if (!onWeb) return 'ファイルを直接ひらいた状態だと使えないよ（サイトとして開いてね）';
    if (!hasLib) return 'ログインの部品を読みこめなかったよ（ネットにつながってる？）';
    return '';
  }

  function profile(u) {
    const m = (u && u.user_metadata) || {};
    return {
      uid: u.id,
      email: u.email || m.email || '',
      name: (m.full_name || m.name || '').trim(),
      picture: m.avatar_url || m.picture || '',
    };
  }

  /** Googleの画面へ移動する。linkId を渡すと、戻ってきたときそのアカウントにつなぐ */
  async function signInGoogle(linkId) {
    if (!ready) throw new Error(why());
    // Supabase 側で Google が ON になっているか先に確かめる（OFF のまま飛ぶとエラー画面になるので）
    try {
      const st = await fetch(`${cfg.supabaseUrl}/auth/v1/settings`, { headers: { apikey: cfg.supabaseKey } }).then((r) => r.json());
      if (st.external && st.external.google === false) throw new Error('Googleログインはまだ準備中だよ（Supabase で Google が OFF）');
    } catch (e) {
      if (e.message.startsWith('Google')) throw e;
      throw new Error('サーバーにつながらなかったよ（ネットにつながってる？）');
    }
    if (linkId) localStorage.setItem(LINKING, linkId); else localStorage.removeItem(LINKING);
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
  }

  async function signOut() {
    user = null;
    if (client) { try { await client.auth.signOut(); } catch (e) { console.error(e); } }
  }

  /**
   * ページを開いたときに1回よぶ。Googleから戻ってきたかを調べて結果を返す。
   *  { kind: 'none' }                       ログインしていない
   *  { kind: 'linked', id, google }         アカウントにつないだ（設定から）
   *  { kind: 'login', id, google }          つながっているアカウントに入れる
   *  { kind: 'new', google }                まだアカウントがない（作る画面へ）
   *  { kind: 'taken', google }              ほかのアカウントにもうつながっている
   *  { kind: 'error', message }
   */
  async function start() {
    if (!ready) return { kind: 'none' };
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data.session) return { kind: 'none' };
      user = data.session.user;
      const g = profile(user);
      // URLに残ったログイン用の文字を消す
      if (location.hash.includes('access_token') || location.search.includes('code=')) {
        history.replaceState(null, '', location.pathname);
      }
      const linkId = localStorage.getItem(LINKING);
      localStorage.removeItem(LINKING);
      const owner = Store.accountByGoogle(g.uid);
      if (linkId && Store.account(linkId)) {
        if (owner && owner.id !== linkId) return { kind: 'taken', google: g };
        if (await Cloud.link(linkId) !== 'ok') return { kind: 'taken', google: g };
        Store.linkGoogle(linkId, g);
        return { kind: 'linked', id: linkId, google: g };
      }
      if (owner) return { kind: 'login', id: owner.id, google: g };
      if (!Store.me()) {
        const id = await Cloud.googleLogin(g);
        if (id) return { kind: 'login', id, google: g };
      }
      return { kind: 'new', google: g };
    } catch (e) {
      console.error(e);
      return { kind: 'error', message: e.message || String(e) };
    }
  }

  return {
    client,
    get ready() { return ready; },
    get user() { return user ? profile(user) : null; },
    why,
    signInGoogle,
    signOut,
    start,
  };
})();
