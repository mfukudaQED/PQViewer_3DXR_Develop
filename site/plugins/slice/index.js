// Thin lifecycle binding for the existing Slice session, not a new compute backend.
import {definePlugin} from "../../src/sdk/index.js";
import {sliceParameterSchemas} from "./parameters.js";

let active=null;

// Trusted composition code supplies the existing adapter factory. Activation alone
// starts no Worker, and the legacy UI must not run a second calculation path.
export function attachSliceSession(factory){
  const a=active;
  if(!a||a.closing||a.mounting||a.session)throw Error("Slice session unavailable or already attached");
  if(typeof factory!=="function")throw Error("Missing existing Slice session factory");
  a.mounting=true;
  try{
    const session=factory(a.ctx);
    if(!session||typeof session.dispose!=="function")throw Error("Invalid existing Slice session");
    if(active!==a||a.closing){session.dispose();throw Error("Slice plugin stopped during attachment");}
    try{
      a.resources.own(()=>{if(a.session===session){a.session=null;session.dispose();}});
    }catch(e){session.dispose();throw e;}
    a.session=session;
    return session;
  }finally{a.mounting=false;}
}

export const plugin=definePlugin({
  activate(ctx){
    if(active)throw Error("Slice already active in this document");
    for(const schema of Object.values(sliceParameterSchemas))ctx.parameters.register("pqviewer.slice."+schema.key,schema);
    const a={ctx,resources:ctx.resources,session:null,mounting:false,closing:false};
    ctx.resources.own(()=>{if(active===a)active=null;});
    active=a;
  },
  deactivate(ctx){
    if(active?.ctx===ctx)active.closing=true;
  }
});
export const activate=plugin.activate;
export const deactivate=plugin.deactivate;
