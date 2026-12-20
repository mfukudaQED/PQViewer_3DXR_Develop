// Bind the existing Main-owned OpenMX MD implementation; no duplicate state.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({
  async activate(ctx){
    await import('../../viewer3d/preview/pqca_openmx_md_animation.js');
    const md=globalThis.PQCA.OpenMXMD;md.mountPlugin();ctx.resources.own(()=>md.stopPlugin());
    const binding=globalThis.pqcaMainPluginBindings?.["md"];
    if(!binding)return;
    for(const schema of binding.parameters())ctx.parameters.register("pqviewer.md."+schema.key,schema);
    ctx.resources.own(binding.mountDraw());
  }
});
export const activate=plugin.activate;
