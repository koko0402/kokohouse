# kokohouse

友達（オンラインでもリアルでも）とワイワイ遊ぶための、自作ゲームの置き場所。
いまは **おためし版（v0.1）**：アカウント・フレンド・案箱は Supabase に保存して、端末にも控えを置く（`js/cloud.js` と `js/store.js`）。背景と音はその端末だけ。

## ひらきかた

- `index.html` をダブルクリックで開けば動く（サーバーいらず）
- もしくはこのフォルダで `python3 -m http.server 8766` → http://127.0.0.1:8766
- ファイルを書きかえたのに変わらないときは **Cmd + Shift + R**（キャッシュを無視して再読みこみ）

## 画面のながれ

```
はじめて → アカウント作成（なまえ＋アイコン：手描き か 写真。あとでもOK）
タイトル
├─ プレイ → 近く / オンライン → ゲーム選択 → 部屋を作る / 部屋を探す → ロビー → ゲーム
├─ ゲーム説明 → ゲーム一覧（ルール・元ネタ・参考動画） / フィードバック（新しい案・改善点）
├─ プロフィール → なまえ・ひとこと・お気に入り / アイコン（手描き か 写真） / じこしょうかい（手描き か 写真）
├─ フレンド → 一覧 / 申請 / さがす（なまえ か なまえ#1234）
├─ お知らせ（アプデ情報）
└─ 設定 → 見た目（画面のスタイル・背景） / 音 / アカウント（Google 連携） / データ
```

画面のスタイルは2つ。設定 → 見た目 で切りかえる（アカウントごとに覚える）。
- **ノート**：木の机にひろげたノート。画面が変わるときページをめくる。
- **ゲームランチャー**：ネオンのサイバー風。タイトルにプレイ / ゲーム説明 / 設定、左上に自分・フレンド・お知らせ、お知らせは UPDATE の枠に出る。画面の流れはノートと同じ。

- **近く**：部屋を作ると4けたの部屋コードが出る。みんなそのコードで入る。
- **オンライン**：部屋一覧から探して入る。「フレンドだけ」「あいことば」も付けられる。
- 同じブラウザでタブを2つ開くと、それぞれ別アカウントで入れるので、部屋やフレンドのテストができる。

## ファイル

| ファイル | 中身 |
|---|---|
| `index.html` | 入り口 |
| `css/style.css` | 見た目（木の机にひろげたノート。ページをめくるアニメーションも） |
| `js/art.js` | 絵（ランチャーのアイコンなど） |
| `js/data/games.js` | **ゲーム一覧**（ここにゲームを足す） |
| `js/data/news.js` | **お知らせ**（アプデ情報。タイトル画面の「お知らせ」に出る） |
| `js/app.js` | 画面たち |
| `js/store.js` | データ置き場（オンライン化のときはここを差し替える） |
| `js/room-live.js` | 部屋（みんなで入って、ホストがゲームをえらぶ）。Supabase Realtime の presence だけで動く |
| `js/kh-bridge.js` | ゲームから kokohouse の名前・アイコン・お題箱を読む部品（`KH.me()` など） |
| `js/data/odai.js` | お題箱の最初から入っているお題（〇〇 は参加者の名前になる） |
| `js/icon-editor.js` | 絵をつくる道具（アイコン・じこしょうかい共通：自分で描く / 写真） |
| `js/auth.js` | Google ログイン（Supabase） |
| `js/config.js` | Supabase の URL とキー |
| `js/background.js` | 背景の木目（その場で描く） |
| `js/sound.js` | 効果音（ページをめくる音など） |

## ゲームの足しかた

1. `games/<ゲーム名>/index.html` にゲームを置く
2. `js/data/games.js` に1つ追加して、`path: 'games/<ゲーム名>/index.html'`、`status: 'open'` にする
3. ロビーでホストが「ゲームスタート」を押すと、そのページが全画面で開く
   （URL に `?room=部屋ID&player=プレイヤーID` が付くので、ゲーム側で使える）
