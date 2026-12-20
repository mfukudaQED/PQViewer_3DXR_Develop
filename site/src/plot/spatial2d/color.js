// Palette functions extracted from pqviewer_features_connected_v2.js L418-419.
// Source SHA-256: 9b953bbbcc89ba6c9053b5c4b71a0c1d7919b97102694b51431d9c8874c5724b
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function lerpMap(t,stops){t=clamp(t,0,1);const x=t*(stops.length-1),i=Math.min(stops.length-2,Math.floor(x)),f=x-i,a=stops[i],b=stops[i+1];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]}
const rainbowStops=[[0,0,1],[0,1,1],[0,.776,0],[1,1,0],[1,0,0]];
export function cmap(t,name){t=clamp(t,0,1);if(name==='RainbowRGB')return lerpMap(t,rainbowStops);if(name==='blueWhiteRed')return t<.5?[.05+1.9*t,.2+1.6*t,.85+.3*t]:[1-.3*(t-.5)*2,1-.95*(t-.5)*2,1-.95*(t-.5)*2];if(name==='viridis')return t<.65?[.267+(.128-.267)*t/.65,.005+(.567-.005)*t/.65,.329+(.551-.329)*t/.65]:[.128+(.993-.128)*(t-.65)/.35,.567+(.906-.567)*(t-.65)/.35,.551+(.144-.551)*(t-.65)/.35];return [clamp(.1357+4.615*t-42.66*t*t+132.13*t*t*t-152.94*t*t*t*t+59.286*t*t*t*t*t,0,1),clamp(.0914+2.194*t+4.843*t*t-14.185*t*t*t+4.277*t*t*t*t+2.83*t*t*t*t*t,0,1),clamp(.1067+12.642*t-60.58*t*t+110.36*t*t*t-89.90*t*t*t*t+27.35*t*t*t*t*t,0,1)]}
export const palettes=["RainbowRGB","blueWhiteRed","viridis","turbo","gray"];
export function makeColorScale(stats,options,unit){
 const {colormapId,rangeMode,min,max}=options;
 if(!palettes.includes(colormapId)||!["auto","fixed","symmetric"].includes(rangeMode))throw Error("Invalid color scale");
 if(!stats.validCount)return {colormapId,rangeMode,resolvedMin:null,resolvedMax:null,normalization:"linear",unit,missingColor:[0,0,0,0]};
 let a=stats.min,b=stats.max;
 if(rangeMode==="fixed"){a=min;b=max;if(!Number.isFinite(a)||!Number.isFinite(b)||!(b>a))throw Error("Fixed range must be finite and increasing");}
 if(rangeMode==="symmetric"){b=Math.max(Math.abs(a),Math.abs(b));a=-b;}
 if(a===b){const d=Math.max(1e-12,Math.abs(a)*1e-6);a-=d;b+=d;}
 if(!Number.isFinite(b-a)||b<=a)throw Error("Invalid range span");
 return {colormapId,rangeMode,resolvedMin:a,resolvedMax:b,normalization:"linear",unit,missingColor:[0,0,0,0]};
}
export function colorAt(t,id){return (id==="gray"?[t,t,t]:cmap(t,id)).map(x=>Math.round(clamp(x,0,1)*255));}
export function rgba(v,scale){if(!Number.isFinite(v)||scale.resolvedMin===null)return scale.missingColor;return [...colorAt(clamp((v-scale.resolvedMin)/(scale.resolvedMax-scale.resolvedMin),0,1),scale.colormapId),255];}
// Write the same rounded RGBA bytes without constructing two extra arrays per pixel.
export function writeRGBA(buf,i,v,scale){
 if(!Number.isFinite(v)||scale.resolvedMin===null){buf.set(scale.missingColor,i);return;}
 const t=clamp((v-scale.resolvedMin)/(scale.resolvedMax-scale.resolvedMin),0,1);
 if(scale.colormapId==="gray"){const k=Math.round(clamp(t,0,1)*255);buf[i]=k;buf[i+1]=k;buf[i+2]=k;}
 else{const c=cmap(t,scale.colormapId);buf[i]=Math.round(clamp(c[0],0,1)*255);buf[i+1]=Math.round(clamp(c[1],0,1)*255);buf[i+2]=Math.round(clamp(c[2],0,1)*255);}
 buf[i+3]=255;
}
