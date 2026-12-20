# ローカルAI・Recipe操作
A6の現行実装は通常ViewerのCore Owner/CommandRegistryを使用する。ブラウザ内の `window.PQViewerAutomation` は list(), describe(id), inspect(), plan(recipe), run(recipe, expectedRevision), execute(id,args,expectedRevision), cancel() を提供する。planは型検査と現在revisionの取得であり、科学計算成功を保証しない。runは各stepを順次確定し、失敗時に停止してcompleted/resultsを返す。一括rollbackではない。cancelは協調取消。

## ローカルCLI
ローカルPCでNode.jsとPlaywright（Chromium）を用意する。開発rootで必要に応じて `npm install --no-save --package-lock=false playwright`、`npx playwright install chromium`。既存PlaywrightのESM入口・Chromium実行ファイルは環境変数PQVIEWER_PLAYWRIGHT/PQVIEWER_CHROMIUMで明示できる。
```bash
npm run automation -- list
npm run automation -- inspect
npm run automation -- plan < recipe.json
npm run automation -- run < recipe.json
```
CLIは起動ごとに隔離Viewerを開く。次の例はH2の読込と視点fit。
```json
{"schemaVersion":1,"steps":[{"command":"structure.load","args":{"files":[{"name":"h2.xyz","format":"xyz","text":"2\nH2\nH 0 0 0\nH 0 0 0.74\n"}]}},{"command":"camera.fit","args":{}}]}
```
座標単位はÅ。list/describeで実際に登録されたコマンドを確認する。対称性、逆格子、Unfolding参照候補検索は現行設定を用いる。全解析・全出力は未対応。

## ローカルMCP
MCPホストがローカルstdioに対応する場合、同じrootで `npm install --no-save --package-lock=false playwright @modelcontextprotocol/sdk` 等により依存を準備し、`node scripts/automation-mcp.js` を起動する。既定read/planのみ、書込を許可する場合は明示的に `--allow-write` を追加。list_commands、describe_command、inspect_workspace、plan_workflow、get_task_status、list_artifacts、get_artifact、許可時execute_command/execute_workflow/cancel_workflow。実行時にplanのexpectedRevisionを指定する。ホスト側のユーザー確認は別途必要。MCP SDK実接続は未確認。
同一MCPプロセス中は新規隔離headless Viewerの状態を保持する。既存open browser・ChatGPT製品との実接続、外部送信、任意JS/shell/path、WebXR開始は提供しない。HTTPはローカルソース配信用loopbackのみ。GitHub PagesはMCP serverではない。

## 科学操作と成果物（A6）
source.loadは1ファイルのテキスト入力、source.setting/controlは既存設定・生成操作、lagrange.setting/controlは既存Lagrange操作。Isosurfaceの独立source選択は `source.setting` の `id` を `pqviewerIsoVolumeSelect` または `pqviewerColorVolumeSelect`、`value` を `"0"` 等の文字列表記index（colorのみ `"-1"` はnone）とする。RCPは `source.control` の `{"action":"rcp"}`（異なる2つのCubeが必要）。list/describe/inspectで設定ID、source index、実際の引数schemaを確認する。slice.computeはÅ単位のorigin・normal・uDirection・extentを指定し、既存workerで96–512 pxの独立断面を計算する。live/frozen Sliceとの衝突は拒否する。figure.captureは通常PNGと共通の確定frame合成を使用する。成果物は種類別最新のみ保持し、32 MiB文字列上限を適用する。get_artifactはPNG画像またはJSONを返す。CLIでの保存は既存の出力ディレクトリを明示し、既存ファイルを上書きしない。
```bash
mkdir -p out
npm run automation -- run --output-dir ./out < recipe.json
```
MCP接続はローカルSDK導入とホスト側の設定が必要。現環境ではSDK未導入のため実stdio未確認。WebXRはAIから開始しない。

## MDと断面PNG
md.load（OpenMX .mdテキスト、既存2 MiB入力境界）、md.frame（0始まりの確定フレーム指定、再生停止）、md.setting（既存MD設定IDと値）を利用できる。XRの開始はAIから実行しない。
slice.figureはslice.computeと同じ断面条件にwidth、height、colormapId、contoursを追加する。既存WorkerとSpatialPlot2D描画・PNG出力を使用し、axes、colorbar、等高線、原子投影・glyphを既存仕様に従い描画する。legacy top-down rasterを2D node順へ変換して描画する。PNGはsliceFigure種別のartifact。最大2,000,000画素、既存成果物上限内で扱う。

## 実用Recipeのファイル入力
[物理量別Recipe](recipes/usage.ja.md) を参照。CLIの --recipe FILE は source.load/md.load/structure.load 内の textFile を、明示指定したRecipeのディレクトリに対して解決する。MCP/ブラウザAPIへは通常のtextを渡す。CLIの実動作（scalar Cube、等値面、3Dと断面PNG保存）は合成データで確認済み。Lagrange点・面積分の現行結果はlagrange.resultでJSON artifactとして取得できる。slice.figureのrangeModeは省略時auto、符号付き波動関数などはsymmetricを明示できる。
MCP: SDK不足時は導入案内をstderrに出して終了する。リクエストは既存schemaで検証し、任意ファイル読込は提供しない。開発環境ではSDK未導入、実stdio通信未確認。設定変更や依存のネットワーク導入は行っていない。
