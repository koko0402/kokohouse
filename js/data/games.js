/*
 * ゲーム一覧 ― ここにゲームを1つずつ足していく。
 *
 *  id       : 英数字のID（かぶらないように）
 *  title    : 表示名
 *  mark     : カードに出す1文字
 *  color    : カードの色
 *  players  : [最少人数, 最大人数]
 *  modes    : 'near'（近く＝同じ場所） / 'online'（オンライン）
 *  status   : 'open'（遊べる） / 'soon'（準備中）
 *  origin   : 元ネタ
 *  summary  : ひとことで言うと
 *  rules    : ルール（1行ずつ）
 *  videos   : 参考動画 [{ title, url }]
 *  path     : ゲーム本体のHTML（例 'games/xxx/index.html'）。公開ずみのゲームならそのURLでもOK。null なら「準備中」表示
 *  ownRoom  : true なら、部屋づくりはゲームの中でやる（kokohouse の部屋は使わず、すぐゲームを開く）
 *  odai     : true なら「お題箱」に出す（お題は js/data/odai.js）
 *  roomKind : kokohouse の部屋からゲームの部屋へ入る方法
 *             'ito'（4けたの部屋ID） / 'wau'（6文字の部屋ID） / 'peer2'（2人用・オンラインはホストと2番目の人）
 *             'peerN'（players の最大人数まで。オンラインは部屋に入った順に席がうまる）
 */
