# つなぎ目（interfaces）

- 版：0.1（2026-11-29 15:20、担当 A）
- 要件の正は `docs/requirements.md`。ここは「担当どうしの境目」だけを決める。変えるときはこのファイルを先に直し、`docs/progress.md` に1行書く。
- 型の正は `app/src/shared/types.ts`（サーバーも同じ形を使う。サーバー側は `server/src/types.ts` に同じ内容を写す）。

## 0. 構成とフォルダの持ち主

```
app/                Vite + TS（公式テンプレート asr から作成、SDK 0.0.16）
  src/main.ts       つなぎ込み（画面担当）：bridge のイベントを state / imu / audio に配る
  src/shared/       型と定数（A 本体）。他の担当は読むだけ
  src/state/        状態機械（画面担当）
  src/ui/           グラスの描画・お祝い・スマホ画面（設定・文字入力）（画面担当）
  src/audio/        録音・WAV 化・無音検知・/api/transcribe の呼び出し（画面担当）
  src/api/          /api/steps の呼び出しと、つながらない時の決まった5歩（画面担当）
  src/imu/          起き上がり判定（純粋関数）と bridge への薄い接続（IMU 担当）
server/             Node（Hono か素の http）。ポート 8787（サーバー担当）
```

- Vite の開発サーバー（5173）が `/api/*` を `http://localhost:8787` に転送する。アプリからは常に相対パス `/api/...` で呼ぶ。
- 実機：スマホの Even アプリが `http://<Mac の IP>:5173` を読み込む → `/api` も同じ送信元で届く。

## 1. 歩の JSON（標準と細かい版）

```ts
type Lang = 'en' | 'ja'
type Posture = 'lying' | 'upright' | 'unknown'   // 座る／立つは区別しない（F-10）

interface Step {
  text: string        // 画面1行に収まる一言。英語は 30 文字以内、日本語は 16 文字以内を目安
  smaller: string[]   // 細かい版（F-08）。この歩を 2〜3 個に分けたもの。1つ目が 30 秒以内でできる
  estSec: number      // この歩の推定所要時間（秒、F-14）。止まった時の声かけは 2 倍（最短 60・最長 600 秒）で1回
}

interface StepPlan {
  title: string       // 見出しに出すタスク名。英語 24 文字・日本語 12 文字以内（例 "Pack for the trip"）
  why: string         // 目的の1行（F-14）。"why: " は付けない。英語 34 文字・日本語 17 文字以内
  lang: Lang          // 歩の言語（話した言語）
  steps: Step[]       // 常に 5 個
  source: 'ai' | 'mock' | 'fallback'   // mock = キーがない時の仮応答、fallback = AI 失敗時の決まった5歩
}
```

- 起き上がる歩は固定：`{ text: 'Sit up', smaller: [], estSec: 10 }`（日本語は「起き上がる」）。IMU で自動達成（F-09）、カウントダウン付き（F-21）。
- 寝ている時に起き上がりが要るかは Haiku が決める（F-10、2.2 の `needsUp`）。2026-11-29 16:10 仕様確定。

## 2. サーバーの API

共通：JSON は UTF-8。エラーは `{ error: string }` と 4xx/5xx。`OPENROUTER_API_KEY` が空ならどの API も仮の応答（`source: 'mock'`）で 200 を返す。キーはログに出さない。

### 2.1 `POST /api/transcribe`（途中結果あり）

- 体：`audio/wav`（16kHz・16bit・mono）。**話し始めからの全部**を送る（約1秒ごとに送り直す＝途中結果、要件 8章）。
- クエリ：`final=0|1`（1 は聞いている間のタップ＝送信の後の最後の1回。無音での自動送信はしない）、`lang=auto|en|ja`（言語ヒント）、`seq=<数>`（同じ発話の中で増える番号）。
- 返り：`{ text: string, lang: Lang | null, final: boolean, seq: number, ms: number }`
  - `text` が空 → アプリは 14「聞き取れなかった」（`final=1` の時だけ）。
  - 途中結果は古い `seq` の返りが後から来たら捨てる（アプリ側）。
- 音声はサーバーで保存しない（N-06）。

### 2.2 `POST /api/steps`

体：

```ts
interface StepsRequest {
  part: 'first' | 'rest'     // first = Haiku 5.5 で1歩目だけ、rest = Sonnet 5.5 で 5 歩全部と細かい版
  task: string               // 話した内容（文字起こしの最終結果）
  posture: Posture
  lang: Lang | 'auto'
  firstFixed?: string        // 寝ている時は 'Sit up' など。rest はこれを 1 歩目として、その後の 2〜5 歩を作る
  extra?: string             // F-07 の補足（歩の途中で話した言い直し）
  doneSteps?: string[]       // F-07 で作り直す時、もう済んだ歩（これらは出さない）
}
```

返り：

- `part: 'first'` → `{ title: string, why: string, lang: Lang, first: Step, needsUp: boolean, source, ms }`（目安 1 秒）
  - `posture: 'lying'` の時だけ `needsUp` に意味がある。`true` なら `first` は固定の Sit up（サーバーが置き換える）、`false` なら寝たままできる一手。upright / unknown では常に `false`。
- `part: 'rest'` → `StepPlan & { ms: number }`
  - `firstFixed` がある時、`steps[0].text === firstFixed`。
  - `doneSteps` がある時、`steps` は残りの数だけ（5 − 済んだ数、最低 1）。09「あとは自分で？」からの「もう一歩」は、済んだ5歩を `doneSteps` に入れて呼び、1歩だけ受け取る。

アプリの呼び方（並列）：

