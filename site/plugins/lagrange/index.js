// Bind the existing Main-owned Lagrange implementation; no duplicate state.
import {definePlugin} from "../../src/sdk/index.js";
import {createLagrangeKernels} from "./kernels.js";
export const plugin=definePlugin({
  activate(ctx){
    const binding=globalThis.pqcaMainPluginBindings?.["lagrange"];
    if(!binding)return;
    globalThis.PQViewerFeatures.bindLagrangeKernels(createLagrangeKernels);
    for(const schema of binding.parameters())ctx.parameters.register("pqviewer.lagrange."+schema.key,schema);
  }
});
export const activate=plugin.activate;
