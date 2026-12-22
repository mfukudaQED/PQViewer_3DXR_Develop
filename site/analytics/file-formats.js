// Classify selected names locally. No path, contents, or raw name is retained or transmitted.
const EXTENSIONS=new Map([
  ['xyz','xyz'],['extxyz','extxyz'],['cif','cif'],
  ['dat','openmx'],['dat#','openmx'],['md','openmx-md'],
  ['vasp','vasp'],['poscar','vasp'],['contcar','vasp'],
  ['in','qe'],['pwin','qe'],['out','out'],['xml','xml'],
  ['cube','cube'],['fieldcube','fieldcube'],['json','json']
]);

export function classifyFileFormat(name){
  if(typeof name!=='string'||!name)return null;
  const lower=name.toLowerCase();
  if(lower.endsWith('.optimade.json'))return 'optimade';
  if(lower==='vasprun.xml')return 'vasp-xml';
  if(lower==='data-file-schema.xml')return 'qe-xml';
  if(/^outcar(?:\..+)?$/.test(lower))return 'vasp-outcar';
  if(/^(?:poscar|contcar)(?:\..+)?$/.test(lower))return 'vasp';
  const dot=lower.lastIndexOf('.');
  return dot>=0?EXTENSIONS.get(lower.slice(dot+1))||null:null;
}

// Observe existing user actions, never the scientific import pipeline.
export function observeFileAttempts({track,enabled},env=globalThis){
  const report=items=>{
    try{
      if(!enabled())return;
      for(const item of items||[]){
        const format=classifyFileFormat(item?.name);
        if(format)track(format);
      }
    }catch{/* Analytics must not interfere with file selection. */}
  };
  env.addEventListener('change',event=>{
    if(!event.isTrusted)return;
    const input=event.target;
    if(input?.tagName==='INPUT'&&input.type==='file')report(input.files);
  },true);
  env.addEventListener('drop',event=>{
    if(event.isTrusted)report(event.dataTransfer?.files);
  },true);

  // The Viewer also uses the File System Access picker, which produces no input change.
  // Preserve the original call, activation, rejection, returned Promise, and handles.
  const original=env.showOpenFilePicker;
  if(typeof original==='function'){
    try{
      env.showOpenFilePicker=function(...args){
        const result=Reflect.apply(original,this,args);
        try{result.then(report,()=>{});}catch{/* Optional observation only. */}
        return result;
      };
    }catch{/* Unavailable or read-only picker: input/drop observation still works. */}
  }
}
