// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
import {createPolyhedraGeometry} from "./geometry.js";
export const plugin=definePlugin({activate(ctx){
  const binding=globalThis.pqcaMainPluginBindings?.["polyhedra"];
  if(!binding)return;
  globalThis.pqcaBindPolyhedraGeometry(createPolyhedraGeometry);
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.polyhedra."+schema.key,schema);
}});
export const activate=plugin.activate;
