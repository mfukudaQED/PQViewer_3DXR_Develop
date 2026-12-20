// Parent lifecycle boundary for the existing Main-owned Field services.
// The legacy reader, renderer and source owner remain the production path.
import {definePlugin} from "../../src/sdk/index.js";
import {buildGlyphGeometry} from "./geometry.js";
export const plugin=definePlugin({
  activate(ctx){
    // Standalone Spatial2D/Slice hosts need no Main-specific controls.
    if(!globalThis.PQViewerFeatures)return;
    globalThis.PQViewerFeatures.bindFieldGeometry(buildGlyphGeometry);
    const schemas=globalThis.PQViewerFeatures.fieldParameterSchemas?.();
    if(!schemas?.length)throw Error("Field controls unavailable");
    for(const schema of schemas)ctx.parameters.register("pqviewer.field."+schema.key,schema);
  }
});
export const activate=plugin.activate;
