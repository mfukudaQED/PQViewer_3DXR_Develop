// Bind the existing Main-owned Spglib / Symmetry implementation; no duplicate state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({
  activate(ctx){
    const binding=globalThis.pqcaMainPluginBindings?.["symmetry"];
    if(!binding)return;
    for(const schema of binding.parameters())ctx.parameters.register("pqviewer.symmetry."+schema.key,schema);
  }
});
export const activate=plugin.activate;
