// SPDX-License-Identifier: MPL-2.0
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({
 async activate(ctx){
  const binding=await globalThis.pqcaMountBader?.();
  if(binding)globalThis.pqcaBader=binding;
  if(!binding)return;
  ctx.resources.own(()=>{binding.dispose();if(globalThis.pqcaBader===binding)globalThis.pqcaBader=null;});
  for(const schema of binding.parameters())ctx.parameters.register("pqviewer.bader."+schema.key,schema);
 }
});
export const activate=plugin.activate;
