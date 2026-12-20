// Existing selected-atom color operations, independent of Neighbor Graph.
(function(){
'use strict';
function q(id){return document.getElementById(id);}
function hasState(){return typeof S!=='undefined'&&S&&Array.isArray(S.atoms);}
function clamp01(x){return Math.max(0,Math.min(255,Math.round(Number(x)||0)));}
  function normalizeHex(value){
    let s=String(value||'').trim();
    if(!s)return '#ffcc00';
    if(!s.startsWith('#'))s='#'+s;
    if(/^#[0-9a-fA-F]{3}$/.test(s))s='#'+s.slice(1).split('').map(c=>c+c).join('');
    return /^#[0-9a-fA-F]{6}$/.test(s)?s.toLowerCase():'#ffcc00';
  }
  function rgbTextToHex(value){
    const m=String(value||'').match(/[-+]?\d*\.?\d+/g);
    if(!m||m.length<3)return null;
    return '#'+m.slice(0,3).map(x=>clamp01(x).toString(16).padStart(2,'0')).join('');
  }
  function syncColorInputsFromHex(hex){
    hex=normalizeHex(hex);
    const color=q('selectedAtomColor'), h=q('selectedAtomColorHex'), r=q('selectedAtomColorRgb');
    if(color)color.value=hex;if(h)h.value=hex;if(r)r.value=`${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)}`;
  }
  function selectedBaseIndices(){
    const out=[];
    try{ for(const a of selectedDisplayAtoms())if(Number.isInteger(a.baseIndex)&&!out.includes(a.baseIndex))out.push(a.baseIndex); }
    catch(e){ for(const s of (S.selectedAtoms||[]))if(Number.isInteger(s.baseIndex)&&!out.includes(s.baseIndex))out.push(s.baseIndex); }
    return out;
  }
  function refreshStructure(reason){
    if(typeof rebuildScene==='function')rebuildScene();
    else{ if(typeof refreshAtomBuffer==='function')refreshAtomBuffer(); if(typeof updateHighlightBuffer==='function')updateHighlightBuffer(); }
    if(typeof updateSelectionPanel==='function')updateSelectionPanel();
    if(typeof pqcaRequestRender==='function')pqcaRequestRender(); else if(typeof render==='function')render();
    if(reason&&typeof msg==='function')msg(reason);
  }
  function applySelectedAtomColor(){
    if(!hasState())return;
    const ids=selectedBaseIndices();
    if(!ids.length){msg('Select one or more atoms first.');return;}
    const rgbHex=rgbTextToHex(q('selectedAtomColorRgb')&&q('selectedAtomColorRgb').value);
    const hex=normalizeHex((q('selectedAtomColorHex')&&q('selectedAtomColorHex').value)||(q('selectedAtomColor')&&q('selectedAtomColor').value)||rgbHex);
    syncColorInputsFromHex(hex);
    for(const i of ids)if(S.atoms[i])S.atoms[i].customColor=hex;
    refreshStructure(`Applied selected atom color ${hex} to ${ids.length} atom(s).`);
  }
  function clearSelectedAtomColor(){
    if(!hasState())return;
    const ids=selectedBaseIndices();
    if(!ids.length){msg('Select one or more atoms first.');return;}
    for(const i of ids)if(S.atoms[i])delete S.atoms[i].customColor;
    refreshStructure(`Cleared custom color from ${ids.length} selected atom(s).`);
  }
  function bindColorFix(){
    const color=q('selectedAtomColor'), h=q('selectedAtomColorHex'), r=q('selectedAtomColorRgb');
    if(color)color.addEventListener('input',()=>syncColorInputsFromHex(color.value));
    if(h)h.addEventListener('change',()=>syncColorInputsFromHex(h.value));
    if(r)r.addEventListener('change',()=>{const hx=rgbTextToHex(r.value);if(hx)syncColorInputsFromHex(hx);});
    const ap=q('applySelectedAtomColorBtn');if(ap)ap.onclick=applySelectedAtomColor;
    const cl=q('clearSelectedAtomColorBtn');if(cl)cl.onclick=clearSelectedAtomColor;
  }
window.PQCA=window.PQCA||{};
window.PQCA.SelectedColor={applySelectedAtomColor,clearSelectedAtomColor};
function init(){bindColorFix();syncColorInputsFromHex(q('selectedAtomColor')?.value||'#ffcc00');}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