| 体勢 | 呼ぶもの | 画面 |
| --- | --- | --- |
| lying | `first` → 返ってから `rest`（firstFixed = first.text、posture='lying'）の順 | 13 考え中 → needsUp なら 04（2秒後にカウントダウン、F-21）、そうでなければ 06 の形で1歩目。rest が来たら 2〜5 歩目を差し込む（1歩目を終えるまでに十分間に合う） |
| upright / unknown | `first` と `rest` を同時に | 13 考え中 → first が来たら 06 の形で1歩目。rest が来たら 2〜5 歩目を差し込む（1歩目の文字は first のまま、細かい版は rest の steps[0].smaller） |

- タイムアウト：first 4 秒、rest 12 秒。超えたら `src/api/fallback.ts` の決まった5歩（体勢別、N-04）。サーバー側も同じ決まった5歩を `source: 'fallback'` で返せる。
- 安全（N-05）：プロンプトに「火・刃物・運転・高所・薬は出さない、何も送信・購入しない」を入れる。

## 3. IMU 判定 → 画面への「起きた」イベント

IMU 担当は `app/src/imu/` に次を作る。判定は純粋関数で、時刻は引数で渡す（ログ再生でテストできるように）。

```ts
interface ImuSample { t: number; x: number; y: number; z: number }   // t は ms（performance.now() か記録時刻）

type PostureEvent =
  | { type: 'posture'; posture: Posture; t: number }          // 体勢が変わった時だけ
  | { type: 'satUp'; t: number; heldMs: number }              // 寝ている → 上体が起きた状態が holdMs 続いた。1回の寝る→起きるで1回だけ

interface DetectorConfig {
  holdMs: number          // 既定 2000（要件：2〜3秒。実機ログ imu1 で 6/6 検出・誤検知 0）
  // 軸・しきい値は実機ログで決める（B の docs/device-findings.md）。決まるまでの仮の値を既定にする
  [k: string]: unknown
}

function createSitUpDetector(cfg?: Partial<DetectorConfig>): {
  push(s: ImuSample): PostureEvent[]   // 0 個以上のイベント
  tick(now: number): PostureEvent[]    // main.ts が約1秒ごとに呼ぶ（値が止まった時に 3 秒で unknown にするため）
  posture(now?: number): Posture
  mode(): 'gravity' | 'angles' | 'auto'
  reset(): void
}

function shouldIgnoreTap(posture: Posture, autoDetectOn: boolean): boolean   // F-12：寝ている間のタップを無視
```

- 接続（`src/imu/live.ts`）：`startImu(bridge)` で `imuControl(true, ImuReportPace.P500)`、`stopImu(bridge)`。サンプルは main.ts が `event.sysEvent.imuData`（`eventType === IMU_DATA_REPORT`）から取り出して `detector.push()` に渡す。
- 画面側は `PostureEvent` を状態機械のアクションに変える：`{ type: 'SAT_UP' }`、`{ type: 'POSTURE', posture }`。
- シミュレータでは IMU の値が空。開発用に `window.__yoisho.satUp()` でイベントを起こせるようにする（画面担当）。
- 設定「起き上がりの自動判定」がオフ、または IMU の値が 3 秒来ない時は `posture='unknown'` として扱い、タップで進める（N-04）。

## 4. 入力 → 状態機械のアクション

main.ts が SDK のイベントを次のアクションに変えて `store.dispatch()` に渡す（状態機械は画面担当）。

| SDK のイベント | アクション |
| --- | --- |
| `sysEvent.eventType` が `undefined`/0（単押し） | `TAP` |
| 3 二度押し | `DOUBLE_TAP` |
| 9 `LONG_PRESS_EVENT` | `HOLD_START`（聞き始める。押し続けなくてよい） |
| 10 `LONG_PRESS_RELEASE_EVENT` | `HOLD_END`（何もしない。録音は続ける） |
| `textEvent.eventType` 1（上スワイプ） | `SWIPE_UP` |
| `textEvent.eventType` 2（下スワイプ） | `SWIPE_DOWN` |
| 4 / 5 前面・背面 | `FOREGROUND` / `BACKGROUND` |
| 6 / 7 終了 | `EXIT`（マイクと IMU を止める） |
| `audioEvent.audioPcm` | 録音中なら `audio.push(pcm)` |

- 02 聞いている間：`TAP` = 送信（final=1）、`SWIPE_DOWN` = 取り消して 01 に戻る（F-01、2026-11-29 改訂）。
- 単押しの判定は `sysEvent` だけでなく `textEvent` 側にも来ることがあるので、両方を見る（テンプレートの `eventTypeOf` と同じ）。
- ほかに内部アクション：`TRANSCRIPT_PARTIAL`、`TRANSCRIPT_FINAL`、`FIRST_READY`、`PLAN_READY`、`SAT_UP`、`POSTURE`、`TICK`（お祝いのコマ・タイマー）、`TEXT_SUBMIT`（スマホ画面の文字入力）。

## 5. SDK 0.0.16 で確かめたこと（d.ts）

- `OsEventTypeList.LONG_PRESS_EVENT = 9`、`LONG_PRESS_RELEASE_EVENT = 10`（`sysEvent` に来る、`eventSource` で左右・リングを区別）。
- 文字の明るさ：`TextContainerProperty.textColor` が 0〜4（省略時 4）。暗い文字（見出し・ヒント）は 2、進捗は 3、手順は 4 を初期値にする（要件 15章の6 は「5段階」でほぼ解決。見え方は実機確認）。
- **`setBackgroundState` / `onBackgroundRestore` は 0.0.16 の公開 API に無い**。スキルの説明では、ホストは `window.__getStateSnapshot()` と `window.__restoreState(snapshot)` を呼ぶ。0.0.16 ではこの2つを自前で `window` に置く（N-09）。要実機確認。
