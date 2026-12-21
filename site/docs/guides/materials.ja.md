# Materials プラグイン

原子・結合・配位多面体の見た目を、構造や結合判定を変えずに編集する公式プラグイン。外部 ZIP や外部素材の取得は不要。新規利用時は OFF。

## 操作

1. メイン画面の **Plugins → Structure Display → Materials** を ON にする。
2. コントロールパネルの **Materials** で **Atoms**、**Bonds**、**Polyhedra** を独立に調整する。
3. **Matte / Gloss / Metal** を選ぶか、**Roughness** と **Metallic** を調整する。**Override color** を切り替えると指定色を使い、OFF なら既存の元素色・結合色を使う。**Original** または **Reset** で対象だけ元に戻せる。
4. プラグインを OFF にするとすべて元の描画に戻る。同じページで再び ON にすると前回の調整を復元する。

## 表示範囲

- Viewer の既存照明を使う表面表現。Blender の Principled BSDF、環境マップ、テクスチャ、ノードグラフを再現する機能ではない。
- 結合の質感は **Tube / HQ Tube** に適用。**Line** と、カメラ操作時に一時的に描く高速プレビュー線には適用しない。
- 多面体では面だけに適用し、辺・頂点・不透明度は変更しない。色を上書きしない場合は既存の中心元素別の色を使う。
- Main の描画・PNG と Blender Export の面の質感に適用。設定はそのページのセッション内で保持し、Config / Strict View には含まれない。質感変更中に Strict View を保存する場合は先に Materials を OFF にする。
- 設定は Main 側だけで編集する。別窓に専用の編集コントロールは表示しない。

初期 OFF ではパネル本体・専用描画モジュールとも取得しない。ON でパネルを取得し、最初に Original 以外を使うときだけ専用描画モジュールとシェーダーを準備する。
