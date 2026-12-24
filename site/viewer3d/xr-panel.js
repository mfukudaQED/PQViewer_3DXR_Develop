// SPDX-License-Identifier: MPL-2.0
// Session-local presentation state; scientific values are read and committed by the Main adapter.
const W=960,H=840,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const tiles=[
 ["Appearance","core","#8c85fa","#4540a9","◐"],["Atoms","core","#63a9ff","#2154a9","atom"],
 ["Bonds","core","#51d8c1","#137c71","bonds"],["Labels","core","#ffb56c","#b76527","Fe₂"],
 ["Isosurface","isosurface","#c88dfa","#7841b1","iso"],["Slice","slice","#60bde5","#2476a5","slice"],
 ["Field","field","#f28db3","#ab4278","field"],["MD","md","#72dba0","#267f4b","play"],
 ["Objects","objects","#f6c36e","#a97626","objects"],["Lagrange","lagrange","#aa9df5","#5d4cba","lagrange"],
 ["Reciprocal","reciprocal","#69c6db","#286e8e","cube"],["Selection","core","#f58c86","#b4484d","select"],
 ["Polyhedra","polyhedra","#e6b0f3","#9855b3","cube"],["Builder","builder","#9fc8ff","#355da6","builder"]
];
const HELP="pqviewer.develop.xr.help.v1";
function dismissed(){try{return localStorage.getItem(HELP)==="1";}catch{return false;}}
// Level head-relative frame; retain a usable horizontal heading when looking straight up.
export function levelHead(head){
 const m=head?.transform?.matrix;
 if(!m)return {position:[0,0,0],rotation:[[1,0,0],[0,1,0],[0,0,1]]};
 const n=Math.hypot(m[8],m[10]),r=Math.hypot(m[0],m[2]);
 const z=n>1e-5?[m[8]/n,0,m[10]/n]:r>1e-5?[-m[2]/r,0,m[0]/r]:[0,0,1];
 return {position:Array.from(m.slice(12,15)),rotation:[[z[2],0,-z[0]],[0,1,0],z]};
}
export function createXRPanel(adapter={}){
 let page=dismissed()?"Home":"Help",open=true,hover="",scroll=0,level="basic",remember=false,error="",pending=false;
 let pose={origin:[-.29,-.13,-.55],rotation:[[1,0,0],[0,1,0],[0,0,1]],width:.50,height:.44};
 let snapshot={},regions=[],key="",dirty=true,drag=null,lastRead=-Infinity,settings={};
 function change(){dirty=true;}
 function navigate(next){page=next;open=true;scroll=0;error="";change();}
 function back(){if(page!=="Home")navigate("Home");else{open=false;change();}}
 function toggle(){open=!open;if(open)page="Home";scroll=0;change();}
 function help(){if(open&&page==="Help")navigate("Home");else navigate("Help");}
 function recenter(head){const {position:t,rotation:R}=levelHead(head);pose={...pose,origin:t.map((x,i)=>x-R[0][i]*.29-R[1][i]*.13-R[2][i]*.55),rotation:R};open=true;change();}
 function setPose(origin,rotation){pose={...pose,origin,rotation};}
 function surface(){return open?pose:{...pose,width:.13,height:.13};}
 function hit(ray){
   const q=surface(),n=q.rotation[2],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),den=dot(ray.dir,n);
   if(Math.abs(den)<1e-8)return null;
   const t=dot(q.origin.map((x,i)=>x-ray.origin[i]),n)/den;
   if(t<=0||!Number.isFinite(t))return null;
   const r=ray.origin.map((x,i)=>x+t*ray.dir[i]-q.origin[i]),x=(dot(r,q.rotation[0])/q.width+.5)*W,y=(.5-dot(r,q.rotation[1])/q.height)*H;
   if(x<0||x>W||y<0||y>H)return null;
   const region=regions.find(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h);
   return {t,x,y,id:region?.id||"panel",region};
 }
 // Project a tracked fingertip into the same regions used by the ray.
 function contact(position,radius=0){
   const q=surface(),r=position.map((v,i)=>v-q.origin[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
   const u=dot(r,q.rotation[0]),v=dot(r,q.rotation[1]),distance=dot(r,q.rotation[2]);
   const x=(u/q.width+.5)*W,y=(.5-v/q.height)*H;
   const inside=x>=0&&x<=W&&y>=0&&y<=H;
   const region=inside?regions.find(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h):null;
   const near=Math.abs(u)<=q.width/2+.035&&Math.abs(v)<=q.height/2+.035&&distance>=-.08&&distance<=.10;
   return {x,y,id:region?.id||"panel",region,inside,near,distance,gap:distance-radius,grabSurface:open};
 }
 function moveHover(h){const next=h?.id||"";if(hover!==next){hover=next;change();}}
 function update(display,selected,time=0){
   if(time-lastRead>=100||lastRead===-Infinity){settings=adapter.read?.()||{};lastRead=time;}
   const next={...settings};next.scale=(display.scale/display.initialScale).toFixed(2);next.selected=selected||next.selected||"None";
   const k=JSON.stringify(next);if(k!==key){key=k;snapshot=next;change();}
 }
 function call(fn){if(pending)return;error="";lastRead=-Infinity;try{const task=fn();if(task&&typeof task.then==="function"){pending=true;change();Promise.resolve(task).catch(e=>{error=e.message||String(e);}).finally(()=>{pending=false;lastRead=-Infinity;change();});}}catch(e){error=e.message||String(e);}change();}
 function activate(h,actions){if(!h?.region)return;
   const a=h.region;if(a.disabled)return; if(a.id==="launcher"){toggle();return;} if(a.id==="close"){open=false;change();return;}
   if(a.id==="home"){navigate("Home");return;} if(a.id==="back"){back();return;} if(a.id==="help"){help();return;}
   if(a.id==="reset"){actions.reset();return;} if(a.id==="exit"){actions.exit();return;}
   if(a.id==="recenter"){actions.recenter();return;} if(a.id==="remember"){remember=!remember;change();return;}
   if(a.id==="start"){if(remember)try{localStorage.setItem(HELP,"1");}catch{}navigate("Home");return;}
   if(a.id.startsWith("level:")){level=a.id.slice(6);scroll=0;change();return;}
   if(a.id==="prev"||a.id==="next"){scroll=Math.max(0,scroll+(a.id==="next"?1:-1));change();return;}
   if(a.page){if(!a.disabled)navigate(a.page);return;}
   if(a.control&&!a.disabled){const c=a.control;let value=c.value;
     if(a.kind==="slider"){value=c.min+(c.max-c.min)*clamp((h.x-a.x)/a.w,0,1);value=round(c,value);}
     else if(a.kind==="minus"||a.kind==="plus"){value=round(c,value+(a.kind==="plus"?1:-1)*c.step);}
     else if(c.type==="boolean")value=!value;
     else if(c.type==="choice"){const i=c.options.findIndex(o=>o.value===value);value=c.options[(i+1)%c.options.length].value;}
     call(()=>adapter.apply(c.id,value));}
 }
 function round(c,v){const start=c.min??0;return clamp(Number((start+Math.round((v-start)/c.step)*c.step).toPrecision(12)),c.min??-Infinity,c.max??Infinity);}
 function beginDrag(h){if(h?.region?.kind!=="slider"||h.region.disabled)return false;drag=h;change();return true;}
 function dragAt(h){if(!drag||!h)return;drag={...drag,x:clamp(h.x,drag.region.x,drag.region.x+drag.region.w)};change();}
 function endDrag(actions){if(!drag)return false;const h=drag;drag=null;activate(h,actions);return true;}
 function cancelDrag(){drag=null;change();}
 function shortcut(action,actions){if(action==="panel")toggle();else if(action==="help")help();else if(action==="back")back();else if(action==="recenter")actions.recenter();else if(action==="md")call(()=>adapter.apply("mdToggle",null));}
 function render(canvas){
   if(!dirty)return false;dirty=false;regions=[];const c=canvas.getContext("2d");
   c.clearRect(0,0,W,H);c.textBaseline="middle";c.textAlign="left";
   const rr=(x,y,w,h,r,fill,stroke)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=3;c.stroke();}};
   const txt=(s,x,y,size=27,col="#f4f6ff",bold=false,center=false)=>{c.font=(bold?"bold ":"")+size+"px system-ui, sans-serif";c.fillStyle=col;c.textAlign=center?"center":"left";c.fillText(String(s),x,y);c.textAlign="left";};
   const region=(id,x,y,w,h,extra={})=>regions.push({id,x,y,w,h,...extra});
   const btn=(id,label,x,y,w,h,extra={})=>{rr(x,y,w,h,22,extra.disabled?"#282e3b":hover===id?"#596b91":"#333d51",hover===id&&!extra.disabled?"#b6d9ff":null);txt(label,x+w/2,y+h/2,25,extra.disabled?"#8791a4":"#f5f7ff",true,true);region(id,x,y,w,h,extra);};
   const icon=(name,x,y,size)=>{c.save();c.translate(x,y);c.scale(size/64,size/64);c.strokeStyle="#fff";c.fillStyle="#fff";c.lineWidth=3;c.lineCap="round";c.lineJoin="round";const path=pts=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke();};const circle=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
     if(name==="atom"){for(const a of [0,Math.PI/3,-Math.PI/3]){c.beginPath();c.ellipse(32,32,24,10,a,0,Math.PI*2);c.stroke();}circle(32,32,4);}
     else if(name==="bonds"){path([[12,16],[47,20],[22,49],[12,16],[47,20],[50,49],[22,49]]);for(const p of [[12,16],[47,20],[22,49],[50,49]])circle(...p,6);}
     else if(name==="iso"){c.globalAlpha=.55;c.beginPath();c.ellipse(25,32,17,24,-.6,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(40,32,17,24,.6,0,Math.PI*2);c.fill();}
     else if(name==="slice"){for(const y of [10,24,38])path([[7,y+12],[32,y],[57,y+12],[32,y+24],[7,y+12]]);}
     else if(name==="field"){for(const [x,y] of [[9,48],[30,48],[9,27]]){path([[x,y],[x+21,y-21],[x+9,y-21]]);path([[x+21,y-21],[x+21,y-9]]);}}
     else if(name==="play"){c.beginPath();c.moveTo(20,10);c.lineTo(54,32);c.lineTo(20,54);c.closePath();c.fill();}
     else if(name==="objects"){rr(7,7,25,25,5,"#fff");circle(43,43,13);}
     else if(name==="lagrange"){c.beginPath();c.moveTo(8,13);c.quadraticCurveTo(32,55,56,13);c.moveTo(8,51);c.quadraticCurveTo(32,9,56,51);c.stroke();circle(32,32,4);}
     else if(name==="cube"){path([[32,5],[57,19],[57,45],[32,59],[7,45],[7,19],[32,5],[32,32],[57,19]]);path([[7,19],[32,32],[32,59]]);}
     else if(name==="builder"){path([[11,43],[32,14],[53,43]]);circle(11,43,7);circle(32,14,7);circle(53,43,7);path([[45,16],[57,16],[57,28]]);}
     else if(name==="select"){path([[8,22],[8,8],[22,8]]);path([[42,8],[56,8],[56,22]]);path([[56,42],[56,56],[42,56]]);path([[22,56],[8,56],[8,42]]);circle(32,32,9);}
     else{txt(name,32,32,35,"#fff",true,true);}c.restore();};
   if(!open){rr(12,12,W-24,H-24,140,"#253449","#a8c9f7");for(let i=0;i<4;i++)rr(230+(i%2)*270,160+Math.floor(i/2)*270,220,220,54,["#767df0","#54c8cf","#b07ce0","#e49b65"][i]);region("launcher",0,0,W,H);return true;}
   rr(3,3,W-6,H-6,48,"#141927","#52617b");
   txt(page==="Home"?"PQViewer":page,36,48,41,"#fff",true);txt(page==="Home"?"Spatial Control Center":"XR Control Center",38,92,23,"#b5c2df");
   region("header",22,10,650,100);
   btn("recenter","◎",702,22,100,82);btn("close","×",818,22,110,82);
   if(page==="Home"){
     rr(28,124,904,90,24,"#272f43");txt("Selected: "+String(snapshot.selected).slice(0,34),48,152,26);txt("Scale  "+snapshot.scale+"×"+(snapshot.editMode?"  ·  EDIT ATOMS":""),48,185,24,snapshot.editMode?"#ffc878":"#b8c9ef");
     const visible=snapshot.plugins||{},order=snapshot.order||[];const ordered=tiles.filter(t=>visible[t[1]]!==false).sort((a,b)=>{const rank=t=>t[1]==="core"?-1:order.indexOf(({isosurface:"field",slice:"field",lagrange:"field"})[t[1]]||t[1]);return rank(a)-rank(b);});
     ordered.forEach((t,i)=>{const x=44+i%4*230,y=230+Math.floor(i/4)*131,id="page:"+t[0],disabled=snapshot.available?.[t[0]]===false;const g=c.createLinearGradient(x,y,x,y+91);g.addColorStop(0,t[2]);g.addColorStop(1,t[3]);c.globalAlpha=disabled ? .35 : 1;rr(x+60,y,91,91,24,g,hover===id?"#fff":null);icon(t[4],x+78,y+18,55);c.globalAlpha=1;txt(t[0],x+105,y+111,23,disabled?"#8791a4":"#fff",false,true);region(id,x,y,210,125,{page:t[0],disabled});});
   }else if(page==="Help"){
     const rows=[
       ["Touch","Extend index; other fingers may curl. Lift to tap.","Slide with index finger; lift to apply.","touch"],
       ["Move Panel","Pinch anywhere on the panel — even on buttons.","Move your hand; open thumb and index to release.","pinch"],
       ["Move & Rotate Model","Open your hand, then close fingers to grab.","Move or rotate your wrist; open to release.","fist"],
       ["Scale Model","Grab with both hands; move apart or together.","Keep both grips to rotate or resize.","dual"]
     ];
     function gesture(kind,x,y){
       c.save();c.translate(x,y);c.scale(1.15,1.15);
       const hand="#c1cce2",edge="#8799ba",accent="#83e8bf";
       const line=(pts,col=accent)=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.strokeStyle=col;c.lineWidth=2;c.lineCap="round";c.lineJoin="round";c.stroke();};
       const fist=(a,b,k=1)=>{c.save();c.translate(a,b);c.scale(k,k);rr(4,14,30,26,9,hand,edge);for(let i=0;i<4;i++)rr(3+i*8,4+i%2*2,9,20,4,hand,edge);rr(-3,19,11,19,5,hand,edge);c.restore();};
       if(kind==="touch"){rr(61,8,12,57,4,"#8579d7");rr(57,24,12,18,3,"#b9b0ff");rr(7,32,33,24,9,hand,edge);rr(28,23,33,10,5,hand,edge);line([[46,12],[58,12],[53,8]]);}
       else if(kind==="pinch"){rr(21,5,54,45,6,"#6879ab");rr(32,13,14,12,3,"#9aabdd");rr(53,13,14,12,3,"#9aabdd");rr(6,41,30,23,8,hand,edge);line([[18,42],[26,23],[40,27],[45,35]],hand);line([[21,49],[35,45],[45,36]],hand);c.beginPath();c.arc(45,35,5,0,Math.PI*2);c.strokeStyle=accent;c.stroke();line([[49,58],[73,58],[68,54]]);}
       else if(kind==="fist"){fist(24,18);line([[15,13],[27,6],[39,8]]);line([[35,3],[39,8],[33,11]]);}
       else{fist(7,24,.8);fist(49,24,.8);line([[31,12],[7,12],[13,7]]);line([[48,12],[73,12],[67,7]]);}
       c.restore();
     }
     rows.forEach((r,i)=>{const y=132+i*112;rr(30,y,900,102,20,"#29334a");rr(42,y+8,112,86,14,"#20283a");gesture(r[3],53,y+13);txt(r[0],174,y+23,27,"#b8d1ff",true);txt(r[1],174,y+52,23);txt(r[2],174,y+80,23);});
     txt("Far away: point + Pinch / Trigger. Builder: Pinch atom to move.",42,598,23,"#c2cde2");
     txt("Quest: X panel / hold X recall · Y Help · A MD · B back",42,632,23,"#c2cde2");
     btn("remember",(remember?"☑":"☐")+" Don't show again",32,667,460,63);btn("start","Start exploring",510,667,418,63);
   }else{
     for(const [i,l] of ["basic","advanced","expert"].entries())btn("level:"+l,l[0].toUpperCase()+l.slice(1),32+i*302,124,290,62,{disabled:false});
     const data=(snapshot.pages?.[page]||[]).filter(a=>["basic","advanced","expert"].indexOf(a.level||"basic")<=["basic","advanced","expert"].indexOf(level));
     const maxRows=5,limit=Math.max(0,Math.ceil(data.length/maxRows)-1);scroll=Math.min(scroll,limit);
     if(!data.length)txt(snapshot.reasons?.[page]||"No controls available for the current data.",48,255,27,"#b8c9ef");
     data.slice(scroll*maxRows,(scroll+1)*maxRows).forEach((a,i)=>{
       const y=202+i*94,id="control:"+a.id,disabled=!!a.disabled||pending;
       rr(28,y,904,84,20,"#262f42");txt(a.label.slice(0,37),45,y+20,24,disabled?"#8791a4":"#fff",true);
       if(a.type==="number"&&Number.isFinite(a.min)&&Number.isFinite(a.max)&&a.max>a.min&&a.step>0){
         const x=300,ww=446,frac=clamp((a.value-a.min)/(a.max-a.min),0,1),f=drag?.region?.control?.id===a.id?clamp((drag.x-x)/ww,0,1):frac;
         txt(Number(a.value.toPrecision(6))+(a.unit||""),47,y+57,24,"#c8d8ff");
         rr(x,y+48,ww,12,6,"#4e5b73");rr(x,y+48,Math.max(1,ww*f),12,6,"#82a6ff");c.fillStyle="#f5f7ff";c.beginPath();c.arc(x+ww*f,y+54,14,0,Math.PI*2);c.fill();
         region(id,x,y+31,ww,48,{kind:"slider",control:a,disabled});btn(id+"-", "−",762,y+30,72,47,{kind:"minus",control:a,disabled});btn(id+"+", "+",844,y+30,72,47,{kind:"plus",control:a,disabled});
       }else if(a.type==="number"){txt(Number(a.value.toPrecision(6)),47,y+57,24,"#c8d8ff");btn(id+"-", "−",762,y+30,72,47,{kind:"minus",control:a,disabled});btn(id+"+", "+",844,y+30,72,47,{kind:"plus",control:a,disabled});}
       else if(a.type==="boolean"){rr(805,y+18,105,48,24,a.value?"#36b964":"#536078",hover===id?"#fff":null);c.fillStyle="#fff";c.beginPath();c.arc(a.value?884:829,y+42,18,0,Math.PI*2);c.fill();region(id,28,y,904,84,{control:a,disabled});}
       else if(a.type==="choice"||a.type==="action"){const label=a.type==="choice"?(a.options.find(o=>o.value===a.value)?.label||a.value)+"  ›":a.text||"Run";btn(id,String(label).slice(0,32),340,y+30,575,47,{control:a,disabled});}
       else txt(String(a.value??"").slice(0,46),45,y+57,24,"#b8c9ef");
     });
     if(limit>0){btn("prev","‹",30,681,120,57,{disabled:scroll===0});txt((scroll+1)+" / "+(limit+1),480,710,24,"#b8c9ef",false,true);btn("next","›",810,681,120,57,{disabled:scroll===limit});}
   }
   if(error||pending)txt((pending?"Updating…":error).slice(0,65),40,727,22,error?"#ffa1a1":"#b8c9ef");
   const dock=[["home",page==="Home"?"Home":"‹ Home"],["reset","Reset"],["help","Help"],["exit","Exit VR"]];
   dock.forEach(([id,label],i)=>btn(id,label,28+i*230,758,214,58));
   return true;
 }
 return {hit,contact,surface,render,update,moveHover,activate,beginDrag,dragAt,endDrag,cancelDrag,shortcut,recenter,setPose,pose:()=>pose,back,toggle,help};
}
