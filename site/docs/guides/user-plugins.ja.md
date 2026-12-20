# User Plugins — 利用・開発ガイド

対象: Plugin Architecture v2 独立公開試験版候補。外部ZIPの静的配布環境での動作確認が必要。

## Plugins drawerの分類
Built-in FeaturesはBuilder、Crystal Builder、Supercell、Surface Builder、Symmetryの表示切替のみで、内蔵科学サービスを停止しない。Official Pluginsは実行許可と表示、User Pluginsは外部ZIPの実行許可・表示・追加/更新/削除を管理する。Enable all / Disable allはBuilt-inの表示設定を変更しない。外部Pluginからの既存SDKアクセス権は内蔵サービス化に伴って拡大しない。

## インストールと操作
Plugins → + Install Plugin → 信頼するローカルZIPを選択 → 名前、版、権限、ライセンスを確認 → 承認する。インストール直後はOFF。User PluginsのswitchをONにすると実行環境と登録済みパネルが生成される。OFFでは実行環境・Command・パネルを破棄し、設定を保持する。⋯からUpdate from ZIP、Details、Removeを選ぶ。更新は同じIDの異なる版。起動失敗時は前版へ戻す。削除時に保存設定の保持を選べる。ブラウザのサイトデータ消去、保存容量不足、プライベートモード等では永続化されない場合がある。

## 最小サンプル
[Selection Distance ZIP](examples/selection-distance.zip) にREADME.md、SKILL.md、ソース、ライセンスを同梱。ZIPをそのまま導入するか、展開して以下で再作成できる。
```bash
python3 -m zipfile -c selection-distance.zip plugin.json index.js README.md LICENSE SKILL.md
```
原子を2個選択しSelection Distanceを実行。基底セル中のCartesian距離（Å）を返す。周期最小像距離ではない。

## Field Summary サンプル
[Field Summary ZIP](examples/field-summary.zip) をそのまま導入するか、展開したディレクトリで `python3 -m zipfile -c field-summary.zip plugin.json index.js README.md LICENSE SKILL.md` を実行し、信頼済みZIPとして導入する。Cube/FieldCubeを通常Viewerで読み込み、格子と成分を選び、最小値・最大値・算術平均・有効点数を取得する。これは物理積分ではない。

## 実装済みSDK範囲
ZIP rootにplugin.json、entry（単一bundleのES module）、manifestで指定したassets。逆参照・絶対path、重複entry、非対応圧縮、過大ZIPを拒否する。圧縮20 MiB、展開総量64 MiB、512 entry、bundle 4 MiBまで。名前空間付きID、版x.y.z、apiVersion ^1.0.0、依存先の版は完全一致。Analysis、Transform、Toolの登録型を受け付けるが現在実行可能なCommandはreadのみ。公開SDKはctx.data.describe/read（structure.selection.read、選択原子の座標・記号・revision）、ctx.assets.read、ctx.commands.register、ctx.parameters.register、ctx.ui.registerPanel。`field.grid.read` 権限を持つPluginは `ctx.data.describe({kind:"field"})` で格子のhandle、dimensions、origin、grid、座標・物理量単位、basis、成分順、node順、valueCountを取得し、`ctx.data.read(handle,{offset,count})` で値を部分取得する。1回262144値まで。元配列を移譲せず、間引き・単位変換を行わない。k fastest、成分interleaved。revisionとsource stampが変わったhandle、busy/crop中の取得を拒否する。scalar parameter、宣言的なbutton/action、JSON結果を利用できる。元サンプルを参照し、未提供のReader、任意Renderer、RenderPacket、任意Worker、scene-write APIを仮定しない。

信頼済みローカルZIP専用。sandbox iframe（allow-scripts、allow-same-originなし）内のWorkerから読み込み、親への通信は限定RPC。親DOM、Owner、ネットワークの直接権限を渡さない。悪意あるコードに対する完全な隔離の保証、任意の外部コードの安全性認定ではない。未審査パッケージをインストールしない。管理操作はMainで行う。

## 自動化
ブラウザの有効Plugin Commandは既存Automationのlist/describe/execute/runから利用できる。CLI/MCPは一時ブラウザのため、既存ブラウザのIndexedDBを共有しない。信頼済みZIPを起動時に明示する。
```bash
npm run automation -- list --trusted-plugin /path/to/selection-distance.zip
node scripts/automation-mcp.js --trusted-plugin /path/to/selection-distance.zip --allow-write
```
MCPの既存変更承認を維持。MCPツールに任意ファイルパス入力機能は追加しない。開発用ブラウザでCLIのlistと外部Field Summary Commandの検出、Control popoutを開いた後のPlugin有効化・計算・結果反映を確認した。MCP stdioはSDK未導入のため未確認。CLIの全Command、全ブラウザ、実機の受入とは区別する。
