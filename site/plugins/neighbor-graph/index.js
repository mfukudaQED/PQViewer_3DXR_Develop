// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({async activate(ctx){
  const binding=globalThis.pqcaMainPluginBindings?.["neighbor-graph"];
  if(!binding)return;
  await import("../../viewer3d/legacy/pqca_neighbor_graph.js");
  const legacy=globalThis.PQCA.neighborGraph;
  legacy.install();ctx.resources.own(()=>legacy.stop());
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.neighbor-graph."+schema.key,schema);
}});
export const activate=plugin.activate;
