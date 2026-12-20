// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({async activate(ctx){
  await import('../../viewer3d/preview/pqca_interface_builder.js');
  const plugin=globalThis.PQCA.InterfaceBuilder;plugin.init();ctx.resources.own(()=>plugin.stop());
  const binding=globalThis.pqcaMainPluginBindings?.["interface"];
  if(!binding)return;
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.interface."+schema.key,schema);
}});
export const activate=plugin.activate;
