// Build a static catalog without runtime directory discovery.
import {readdir,readFile,writeFile} from "node:fs/promises";
const root=new URL("../plugins/",import.meta.url);
const entries=[];
for(const d of (await readdir(root,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
 if(!d.isDirectory())continue;
 if(!/^[a-z0-9_-]+$/.test(d.name))throw Error("Invalid plugin folder");
 const m=JSON.parse(await readFile(new URL(d.name+"/plugin.json",root),"utf8"));
 if(!/^\.\/[a-zA-Z0-9_/-]+\.js$/.test(m.entry)||m.entry.includes(".."))throw Error("Invalid entry");
 const target=d.name+"/"+m.entry.slice(2);
 await readFile(new URL(target,root));
 entries.push("{manifest:"+JSON.stringify(m)+",load:()=>import("+JSON.stringify("./"+target)+")}");
}
await writeFile(new URL("catalog.js",root),"// Generated static catalog.\nexport default ["+entries.join(",\n")+"];\n");
