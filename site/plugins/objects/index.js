// Bind the existing Main-owned Objects implementation; no duplicate state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({
  async activate(ctx){
    await import('../../viewer3d/preview/pqca_objects.js');
    const objects=globalThis.PQCA.Objects;
    if(!objects?.state.phase5Installed)throw Error('Objects runtime not ready');
    objects.resume();ctx.resources.own(()=>objects.suspend());
    const binding=globalThis.pqcaMainPluginBindings?.["objects"];
    if(!binding)return;
    for(const schema of binding.parameters())ctx.parameters.register("pqviewer.objects."+schema.key,schema);
  }
});
export const activate=plugin.activate;
