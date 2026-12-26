# PQViewer 3DXR 開発版

こちらは開発版プレビューです。通常の利用には [安定版](https://mfukudaqed.github.io/PQViewer_3DXR/) をお使いください。

**原子構造の構築、空間物理量の可視化、実空間・逆格子空間での科学的解析を統合した、拡張可能な研究環境。**

[**PQViewer 3DXRを開く**](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/) · [English](README.md) · [利用ガイド](site/README.md) · [科学解析レシピ](site/docs/guides/recipes/usage.ja.md) · [引用情報](site/CITATION.cff)

[![License: MPL-2.0](https://img.shields.io/badge/License-MPL--2.0-315f91)](site/LICENSE) ![Research preview](https://img.shields.io/badge/Status-Research%20preview-52677d)

PQViewer 3DXRは、**構造構築・科学可視化・数値解析・プログラムによる操作**を一つのブラウザ環境に統合した科学研究ツールです。結晶・分子・表面、分子動力学の軌跡、電子状態計算から得られた空間物理量を対象とします。

科学計算の結果を描くだけではなく、モデルと物理量、科学的操作を結びつけ、対話的に探索し、必要な機能をプラグインで追加し、対応する研究手順をコマンドやレシピで再現することを目指しています。

| 実空間 — 正方晶 BaTiO₃ | 逆格子空間 — 単層 h-BN |
| :---: | :---: |
| ![Baをセル中央に配置した正方晶BaTiO₃のTiO₆配位多面体](docs/images/pqviewer-batio3.webp) | ![単層h-BNの構造とブリルアンゾーン、高対称点を結ぶk経路](docs/images/pqviewer-bz.webp) |
| Baを中央に配置した正方晶1 × 1 × 1セル。青はTiO₆八面体、赤はO、緑はBa。境界・配位補完の周期像は表示専用。Open → Demo → Polyhedra · BaTiO₃。 | 表示中の5 × 5入力セルの2Dブリルアンゾーン。 |

*現行の開発版で撮影した実画面。h-BNは理想化した構造モデルです。*

## 禅モード

右上右端の禅/ZENボタンで3D描画領域を画面いっぱいに広げ、操作UIを非表示にします。薄いグレーの同じアイコンをクリック・タップすると通常画面に戻り、マウスオーバーで濃く表示されます。編集中でなければEscでも解除できます。科学データ・描画設定・パネル状態は保持されます。

## 設計思想

| 原則 | 研究における意味 |
| :--- | :--- |
| **Scientific — 科学性** | 座標、格子、単位、数値条件を尊重し、可視化と定量解析を同じ科学データに結びつける。 |
| **Extensible — 機能拡張性** | 共通のCoreと科学サービス、プラグインインターフェースを備え、Viewer全体を作り直さずに機能を追加できる。 |
| **Programmable — プログラム操作** | 対応する対話操作をコマンドやJSONレシピとして記述し、ローカルCLIで再実行できる。 |
| **AI-ready — AI連携** | 試験提供のModel Context Protocol（MCP）アダプターにより、対応するローカルAIクライアントが操作の探索、計画、承認された実行を行える設計。 |
| **Immersive — 没入型環境** | 共通の科学描画をもとに、通常のViewerと対応するWebXR環境を接続する。 |
| **Accessible — 利用しやすさ** | 基本機能はWebGL2ブラウザで動作し、専用のデスクトップアプリの導入が不要。自動化に必要な依存関係は分離する。 |

科学データと表示状態を分離します。周期像の表示、透明度の変更、物理量のクリッピング、XR内でのモデル移動は原子座標の編集ではありません。一方、スーパーセルの作成では新たに編集可能な構造を生成します。

## 共通アーキテクチャ

![GUI・CLI・MCPから対応コマンドに接続し、Core、科学サービス、Plugin、描画・出力を連携させる構成の概念図](docs/images/pqviewer-architecture.png)

*対応する操作・解析・描画経路の共有を表す概念図。すべてのインターフェースで全操作が実装されていることを意味しません。*

**Core**が科学状態、構造編集、履歴、更新スケジューリングを管理し、**Scientific Services**が幾何・対称性・格子データ補間・数値解析を担います。公式プラグインおよび権限範囲を限定したユーザープラグインは、Plugin HostとSDKを介して研究環境を拡張します。GUI・CLI・MCPの対応済み経路では共通コマンドと科学処理を再利用します。ローカルCLI・MCPの実行セッションは、既に開いているブラウザとは独立しています。

## 主な機能

### 結晶・分子構造の構築と編集

- XYZ、CIF、OpenMX `dat` / `dat#` の読み込み、結晶プロトタイプの作成、原子の選択・追加・置換・移動・回転、Undo/Redo。
- 単位格子、周期像、元素ラベル、結合、配位多面体の表示。
- 一般整数行列による3次元スーパーセル、表面・界面の構築。六方晶の回転表面セル、自動√N表面行列、非直交セルでの吸着サイトに対応。

[構造構築・格子変換の利用ガイド](site/docs/guides/lattice-supercell.ja.md)

### 空間物理量の科学可視化

スカラーCubeおよび対応するスカラー・ベクトル・テンソルFieldCubeを読み込み、電子密度、波動関数、その他の入力物理量を可視化できます。

- 正負の等値面、任意断面、等高線、断面・格子表示。
- ベクトル矢印、テンソルグリフ、対応するスカラー断面とベクトル・テンソルの重ね合わせ。
- 構造格子と物理量の格子の独立編集、色、値の範囲、閾値の設定。

![合成スカラー場から生成した正負の等値面](docs/images/pqviewer-signed-isosurfaces.webp)

*合成スカラーCubeの±0.32の等値面を、現行のIsosurfaceパネルで表示。DFT計算結果ではありません。*

### 構造・物理量の解析

| 解析 | 主な機能 |
| :--- | :--- |
| **結晶・局所構造** | 結晶対称性、局所対称性、近接グラフ、配位環境 |
| **Lagrange解析** | 対応するベクトル場でのLagrange点探索、Lagrange面の構成、スカラー面積分 |
| **Bader解析** | 領域分割、Yu–Trinkle分数体積積分、電荷・体積、電子密度の臨界点、結合・勾配経路、領域の断面表示、領域積分、離散境界面のフラックス・トラクション、平滑表示 |
| **逆格子空間** | 2D/3Dブリルアンゾーン、高対称点、k-path、回転面内スーパーセルを含むバンド展開参照セルの探索 |

[Bader解析ガイド](site/docs/guides/bader-analysis.ja.md) · [格子変換ガイド](site/docs/guides/lattice-supercell.ja.md)

### ダイナミクスと研究図の作成

OpenMX MDの軌跡再生・フレーム選択、対応する電荷やスピンの可視化が行えます。原子・結合の材質、見せ方、表示状態を調整し、PNG画像やConfig/Viewを出力できます。Control、Selection、Sliceを別ウィンドウで開き、用途に応じてBasic、Advanced、Expertの設定を選択できます。

**Blender Export**プラグインでは、対応する原子、結合、配位多面体、ベクトル、Objects、等値面をローカルのシーンスナップショットとして出力し、付属インポーターでBlenderに渡せます。Blenderで独立してライティング・描画を設定でき、Viewerとシェーダーや照明が画素単位で一致することを意図したものではありません。

[Materials](site/docs/guides/materials.ja.md) · [Blender Export](site/docs/guides/blender-export.ja.md)

独立開発されているSpeck Crystalについても、対応する受信側が配信されている場合に **Send to speck** から確定済み構造を転送できます。ライブ同期やシーン全体の転送ではありません。

## プラグインによる機能拡張

Pluginsパネルから、研究目的に合わせて機能を選択し、コントロールの表示順を変更できます。

- **内蔵機能**：Coreの機能として利用でき、スイッチはパネル表示を切り替えます。
- **公式オプションプラグイン**：必要に応じ計算モジュールをロードし、無効化時は派生リソースを解放して入力と設定を保持します。MaterialsやBlender Exportなどがあります。
- **User Plugins**：信頼できるローカルZIPをインストールし、独自の解析を追加できます。公開SDKでは、許可された選択原子・格子データへのアクセス、名前付きコマンド、パラメータ、宣言的操作パネルを提供します。任意のシーン編集・描画を許す無制限なAPIではありません。

[User Plugins・SDKガイド](site/docs/guides/user-plugins.ja.md) · [原子間距離のプラグイン例](site/docs/guides/examples/selection-distance.zip) · [場データの要約プラグイン例](site/docs/guides/examples/field-summary.zip)

## 研究ワークフローの再現性と自動化

ブラウザコマンドとJSONレシピで、データ読み込み、等値面の指定、断面の設定、解析、図の出力など、対応する操作を記述できます。マウス操作を繰り返すのではなく、入力・計算条件・出力条件を記録して再実行できます。

| インターフェース | 用途 |
| :--- | :--- |
| **GUI** | 対話的探索、構造編集、解析、研究図の作成 |
| **CLI + レシピ** | AIなしで独立したローカルChromiumセッションから対応手順を反復実行 |
| **MCP** | 対応するローカルAIクライアントによるコマンド探索、状態確認、レシピ計画・結果取得 |

試験提供のMCPアダプターは、CLI用の依存関係に加えてMCP SDK（`@modelcontextprotocol/sdk`）を導入し、配布パッケージのディレクトリで `node scripts/automation-mcp.js` を起動するよう対応MCPホストを設定して利用します。ローカルstdioで動作します。既定はread/planであり、実行には起動時の明示的な `--allow-write` とホスト側の承認が必要です。MCP SDKと実クライアント間のエンドツーエンド通信は未確認です。公開PagesはMCPサーバーではなく、既に開いたブラウザタブを操作する仕組みでもありません。

[自動化ガイド](site/docs/guides/automation.ja.md) · [6種類の科学解析レシピ](site/docs/guides/recipes/usage.ja.md)

ローカル自動化にはNode.js 22以上とPlaywright Chromiumが必要です。配布された `package.json` があるディレクトリで実行します。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run automation -- list
npm run automation -- plan --recipe /path/to/density.json
mkdir -p out
npm run automation -- run --recipe /path/to/density.json --output-dir out
```

レシピをコピーして入力データ、単位、閾値、断面条件を変更してください。計画段階ではスキーマを検査し、物理的妥当性を保証しません。失敗した工程で停止し、それ以前の工程はロールバックしません。既存PNG/JSONは上書きしません。

## WebXRによる没入型科学可視化

対応するWebXR機器とHTTPSまたはlocalhost環境で没入型VRを利用できます。原子構造、対応する物理量と科学オーバーレイ、MD、生成済み2D/3D逆格子オブジェクトを立体視でき、コントローラーおよび対応するハンドトラッキングで選択・操作できます。実空間と逆格子空間は個別に操作でき、必要に応じ回転を同期できます。 VR内のBuilderでは原子をつまむかコントローラーのTriggerを押して移動し、離すと共通履歴に科学座標の編集を確定します。実機での検証は未完です。

[WebXRの利用条件・操作ガイド](site/docs/guides/webxr.ja.md)

模擬XRでの動作確認は行われていますが、実機の動作、全オーバーレイの組合せ、長時間動作は未確認です。XRの表示変換によって科学データの座標が変化することはありません。

## はじめる

1. WebGL2対応ブラウザで[開発Viewer](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/)を開きます。配信版とリポジトリの状態が異なる場合があります。
2. **Demo**から例を選ぶか、構造ファイルをドロップします。空間物理量は**Field**から読み込みます。
3. **Plugins**から専門機能を選択します。**?** からクイックコントロールの意味を確認できます。
4. PNGやViewを出力します。参照データを利用するViewを復元するには元ファイルを保持してください。

ローカルコピーを使用する場合は、リポジトリ内で実行します。

```sh
cd site
python3 -m http.server 8000 --bind 127.0.0.1
```

[http://localhost:8000/](http://localhost:8000/) を開いてください。HTMLを `file://` で直接開くのではなくHTTP(S)で配信します。通常のブラウザ利用にはNode.jsやPlaywrightは不要です。

## 科学的な適用範囲

PQViewerは与えられた科学データを処理・可視化するツールであり、電子状態計算やMDのソルバーそのものではありません。科学的な解釈の前に、単位、格子、周期境界条件、数値閾値を確認してください。

- Bader解析の平滑表示面は、より正確なzero-flux面であることを意味しません。境界積分は離散的な科学境界面を使用し、一般的な実材料の精度や全ての重み付き・非直交・開境界条件の妥当性は確立していません。
- Lagrange面積分はスカラー積分であり、Bader境界のフラックス・トラクションとは区別されます。バンド展開参照セル探索は電子バンド計算そのものではありません。
- OpenMX入力の初期スピン人口は、自己無撞着計算後の磁気モーメントではありません。
- 研究用プレビューであり、すべての入力、機器、解析条件、描画組合せに対する妥当性の保証ではありません。

## GitHub Pagesへの配信・ライセンス・引用

GitHub Pagesへ配信する場合は独立した公開配布物を用い、**Settings → Pages → GitHub Actions** を設定します。承認済みの公開main更新後に既存の **Deploy PQViewer test beta** workflowで `site/` のみを配信します。非公開の開発履歴、内部報告、研究データは必要ありません。

プロジェクトが所有する編集可能なソースは[MPL-2.0](site/LICENSE)で公開し、第三者コンポーネントは各ライセンスに従います。[第三者通知](site/THIRD_PARTY_NOTICES.md) · [ライセンス詳細](site/LICENSES/README.md) · [CITATION.cff](site/CITATION.cff) · [配布manifest](site/manifest.json)

## PQViewer 2Dmapとのライブ断面連携

3DXRにCube/FieldCubeを読み込み、**Slice**で元データと断面を指定し、**Show alongside 3D**（同一画面）または**Open linked 2D plot**（別窓）を選択する。同一originの2Dmap v0.3.0へ断面データをメモリで直接転送し、中間Field2D JSONは不要。カラーマップ物理成分とglyphを独立に設定でき、2Dmapで配色・等高線・図のスタイルを編集し、本解像度の確定後にPNG/PDF/CSV出力できる。3DXRが元データ・断面を管理し、2Dmap単独利用も従来通り。作図設定を保持して同一画面と別窓を切り替える。モバイル実機・XRでの本連携は未確認。

## 独立Isosurface・Color CubeとRCP

スカラーCubeを2つ以上読み込み、**Field → Isosurface** の **Iso cube**（形状）と **Color cube**（色）を独立に指定する。Build isosurfaceで任意条件、**RCP**で正の等値面0.0001、opacity 1、Gaussian OFF、RainbowRGB、手動色域−0.4〜−0.15、Colorbar表示を一括適用。色域は後から調整可能。等値面頂点で独立の色用格子を三線形補間し、描画・Colorbar・Blender出力の有効色域を統一。Control別窓にも対応し、Sliceのsource選択は独立。合成Cubeの検証は合格、実材料RCP・モバイル/XR実機・Blender実レンダリングは未確認。

## Control Panelの新UI

縮小可能なNavigatorと設定タブ、独立したScene Layers・Pluginsパネルを導入。Basic/Advanced/Expert、項目Help、別窓、旧レイアウトを維持。Appearance / Renderingに8種類のUI専用テーマと装飾マーカー（桜・三球・うさぎ）の設定を追加。Navigatorでは不要な折り畳み操作を整理し、旧UIでは従来の操作を維持する。UI設定は科学データ・シーン描画条件とは独立。Google Analytics・Google Tag Managerは収録しない。試験公開版であり、モバイル・XR実機は未確認。

## パネル操作性の改善

Searchは初期状態で右上の虫眼鏡のみ表示。Navigatorは初期状態で機能名付き、Basic/Advanced/Expertはタイトル横に小型表示。Helpは利用者向けの英語に整理し、ドラッグ移動と操作中の表示維持に対応。Selection Panelの外観をControl Panelと統一。Appearance / Rendering → UI Theme → Legacyで両パネルの旧折り畳み型デザインへ切替可能。現行8配色を維持する。起動時は初期化前のパネル表示を抑止する。科学データ・シーン表示設定には影響しない。GA4/GTMなし。モバイル・XR実機は未確認。

## 科学構造データ入出力 — Develop (IO-S7)

XYZ/ExtXYZ、CIF、OpenMX、VASP、Quantum ESPRESSO、順序付きOPTIMADE構造等の12読込形式と7書出形式に対応。対応する大容量計算出力はローカルFile/Blobから読み込めます。File / Data、ドラッグ＆ドロップを利用してください。ローカルCLI/MCPでは形式一覧、構造検査、版付きJSON snapshot、構造書出が可能。実stdio通信を確認済みですが、PagesはMCPサーバーではありません。幾何中心の交換を対象とし、計算再開用全データ、外部DB自動検索、OPTIMADE混合占有、snapshot逆読込には未対応です。詳細は自動化ガイドを参照してください。

### VESTA の配位設定を使う

**Polyhedra → Geometry → Rules** の **Default…** から、手元の VESTA の `style/default.ini` または `style.ini` を選びます。設定はこのブラウザー・サイト内に保存され、アップロードや配布物への同梱は行いません。ルールが空のとき、**Build polyhedra** は対象構造に含まれる元素ペアのうち、方向付き・多面体有効の設定に記録された最小・最大距離を使います。自動ルールは Build ごとに現在の構造と再照合します。行を編集すると現在の一覧は手動ルールになり、上書きされません。表示スタイル、サイトラベル指定、再帰的な結合補完は読み込みません。

### 多面体の材質とオブジェクトの倍率

**Materials → Polyhedra** は配位多面体の面だけに質感を適用します。Override color がオフなら中心元素ごとの色を維持します。**Objects → Transform** の一括倍率はスライダーと数値欄が連動し、Apply transform で選択中のオブジェクトの原点を中心に XYZ 倍率に反映します。下の **Material** は色・透明度を変えず質感を調整します。対応する質感は Blender のシーン出力にも含まれます。

### 配位多面体を自動表示

対応する構造ファイルを開いて **Polyhedra** をオンにするか **Build polyhedra** を押します。Rules モードは構造に合う手動・取込ルールを優先し、なければ座標の原子間距離から第1配位殻を推定します。VESTA の既定値を同梱した機能ではありません。非共面の配位子が4個以上ない場合や配位殻が明瞭でない場合は描画されません。確認できた周期軸でのみ周期像を使います。必要なら手動ルールで調整できます。

**Atom/Bonds → Periodic → Polyhedra atoms** は、描画中の配位多面体の頂点のうち、格子外の原子だけを球で補います。既存の **Add boundary atoms**・**Bond complete** とは独立です。**Dim added atoms** は表示専用の周期像だけに効き、元の原子・格子・構造ファイル出力は変わりません。

## AI連携（MCPクライアント）

本Develop版の公開後に、[独立Pages MCPクライアントZIP](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/downloads/pqviewer-pages-mcp-client.zip)を利用できます。Viewer本体のcloneは不要です。同梱READMEに従ってMCP stdio対応クライアントに登録し、隔離ブラウザ内で公開Developの3DXR・2Dmapを操作します。ユーザーの入力・出力はクライアントで許可したディレクトリ内に保持します。[日本語ガイド](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/docs/guides/mcp-pages-client.ja.md)を参照してください。
