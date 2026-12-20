# 科学可視化Recipe
A6の通常CLI用テンプレート。各JSONを研究データ側の作業ディレクトリにコピーし、textFile・閾値・断面・色範囲を物理定義と実際の格子に合わせて編集する。textFileは指定したRecipeの位置から相対解決する。元データは変更しない。
| ファイル | 入力 | 出力 |
|---|---|---|
| density.json | scalar Cube | 正等値面と断面PNG |
| wavefunction.json | 実数の符号付き軌道Cube | ±等値面、ゼロ中心対称断面PNG |
| vector.json | vector FieldCube | 矢印表示PNG |
| tensor.json | tensor FieldCube | ellipsoid表示PNG |
| lagrange-points.json | vector FieldCube | 停留点JSONとPNG |
| lagrange-surface.json | scalar Cube、vector FieldCube、対応原子構造 | 既存Lagrange面生成・面積分JSONとPNG |
```bash
mkdir -p out
npm run automation -- plan --recipe /path/to/density.json
npm run automation -- run --recipe /path/to/density.json --output-dir out
```
既存出力ファイルを上書きしないので、各実行に別出力dirを指定する。CLIは毎回独立Sessionを起動する。MCP/ブラウザAPIのRecipeにはtextFileでなく読込済みのtextを渡す。MCP既定はread/planのみ。
## 科学上の注意
- densityの0.01、wavefunctionの0.02、断面範囲[-2,2] Åは例示値。入力物理量の単位に対応する閾値を必ず決定する。複素波動関数を実数波動関数と同一視しない。symmetricは符号付き値の対称範囲。
- vector/tensorのscale、stride、正規化、成分、対称性を既存UI設定・schemaで確認する。非対称tensorの固有軸を勝手に対称化しない。FieldCube単独でSliceを実行する仕様ではなく、対応scalar Cubeを背景にする必要がある。背景とoverlayの座標・単位は独立に確認。
- Lagrange pointsは既存の閾値・探索・Newton条件を使用する。0点は計算失敗ではない。surface/integralは原子対・ベクトル場・対象scalar/field・積分量を選び、面が生成できる条件が必要。必要に応じてlagrange.settingを追加する。未知物理単位はunknown。点・面積分JSONの非有限値はJSON null。積分結果の妥当性は入力条件と数値計算に依存する。
- Recipeは個別stepの確定実行であり一括rollbackではない。失敗時は条件を修正する。全テンプレートの実材料での動作確認は未実施。合成Cube CLI、MD、Lagrange pointsの限定試験を参照。
