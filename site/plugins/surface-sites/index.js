// Bind the existing Main-owned Surface sites implementation; no duplicate state.
import {definePlugin} from "../../src/sdk/index.js";
import {generateSiteGeometry} from "./geometry.js";
export const plugin=definePlugin({
  activate(ctx){
    const binding=globalThis.pqcaMainPluginBindings?.["surface-sites"];
    if(!binding)return;
    const service=globalThis.PQCA.SurfaceBuilderPlugin;
    service.bindSiteGeometry(generateSiteGeometry);
    ctx.resources.own(()=>service.clearSites());
    for(const schema of binding.parameters())ctx.parameters.register("pqviewer.surface-sites."+schema.key,schema);
  }
});
export const activate=plugin.activate;
