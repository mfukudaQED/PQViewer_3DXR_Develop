// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({async activate(ctx){
  await import('../../viewer3d/legacy/pqca_unfolding_reference_mapper.js');
  const plugin=globalThis.PQCA.UnfoldingReferenceUI;plugin.start();ctx.resources.own(()=>plugin.stop());
  const binding=globalThis.pqcaMainPluginBindings?.["unfolding"];
  if(!binding)return;
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.unfolding."+schema.key,schema);
}});
export const activate=plugin.activate;
