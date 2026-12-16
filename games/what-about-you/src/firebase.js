/**
 * Firebase の初期化
 *
 * firebaseConfig は Firebase コンソール →
 * プロジェクトの設定 → マイアプリ から取得した値に置き換えること。
 * apiKey はクライアントに露出して問題ない識別子で、
 * 実際のアクセス制御は firestore.rules が担う。
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCRTS_NuEcquVSiZdExAIVBXxB3HWIFvfY",
  authDomain: "what-about-you-game.firebaseapp.com",
  projectId: "what-about-you-game",
  storageBucket: "what-about-you-game.firebasestorage.app",
  messagingSenderId: "449779071436",
  appId: "1:449779071436:web:90e3420b21a5f71f4ac569"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
