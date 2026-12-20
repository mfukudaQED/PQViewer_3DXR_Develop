// SPDX-License-Identifier: MPL-2.0
import {analyzeIntegration,integrationCSV} from "./integration.js";
self.onmessage=e=>{try{const {source,partition,field,kinetic,options}=e.data,r=analyzeIntegration(source,partition,field,kinetic,options,p=>self.postMessage({progress:p}));self.postMessage({result:r,csv:integrationCSV(r)});}catch(e){self.postMessage({error:e.message||String(e)});}};
