# Bader Analysis B1/B2

Field > Bader Analysis を開き、既存の Field ローダーで読み込んだ電子密度を Reference density に指定する。積分密度は同一または同じ物理格子の別データを選べる。密度単位（e/Å³ または e/bohr³）、周期軸、周期端点重複の有無を明示する。重複端点は値の一致を確認してから除く。

Calculate で Basin を計算し、電子数・体積・原子対応を確認する。電荷は選択した核電荷または価電子参照電荷 Z と積分電子数 N に対して Z−N。擬ポテンシャル密度では対応する価電子数を指定する。真空・未解決・NNA は原子に強制帰属しない。

Basin の表示、共有境界、選択原子、色、透明度は計算結果を変更しない。断面は格子軸または既存 Slice preview を指定し、離散ラベルを表示する。CSV は原子・領域積分表および断面を保存する。

本版の Near-grid は離散格子近似。境界面は離散セル面であり、連続 zero-flux 面の精密化は後続段階。合成密度で基本動作確認済みだが、外部コードとの数値比較、実材料精度、XR 実機は未確認。大規模格子・面数にはメモリ保護上限がある。B3/B4 は通常 Control Panel または下記の Recipe 経路で利用できる。B5/B6 の領域・境界積分は下記参照。B7 の拡張トポロジーは未実装。

## B3/B4: Critical Point / Bond Path / Bader–Lagrange comparison

承認済みの既存 Automation の明示的な Recipe 経路を利用する。専用 GUI は 2026-12-01 承認済みの B3/B4 パネルからも操作できる。ブラウザの PQViewerAutomation、開発版 CLI、既存 stdio MCP の Recipe / execute_command が同じコマンドを利用する。MCP の実行には既存の --allow-write が必要。

電子密度の元格子から C2 tensor-product quintic Hermite 補間を構成する。格子座標の微分から Cartesian の勾配・Hessian に変換する。セル頂点での勾配成分の符号範囲から候補セルを探し、減衰 Newton 法で根を求める。固有値は既存 Jacobi 法をスケーリングして評価する。NCP 型 (3,-3) は核対応と非核最大を区別し、BCP (3,-1)、RCP (3,+1)、CCP (3,+3)、退化点を別分類する。低密度 cutoff と有限格子のため、完全な CP 列挙を保証しない。

BCP 正固有軸の両方向から正規化勾配を RK4 追跡する。異なる最大点または異なる周期像の両端へ到達したときのみ Bond Path と判定し、未到達は incomplete-gradient-path。任意 Cartesian seed は上昇または下降 Gradient Path を指定できる。周期経路は unwrapped 座標、端点の atomIndex と image を明示。原子への最近接強制帰属はしない。

B4 は既存 Lagrange の確定済み points を再利用する。利用者が電子張力密度のベクトル FieldCube を選択して Find を実行する。LP 探索の物理定義・既存の clip 条件・非周期探索範囲を変更しない。周期比較では既存 LP の周期像を考慮するが、新たな周期 LP 探索は行わない。両格子の周期セル・原点・端点重複規約が一致することを要求する。Lagrange 座標は Å のみ対応。

BCP–LP は距離閾値と追跡経路への距離による候補対応で、複数候補を保持する。原子対・周期像は BCP の実追跡端点由来であり、LP 独立の原子対確定ではない。変位 LP−BCP、ρ(BCP)、ρ(LP)、∇²ρ(LP)、張力ベクトルと絶対値 at BCP、既存 LP 残差・発散、Hessian 正固有軸と張力 Jacobian 対称部分の最大絶対固有値軸の鋭角を出力する。軸が一意でない場合は未定義。張力の物理単位は FieldCube の valueUnit を保持する。

### Recipe 例

既存 `source.load` で密度 Cube と張力 Vector FieldCube を読み込んだ後、下記を recipe の steps に追加する。sourceIndex は Cube/FieldCube 内の 0-based index。sourceKind は cube または field。下記は有限分子の例。周期系では periodic と duplicate を実データに合わせる。

```json
{
  "schemaVersion": 1,
  "steps": [
    {"command": "lagrange.setting", "args": {"id": "lagrangeFieldSelect", "value": "0"}},
    {"command": "lagrange.control", "args": {"action": "find"}},
    {"command": "bader.topology", "args": {
      "sourceKind": "cube", "sourceIndex": 0, "unit": "e/angstrom^3",
      "periodic": [false,false,false], "duplicate": [false,false,false],
      "compare": true, "render": true, "captureRadius": 0.35,
      "matchRadius": 0.5, "seeds": [[0.4,0.2,0]], "direction": "up"
    }},
    {"command": "figure.capture", "args": {}}
  ]
}
```

