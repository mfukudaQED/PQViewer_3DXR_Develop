# 公開Develop Pages向けMCPクライアント（P1〜P6）

## 実行形態

- `scripts/automation-mcp.js --pages-develop`: 公開3DXR/2Dmapの静的資産のみを先に取得し、隔離Chromium内のメモリキャッシュから配信する。Viewerリポジトリのclone・ローカルHTTPサーバー・研究データの公開は不要。
- `--linked`: 開発正本を用いたsham内の検証専用。loopbackサーバーに静的コードだけを置く。一般利用者向けではない。
- 従来のCLI/stdio MCPの既定動作は維持する。公開用ZIPは最小アダプタ（3スクリプト、既存schema検証モジュール、ライセンス）でありViewer本体を含まない。
- MCP stdio対応AIクライアントは共通のtools/list・tools/callを利用する。特定AIの拡張や一般ブラウザのDOMクリック操作には依存しない。HTTPリモートMCPのみ対応するクライアントには別途認証済み専用実行サービスが必要。

## 権限

書込は既定OFF。利用者がセッション開始時に `--allow-write` と必要な `--asset tau=/approved/path/tau.cube`、`--asset stress=/approved/path/stress.fieldcube` を明示する。各ファイルは登録済み実体に限定され、AIにはID・形式・サイズだけを提示する。入力は同一環境のChromiumのFileオブジェクトとして既存科学データAPIに渡す。実ファイルをAIのJSON引数に含めない。データセットは最大8ファイル、1ファイル256 MiB、合計512 MiB。公開向けプロファイルでは任意プラグイン、任意コマンド、ファイルパス、URL、JavaScript評価を受け付けない。

出力は利用者が指定した既存ディレクトリ `--output-dir /approved/output` へ排他的に新規保存する。必要な場合のみ、利用者が別途 `--return-artifacts` を指定するとMCPクライアントへPNGまたはPDF resourceを返す。研究データがAIサービスへ渡る可能性があるため、既定では指定しない。出力上限24 MiB。コマンド・設定変更には現行owner revisionを指定する。2DmapはFull世代のみ出力可能。

公開版の通信は固定の2つのGitHub Pagesを対象に、3DXR manifestおよび2Dmapの既定静的資産リストだけをデータ読込より前に取得する。ブラウザのHTTP(S)リクエストはメモリキャッシュにあるGETのみ応答し、その他を拒否する。WebSocket経路も対応Playwrightでは閉じる。キャッシュ漏れやバージョン違いは失敗として扱い、ネットワーク許可を拡大しない。ブラウザプロセス全体のOSレベルネットワーク隔離ではないので、悪意あるViewerコードを想定した完全保証とは区別する。厳密な機密研究データ運用では専用実行環境のネットワーク隔離を別途適用する。

## 実行方法（将来の公開後、利用者が許可した環境で）

アダプタZIPを展開し、Node.jsと依存パッケージを用意する。公開更新前の3DXR/2Dmapでは新APIがないため失敗する。個人PCの操作・設定はこの開発工程では行わない。

```sh
npm install
npx playwright install chromium
node scripts/automation-mcp.js --pages-develop --allow-write \
  --asset tau=/approved/path/tau.cube \
  --asset stress=/approved/path/stress.fieldcube \
  --output-dir /approved/output
```

stdioホストのMCP設定に同じcommandおよびargsを指定する。データがsham等にありAIクライアントが別環境にある場合、stdioサーバーの実行場所・クライアント接続は別途ユーザーが許可する。個人PCへのコピーを前提としない。

## 標準手順

1. list_assets / inspect_workspace、import_assets(ids, expectedRevision)。
2. list_commands / describe_commandで描画設定を確認し、execute_commandで既存Isosurface・figure.captureを利用する。
3. open_linked_sliceで既存Slice ownerを起動、inspect_linked_plotでFull待ち。
4. select_linked_channelで `overlay:eig3max` または `primary:eig3max` を選ぶ。最大**代数**固有値と同じ3Dテンソルの固有ベクトルを断面に投影する。従来の面内固有値と区別する。固有値縮退で方向が一意でない場合はglyphを省略する。glyphHeads=falseを推奨。
5. configure_linked_plotで描画設定、export_linked_plotで実PNG/PDFを取得する。

WebMCPはブラウザの実APIがある場合に限り機能登録する。旧実験APIではrequestUserInteractionによる都度承認が必須。新しいtoolManager APIでは現時点で機能一覧だけ登録し、確実なユーザー承認経路が整うまでデータアクセス・変更加工は登録しない。通常のファイル選択は利用者自身の操作で行う。実装はstdioと同一の科学データ・描画APIを使用する。未対応ブラウザでは従来UIに影響しない。

## 現時点の条件

2026-12-23 sham内の実H原子データ試験はPASS。公開Pagesによる新APIの実通信、一般AI製品固有の接続設定、WebMCP実通信は未確認。公開更新後に合成データから検証する。研究データの公開・転送を許可するものではない。
