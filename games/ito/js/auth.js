/* ============================================================
   auth.js : 匿名ログイン
   　DBのルールを「ログイン済みの人だけ読み書きできる」にするため、
   　起動時にこっそり匿名アカウントでサインインする。
   　プレイヤーが何か入力する必要はない。

   　方針：ログインに失敗してもここではゲームを止めない。
   　　　　止めると、Firebase側の設定漏れだけで全員が遊べなくなるため。
   　　　　ルールがログイン必須になっている場合は、この後のDB操作が
   　　　　PERMISSION_DENIED になるので、そこで案内する（room.js）。
   ============================================================ */

let authReady = null;

/** 起動時に呼ぶ。サインインの決着（成功でも失敗でも）を待つPromiseを作る */
function startAuth() {
  authReady = new Promise(resolve => {
    let settled = false;
    const finish = user => {
      if (settled) return;
      settled = true;
      state.uid = user ? user.uid : null;
      resolve(user);
    };

    let auth;
    try {
      auth = firebase.auth();
    } catch (e) {
      state.authError = 'auth-sdk-missing';
      console.warn('Firebase Auth を読み込めませんでした。ログイン無しで続行します。', e);
      finish(null);
      return;
    }

    // 再読み込み時など、既にサインイン済みならここで解決する
    auth.onAuthStateChanged(user => { if (user) finish(user); });

    auth.signInAnonymously().catch(err => {
      state.authError = (err && err.code) || String(err);
      console.warn('匿名ログインできませんでした（' + state.authError + '）。ログイン無しで続行します。');
      finish(null);
    });
  });
  return authReady;
}

/** DBを触る前に必ず通す。決着するまで待つだけで、失敗しても止めない */
function waitForAuth() {
  if (!authReady) startAuth();
  return authReady;
}

/** DBに拒否されたときのメッセージ（原因がログインかどうかで出し分ける） */
function permissionDeniedMessage() {
  if (state.authError) {
    return 'ログインできていないため部屋に入れません。\n'
         + 'ページを再読み込みしてもだめなら、しばらく待ってからお試しください。';
  }
  return '部屋に入る権限がありません。時間をおいてお試しください。';
}
