// SPDX-License-Identifier: MPL-2.0
import {definePlugin} from "../../src/sdk/index.js";
export const plugin=definePlugin({activate(ctx){
  const binding=globalThis.pqcaMainPluginBindings?.webxr;
  if(binding)ctx.resources.own(binding.mountControls());
}});
export const activate=plugin.activate;
