// Semantic schemas for the original Slice window's child-to-owner requests.
// Data-source transfer is deliberately not a command; it needs a separate bulk-data contract.
const keys=(o,required,optional=[])=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&
  required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const finite=Number.isFinite;
const vec=x=>Array.isArray(x)&&x.length===3&&x.every(finite);
const nonnegative=x=>finite(x)&&x>=0;
const color=x=>typeof x==="string"&&/^#[0-9a-f]{6}$/i.test(x);
const between=(x,a,b)=>finite(x)&&x>=a&&x<=b;
function axisInfo(x) {
  return keys(x,["step","uStep","vStep","uName","vName","normal","max","uMax","vMax"])&&
    [x.step,x.uStep,x.vStep,x.normal].every(vec)&&
    ["x","y","z"].includes(x.uName)&&["x","y","z"].includes(x.vName)&&x.uName!==x.vName&&
    [x.max,x.uMax,x.vMax].every(nonnegative);
}
export function validSlicePlane(p) {
  const base=["p0","n","u","v","uMin","uMax","vMin","vMax","span"];
  const extended=["uStep","vStep","coordUnit","axisMode","axisInfo","uMaxIndex","vMaxIndex"];
  if(!keys(p,base,[...extended,"_plotRect"])||
      ![p.p0,p.n,p.u,p.v].every(vec)||
      ![p.uMin,p.uMax,p.vMin,p.vMax,p.span].every(finite)||
      p.uMin>p.uMax||p.vMin>p.vMax||p.span<0)return false;
  // Nonorthogonal cells are valid; do not require u and v to be perpendicular.
  if(![p.n,p.u,p.v].every(x=>Math.hypot(...x)>0&&finite(Math.hypot(...x))))return false;
  if(extended.some(k=>Object.hasOwn(p,k))){
    if(!extended.every(k=>Object.hasOwn(p,k))||typeof p.axisMode!=="boolean"||
       !["fractional","angstrom","grid"].includes(p.coordUnit)||
       ![p.uMaxIndex,p.vMaxIndex].every(nonnegative))return false;
    if(p.axisMode?!(vec(p.uStep)&&vec(p.vStep)&&axisInfo(p.axisInfo)):
        !(p.uStep===null&&p.vStep===null&&p.axisInfo===null&&p.coordUnit==="angstrom"))return false;
  }
  if(Object.hasOwn(p,"_plotRect")){
    const r=p._plotRect;
    if(!keys(r,["x","y","w","h"])||![r.x,r.y,r.w,r.h].every(nonnegative)||r.w===0||r.h===0)return false;
  }
  return true;
}
export function validSliceStyle(s){
  return keys(s,["color","opacity","outline","outlineColor","outlineWidth","outlineOpacity"])&&
    color(s.color)&&color(s.outlineColor)&&typeof s.outline==="boolean"&&
    between(s.opacity,0.02,1)&&between(s.outlineWidth,1,12)&&between(s.outlineOpacity,0,1);
}
const selectionActions=new Map([[1,"load point from selected atom"],[2,"load normal from 2 selected atoms"],[3,"load 3 positions from selected atoms"]]);
export function slicePopoutOperations({setPlane,requestSelection,requestSource}){
  if(![setPlane,requestSelection,requestSource].every(x=>typeof x==="function"))throw Error("Missing Slice owner");
  return new Map([
    ["PLANE_CHANGED",{validate:a=>keys(a,["plane","showPlane3D"],["planeStyle"])&&
      validSlicePlane(a.plane)&&typeof a.showPlane3D==="boolean"&&
      (!Object.hasOwn(a,"planeStyle")||validSliceStyle(a.planeStyle)),apply:setPlane}],
    ["SLICE_SELECTION_REQUEST",{validate:a=>keys(a,["count","action"])&&selectionActions.get(a.count)===a.action&&selectionActions.has(a.count),apply:requestSelection}],
    ["EXPORT_REQUESTED",{validate:a=>keys(a,["source"])&&["isosurface","field"].includes(a.source),apply:requestSource}]
  ]);
}