window.GAMES = [
  {
    id: 'ito',
    roomKind: 'ito',
    title: 'ito',
    mark: 'い',
    color: '#e0607e',
    players: [2, 10],
    modes: ['near', 'online'],
    status: 'open',
    origin: 'ito（イト）',
    summary: 'ひとりずつ秘密の数字。お題にそって数字の大きさを言葉で伝えて、みんなで小さい順に出す協力ゲーム。',
    rules: [
      '部屋ID（4けた）と名前を入れて、みんな同じ部屋に入る',
      'ホストがお題とハート数を決めてスタート',
      '自分の数字（1〜100）は自分にしか見えない',
      'お題にそって、数字の大きさがわかるような答えを書く（例：お題「動物の強さ」で 90 なら「ライオン」）',
      'みんなの答えから小さい順を当てる。まちがえるとハートが減る',
    ],
    videos: [],
    path: 'games/ito/index.html',
    ownRoom: true,
    odai: true,
  },
  {
    id: 'barricade',
    roomKind: 'peer2',
    title: 'バリケード',
    mark: '壁',
    color: '#c0703a',
    players: [2, 2],
    modes: ['near', 'online'],
    status: 'open',
    origin: 'コリドール（Quoridor）',
    summary: 'コマを進めるか、壁を置いて相手のじゃまをするか。先に向こう側に着いたら勝ち。',
    rules: [
      '赤は上の端、青は下の端にたどり着いたら勝ち',
      '自分の番は「コマを1マス動かす」か「壁を1枚置く」のどちらか。壁は1人10枚',
      '壁は2マス分の長さ。重ねたり十字に交差させたりはできない',
      'どちらのコマもゴールに行ける道が必ず残るように置く',
      '相手のコマが隣にいたら飛び越せる。後ろが壁なら斜めに進める',
      '近くなら1台のスマホを2人の間に置いて交代で。オンラインならゲームの中で部屋を作る',
    ],
    videos: [],
    path: 'games/gameroom/barricade.html',
    ownRoom: true,
  },
  {
    id: 'connections',
    roomKind: 'peer2',
    title: '橋つなぎ',
    mark: '橋',
    color: '#4f86c6',
    players: [2, 2],
    modes: ['near', 'online'],
    status: 'open',
    origin: 'Connections / Gymkhana',
    summary: '自分の色の橋をつないで、向こう側まで道を作る陣とりゲーム。',
    rules: [
      '赤は上から下へ、白は左から右へ、自分の色の橋でつなげたら勝ち',
      '交代で1枚ずつ、となり合う自分の突起どうしの間にタイルを置く',
      '橋は交差できない。相手の橋がある所には置けないので、うまく道をふさぐ',
    ],
    videos: [],
    path: 'games/gameroom/connections.html',
    ownRoom: true,
  },
  {
    id: 'kieru-sanmoku',
    roomKind: 'peer2',
    title: '消える三目並べ',
    mark: '〇',
    color: '#7bbf5a',
    players: [2, 2],
    modes: ['near', 'online'],
    status: 'open',
    origin: '三目並べ',
    summary: '印は3つまで。4つ目を置くと一番古い印が消える、終わらない三目並べ。',
    rules: [
      '交代で1マスずつ置く。縦・横・斜めに3つそろえたら勝ち',
      '自分の印は3つまで。4つ目を置くと、一番古い印が消える',
      '次に消える印はうすく表示される',
    ],
    videos: [],
    path: 'games/gameroom/kieru-sanmoku.html',
    ownRoom: true,
  },
  {
    id: 'wakka',
    roomKind: 'peerN',
    title: 'わっかならべ',
    mark: '輪',
    color: '#3a9d5d',
    players: [2, 4],
    modes: ['near', 'online'],
    status: 'open',
    origin: 'Otrio（オートリオ）',
    summary: '大・中・小の輪を重ねて置いていく、2〜4人の三目並べ。',
    rules: [
      '輪は小・中・大の3つの大きさ。1つのマスに小・中・大を1つずつ重ねて置ける',
      '自分の番に、自分の色の輪を1つ置く',
      '同じ大きさを3つ一列／1つのマスに自分の小・中・大／小→中→大の順に一列、のどれかで勝ち',
      '2人のときは1人2色。2色をまぜてそろえても勝ちにはならない',
      '置ける輪がない色はとばす。だれも置けなくなったら引き分け',
    ],
    videos: [],
    path: 'games/gameroom/wakka.html',
    ownRoom: true,
  },
  {
    id: 'kakushi',
    roomKind: 'peer2',
    title: 'かくし札',
    mark: '札',
    color: '#5b4a8a',
    players: [2, 2],
    modes: ['near', 'online'],
    status: 'open',
    origin: 'ロジカル真王',
    summary: '0〜9 の札を2枚隠して、相手の隠した数字を先に当てたら勝ち。札ごとの効果で読み合う。',
    rules: [
      '2人とも 0〜9 の10枚を持つ。はじめに2枚を隠して、のこり8枚が手札',
      '自分の番は「手札を1枚使う」→「相手の隠し札の数字を当てる」の順',
      '使った札は場に出るので相手にも見える。札ごとに効果がある',
      '相手の隠し札を2枚とも当てたら勝ち。自分の番のはじめに手札がなかったら負け',
      '近くで遊ぶときは1台を交代で。番が変わるたびに画面がかくれる',
    ],
    videos: [],
    path: 'games/gameroom/kakushi.html',
    ownRoom: true,
  },
  {
    id: 'what-about-you',
    roomKind: 'wau',
    title: 'そういうお前はどうなんだ',
    mark: '？',
    color: '#3a3a4a',
    players: [3, 6],
    modes: ['near', 'online'],
    status: 'open',
    origin: 'オリジナル（what about you）',
    summary: '全員容疑者の言い訳ミステリー。自分に不利な事実をあばかれながら言い訳して、最後に犯人を投票で決める。',
    rules: [
      '部屋に入って、アイコン（手書きもできる）と名前を決める',
      'みんな容疑者。それぞれに不利な「暴露カード」が明かされていくので、うまく言い訳する',
      '全員が1周暴露されたら、被害者の詳しい設定カードが公開される',
      '最後に犯人だと思う人に投票。多数決で犯人が拘束される',
      '票が割れたら同票決着戦（サドンデス）。候補の2人に新しい暴露カードが配られる',
    ],
    videos: [],
    path: 'games/what-about-you/index.html',
    ownRoom: true,
  },
];
