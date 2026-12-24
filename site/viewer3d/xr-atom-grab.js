// SPDX-License-Identifier: MPL-2.0
// XR input lives in meters; the shared Builder owner operates in Angstroms.
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=a=>Math.hypot(...a);
const finite=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function scientificPoint(point,display){
  if(!finite(point)||!Number.isFinite(display.scale)||display.scale<=0)throw Error("Invalid XR atom position");
  return display.rotation.map((axis,i)=>display.center[i]+dot(axis,sub(point,display.offset))/display.scale);
}
export function scientificDelta(first,last,display){return sub(scientificPoint(last,display),scientificPoint(first,display));}
export function nearAtom(point,display,atoms,margin=.015){
  const p=scientificPoint(point,display);
  let best=null,score=Infinity;
  for(const a of atoms){
    const distance=norm(sub(a.position,p))*display.scale,radius=a.radius*display.scale;
    if(distance>radius+margin)continue;
    // Prefer the nearest center when spheres overlap.
    if(distance<score){score=distance;best=a;}
  }
  return best;
}
export function createXRAtomGrab(editor={},onError=()=>{}){
  let tx=null;
  const finish=(confirm,point=null)=>{
    if(!tx)return false;
    const g=tx;tx=null;
    try{
      if(confirm&&point){
        const delta=scientificDelta(g.first,point,g.display);
        if(norm(sub(delta,g.delta))>1e-6){editor.preview(delta);g.delta=delta;}
      }
      editor.finish(!!confirm&&norm(g.delta)>1e-5);
    }catch(e){try{editor.finish(false);}catch{}onError(e);}
    return true;
  };
  return {
    active:()=>!!tx,owns:input=>tx?.input===input,
    begin(input,hit,point,display){
      if(tx||!hit||!finite(point))return false;
      try{
        if(!editor.begin?.(hit))return false;
        tx={input,hit,first:point.slice(),display:structuredClone(display),delta:[0,0,0],time:-Infinity};
        return true;
      }catch(e){onError(e);return false;}
    },
    update(input,point,time){
      if(tx?.input!==input)return false;
      if(!finite(point)){finish(false);return false;}
      try{
        const delta=scientificDelta(tx.first,point,tx.display);
        // Keep expensive shared Builder updates below the XR display rate.
        if(time-tx.time>=40&&norm(sub(delta,tx.delta))>=.005){
          editor.preview(delta);tx.delta=delta;tx.time=time;
        }
        return true;
      }catch(e){finish(false);onError(e);return false;}
    },
    finish,cancel:()=>finish(false),
    read:()=>tx?{hit:tx.hit,delta:tx.delta.slice(),position:tx.hit.position.map((x,i)=>x+tx.delta[i])}:null
  };
}
