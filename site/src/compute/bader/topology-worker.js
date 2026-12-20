// SPDX-License-Identifier: MPL-2.0
import {prepareDensity} from "./basin.js";
import {analyzeTopology} from "./topology.js";
import {compareLagrange,topologyCSV,pathsCSV,comparisonCSV} from "./comparison.js";
self.onmessage=e=>{try{
 const {source,options,lagrange,field}=e.data,s=prepareDensity(source,options);
 const topology=analyzeTopology(s,options,p=>self.postMessage({progress:p}));
 const comparison=lagrange?compareLagrange(s,topology,lagrange,field,options.matchRadius):null;
 self.postMessage({topology,comparison,csv:{points:topologyCSV(topology),paths:pathsCSV(topology),comparison:comparison?comparisonCSV(comparison):null}});
}catch(error){self.postMessage({error:error.message||String(error)});}};
