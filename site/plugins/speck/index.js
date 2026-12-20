// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({async activate(ctx){
  await import('../../viewer3d/preview/speck_bridge.js');
  const bridge=globalThis.PQCA.SpeckBridge;bridge.installUi();globalThis.PQCA.SpeckBridgeUiPatch.relocate();ctx.resources.own(()=>bridge.stop());
  const binding=globalThis.pqcaMainPluginBindings?.["speck"];
  if(!binding)return;
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.speck."+schema.key,schema);
}});
export const activate=plugin.activate;
