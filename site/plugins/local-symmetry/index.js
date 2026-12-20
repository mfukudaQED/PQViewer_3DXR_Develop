// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({async activate(ctx){
  const binding=globalThis.pqcaMainPluginBindings?.["local-symmetry"];
  if(!binding)return;
  await import("../../viewer3d/legacy/pqca_local_symmetry_lens.js");
  const legacy=globalThis.PQCA.LocalSymmetryLens;
  legacy.install();ctx.resources.own(()=>legacy.stop());
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.local-symmetry."+schema.key,schema);
}});
export const activate=plugin.activate;
