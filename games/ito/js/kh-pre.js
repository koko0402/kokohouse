/* kokohouse の部屋から来たとき（?khroom=1234）の下準備。main.js より前に読む。
   ・入室の控えを kokohouse のアカウントごとに分ける（同じ端末で別の人が開いても席を取りあわない）
   ・前に入っていた別の部屋の控えで、勝手にもどらないようにする */
(function () {
  const id = new URLSearchParams(location.search).get('khroom');
  if (!id) return;
  document.body.classList.add('from-room'); // 部屋IDは自動で決まるので、画面には出さない
  let who = '';
  try { who = sessionStorage.getItem('kokohouse:current') || localStorage.getItem('kokohouse:current') || ''; } catch (e) {}
  if (who) CONFIG.SESSION_KEY = 'ito-session:' + who;
  const original = loadSession;
  loadSession = function () {
    const s = original();
    return s && s.roomId === id ? s : null;
  };
})();
