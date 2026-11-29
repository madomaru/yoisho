# Yoisho

Even G2 向けの「最初の一歩」アプリ。Heads Up: Even Realities Hackathon（Track 04）の応募作品。

## 作業の前に必ず読む

1. `docs/requirements.md` — 要件定義書（正式版）。要件の正
2. `docs/plan.md` — タスクの進め方（正式版）。担当、時間割、守ること
3. `docs/progress.md` — 進み具合（続きの作業の時）

画面仕様の正：https://claude.ai/artifact/7Qvw73ikHxCKtJvLD6Nx2s

## 決まりごと

- API キーは `.env` にだけ置く（`.gitignore` 済み）。チャットに貼らない、コミットしない
- 区切りごとに `docs/progress.md` に1行追記する
- G2 の SDK・画面・入力・IMU は `everything-evenhub` のスキル（glasses-ui、handle-input、device-features、background-state、simulator-automation など）に従う。SDK は 0.0.16（長押しの開始と離した時のイベントがある）