CLI: `npm run automation -- run --recipe recipe.json --output-dir EXISTING_DIR`。単独実行時は同一 recipe の前段に structure.load、source.load を入れる（source.load の textFile は CLI で実データへの参照として解決）。比較不要なら compare=false とし Lagrange 段を省略する。render=false で数値のみ。bader.topology.clear で表示を消去する。表示は既存 Renderer の line packet を用い、NCP 緑・BCP 橙・RCP 青・CCP 紫・退化点灰のクロス、Bond Path 橙、未到達経路灰、任意 Gradient Path シアン、比較変位マゼンタ。既存 Bader Basin 表示には影響しない。

成果物は baderTopology (JSON)、baderCriticalPoints (CSV)、baderPaths (CSV)、比較時のみ baderComparison (CSV)、必要時 figure (PNG)。既存 artifact は種類ごとの最終結果を保持するので、今回の run の report.artifacts に含まれる ID を使う。任意種別を新規計算するまでは過去の artifact が残る。

既定閾値は密度最大値・最小格子間隔に比例する（minDensity=ρmax×10^-8、gradientTolerance=ρmax/h×10^-8、eigenTolerance=ρmax/h²×10^-7、mergeRadius=0.15h）。オプションで指定可能。pathStep、pathCapture、pathMaxSteps、maxCandidates も変更可能。元格子 8 Mi 点、経路総点数 25 万の保護上限。全 CP の完全性・実材料精度・周期 LP 探索・XR 実機は未確認。

### Control Panel 操作（B3/B4 UI）

1. Field > Bader Analysis の Source で Reference field、Density unit、周期軸・重複端点を選択する。Basin 計算は CP 探索の前提ではない。
2. Critical Points の Find critical points を押す。Cancel は進行中の Worker を中止し、Clear topology は CP・経路・比較表示を消去する。CP 種別の ON/OFF、色、marker size (Å) は再計算不要。Advanced で色・サイズ・最小密度、Expert で勾配・Hessian・merge 許容値等を設定できる。閾値 0 は自動設定。
3. Bond / Gradient Paths の Cartesian seeds に x,y,z をセミコロン区切りで指定し、Direction を選んで Find critical points を実行する。Bond Path は常に BCP から密度上昇方向に追跡する。任意経路の方向は独立指定。Path step/capture 0 は自動設定。
4. Bader–Lagrange Comparison：既存 Lagrange で張力ベクトル場を選択し Find points を実行した後、Match radius を指定して Compare with current LP。現行の Worker が CP・経路も再計算する。比較は候補対応で独立 LP 原子対確定ではない。
5. 表は各最大500行を表示し、Export CP CSV / Export path CSV / Export comparison CSV は全結果を出力する。設定変更後の既存結果は前回計算結果と明示し、再計算は明示操作のみ。Reference・単位・周期性・構造変更で失効。LP 条件の変更時は比較結果を破棄して密度トポロジーを保持する（共通 source stamp の変更時は全失効）。
6. Neighbor Graph を Plugins で有効化し、method に Bader bond paths (topological) を選び Build neighbor graph。収束した Bond Path の両端が表示構造の原子に一意対応する場合のみエッジ登録。距離 cutoff 方式とは別の graph state に保持し、既存 Polyhedra の距離グラフは置換しない。周期セルが一致しない場合は登録不可。非核最大点・未到達経路・一致しない原子は原子グラフに強制帰属しない。JSON には method=bader、BCP ID、経路長、周期 shift を含む。CSV は既存 edge schema と method=bader を維持し、出力ファイル名を区別する。
7. 別窓 Control Panel から同じ設定と計算開始・取消・出力を明示操作できる。PC とタッチは既存パネル形式を継承。XR 専用 UI の追加は対象外。

`development/test-results/bader-ui-02/` の試験では PC 上で計算・種別・色・サイズ・詳細レベル・検索・取消・CSV・Bader edge、別窓比較と消去、390×844 touch viewport の開閉を確認した。実機・大規模実データ・周期 edge mapping の独立 UI 試験は未実施。

## B5/B6: Field Integration / Surface Analysis

