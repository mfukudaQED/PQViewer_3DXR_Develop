# 整数行列スーパーセルと表面スーパーセル（公開試験版）

## 通常のスーパーセル
1. CIF、XYZ、OpenMX構造を読み込む。
2. Control Panel → Expert → Supercell / Periodic → Integer matrix。
3. 行列の各行に新しい格子ベクトルの旧基底に対する整数係数を入力する。例：[[1,1,0],[-1,2,0],[0,0,1]] は60°六方基底で√3×√3×1。
4. Create matrix supercell を押す。行列式の絶対値が体積・原子数倍率。Reset matrix は入力を単位行列に戻すだけ。Undo/Redoは既存構造編集履歴。
通常のrep x/y/zによる表示とCreate supercell as structureは従来通り。負の行列式では先頭2行を交換して向きを維持する。非整数・特異行列・既存容量超過はエラー。

## 表面
Surface Builder → Miller Planeでh,k,lを指定。Slab Generationで厚さまたはlayers、Surface cellを選ぶ。Repeat U/Vは従来の整数倍、√3、√7、√13、√19のプリセットは六方原始面内基底に自動対応する。

任意の相似セルは Custom √N × √N を選び、Nを入力する（1–2000の整数、実際の原子容量に従う）。例：N=21で√21×√21 R10.893°。N=49は回転0°と21.787°の2候補。AdvancedのRotation candidateで候補、Rotationで正負を選ぶ。Basicの診断とAdvancedの基底角・面積倍率・回転角が自動更新される。ExpertのSurface matrixには計算済み係数が表示される。直接編集する場合はCustom matrixへ切り替える。N=2など整数解のない指定や六方以外の基底では生成できない。別窓でも同じ入力を使用できる。

Build slabで構造確定。必要に応じApply vacuumを使う。既に作成済みのスラブは3×3整数行列で面内のみ拡張する方法も利用できる（面外成分は0,0,1）。

## 吸着
Build slab後にAnalyze termination、Generate sites。Top、Bridge、Hollow-3foldを選択できる。周期境界をまたぐサイトも列挙する。Adsorbate molecule library / placementで原子・分子、height、tilt、azimuthを指定して配置。構造更新後はサイトを再生成する。面内周期距離で近接判定し、面外高さをwrapしない。cutoffは対象表面の実際の原子間距離に合わせる。

プリセットはスーパーセルを生成するだけで、物理的な緩和や表面再構成そのものは行わない。既存2000原子の構造編集上限を維持。現時点は公開試験版であり、公開Pages、物理的なiPad/iPhone・XR機器での動作は別確認。