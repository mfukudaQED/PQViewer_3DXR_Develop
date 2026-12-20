// Metadata registration for the existing Main-owned isosurface representation.
// Activation never loads a source, allocates a mesh or starts a worker.
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({
  activate(ctx){
    const schemas=globalThis.PQViewerFeatures?.isosurfaceParameterSchemas?.();
    if(!schemas?.length)throw Error("Isosurface controls unavailable");
    for(const schema of schemas)ctx.parameters.register("pqviewer.isosurface."+schema.key,schema);
  }
});
export const activate=plugin.activate;