1. Reference density の単位・周期条件を指定し、Calculate basins で既存の Near-grid partition を確定する。
2. Field Integration で Integrand を選ぶ。Reference density は e/Å³ に換算、他の Cube/FieldCube は既存ローダーの Cartesian 成分値と native unit を利用する。未知単位は unspecified とし、必要な場合のみ Integrand unit override と Integrand scale を指定する（値の換算倍率は利用者が明示）。スカラー・ベクトル3成分・テンソル9成分をそれぞれ積分する。6成分対称テンソルは既存 FieldCube reader によって9成分へ展開される。FLPQの電子密度・電子運動/エネルギー密度・スピン・電子応力・張力・カイラリティ・ツェータ力等は対応 Cube/FieldCube をロードして選択する。生の FLPQ DAT の新規 reader は追加しない。Use Lagrange field で現在選択中の張力等のベクトル場を選択できる。
3. Region weights は Yu–Trinkle または Near-grid。Yu–Trinkle は M. Yu and D. R. Trinkle, J. Chem. Phys. 134, 064111 (2011), DOI:10.1063/1.3553716 の Voronoi facet area / distance × positive density difference を正規化し、高密度から低密度へ重みを伝播する。内部は one-hot、混合点のみ sparse map。直交格子は開境界・周期・混合を扱い、完全周期の非直交格子は Voronoi polyhedron の面を幾何クリッピングで構成する。開境界/混合境界の非直交格子は Yu–Trinkle 未対応のため Near-grid を明示選択する。重み法の最大点と Basin ID は独立で、Near-grid ID・描画面と同一とは限らない。平坦な未解決最大・開境界最大・真空を原子へ強制帰属しない。
4. Kinetic energy density (t) を指定すると t>epsilon (drop)、t<−epsilon (atmosphere)、|t|≤epsilon (zero) を分けて積分する。epsilon の既定値は0。符号は利用者の選んだ運動エネルギー密度の定義に依存する。格子点での符号分類であり連続ゼロ面のサブセル分割ではない。原子・Basin・全体の体積、reference electron number、各成分積分を表示・CSV 出力する。原子の正味電荷は従来の Atomic Properties (Near-grid) に残し、重み法の reference electron number と混同しない。
5. 異格子は物理座標で trilinear sampling。周期軸では同一原点・周期セル、非周期軸では参照領域の被覆を要求。補助格子の端点重複は Auxiliary duplicate endpoints で指定する（積分場と t に共通）。入力値を勝手に原子単位換算しない。結果単位は input unit × Å³ または × Å²。
6. Surface Analysis の Integrate boundaries は Near-grid の未平滑化科学セル面を直接走査する。Yu–Trinkle の重みを選択していても面は Near-grid であり、重みから連続 zero-flux 面を再構成する処理ではない。既定は Basin–basin のみ。チェック解除で vacuum/unresolved/外部境界も含む。ID -1 unresolved, -2 vacuum, -4 outside。A→B の法線と B の周期 shift を明示し、2×2 Gauss 面積分を行う。ベクトルは成分積分と ∫v·n dS、テンソルは成分積分と ∫τn dS。電子応力 traction は全原子力と同一視しない。密度勾配は既存 C2 Hermite 補間で評価し、signed ∫∇ρ·n dS, absolute ∫|∇ρ·n| dS, RMS を出力。離散面の残差なのでゼロを強制しない。残差の単位は e/Å²、RMS は e/Å⁴。
7. 計算は Worker、取消・source/structure/setting 変更時に失効。表は各500行まで、CSVは全行。既存 Basic/Advanced/Expert、検索、別窓経路を利用。B5/B6 専用 CLI/MCP command は本版では未追加。8 Mi 点・疎重み要素8 Mi件の保護上限がある。外部コード・実FLPQデータ比較・XR実機・大規模性能は未確認。

合成試験: 2 Gaussian の重み法は左右各0.99999993198474 e、mixed nodes 441、max normalization residual 2.22e−16。完全周期非直交格子の Voronoi 面14、単一最大。定数応力の64 Å²面 traction は (128,192,320) native unit × Å²。ブラウザは同じ合成モデルで region/surface CSV、別窓 Lagrange field shortcut とキーボードによるフィールド切替、ベクトル flux 64、touch viewport の開閉を確認。

## Basin Surfaceの平滑化表示
Basin > Surface methodで Smooth (Surface Nets)（既定）または Voxel を選択する。SmoothはBasin間で共有する頂点を再構成し、階段状境界を滑らかに描画する。Advanced / Expertで Smoothing iterations (0–10、既定3)、Smooth normals（既定ON）を変更する。0はSurface Netsの初期頂点位置で、元のVoxel面ではない。法線OFFは三角形ごとの陰影。Voxelを選ぶと従来表示に戻る。設定は計算済みBasinへ描画専用Workerで反映され、Calculate basinsの再実行は不要。Surface statusで完了・失敗を確認する。Cancelは描画Workerも停止できる。別窓・検索でも操作可能。失敗時は既存meshを維持する（初回には旧meshがない）。
周期境界・非直交格子も対応するが、表示は近似面であり、複雑な多領域接触のmanifold性や厳密zero-fluxを保証しない。原子電荷・電子数・体積・Yu–Trinkle積分・科学境界面積・traction・zero-flux residual・Basin Sliceのlabelは不変。Surface Analysisは従来の未平滑化Near-grid科学セル面を使用する。Weighted surfaceは未実装。
