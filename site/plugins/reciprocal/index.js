// Register existing Main controls without starting analysis or creating state.
import {definePlugin} from "../../src/sdk/index.js";
import {createReciprocalGeometry,createBZ3DGeometry} from "./geometry.js";
export const plugin=definePlugin({activate(ctx){
  const binding=globalThis.pqcaMainPluginBindings?.["reciprocal"];
  if(!binding)return;
  globalThis.PQCA.ReciprocalCore.bindReciprocalGeometry(createReciprocalGeometry);
  globalThis.pqcaBindBZ3DGeometry(createBZ3DGeometry);
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.reciprocal."+schema.key,schema);
}});
export const activate=plugin.activate;