4. ゲームが自分で部屋を持っている（部屋IDを入れる仕組みがある）なら `ownRoom: true` にする。
   kokohouse の部屋は使わず、「あそぶ」を押すとすぐゲームが全画面で開く

いま入っているゲーム（2026-12-14）：

| ゲーム | 場所 | もと |
|---|---|---|
| ito | `games/ito/`（ito-fee6d.web.app の中身を kokohouse に入れて改造。数字をかくす・お題箱・kokohouse のアイコン。追加分は `games/ito/js/kokohouse.js`） | オンラインは Firebase（本家と同じ部屋につながる） |
| そういうお前はどうなんだ | `games/what-about-you/`（what-about-you-game.web.app の中身を kokohouse に入れたもの。kokohouse の名前とアイコンが最初から入る） | オンラインは Firebase（本家と同じ部屋につながる） |
| コリドール / Connections / 消える三目並べ | `games/gameroom/*.html` | GitHub `koko0402/koko-gameroom`（オンラインは PeerJS、`online.js` と `style.css` を共有） |
| オートリオ / ロジカル真王 | `games/gameroom/wakka.html` / `kakushi.html` | kokohouse で作ったもの（同じ `online.js`。オートリオは4人まで） |
| 定番の盤・カードのゲーム（オセロ、将棋、チェスなど） | `games/gameroom/*.html` | kokohouse で作ったもの。共通の骨組み `kit.js` / `kit.css` を使う（オンラインは入った人が操作だけ送り、部屋を作った人が盤面を配る）。将棋2つは `shogi-core.js` を共有 |

## これからやること（メモ）

- [x] 前に作ったゲームを `games/` に置いていく（ito ほか3つ）
- [x] what about you（そういうお前はどうなんだ）を入れる
- [ ] オンライン対応：`js/store.js` をサーバー（例：Supabase の DB＋Realtime）に差し替え
- [ ] ゲーム側から部屋のメンバーやデータを使うための小さな道具（SDK）
- [ ] アカウント連携（Google / Discord など）
- [ ] 設定の追加（BGM など）

## Google ログインの設定（2026-12-13 に設定ずみ）

- **Supabase**：プロジェクト「kokohouse」（yrmaqtbqkitzxzpphzye、東京）。Authentication → Sign In / Providers → Google が ON。
  - Site URL：`http://127.0.0.1:8766`、Redirect URLs：`http://127.0.0.1:8766/**`
  - サイトを公開したら、公開した URL も Redirect URLs に足す。
- **Google Cloud**：プロジェクト「kokohouse」。OAuth クライアント（ウェブ）のリダイレクト URI は `https://yrmaqtbqkitzxzpphzye.supabase.co/auth/v1/callback`。
  - 今は「テスト中」なので、ログインできるのは koko と「テストユーザー」に入れた人だけ（100人まで）。
    - 友達を足すとき：Google Cloud → Google Auth Platform → 対象 → テストユーザー →「Add users」に Gmail を入れて保存。
  - 「アプリを公開」は、サイトをネットに出してホームページとプライバシーポリシーの URL を入れるまで押せない。
- `js/config.js` には URL と公開用キーだけ。秘密のキー（service_role）とクライアント シークレットは書かない。

※ ファイルをダブルクリックで開いた状態（file://）では Google ログインは使えない。
※ Google とつないだアカウントは、ほかの端末でも「Googleではじめる」で入れる。Google を使わないときは、設定 → アカウントの引きつぎコードで。

## ファイルを変えたとき

ブラウザが古いファイルを覚えていることがあるので、`index.html` の `?v=4` の数字を1つ上げると、新しいファイルが読みこまれる。

## 公開（GitHub Pages）

- 公開アドレス：https://koko0402.github.io/kokohouse/
- リポジトリ：https://github.com/koko0402/kokohouse （公開。`main` ブランチがそのままサイトになる）
- 直したあとに公開しなおすときは、このフォルダで commit して `git push` する（1〜2分で反映）
- Supabase の Redirect URLs に `https://koko0402.github.io/kokohouse/**` を登録ずみ（Google ログイン用）
