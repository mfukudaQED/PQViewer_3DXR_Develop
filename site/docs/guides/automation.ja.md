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
MCPホストがローカルstdioに対応する場合、同じrootで `npm install --no-save --package-lock=false playwright @modelcontextprotocol/sdk` 等により依存を準備し、`node scripts/automation-mcp.js` を起動する。既定read/planのみ、書込を許可する場合は明示的に `--allow-write` を追加。list_commands、describe_command、inspect_workspace、plan_workflow、get_task_status、list_artifacts、get_artifact、許可時execute_command/execute_workflow/cancel_workflow。実行時にplanのexpectedRevisionを指定する。ホスト側のユーザー確認は別途必要。P4bおよびIO-S7のローカルstdio実接続は確認済み（自然言語LLM操作とは区別）。
同一MCPプロセス中は新規隔離headless Viewerの状態を保持する。既存open browser・ChatGPT製品との実接続、外部送信、任意JS/shell/path、WebXR開始は提供しない。HTTPはローカルソース配信用loopbackのみ。GitHub PagesはMCP serverではない。

## 科学操作と成果物（A6）
source.loadは1ファイルのテキスト入力、source.setting/controlは既存設定・生成操作、lagrange.setting/controlは既存Lagrange操作。Isosurfaceの独立source選択は `source.setting` の `id` を `pqviewerIsoVolumeSelect` または `pqviewerColorVolumeSelect`、`value` を `"0"` 等の文字列表記index（colorのみ `"-1"` はnone）とする。RCPは `source.control` の `{"action":"rcp"}`（異なる2つのCubeが必要）。list/describe/inspectで設定ID、source index、実際の引数schemaを確認する。slice.computeはÅ単位のorigin・normal・uDirection・extentを指定し、既存workerで96–512 pxの独立断面を計算する。live/frozen Sliceとの衝突は拒否する。figure.captureは通常PNGと共通の確定frame合成を使用する。成果物は種類別最新のみ保持し、32 MiB文字列上限を適用する。get_artifactはPNG画像またはJSONを返す。CLIでの保存は既存の出力ディレクトリを明示し、既存ファイルを上書きしない。
```bash
mkdir -p out
npm run automation -- run --output-dir ./out < recipe.json
```
MCP接続はローカルSDK導入とホスト側の設定が必要。開発環境では既設SDKを用いた実stdio接続を確認済み。WebXRはAIから開始しない。

## MDと断面PNG
md.load（OpenMX .mdテキスト、既存2 MiB入力境界）、md.frame（0始まりの確定フレーム指定、再生停止）、md.setting（既存MD設定IDと値）を利用できる。XRの開始はAIから実行しない。
slice.figureはslice.computeと同じ断面条件にwidth、height、colormapId、contoursを追加する。既存WorkerとSpatialPlot2D描画・PNG出力を使用し、axes、colorbar、等高線、原子投影・glyphを既存仕様に従い描画する。legacy top-down rasterを2D node順へ変換して描画する。PNGはsliceFigure種別のartifact。最大2,000,000画素、既存成果物上限内で扱う。

## 実用Recipeのファイル入力
[物理量別Recipe](recipes/usage.ja.md) を参照。CLIの --recipe FILE は source.load/md.load/structure.load 内の textFile を、明示指定したRecipeのディレクトリに対して解決する。MCP/ブラウザAPIへは通常のtextを渡す。CLIの実動作（scalar Cube、等値面、3Dと断面PNG保存）は合成データで確認済み。Lagrange点・面積分の現行結果はlagrange.resultでJSON artifactとして取得できる。slice.figureのrangeModeは省略時auto、符号付き波動関数などはsymmetricを明示できる。
MCP: SDK不足時は導入案内をstderrに出して終了する。リクエストは既存schemaで検証し、任意ファイル読込は提供しない。開発環境では既設SDKを用いた実stdio通信を確認済み（P4b/IO-S7）。今回の設定変更や依存のネットワーク導入は行っていない。


## IO-S7：共通科学データ入出力と形式変換（Develop）

現在12形式のReader、うち7形式のWriter。まず formats.list を実行して有効な形式ID・入出力能力・容量を確認する。従来の list_commands / describe は全操作schema確認用。

- `structure.inspect` 引数 `{"offset":0,"limit":2}`：元ファイルに関連する科学cell/PBCと描画cellを区別、現在のbase原子・stable ID・baseIndexをページ取得（limit省略時0、最大256）。構造の元素別サイト数は部分占有を重み付けした化学式ではない。
- `structure.snapshot` 引数 `{}`：完全な共通構造DTO・cellStatus・警告をJSON artifactで返す。元の全計算データやScene形式ではなく、独自snapshotを通常File/Dataに再入力する機能は未実装。
- `structure.export` 引数 `{"formatId":"qe"}`：生成物と損失の警告・元revisionを取得する。QE/OpenMXは幾何限定テンプレート。未知の科学cell/PBCを暗黙に周期系と扱わない。明示したviewer cellを採用するには `{"formatId":"vasp","useViewerCell":true,"pbc":[true,true,true]}`。物理的に適切な場合だけこの指定を用いる。
- OPTIMADE: 既に取得した構造resource/単一data応答を `.optimade.json` として通常File/Dataへ読み込むか、structure.loadのformat=`optimade` として渡す。ordered single-element sites、格子、Cartesian Å、dimension_types、species、mass、entry ID。複数entryはまず1件を明示取得/選択する。disorder/vacancy/assemblies/部分欠損格子は拒否。Writerは幾何resourceで、DB公開や完全なAPI応答作成ではない。自動DB問い合わせ・外部送信なし。仕様：[OPTIMADE](https://www.optimade.org/specification/latest/)。
- 大容量はローカルFile/Blob経路で扱う。CLI textFile/MCP textは既存256 KiB/262,144文字の境界を維持。MCPに任意パスやURL/fetchは渡さない。

POSCARからQE・OPTIMADEへ変換するCLI Recipe例（`source.poscar` はrecipe.jsonと同じディレクトリ）：

```json
{"schemaVersion":1,"steps":[
  {"command":"structure.load","args":{"files":[{"format":"vasp","textFile":"source.poscar"}]}},
  {"command":"structure.inspect","args":{"limit":2}},
  {"command":"structure.export","args":{"formatId":"qe"}},
  {"command":"structure.export","args":{"formatId":"optimade"}},
  {"command":"structure.snapshot","args":{}}
]}
```

既存の空ディレクトリを --output-dir で指定すると pqviewer_geometry.in、pqviewer_structure.optimade.json、pqviewer_structure.snapshot.json が生成される。形式別に最新のみ保持。formatId=vasp はPOSCAR名。上書きしない。MCPは既定read-onlyに list_structure_formats / inspect_structure（offset/limit）を追加。--allow-write で通常Recipeを実行し、list_artifacts/get_artifactから明示的に取得する。元入力メタデータは現在のstructureIdと関連、セル変更時は未知の科学cellに戻る。全Scene保存への永続化、native snapshot取込、実DB検索は後続。
