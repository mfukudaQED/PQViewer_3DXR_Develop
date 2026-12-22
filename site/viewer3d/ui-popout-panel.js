// Original panel transport binding for the isolated U1 candidate.
// Only reviewed operations enter the registry; the unreviewed UI is not released.
import {createPopoutHost,createPopoutClient,newPopoutToken} from "./ui-popout-channel.js";
import {setControlSearchOpen,syncGlyphAppearance,glyphSamplingCommand} from "./plugin-panel.js";
import {structureFormatIds} from "../src/core/structure-io.js";
const mdSceneDisplay=new Set(["display.showStructure","display.showAxes"]);
const displayRules=Object.freeze({
  showAtoms:"boolean",showBonds:"boolean",showCell:"boolean",showAtomLabels:"boolean",
  showStructure:"boolean",depthCueing:"boolean",showAxes:"boolean",showSubcellLines:"boolean",
  atomOutline:"boolean",showViewGizmo:"boolean",showLatticeGizmo:"boolean",showPlaneNormalInfo:"boolean",
  projectionMode:["perspective","orthographic"],labelMode:["index","symbol","both"],
  atomPreset:["custom","vesta","jmol","cpk"],bondStyle:["tube","hqTube","line"]
});
// Appearance-only local commands; popout availability is reviewed separately.
const appearanceFonts=Object.freeze(["Times New Roman","Arial","Consolas","Nunito","Fredoka","system UI","sans-serif","serif","monospace"]);
const appearanceRules=Object.freeze({themePreset:"themePreset",labelFont:"labelFont",gizmoFont:"gizmoFont",uiFont:"uiFont",bgColor:"bg",plotBgColor:"plotBg",textColor:"text",accentColor:"accent",
  labelFontSize:"labelFontSize",gizmoFontSize:"gizmoFontSize",uiFontSize:"uiFontSize",atomOutlineStrength:"atomOutlineStrength",structureOpacity:"structureOpacity",bondColorMode:"bondColorMode",colorBondByLength:"colorBondByLength",
  atomScale:"atomScale",bondWorldRadius:"bondWorldRadius",bondAtomOverlap:"bondAtomOverlap",bondPixelRadius:"bondPixelRadius",closeContactThreshold:"closeContactThreshold",renderQuality:"renderQuality",structureRenderer:"structureRenderer"});
const appearanceNumbers=new Set(["labelFontSize","gizmoFontSize","uiFontSize","atomOutlineStrength","structureOpacity","atomScale","bondWorldRadius","bondAtomOverlap","bondPixelRadius","closeContactThreshold"]);
const appearanceChoices=Object.freeze({themePreset:["custom","light","dark"],labelFont:appearanceFonts,gizmoFont:appearanceFonts,uiFont:appearanceFonts,bondColorMode:["default","length","white"],renderQuality:["auto","high","balanced","fast"],structureRenderer:["impostor"]});
const appearanceValue=(id,v)=>appearanceNumbers.has(id)?Number.isFinite(v):id==="colorBondByLength"?typeof v==="boolean":Object.hasOwn(appearanceChoices,id)?appearanceChoices[id].includes(v):typeof v==="string"&&/^#[0-9a-f]{6}$/.test(v);
// View preferences use the existing local configuration transaction.
const preferenceRules=Object.freeze({mousePreset:{type:"string",enum:["blender","legacy"]},pivotMode:{type:"string",enum:["median","active","bbox","origin","cellOrigin","viewCenter","custom"]},orthoScale:{type:"number"},orbitSensitivity:{type:"number"},orbitMaxStep:{type:"number"},mouseSensitivity:{type:"number"},panSensitivity:{type:"number"},zoomSensitivity:{type:"number"},cameraFov:{type:"number"},cameraNear:{type:"number"},cameraFar:{type:"number"},pngScale:{type:"number",enum:[2,3,4,6]}});
const preferenceValue=(id,v)=>{const rule=preferenceRules[id];return rule.enum?rule.enum.includes(v):Number.isFinite(v);};
const polyLightRules=Object.freeze({mode:{type:"string",enum:["camera","world","hybrid"]},ambient:{type:"number"},diffuse:{type:"number"},fill:{type:"number"},specular:{type:"number"},rim:{type:"number"}});
const periodicRules=Object.freeze({addBoundaryAtoms:"boolean",bondComplete:"boolean",addBoundaryAtomMargin:"number",bondCompleteMaxImage:"number",dimAddedPeriodicAtoms:"boolean"});
const periodicDisplayRules=Object.freeze({repX:{type:"integer",minimum:1,maximum:8},repY:{type:"integer",minimum:1,maximum:8},repZ:{type:"integer",minimum:1,maximum:8},repOrigin:{type:"string",enum:["zero","centered"]},bondFactor:{type:"number"}});
const periodicValue=(id,value)=>periodicRules[id]==="boolean"?typeof value==="boolean":periodicRules[id]==="number"&&Number.isFinite(value);
// Fixed UI routes reuse registered operations; no arbitrary child-supplied DOM IDs.
const ioSettings=Object.freeze({pqvStructureExportFormat:["xyz","extxyz","cif","openmx","vasp","qe","optimade"],spgSymprec:"number",spgAngleTol:"number",cifOccMode:["all","threshold","maxLabel"],cifOccThreshold:"number",cifDisorderMode:["all","major","group1"],pqcaOpenmxFixX:"boolean",pqcaOpenmxFixY:"boolean",pqcaOpenmxFixZ:"boolean"});
const ioButtons=Object.freeze({pqvStructureExportDownload:"structureExport",exportXYZBtn:"xyz",exportCIFBtn:"cif",exportKeymapBtn:"keymap",pqcaOpenmxGenerateBtn:"openmxGenerate",pqcaOpenmxDownloadBtn:"openmxDownload",fpClearListBtn:"clearTrackedFiles"});
const ioValue=(id,v)=>ioSettings[id]==="number"?Number.isFinite(v):ioSettings[id]==="boolean"?typeof v==="boolean":ioSettings[id].includes(v);
// Closed setting family shared by parent and child; no arbitrary DOM event forwarding.
function structureCropSetting(id){return /^pqvCrop(?:(?:Atoms|Bonds)(?:Enable|UseCommon|Coord|[XYZ](?:Min|Max)(?:Slider)?)|UseCommon|Coord|[XYZ](?:Min|Max)(?:Slider)?)$/.test(id);}
function localSourceSetting(id){
  return /^pqv(?:Iso|Field)Cb(?:Visible|Title|Cmap|RangeMode|Min|Max|Format|Digits|Decimals|Font|FontSize)$/.test(id)||["pqviewerShowIso","pqviewerShowIsoPositive","pqviewerShowIsoNegative","pqviewerIsoOpacity","pqvIsoOpacitySlider","pqvStructureSource","pqviewerIsoPositiveColor","pqviewerIsoNegativeColor","pqviewerIsoColormap","pqviewerIsoValue","pqviewerIsoGaussian","pqviewerIsoGaussianSigma","pqviewerIsoColorMode","pqviewerIsoVolumeSelect","pqviewerColorVolumeSelect","pqviewerShowField","pqviewerFieldRepresentation","pqviewerFieldScale","pqviewerFieldStride","pqviewerFieldNormalize","pqviewerFieldAnchorMode","pqviewerFieldColorMode","pqviewerFieldSolidColor","pqviewerFieldOpacity","pqviewerShowFieldColorbar","pqvTensorShape","pqvTensorDegenerateEps","pqvFieldMaxGlyphsDF","pqvFieldDebounceMs","pqvDropStrictExtensions","pqvLargeFileWorkerThreshold","pqvCropIsoEnable","pqvCropIsoFillCaps","pqvCropFieldEnable","pqvFieldClipEnable","pqvFieldClipMin","pqvFieldClipMax","pqvCropIsoUseCommon","pqvCropFieldUseCommon","pqvCropUseCommon"].includes(id)||/^pqvCrop(?:Iso|Field)?(?:Coord|[XYZ](?:Min|Max)(?:Slider)?)$/.test(id);
}
// The glyph controls are aliases only in the detached presentation.
const glyphStyleIds=Object.freeze({pqvGlyphOpacityRange:"pqviewerFieldOpacity",pqviewerFieldOpacity:"pqviewerFieldOpacity",pqviewerFieldSolidColor:"pqviewerFieldSolidColor",pqvGlyphScaleRange:"pqviewerFieldScale",pqviewerFieldScale:"pqviewerFieldScale",pqviewerFieldStride:"pqviewerFieldStride"});
const glyphStyleSetting=el=>el.closest?.("[data-pqv-glyph-style]")&&Object.hasOwn(glyphStyleIds,el.id)?glyphStyleIds[el.id]:null;
const sourceButtons=Object.freeze({pqviewerFeaturesClearDataBtn:"clear",pqviewerBuildIsoBtn:"buildIso",pqviewerRcpPresetBtn:"rcp",pqviewerClearIsoBtn:"clearIso",pqviewerBuildFieldBtn:"buildField"});
const surfaceFields=["surfaceH","surfaceK","surfaceL","surfaceOffset","surfacePreviewVisible","surfaceSlabThickness","surfaceSlabLayers","surfaceRepeatU","surfaceRepeatV","surfaceCellPreset","surfaceRootN","surfaceRotation","surfaceRotationCandidate","surfaceMatrix00","surfaceMatrix01","surfaceMatrix10","surfaceMatrix11","surfaceMergeTol","surfaceLayerTol","surfaceTopTermination","surfaceBottomTermination","surfaceCenterSlab","surfaceVacuum","surfaceVacMode","surfaceSide","surfaceSite_top","surfaceSite_bridge","surfaceSite_hollow3","surfaceAdsHeight","surfaceMarkerSize","surfaceBondCutoff","surfaceAdsorbate","surfaceElementFilter","surfaceLayerOnly","surfaceLayerDepth","surfaceSiteTol","surfaceSelectedSite","surfaceShowSiteLabels","surfaceSiteLabelMode","adsMolPreset","adsMolAtomElement","adsMolAnchor","adsMolHeight","adsMolTilt","adsMolAzimuth","adsMolMinDist","adsMolBlockClose","adsMolCoverage","adsMolRandomCount","adsMolSiteMinDist"];
const interfaceFields=["ibAh","ibAk","ibAl","ibApplyMode","ibBh","ibBk","ibBl","ibContactWarn","ibDistMax","ibDistMin","ibDistSteps","ibDistance","ibLayerGroups","ibMaxAngle","ibMaxArea","ibMaxMat","ibMaxRot","ibMaxStrain","ibMergeTol","ibNegfAxis","ibNegfBuffer","ibNegfCalcName","ibNegfCutoff","ibNegfHksLeft","ibNegfHksRight","ibNegfLeftLen","ibNegfRightLen","ibNeutralize","ibPatternA","ibPatternB","ibRegU","ibRegV","ibRotStep","ibShiftU","ibShiftV","ibSlabA","ibSlabB","ibTermA","ibTermB","ibType","ibVacuum",...["A","B"].flatMap(side=>["ibName","ibPreset","ibSource","ibText"].map(p=>p+side))];
// Explicit setting routes only; no generic DOM events or remote button execution.
const u6Settings=[
  "surfaceCellPreset","surfaceRootN","surfaceRotation","surfaceRotationCandidate","surfaceMatrix00","surfaceMatrix01","surfaceMatrix10","surfaceMatrix11",
  "crystalBuilderPrototype","crystalBuilderElemA","crystalBuilderElemB","crystalBuilderElemX","crystalBuilderA","crystalBuilderB","crystalBuilderC","crystalBuilderAlpha","crystalBuilderBeta","crystalBuilderGamma","crystalBuilderNx","crystalBuilderNy","crystalBuilderNz","crystalBuilderMode","crystalBuilderGroupName",
  "ngMethod","ngCutoff","ngCovalentScale","ngCovalentSkin","ngMaxCutoff","ngCrystalTol","ngPeriodic","ngSelfImages","ngMaxImageRange",
  "lslEnabled","lslCutoff","lslLigands","lslMaxLigands","lslPeriodic","lslAuto","lslShowGhost",
  "pqseekpathDimension","pqseekpathVacuumAxis","pqseekpathSymprec","pqseekpathAngleTolerance","pqseekpathReferenceDistance","pqseekpathVacuumThreshold","pqseekpathThicknessRatio","pqseekpathLengthOutlierRatio","pqseekpathAmbiguousSpan","pqseekpathUseInputCell","pqseekpathWith2Pi","pqseekpathLinePoints",
  "twoDDiffLen","twoDDiffAngle","twoDPlaneAxes","twoDOverrideLattice","twoDReferenceDistance","twoDPointsPerSegment","twoDMeshN1","twoDMeshN2","twoDMeshN3","twoDMeshCentering",
  "twoDUseDetachedLayer","twoDSyncRotation","twoDBZDragRotateStructure","twoDDepthCue","twoDShowAxes","twoDShowBZWebGL","twoDShowKPathWebGL","twoDShowKPointWebGL","twoDBZOpacity","twoDDetachedZoom","twoDShowKLabels","twoDKLabelSize",
  "threeDBZUseDetachedLayer","threeDBZSyncRotation","threeDBZDragRotateStructure","threeDBZDepthCue","threeDBZShowAxes","threeDBZShowFaces","threeDBZShowEdges","threeDBZShowKPath","threeDBZShowPoints","threeDBZShowLabels","threeDBZOpacity","threeDBZZoom","threeDBZLabelSize","threeDBZNeighborRange",
  "reciprocalExportKind","reciprocalExportLinePoints","reciprocal2DExportKind","reciprocal3DExportKind","reciprocalPngTarget","reciprocalPngScale",
  "pqunfoldMode","pqunfoldVacuumAxis","pqunfoldSizeMode","pqunfoldSupercellSize","pqunfoldMaxDet","pqunfoldTopN","pqunfoldMaxCandidates","pqunfoldPositionTol","pqunfoldSpeciesMode","pqunfoldSpeciesAlias","pqunfoldShowRefCell","pqunfoldShowMapLabels","pqunfoldDigits",
  "pqcaSpeckUrl","pqcaSpeckSelectedOnly","pqcaSpeckExplicitBonds","pqcaSpeckSubcellLines","pqcaSpeckRepX","pqcaSpeckRepY","pqcaSpeckRepZ","pqcaSpeckCenterMode","pqcaSpeckSyncCamera"
];
const matrixFields=Array.from({length:9},(_,i)=>"superMatrix"+Math.floor(i/3)+(i%3));
const extensionFields=[...new Set([...surfaceFields,...interfaceFields,"pqcaObjType",...u6Settings])];
const chainedSetting=id=>u6Settings.includes(id)&&id!=="crystalBuilderPrototype";
const revisionKey=r=>r?JSON.stringify([r.structureId,r.revision,r.stateEpoch]):"";

// Portable analysis inputs only, never source text, filenames or result selectors.
export const portableAnalysisFields=Object.freeze([
  "spgSymprec","spgAngleTol","polyCenterRecommendMinCN","polyCenterRecommendScale","polyCenterRecommendMaxImage",
  ...matrixFields,
  ...surfaceFields.filter(id=>!["surfacePreviewVisible","surfaceTopTermination","surfaceBottomTermination","surfaceSelectedSite"].includes(id)),
  ...interfaceFields.filter(id=>!["ibNameA","ibNameB","ibSourceA","ibSourceB","ibTextA","ibTextB","ibNegfCalcName","ibNegfHksLeft","ibNegfHksRight"].includes(id)),
  "pqcaObjType","pqvSliceAutoSync",
  // Scientific input defaults only; never save result handles or activate an analysis.
  ...u6Settings.filter(id=>/^pqseekpath/.test(id)||["twoDDiffLen","twoDDiffAngle","twoDPlaneAxes","twoDOverrideLattice","twoDReferenceDistance","twoDPointsPerSegment","twoDMeshN1","twoDMeshN2","twoDMeshN3","twoDMeshCentering","threeDBZNeighborRange","pqunfoldMode","pqunfoldVacuumAxis","pqunfoldSizeMode","pqunfoldMaxDet","pqunfoldTopN","pqunfoldMaxCandidates","pqunfoldPositionTol","pqunfoldSpeciesMode","pqunfoldDigits"].includes(id)),
  "lagrangeStep","lagrangeMaxSteps","lagrangeZeroThreshold","lagrangeAtomCaptureRadius","lagrangeClassifyStride",
  "lagrangeOpacity","lagrangeColor","lagrangeSmoothIterations","lagrangeBoundaryExtractor","lagrangeBoundaryRefineIterations",
  "lagrangeJunctionAnchorWeight","lagrangePlanarizePairBoundaries","lagrangeDirection","lagrangeShowUnclassifiedBoundary",
  "lagrangeShowOnlyInsideScalarIso","lagrangeClipByIso","lagrangeClipIsoValue","lagrangeClipUseCurrentIsoValue",
  "lagrangePointCandidateThreshold","lagrangePointRefinedThreshold","lagrangePointNewtonIterations","lagrangePointMergeRadius",
  "lagrangePointMarkerSize","lagrangePointMarkerShape","lagrangePointColor"
]);
const lagrangeButtons=Object.freeze({buildLagrangeSurfaceBtn:"build",findLagrangePointsBtn:"find",clearLagrangeSurfaceBtn:"clearSurface",clearLagrangePointsBtn:"clearPoints",exportLagrangeObjBtn:"exportOBJ",exportLagrangePointsCsvBtn:"exportCSV",integrateLagrangePairSurfaceBtn:"integrate",exportLagrangeIntegralsCsvBtn:"exportIntegrals"});
const lagrangeFields=Object.freeze([...portableAnalysisFields.filter(id=>id.startsWith("lagrange")),"lagrangeFieldSelect","lagrangeClipVolumeSelect","showLagrangeSurface","showLagrangePoints","lagrangePairSelect","lagrangeIntegralSourceType","lagrangeIntegralSourceSelect","lagrangeIntegralQuantity","lagrangeIntegralSampling"]);
const baderFields=Object.freeze(['baderSource','baderUnit','baderIntegrationSource','baderIntegrationUnit','baderPx','baderPy','baderPz','baderDx','baderDy','baderDz','baderVacuum','baderCapture','baderShow','baderShared','baderSelected','baderNna','baderBasin','baderColor','baderOpacity','baderSurfaceMethod','baderSmoothIterations','baderSmoothNormals','baderChargeMode','baderReferences','baderSliceMode','baderSliceAxis','baderSlicePos','baderCPShow','baderCPSize','baderCPMinDensity','baderCPGradTol','baderCPEigenTol','baderCPMerge','baderBondShow','baderBondColor','baderGradientShow','baderGradientColor','baderGradientSeeds','baderGradientDirection','baderPathStep','baderPathCapture','baderPathMaxSteps','baderLPMatchRadius','baderLPShow','baderLPColor','baderCPTypeNCP','baderCPColorNCP','baderCPTypeBCP','baderCPColorBCP','baderCPTypeRCP','baderCPColorRCP','baderCPTypeCCP','baderCPColorCCP','baderCPTypedegenerate','baderCPColordegenerate','baderIntegralField','baderWeightMethod','baderKineticField','baderAuxDx','baderAuxDy','baderAuxDz','baderIntegralUnit','baderIntegralScale','baderKineticTol','baderSurfaceShared']);
const baderButtons=Object.freeze({baderCalculate:'calculate',baderCancel:'cancel',baderClear:'clear',baderSlice:'slice',baderExport:'exportCSV',baderSliceCSV:'exportSlice',baderCPFind:'cpFind',baderCPCancel:'cpCancel',baderCPClear:'cpClear',baderCPCSV:'cpCSV',baderPathCSV:'pathCSV',baderLPCompare:'lpCompare',baderLPCSV:'lpCSV',baderIntegrate:'integrateRegions',baderSurfaceIntegrate:'integrateSurface',baderIntegralCancel:'integralCancel',baderSurfaceCancel:'surfaceCancel',baderIntegralCSV:'integralCSV',baderSurfaceCSV:'surfaceCSV',baderUseLPField:'useLPField'});
const surfaceButtons=Object.freeze({surfaceBuildSlab:"build",surfaceApplyVacuum:"vacuum",surfaceAnalyzeTermination:"analyze",surfaceGenerateSites:"generate",surfaceClearSites:"clear",surfaceMovePivot:"move",surfaceExportSites:"exportSites",surfaceExportTermination:"exportTermination",adsMolPlaceSelected:"ads.place",adsMolCheck:"ads.check",adsMolPlacePattern:"ads.pattern",adsMolPeriodicBtn:"ads.periodic",adsMolRotateGizmo:"ads.rotate"});
const interfaceButtons=Object.freeze({ibBuildBtn:"build",ibCsvBtn:"csv",ibFindBtn:"find",ibJsonBtn:"json",ibNegfBlockBtn:"negfBlock",ibNegfBuildBtn:"negfBuild",ibNegfJsonBtn:"negfJson",ibNegfLeftBtn:"negfLeft",ibNegfRightBtn:"negfRight",ibRegCsvBtn:"regCsv",ibScanBtn:"scan"});
const objectButtons=Object.freeze({pqcaObjAdd:"add",pqcaObjDuplicate:"duplicate",pqcaObjDelete:"delete",pqcaObjSelectAll:"all",pqcaObjClearSelection:"clear",pqcaObjExport:"export",pqcaApplyTransform:"transform",pqcaResetTransform:"reset",p3apply:"mesh",p4apply:"orbital"});
const objectClassButtons=Object.freeze({pqcaObjUndo:"undo",pqcaObjRedo:"redo",pqcaObjFrame:"frame"});
const objectRowFields=Object.freeze({pqcaObjVisible:"visible",pqcaObjLocked:"locked",pqcaObjName:"name",pqcaObjColor:"color",pqcaObjOpacity:"opacity",pqcaObjOpacityRange:"opacity"});
const mdButtons=["pqcaMdStop","pqcaMdPlayPause","pqcaMdFirst","pqcaMdLast","pqcaMdPrev","pqcaMdNext"];
export const mdFields=["pqcaMdFrame","pqcaMdFps","pqcaMdLoop","pqcaMdReverse","pqcaMdSkipScf","pqcaMdFitOnLoad","pqcaMdRestore","pqcaMdShowForce","pqcaMdShowVelocity","pqcaMdShowSpin","pqcaMdShowCharge","pqcaMdChargeLabels","pqcaMdSpinLabels","pqcaMdForceScale","pqcaMdVelocityScale","pqcaMdSpinScale","pqcaMdForceConeScale","pqcaMdVelocityConeScale","pqcaMdSpinConeScale","pqcaMdForceOrigin","pqcaMdVelocityOrigin","pqcaMdSpinOrigin","pqcaMdChargeRange"];
const reciprocalButtons=Object.freeze({pqseekpathGenerateBtn:"generate",reciprocalShow2DBZBtn:"generate2",reciprocalShow3DBZBtn:"generate3",twoDGenerateBtn:"generatePlane",threeDBZGenerateBtn:"generate3",twoDAnalyzeBtn:"analyze2",twoDBuildBZBtn:"build2",twoDDrawWebGLBtn:"draw2",twoDClearWebGLBtn:"clear2",twoDResetDetachedLayerBtn:"reset2",twoDResetZoomBtn:"resetZoom2",twoDResetLabelPositionsBtn:"resetLabels2",twoDGenerateMeshBtn:"mesh2",threeDBZDrawBtn:"draw3",threeDBZClearBtn:"clear3",threeDBZResetBtn:"reset3",threeDBZResetLabelsBtn:"resetLabels3",reciprocalExportSelectedBtn:"export",reciprocal2DExportSelectedBtn:"export2",reciprocal3DExportSelectedBtn:"export3",reciprocalExportPngBtn:"png"});
const unfoldingButtons=Object.freeze({pqunfoldFindBtn:"find",pqunfoldPreviewOpenmxBtn:"preview.openmx",pqunfoldPreviewCsvBtn:"preview.csv",pqunfoldPreviewJsonBtn:"preview.json",pqunfoldExportOpenmxBtn:"export.openmx",pqunfoldExportCsvBtn:"export.csv",pqunfoldExportJsonBtn:"export.json",pqunfoldExportXyzBtn:"export.xyz"});
const asyncButtons=Object.freeze({exportSceneBtn:"io.exportView",fpReloadFilesBtn:"io.reload",spgAnalyzeBtn:"symmetry.analyze",spgPrimitiveBtn:"symmetry.primitive",spgStandardizeBtn:"symmetry.standardize"});
const clipboardButtons=Object.freeze({copyXYZBtn:"clipboard.xyz",pqcaOpenmxCopyBtn:"clipboard.openmx",polyNetworkCopyBtn:"clipboard.network",ibReportBtn:"clipboard.interface",ibNegfCopyBtn:"clipboard.negf",lslCopyBtn:"clipboard.localSymmetry"});
const networkFields=Object.freeze({polyNetworkAuto:"boolean",polyNetworkShow3D:"boolean",polyNetworkCorner:"boolean",polyNetworkEdge:"boolean",polyNetworkFace:"boolean",polyNetworkTubeRadius:"number",polyNetworkFaceOpacity:"number"});
const networkButtons=Object.freeze({polyNetworkAnalyzeBtn:"network",exportPolyhedraObjBtn:"polyOBJ",exportPolyhedraStatsCsvBtn:"polyCSV",ngBuildBtn:"neighborBuild",ngClearBtn:"neighborClear",lslAnalyzeBtn:"localSymmetry",ngFirstShellBtn:"neighborFirst",ngSecondShellBtn:"neighborSecond",ngSeedFirstShellBtn:"neighborSeedFirst",ngSeedSecondShellBtn:"neighborSeedSecond",ngExportCsvBtn:"neighborCSV",ngExportJsonBtn:"neighborJSON"});
const recommendationFields=["polyCenterRecommendMinCN","polyCenterRecommendScale","polyCenterRecommendMaxImage","polyCenterCandidateSelect"];
const recommendationButtons=Object.freeze({polyCenterRecommendBtn:"suggest",polyCenterApplyCandidateBtn:"selected",polyCenterApplyTop3Btn:"top3",polySetCentersBtn:"suggestTop3"});
const controlSettings=Object.freeze({
  ...Object.fromEntries(Object.keys(networkFields).map(id=>[id,"analysis.networkSetting."+id])),
  ...Object.fromEntries(recommendationFields.map(id=>[id,"analysis.recommendSetting."+id])),
  interactionMode:"view.mode",
  ...Object.fromEntries(Object.keys(ioSettings).map(id=>[id,"io.setting."+id])),
  ...Object.fromEntries(Object.keys(appearanceRules).map(id=>[id,"appearance."+id])),
  ...Object.fromEntries(Object.keys(preferenceRules).map(id=>[id,"preference."+id])),
  ...Object.fromEntries([...Object.keys(periodicRules),...Object.keys(periodicDisplayRules)].map(id=>[id,"periodic."+id])),
  ...Object.fromEntries(Object.keys(polyLightRules).map(id=>["polyLight"+id[0].toUpperCase()+id.slice(1),"polyhedra.light."+id])),
  ...Object.fromEntries(["visible","rangeMode","min","max","font","format","digits","decimals","fontSize"].map(id=>["cb_bond_"+id,"bondColorbar."+id])),
  ...Object.fromEntries(["showPolyhedra","polyCenterElements","polyLigandElements","polyCutoff","polyUsePeriodic","polySelectedOnly","polyShowFaces","polyShowEdges","polyOpacity","polyColorByCenter","polyFaceColor","polyEdgeColor","polyEdgeWidth","polyGroupFilter","polyAutoRebuildOnSelection"].map(id=>[id,"polyhedra.setting."+id]))
});
const settingSliders=Object.freeze({structureOpacitySlider:"structureOpacity"});
const centerFields=Object.freeze({polyCenterFaceColor:"faceColor",polyCenterEdgeColor:"edgeColor",polyCenterEdgeWidth:"edgeWidth"});
function centerField(el){return Object.keys(centerFields).find(k=>el.classList.contains(k));}
function settingAction(el){
  const id=own(settingSliders,el.id)?settingSliders[el.id]:el.id;
  if(own(controlSettings,id))return controlSettings[id];
  if(el.dataset.polyCenter&&centerField(el))return "polyhedra.centerStyle";
  if(el.classList.contains("keymapInput")&&el.dataset.action)return "keymap.set";
  if(el.dataset.pqcaGroupId&&["visible","opacity"].includes(el.dataset.pqcaGroupField))return "structure.groupStyle";
  if(el.id==="activeAtomSelect")return "pivot.choose";
  if(el.type==="checkbox"&&el.dataset.fpKey)return "io.fileCheck";
  return null;
}
function settingArgs(el,value){
  const action=settingAction(el);
  if(action==="structure.groupStyle")return {groupId:Number(el.dataset.pqcaGroupId),field:el.dataset.pqcaGroupField,value};
  if(action==="pivot.choose")return {key:value};
  if(action==="io.fileCheck")return {key:el.dataset.fpKey,value};
  return action==="polyhedra.centerStyle"?{symbol:el.dataset.polyCenter,field:centerFields[centerField(el)],value}:action==="keymap.set"?{action:el.dataset.action,value}:{value};
}
function shortcutFromEvent(e,platform){
  let k=e.key;if(k===" ")k="Space";else if(k&&k.length===1)k=k.toUpperCase();else if(k==="Esc")k="Escape";
  const parts=[];if(e.ctrlKey||e.metaKey&&platform.includes("Mac"))parts.push("Ctrl");if(e.altKey)parts.push("Alt");if(e.shiftKey)parts.push("Shift");if(e.metaKey&&!platform.includes("Mac"))parts.push("Meta");parts.push(k);
  return parts.join("+");
}
const controlSettingButtons=Object.freeze({resetKeymapBtn:"keymap.reset",setActiveAtomBtn:"pivot.active",periodicCompleteRebuildBtn:"periodic.rebuild",polyLightResetBtn:"polyhedra.light.reset",buildPolyhedraBtn:"polyhedra.build",clearPolyhedraBtn:"polyhedra.clear"});
function controlSettingValue(el){
  if(el.type==="checkbox")return el.checked;
  if(el.type==="number"||el.type==="range")return el.value===""?NaN:Number(el.value);
  return el.value;
}
const selectedColorFields=["selectedAtomColor","selectedAtomColorHex","selectedAtomColorRgb"];
function selectedColorHex(value){
  let s=String(value||"").trim();if(!s)return "#ffcc00";
  if(!s.startsWith("#"))s="#"+s;if(/^#[0-9a-f]{3}$/i.test(s))s="#"+s.slice(1).split("").map(c=>c+c).join("");
  return /^#[0-9a-f]{6}$/i.test(s)?s.toLowerCase():"#ffcc00";
}
function syncSelectedColor(root,value){
  const hex=selectedColorHex(value),[color,h,r]=selectedColorFields.map(id=>root.querySelector("#"+id));
  color.value=h.value=hex;r.value=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(",");
}
const visualFields=Object.freeze({visible:"atomVisualVisible",color:"atomVisualColor",radius:"atomVisualRadius",opacity:"atomVisualOpacity"});
// Fixed semantic routes to the existing Main operations. Fields are never supplied by the caller.
const cellFields=["cellOx","cellOy","cellOz","cellA","cellB","cellC","cellAlpha","cellBeta","cellGamma"];
const structureActions=Object.freeze({
  groupSelectedAtomsBtn:["group",{groupNameInput:"name"}],ungroupSelectedAtomsBtn:["ungroup",{}],
  periodicTableBtn:["periodicTable",{builderSymbol:"name"}],duplicateGrabBtn:["duplicateGrab",{}],
  deleteOutsideCellBtn:["outside",{}],rotateSelectedBtn:["rotate",{rotateAxis:["x","y","z","a","b","c"],rotateAngleDeg:"number"}],
  addManualBondBtn:["addBond",{}],deleteBondBtn:["deleteBond",{}],
  moveAlongBondPlusBtn:["bondPlus",{bondMoveDistance:"number"}],moveAlongBondMinusBtn:["bondMinus",{bondMoveDistance:"number"}],
  mirrorSelectedBtn:["mirror",{editAxis:["x","y","z"]}],invertSelectedBtn:["invert",{}],alignSelectedBtn:["align",{editAxis:["x","y","z"]}],
  mergeDuplicateAtomsBtn:["merge",{mergeTol:"nonnegative"}],
  applyCellBtn:["cell",{...Object.fromEntries(cellFields.map(id=>[id,["cellA","cellB","cellC"].includes(id)?"positive":"number"])),cellAtomMode:["cart","frac"]}],
  fitCellBtn:["fitCell",{}],wrapAtomsCellBtn:["wrap",{}],buildSupercellBtn:["supercell",{}],buildMatrixSupercellBtn:["supercellMatrix",Object.fromEntries(matrixFields.map(id=>[id,"number"]))],resetSuperMatrixBtn:["resetSuperMatrix",{}],
  pqcaSortAtomsBtn:["sort",{pqcaAtomSortOrder:["xyz","xzy","yxz","yzx","zxy","zyx","abc","acb","bac","bca","cab","cba"],pqcaAtomSortReverse:"boolean"}]
});
const validStructureArgs=(rules,a)=>exact(a,Object.keys(rules))&&Object.entries(rules).every(([id,rule])=>{
  const v=a[id];return rule==="boolean"?typeof v==="boolean":Array.isArray(rule)?rule.includes(v):rule==="name"?typeof v==="string"&&v.length<=32:Number.isFinite(v)&&(rule!=="positive"||v>0)&&(rule!=="nonnegative"||v>=0);
});
const builderFields=[...new Set(["builderSymbol","builderElementSelect","dupDx","dupDy","dupDz","dupLatticeAxis","dupLatticeCells","atomGroupSelect",...Object.values(structureActions).flatMap(([,rules])=>Object.keys(rules))])];
const builderButtons=Object.freeze({addAtomBtn:"add",changeElementBtn:"replace",deleteAtomsBtn:"delete",duplicateAtomsBtn:"duplicate",moveSelectedVectorBtn:"move"});
const toolbarButtons=Object.freeze({atomVisualShowAll:"show",atomVisualHideSelected:"hide",atomVisualReset:"reset"});
const validVisual=(kind,v)=>kind==="visible"?typeof v==="boolean":kind==="color"?typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v):kind==="radius"?Number.isFinite(v)&&v>0&&v<=100:kind==="opacity"&&Number.isFinite(v)&&v>=0&&v<=1;
const coordFields=Object.freeze({xyz:["editX","editY","editZ"],fractional:["editF1","editF2","editF3"]});
const coordButtons=Object.freeze({applyXYZCoordBtn:"xyz",applyFracCoordBtn:"fractional"});
const coordBound=v=>Array.isArray(v)&&v.length===3&&[0,1,2].every(i=>Object.hasOwn(v,i)&&Number.isFinite(v[i])&&Math.abs(v[i])<=1e5);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const exact=(a,keys)=>a&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).length===keys.length&&keys.every(k=>own(a,k));
function validValue(id,value){const rule=displayRules[id];return rule==="boolean"?typeof value==="boolean":Array.isArray(rule)&&rule.includes(value);}
export function createPanelOwner({getState,snapshot,snapshotJSON=null,getControl,readControls,writeControls,rebuild,render,clearSelection,updateSelection,updateHighlight,blocked,coordinate=null,atomEditing=null,quickDisplay=null,canvasSelection=null,structureLoad=null,atomGesture=null,cameraView=null,pivot=null,sourceAccess=null,localAppearance=false,legacyPanelAction=null,elementStyleModal=null,projectionValid=null,keymap=null,polyLight=null,polySettings=null,bondColorbar=null,typedElement=null,periodicCompletion=null}){
  let last=null,heads=null,revision=0,epoch=0,fatal=false,active=false,reading=false;
  const atomKeys=new WeakMap(),historyRecords=new WeakMap();
  let registry=null,registeredOperations=null,gesture=null,terminal=null,typed=null,typedTerminal=false,sourceEpoch=0,cropCheckpoint=null,frameSession=null;
  const sourceIds=new WeakMap();let nextSourceId=0;
  const sourceId=o=>{if(!o||typeof o!=="object")return null;if(!sourceIds.has(o))sourceIds.set(o,++nextSourceId);return sourceIds.get(o);};
  function sourceStamp(){const s=getState(),rows=a=>(a||[]).map(v=>[sourceId(v),sourceId(v.values),v.nx,v.ny,v.nz,v.components,v.name]);return JSON.stringify([sourceEpoch,rows(s.volumes),rows(s.fields),s.activeVolume,s.activeField,s.colorVolumeIndex]);}
  function atomKey(atom){if(!atomKeys.has(atom))atomKeys.set(atom,newPopoutToken());return atomKeys.get(atom);}
  function atomRows(){return getState().atoms.map(atomKey);}
  function bindKeys(atoms,keys){if(atoms.length!==keys.length)throw Error("Invalid atom identity checkpoint");atoms.forEach((a,i)=>atomKeys.set(a,keys[i]));}
  // Only in-memory checkpoints issued by this owner may preserve identity.
  function captureHistory(st){
    const s=getState();
    historyRecords.set(st,{keys:atomRows(),structureId,pivotSelected:s.pivotSelected,activePivotKey:s.activePivotKey});
    return st;
  }
  function restoreHistoryAtoms(st){
    const record=historyRecords.get(st);if(!record)return null;
    const atoms=structuredClone(st.atoms);bindKeys(atoms,record.keys);return atoms;
  }
  function restoreHistoryExtras(st){
    const record=historyRecords.get(st);if(record){const s=getState();s.pivotSelected=record.pivotSelected;s.activePivotKey=record.activePivotKey;structureId=record.structureId;}
  }
  let structureId="legacy-panel-"+newPopoutToken();
  function readRevision(){
    const s=getState(),stateJSON=snapshotJSON?snapshotJSON():JSON.stringify(snapshot());
    // Use the same complete serialized state without constructing an idle rollback copy.
    // The trusted Main supplies the exact serializer also used by snapshot().
    const extras=JSON.stringify({atomKeys:atomEditing?atomRows():null,pivotSelected:s.pivotSelected,activePivotKey:s.activePivotKey,
      objects:globalThis.PQCA?.Objects?.state?.panelRevision??0,surface:globalThis.PQCA?.SurfaceBuilderPlugin?.state?.panelRevision??0,interface:globalThis.PQCA?.InterfaceBuilder?.panelRevision?.()??0,
      io:[...Object.keys(ioSettings),...recommendationFields,...Object.keys(networkFields),...new Set([...extensionFields,...portableAnalysisFields,...lagrangeFields,...baderFields])].map(id=>{const el=getControl(id);return el?(el.type==="checkbox"?el.checked:el.value):null;}),
      files:[...getControl("fpLoadedList")?.querySelectorAll("input[data-fp-key]")||[]].map(el=>[el.dataset.fpKey,el.checked]),
      undo:s.undoStack.length,redo:s.redoStack.length,source:sourceAccess?sourceStamp():null,blocked:reading||!!gesture||!!typed||!!cropCheckpoint||!!blocked()});
    const current='{"state":'+stateJSON+','+extras.slice(1);
    const h=[s.undoStack.at(-1),s.redoStack.at(-1),globalThis.PQCA?.lastKPathState,s.threeDBZData,globalThis.PQCA?.neighborGraph?.state?.graph,s.twoDKPathData,s.twoDBZData,s.twoDUniformMesh,globalThis.PQCA?.UnfoldingReferenceUI?.state?.candidates,globalThis.PQCA?.UnfoldingReferenceUI?.state?.selected,s.lagrangeIntegralResults,s.lagrangeMeshes];
    if(last!==null&&(current!==last||!heads||h.some((v,i)=>v!==heads[i]))){revision++;epoch++;}
    last=current;heads=h;
    return {structureId,revision,stateEpoch:epoch};
  }
  function transaction(fn,appearance=false){
    if(fatal||active||(appearance?reading:blocked()))throw Error("Owner unavailable");
    const s=getState(),before={config:structuredClone(s.config),selected:structuredClone(s.selectedAtoms),
      primary:structuredClone(s.primarySelection),undo:s.undoStack.slice(),redo:s.redoStack.slice()};
    active=true;
    try{fn();if(s.undoStack.length!==before.undo.length||s.redoStack.length!==before.redo.length||
      s.undoStack.some((v,i)=>v!==before.undo[i])||s.redoStack.some((v,i)=>v!==before.redo[i]))throw Error("Unexpected history mutation");}
    catch(e){
      try{
        for(const k of Object.keys(s.config))if(!own(before.config,k))delete s.config[k];
        Object.assign(s.config,before.config);s.selectedAtoms=before.selected;s.primarySelection=before.primary;
        s.undoStack=before.undo;s.redoStack=before.redo;
        writeControls();updateHighlight();updateSelection();rebuild();render();
      }catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  // Coordinate edits use the original history owner, not a second undo stack.
  function coordinateTransaction(mode,values){
    if(!coordinate||fatal||active||blocked())throw Error("Coordinate owner unavailable");
    const s=getState(),bi=coordinate.activeIndex(),target=mode==="xyz"?values:coordinate.toCartesian(values);
    if(!Number.isInteger(bi)||!s.atoms[bi]||!coordBound(target))throw Error("Invalid coordinate or selection");
    const before=snapshot(),positions=s.atoms.map(a=>a.position.slice()),undo=s.undoStack.slice(),redo=s.redoStack.slice();
    const selection=structuredClone(s.selectedAtoms),primary=structuredClone(s.primarySelection);
    active=true;
    try{
      coordFields[mode].forEach((id,i)=>{getControl(id).value=String(values[i]);});
      coordinate.apply(mode);
      const expectedUndo=undo.slice(Math.max(0,undo.length-99));
      if(s.atoms.length!==positions.length||s.atoms.some((a,i)=>a.position.some((v,j)=>v!==(i===bi?target[j]:positions[i][j])))||
        s.undoStack.length!==expectedUndo.length+1||expectedUndo.some((v,i)=>s.undoStack[i]!==v)||
        JSON.stringify(s.undoStack.at(-1))!==JSON.stringify(before)||s.redoStack.length)throw Error("Unexpected coordinate commit");
    }catch(e){
      try{
        if(s.atoms.length!==positions.length)throw Error("Unexpected atom count");
        s.atoms.forEach((a,i)=>{a.position=positions[i];});s.selectedAtoms=selection;s.primarySelection=primary;
        s.undoStack=undo;s.redoStack=redo;rebuild();updateHighlight();updateSelection();coordinate.load();render();
      }catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  function atomTransaction(history,apply,verify=()=>true,allowCrop=false,selectionOnly=false,cameraOnly=false){
    if(!atomEditing||fatal||active||reading||gesture||(!allowCrop&&cropCheckpoint)||(selectionOnly?selectionBlocked():cameraOnly?cameraBlocked():blocked()))throw Error("Atom owner unavailable");
    const s=getState(),before=snapshot(),undo=s.undoStack.slice(),redo=s.redoStack.slice(),anchor=atomEditing.getAnchor();
    const fields=["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","config","camera","manualPivot","selectedAtoms","primarySelection","pivotSelected","activePivotKey"];
    const keys=atomRows(),priorStructureId=structureId,raw=Object.fromEntries(fields.map(k=>[k,structuredClone(s[k])]));
    active=true;
    try{
      apply();
      const sameStack=(actual,expected)=>actual.length===expected.length&&expected.every((v,i)=>actual[i]===v);
      let valid;
      if(history==="undo"||history==="redo"){
        const from=history==="undo"?undo:redo,to=history==="undo"?redo:undo;
        const actualFrom=history==="undo"?s.undoStack:s.redoStack,actualTo=history==="undo"?s.redoStack:s.undoStack;
        valid=sameStack(actualFrom,from.slice(0,-1))&&sameStack(actualTo.slice(0,-1),to)&&actualTo.length===to.length+1&&
          JSON.stringify(actualTo.at(-1))===JSON.stringify(before);
      }else if(history==="optional"&&sameStack(s.undoStack,undo)&&sameStack(s.redoStack,redo)){
        valid=JSON.stringify(snapshot())===JSON.stringify(before);
      }else{
        const expected=history?undo.slice(Math.max(0,undo.length-99)):undo;
        valid=s.undoStack.length===expected.length+(history?1:0)&&expected.every((v,i)=>s.undoStack[i]===v)&&
          (history?(s.redoStack.length===0&&JSON.stringify(s.undoStack.at(-1))===JSON.stringify(before)):sameStack(s.redoStack,redo));
      }
      if(!valid||!verify())throw Error("Unexpected atom commit");
    }catch(e){
      try{Object.assign(s,raw);structureId=priorStructureId;bindKeys(s.atoms,keys);s.undoStack=undo;s.redoStack=redo;atomEditing.setAnchor(anchor);
        writeControls();rebuild();updateHighlight();updateSelection();atomEditing.refresh();sourceAccess?.historyChanged();render();
      }catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  // Selection is permitted on committed structures and visible crop subsets.
  const hasSource=()=>!!(getState().volumes?.length||getState().fields?.length);
  function selectionBlocked(){
    if(cropActive())return sourceBusy();
    if(frameSession)return fatal||active||reading||!!gesture||!!typed||cropActive()||blocked(false,true);
    if(!hasSource())return isBlocked();
    return !sourceCanWrite();
  }
  function selectionTransaction(apply,verify=()=>true){
    const s=getState(),before=snapshot(),keys=atomRows(),stamp=sourceStamp(),oldId=structureId;
    const refs=["volumes","fields","isoMeshes","isoMeshCache"].map(k=>[k,s[k],Array.isArray(s[k])?s[k].slice():null]);
    const buffers=[...(s.volumes||[]),...(s.fields||[])].map(o=>[o,o.values,o.values?.byteLength]);
    const sourcesSame=()=>sourceStamp()===stamp&&refs.every(([k,v,entries])=>s[k]===v&&(!entries||stackSame(s[k],entries)))&&buffers.every(([o,v,n])=>o.values===v&&v?.byteLength===n);
    try{
      atomTransaction(false,apply,()=>{
        const after=snapshot();
        return sourcesSame()&&structureId===oldId&&stackSame(atomRows(),keys)&&Object.keys(before).filter(k=>!["selectedAtoms","primarySelection"].includes(k)).every(k=>JSON.stringify(before[k])===JSON.stringify(after[k]))&&verify();
      },cropActive(),true);
    }catch(e){
      // Trusted selection code never writes source buffers. Do not copy giant grids
      // or silently recover a source invariant violation by weakening the owner.
      if(!sourcesSame())fatal=true;
      throw e;
    }
  }
  function rowIndex(key){return typeof key==="string"?atomRows().indexOf(key):-1;}
  function operations(kind,srcPanel,core=false){
    const map=new Map();
    for(const id of Object.keys(displayRules)){
      if(!getControl(id)||!srcPanel.contains(getControl(id)))continue;
      map.set("display."+id,{validate:a=>exact(a,["value"])&&validValue(id,a.value)&&
        !!getControl(id)&&srcPanel.contains(getControl(id))&&!getControl(id).disabled,
        apply:a=>{
          const presetChanged=id==="atomPreset"&&getState().config.atomPreset!==a.value&&polySettings?.presetChanged;
          const built=presetChanged&&polySettings.built();let touched=false;
          try{transaction(()=>{
            const el=getControl(id);
            if(displayRules[id]==="boolean")el.checked=a.value;else el.value=a.value;
            // Same semantic path as the original bindControls change handler, once.
            readControls(true,id,true);render(id);
            if(getState().config[id]!==a.value)throw Error("Display operation not applied");
            if(presetChanged){touched=true;polySettings.presetChanged();}
          },frameSession&&mdSceneDisplay.has("display."+id));}catch(e){if(touched){try{polySettings.restore(built);}catch(_){fatal=true;}}throw e;}
        }});
    }
    if(kind==="selection")map.set("selection.clear",{validate:a=>exact(a,[])&&
      !!getControl("clearSelectionBtn")&&srcPanel.contains(getControl("clearSelectionBtn"))&&!getControl("clearSelectionBtn").disabled,
      apply:()=>hasSource()||frameSession||cropActive()?selectionTransaction(()=>{clearSelection();render();},()=>!getState().selectedAtoms.length&&!getState().primarySelection):transaction(()=>{clearSelection();render();if(getState().selectedAtoms.length)throw Error("Selection not cleared");})});
    if(kind==="selection"&&coordinate){
      for(const [button,mode] of Object.entries(coordButtons))map.set("coordinate."+mode,{validate:a=>exact(a,["values"])&&coordBound(a.values)&&srcPanel.contains(getControl(button))&&!getControl(button).disabled&&coordFields[mode].every(id=>srcPanel.contains(getControl(id)))&&Number.isInteger(coordinate.activeIndex()),apply:a=>coordinateTransaction(mode,a.values)});
      map.set("coordinate.load",{validate:a=>exact(a,[])&&srcPanel.contains(getControl("loadActiveCoordBtn")),apply:()=>{coordinate.load();}});
    }
    if(kind==="selection"&&atomEditing){
      const nodeFor=(key,field)=>{const i=rowIndex(key),list=getControl("atomVisualList");
        return i>=0&&list&&srcPanel.contains(list)?list.querySelector('tr[data-index="'+i+'"] .'+visualFields[field]):null;};
      map.set("atom.pick",{validate:a=>exact(a,["key","range"])&&typeof a.range==="boolean"&&rowIndex(a.key)>=0&&!!getControl("atomVisualList")&&srcPanel.contains(getControl("atomVisualList")),
        apply:a=>hasSource()||frameSession||cropActive()?selectionTransaction(()=>atomEditing.pick(rowIndex(a.key),a.range)):atomTransaction(false,()=>atomEditing.pick(rowIndex(a.key),a.range))});
      map.set("atom.visual",{validate:a=>exact(a,["key","field","value"])&&own(visualFields,a.field)&&validVisual(a.field,a.value)&&!!nodeFor(a.key,a.field),
        apply:a=>{
          const i=rowIndex(a.key),s=getState(),ids=atomEditing.selected();
          const targets=ids.includes(i)&&["color","opacity"].includes(a.field)?ids:[i];
          const property={visible:"visible",color:"customColor",radius:"customRadius",opacity:"opacity"}[a.field];
          atomTransaction(true,()=>{const el=nodeFor(a.key,a.field);if(!el)throw Error("Missing original atom control");if(a.field==="visible")el.checked=a.value;else el.value=String(a.value);atomEditing.visual(el);},
            ()=>targets.every(j=>s.atoms[j][property]===a.value));
        }});
      for(const [id,action] of Object.entries(toolbarButtons))map.set("atom."+action,{validate:a=>exact(a,[])&&!!getControl(id)&&srcPanel.contains(getControl(id))&&(action!=="hide"||atomEditing.selected().length>0),
        apply:()=>{
          const s=getState(),keys=atomRows(),selected=new Set(atomEditing.selected()),expected=structuredClone(s.atoms);
          expected.forEach((a,i)=>{
            if(action==="hide"&&selected.has(i))a.visible=false;
            if(action==="show"||action==="reset")a.visible=true;
            if(action==="reset"){a.opacity=1;delete a.customColor;delete a.customRadius;}
          });
          atomTransaction(true,()=>atomEditing.toolbar(action),()=>JSON.stringify(s.atoms)===JSON.stringify(expected)&&
            JSON.stringify(atomRows())===JSON.stringify(keys)&&(action!=="hide"||(!s.selectedAtoms.length&&!s.primarySelection)));
        }});
    }
    if(kind==="control"&&atomEditing){
      const capacity=n=>{const c=getState().config;return Number.isSafeInteger(n)&&n>=0&&n*c.repX*c.repY*c.repZ<=2000;};
      const validBuilder=(action,a)=>{
        const s=getState(),ids=atomEditing.selected();
        if(action==="add"||action==="replace"){
          if(!exact(a,["symbol"])||!atomEditing.known(a.symbol))return false;
          return action==="add"?capacity(s.atoms.length+1)&&coordBound(atomEditing.pivot()):ids.length>0;
        }
        if(action==="delete")return exact(a,[])&&ids.length>0;
        if(!exact(a,["delta"])||!coordBound(a.delta)||!ids.length)return false;
        return (action!=="duplicate"||capacity(s.atoms.length+ids.length))&&ids.every(i=>coordBound(s.atoms[i].position.map((x,j)=>x+a.delta[j])));
      };
      const applyBuilder=(action,a,syncDelta=true)=>{
        const s=getState(),count=s.atoms.length,ids=atomEditing.selected(),positions=ids.map(i=>s.atoms[i].position.slice()),priorKeys=atomRows();
        const expected=action==="add"?count+1:action==="delete"?count-ids.length:action==="duplicate"?count+ids.length:count;
        atomTransaction(true,()=>{
          if(a.symbol)for(const id of ["builderSymbol","builderElementSelect"]){const el=getControl(id);if(el)el.value=a.symbol;}
          if(a.delta&&syncDelta)["dupDx","dupDy","dupDz"].forEach((id,i)=>{const el=getControl(id);if(el)el.value=String(a.delta[i]);});
          if(action==="duplicate"&&!syncDelta)atomEditing.duplicateOffset(a.delta);else atomEditing.builder(action,a);
        },()=>s.atoms.length===expected&&(action!=="replace"||ids.every(i=>s.atoms[i].symbol===a.symbol))&&
          (action!=="add"||s.atoms.at(-1).symbol===a.symbol)&&
          (!["move","duplicate"].includes(action)||positions.every((p,j)=>p.every((x,k)=>s.atoms[action==="move"?ids[j]:count+j].position[k]===x+a.delta[k])))&&
          (action!=="duplicate"||(stackSame(atomRows().slice(0,count),priorKeys)&&atomRows().slice(count).every(k=>!priorKeys.includes(k)))));
      };
      for(const [id,action] of Object.entries(builderButtons))map.set("builder."+action,{validate:a=>((core&&["add","move"].includes(action))||
          (!!getControl(id)&&srcPanel.contains(getControl(id))&&!getControl(id).disabled))&&validBuilder(action,a),
        apply:a=>applyBuilder(action,a)});
      // Lattice and in-place duplication reuse the same validator without altering Cartesian drafts.
      if(core&&atomEditing.duplicateOffset)map.set("builder.duplicateOffset",{
        validate:a=>validBuilder("duplicate",a),
        apply:a=>applyBuilder("duplicate",a,false)});
    }
    return map;
  }
  const cropActive=()=>!!cropCheckpoint;
  const cameraBlocked=()=>fatal||active||reading||!!gesture||!!blocked(false,!!frameSession);
  const isBlocked=()=>cameraBlocked()||!!typed||cropActive()||!!frameSession;
  const ownerBoundary=Object.freeze({readRevision,isBlocked});
  const selectionBoundary=Object.freeze({readRevision,isBlocked:selectionBlocked});
  function historyOperation(action){
    const stack=()=>getState()[action==="undo"?"undoStack":"redoStack"];
    return {validate:a=>exact(a,[])&&!!atomEditing?.history&&historyRecords.has(stack().at(-1)),
      apply:()=>{
        const target=stack().at(-1),record=historyRecords.get(target);
        if(!record)throw Error("Untracked history checkpoint");
        atomTransaction(action,()=>atomEditing.history(action),()=>{
          const s=getState();
          return structureId===record.structureId&&atomRows().every((key,i)=>key===record.keys[i])&&s.atoms.length===record.keys.length&&
            ["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId"].every(k=>JSON.stringify(s[k])===JSON.stringify(target[k]));
        });
      }};
  }
  // Grab and its atom-rotation submode share the original pre-preview checkpoint.
  const stackSame=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const gestureAllowed=(phase="terminal",mode=null)=>!!atomGesture&&!fatal&&!active&&!reading&&!atomGesture.otherBlocked(phase,mode);
  function canStartGesture(mode){
    if(!gestureAllowed("start",mode))return false;
    if(gesture)return mode==="rotate"&&getState().grab?.beforeState===gesture.before&&gestureValid();
    return !blocked()&&!typed&&!cropCheckpoint;
  }
  function beginGesture(mode){
    const s=getState(),g=s[mode],before=g?.beforeState,record=historyRecords.get(before);
    if(!g||!record||record.structureId!==structureId)throw Error("Untracked atom gesture");
    if(gesture){if(mode!=="rotate"||gesture.before!==before)throw Error("Unexpected gesture transition");}
    else gesture={before,keys:atomRows(),undo:s.undoStack.slice(),redo:s.redoStack.slice(),bases:(g.bases??[]).slice(),anchor:atomEditing.getAnchor()};
    epoch++;
    if(!gestureValid())throw Error("Invalid atom gesture checkpoint");
  }
  function gestureValid(){
    if(!gesture)return false;
    const s=getState(),g=s.grab||s.rotate||s.pivotGrab,b=gesture.before;
    if(!g||g.beforeState!==b||!stackSame(g.bases??[],gesture.bases)||!stackSame(atomRows(),gesture.keys)||!stackSame(s.undoStack,gesture.undo)||!stackSame(s.redoStack,gesture.redo))return false;
    const bases=new Set(gesture.bases);
    return coordBound(s.manualPivot)&&s.atoms.every((a,i)=>coordBound(a.position)&&JSON.stringify({...a,position:b.atoms[i].position})===JSON.stringify(b.atoms[i])&&(bases.has(i)||JSON.stringify(a.position)===JSON.stringify(b.atoms[i].position)))&&
      ["cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","selectedAtoms","primarySelection"].every(k=>JSON.stringify(s[k])===JSON.stringify(b[k]));
  }
  function rollbackGesture(g){
    const s=getState();
    try{
      atomGesture.restore(g.before);
      s.undoStack=g.undo;s.redoStack=g.redo;atomEditing.setAnchor(g.anchor);
      atomEditing.refresh();
      if(!stackSame(atomRows(),g.keys)||!stackSame(s.undoStack,g.undo)||!stackSame(s.redoStack,g.redo)||JSON.stringify(s.atoms)!==JSON.stringify(g.before.atoms))throw Error("Gesture rollback mismatch");
    }catch(e){fatal=true;throw e;}
    finally{gesture=null;epoch++;}
  }
  function previewGesture(mode,values,apply){
    if(!gestureAllowed("preview",mode)||!gesture||!getState()[mode]||!gestureValid())throw Error("Invalid atom gesture preview");
    if(!Array.isArray(values)||values.length!==(mode==="rotate"?1:3)||Array.from({length:values.length},(_,i)=>i).some(i=>!own(values,i)||!Number.isFinite(values[i])||Math.abs(values[i])>1e5))throw Error("Invalid atom gesture input");
    try{apply();if(!gestureValid())throw Error("Unexpected atom preview");}
    catch(e){rollbackGesture(gesture);throw e;}
  }
  function finishGesture(mode,confirm){
    if(!gestureAllowed("terminal",mode)||!gesture||!getState()[mode]||terminal)throw Error("Atom gesture unavailable");
    if(!gestureValid()){rollbackGesture(gesture);throw Error("Invalid atom gesture checkpoint");}
    const g=gesture;
    if(!confirm){
      try{atomGesture.cancel(mode,g.before);const s=getState();
        if(!stackSame(atomRows(),g.keys)||!stackSame(s.undoStack,g.undo)||!stackSame(s.redoStack,g.redo)||JSON.stringify(s.atoms)!==JSON.stringify(g.before.atoms)||s.grab||s.rotate||s.pivotGrab||(mode==="pivotGrab"&&JSON.stringify(s.manualPivot)!==JSON.stringify(g.before.manualPivot)))throw Error("Unexpected gesture cancel");
        gesture=null;epoch++;return;
      }catch(e){rollbackGesture(g);throw e;}
    }
    terminal=mode;
    try{return registry.executeOwned(mode==="pivotGrab"?"pivot.commit":"builder.grabCommit",{},readRevision());}
    catch(e){if(gesture)rollbackGesture(g);throw e;}
    finally{terminal=null;}
  }
  function commitGesture(){
    const g=gesture,s=getState(),expected=g.undo.slice(Math.max(0,g.undo.length-99)),atoms=structuredClone(s.atoms);
    active=true;
    try{
      atomGesture.finish(terminal);
      if(s.grab||s.rotate||s.pivotGrab||!stackSame(atomRows(),g.keys)||!stackSame(s.undoStack,[...expected,g.before])||s.redoStack.length||JSON.stringify(s.atoms)!==JSON.stringify(atoms))throw Error("Unexpected gesture commit");
      gesture=null;epoch++;
    }finally{active=false;}
  }
  // Local camera preview is separate from structural commits and their busy gate.
  // Only fixed legacy camera callbacks are accepted; no external command bypass.
  function previewCamera(kind,values){
    if(!cameraView?.preview||fatal||active||reading||!cameraView.previewAllowed(kind))throw Error("Camera preview unavailable");
    const counts={drag:2,zoom:2,wheel:2,gizmoWheel:2,viewAngle:1,viewCancel:0,spin:1,supercellFit:0};
    if(!own(counts,kind)||!Array.isArray(values)||values.length!==counts[kind]||Array.from({length:values.length},(_,i)=>i).some(i=>!own(values,i)||!Number.isFinite(values[i])||Math.abs(values[i])>1e5))throw Error("Invalid camera preview");
    if((kind==="wheel"||kind==="gizmoWheel")&&values[1]!==0&&values[1]!==1)throw Error("Invalid wheel modifier");
    const s=getState(),before=structuredClone(s.camera),scale=s.config.orthoScale,quality=s.config._cameraInteractionActive,undo=s.undoStack.slice(),redo=s.redoStack.slice(),view=s.viewRotate;
    active=true;
    try{
      const result=cameraView.preview(kind,values);
      if(!coordBound(s.camera.target)||!Number.isFinite(s.camera.distance)||s.camera.distance<=0||!Array.isArray(s.camera.quat)||s.camera.quat.length!==4||!s.camera.quat.every(Number.isFinite)||!Number.isFinite(s.config.orthoScale)||s.config.orthoScale<=0||!stackSame(s.undoStack,undo)||!stackSame(s.redoStack,redo))throw Error("Unexpected camera preview");
      if(JSON.stringify(s.camera)!==JSON.stringify(before)||s.config.orthoScale!==scale||s.viewRotate!==view)epoch++;
      return result;
    }catch(e){
      try{s.camera=before;s.config.orthoScale=scale;s.config._cameraInteractionActive=quality;s.undoStack=undo;s.redoStack=redo;s.viewRotate=view;cameraView.restorePreview();epoch++;}
      catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  function canStartCamera(){return !fatal&&!active&&!reading;}
  // Typed element editing shares the structural owner; view-only revisions may advance.
  const typedFields=["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId"];
  const typedSignature=()=>JSON.stringify(typedFields.map(k=>getState()[k]));
  function beginTyped(kind,bases,position){
    if(!typedElement||!registry||isBlocked()||!["add","replace"].includes(kind))throw Error("Busy element owner");
    const s=getState(),keys=atomRows();
    if(kind==="replace"&&(!Array.isArray(bases)||!bases.length||new Set(bases).size!==bases.length||bases.some(i=>!Number.isInteger(i)||!keys[i])))throw Error("Invalid replacement targets");
    if(kind==="add"&&(!coordBound(position)||(s.atoms.length+1)*s.config.repX*s.config.repY*s.config.repZ>2000))throw Error("Invalid or oversized addition");
    typed={kind,bases:bases.slice(),position:position?.slice()??null,keys,signature:typedSignature(),undo:s.undoStack.slice(),redo:s.redoStack.slice(),start:readRevision(),source:sourceStamp()};
    epoch++;
    try{typedElement.begin(kind,bases,position);return true;}catch(e){typed=null;epoch++;typedElement.close(kind,false);throw e;}
  }
  function typedValid(){
    if(!typed)return false;
    const s=getState(),now=readRevision();
    return now.structureId===typed.start.structureId&&now.revision>=typed.start.revision&&now.stateEpoch>=typed.start.stateEpoch&&
      sourceStamp()===typed.source&&stackSame(atomRows(),typed.keys)&&typedSignature()===typed.signature&&stackSame(s.undoStack,typed.undo)&&stackSame(s.redoStack,typed.redo);
  }
  function cancelTyped(kind){
    if(!typed||typed.kind!==kind||typedTerminal)return false;
    typed=null;epoch++;typedElement.close(kind,false);return true;
  }
  function finishTyped(kind,symbol){
    if(!typed||typed.kind!==kind||typedTerminal)return false;
    if(!typedValid()){cancelTyped(kind);throw Error("Stale element edit");}
    if(cameraBlocked()||cropActive())throw Error("Busy element owner");
    if(!atomEditing.known(symbol)){cancelTyped(kind);throw Error("Invalid element symbol");}
    typedTerminal=true;
    try{return registry.executeOwned("builder.typedCommit",{symbol},readRevision());}
    catch(e){typedTerminal=false;if(typed)cancelTyped(kind);throw e;}
    finally{typedTerminal=false;}
  }
  function commitTyped(symbol){
    const g=typed,s=getState(),expected=structuredClone(s.atoms);
    if(g.kind==="add"){
      if(!coordBound(g.position)||(s.atoms.length+1)*s.config.repX*s.config.repY*s.config.repZ>2000)throw Error("Invalid or oversized addition");
      expected.push({symbol,position:g.position.slice(),visible:true,opacity:1});
    }else for(const i of g.bases)expected[i].symbol=symbol;
    const unchanged=JSON.stringify(typedFields.slice(1).map(k=>s[k]));
    atomTransaction(true,()=>{typedElement.commit(g.kind,symbol,g.bases,g.position);typedElement.close(g.kind,true);},()=>JSON.stringify(s.atoms)===JSON.stringify(expected)&&
      JSON.stringify(typedFields.slice(1).map(k=>s[k]))===unchanged&&stackSame(atomRows().slice(0,g.keys.length),g.keys)&&
      (g.kind==="replace"||!g.keys.includes(atomRows().at(-1))));
    typed=null;epoch++;
  }
  function commandSchema(id){
    const str={type:"string",maxLength:128},num={type:"number",minimum:-1e5,maximum:1e5},bool={type:"boolean"};
    const vec={type:"array",minItems:3,maxItems:3,items:num};
    let props={};
    if(id.startsWith("display.")){const rule=displayRules[id.slice(8)];props={value:rule==="boolean"?bool:{type:"string",enum:rule}};}
    else if(id.startsWith("appearance.")){const control=id.slice(11);props={value:appearanceNumbers.has(control)?{type:"number"}:control==="colorBondByLength"?bool:Object.hasOwn(appearanceChoices,control)?{type:"string",enum:appearanceChoices[control]}:{type:"string",maxLength:7}};}
    else if(id.startsWith("bondColorbar."))props={value:bondColorbar.rules[id.slice("bondColorbar.".length)]};
    else if(id.startsWith("polyhedra.setting."))props={value:polySettings.rules[id.slice("polyhedra.setting.".length)]};
    else if(id==="polyhedra.centerStyle")props={symbol:{type:"string"},field:{type:"string",enum:["faceColor","edgeColor","edgeWidth"]},value:{}};
    else if(id.startsWith("polyhedra.light.")&&id!=="polyhedra.light.reset")props={value:polyLightRules[id.slice('polyhedra.light.'.length)]};
    else if(id==="keymap.set")props={action:{type:"string",enum:Object.keys(keymap.defaults)},value:{type:"string"}};
    else if(id==="keymap.import")props={map:{type:"object",properties:Object.fromEntries(Object.keys(keymap.defaults).map(k=>[k,{type:"string"}])),additionalProperties:false}};
    else if(id.startsWith("preference."))props={value:preferenceRules[id.slice(11)]};
    else if(id==="periodic.preview")props={dims:{type:"array",minItems:3,maxItems:3,items:periodicDisplayRules.repX}};
    else if(id.startsWith("periodic.")&&id!=="periodic.rebuild"){const key=id.slice(9);props={value:periodicDisplayRules[key]||{type:periodicRules[key]}};}
    else if(id.startsWith("quick."))props={value:id==="quick.cell"?bool:{type:"string",enum:id==="quick.projection"?["orthographic","perspective"]:["none","symbol","number","both"]}};
    else if(id==="selection.canvasPick"||id==="selection.canvasRect")props={points:{type:"array",minItems:id==="selection.canvasPick"?2:4,maxItems:id==="selection.canvasPick"?2:4,items:num},mode:{type:"string",enum:["replace","add","toggle"]}};
    else if(id==="camera.align")props={direction:vec,up:vec};
    else if(id==="structure.load")props={files:{type:"array",minItems:1,maxItems:4,items:{type:"object",properties:{name:{type:"string",maxLength:256},text:{type:"string",maxLength:262144},format:{type:"string",enum:[...structureFormatIds]}},required:["name","text","format"],additionalProperties:false}}};
    else if(id==="atom.pick")props={key:str,range:bool};
    else if(id==="atom.visual")props={key:str,field:{type:"string",enum:Object.keys(visualFields)},value:{}};
    else if(["builder.add","builder.replace","builder.typedCommit"].includes(id))props={symbol:{type:"string",maxLength:2}};
    else if(["builder.move","builder.duplicate","builder.duplicateOffset"].includes(id))props={delta:vec};
    else if(["coordinate.xyz","coordinate.fractional"].includes(id))props={values:vec};
    return {type:"object",properties:props,required:Object.keys(props),additionalProperties:false};
  }
  function connectCommands(commands,panels){
    if(registry)throw Error("Owner registry already connected");
    const ops=new Map();
    for(const [kind,panel] of Object.entries(panels))for(const [id,op] of operations(kind,panel,true))if(!ops.has(id))ops.set(id,op);
    if(localAppearance)for(const [id,key] of Object.entries(appearanceRules)){
      const panel=panels.control,el=getControl(id);
      if(!el||!panel?.contains(el))continue;
      ops.set("appearance."+id,{validate:a=>exact(a,["value"])&&appearanceValue(id,a.value)&&!!getControl(id)&&panel.contains(getControl(id))&&!getControl(id).disabled,
        apply:a=>transaction(()=>{
          const control=getControl(id);
          if(id==="colorBondByLength")control.checked=a.value;else control.value=String(a.value);
          readControls(true,id,true);render(id);
          if(getState().config[key]!==a.value)throw Error("Appearance operation not applied");
        },true)});
    }
    if(localAppearance)for(const id of Object.keys(preferenceRules)){
      const panel=panels.control,available=()=>{const el=getControl(id);return !!el&&(id==="pngScale"||panel?.contains(el))&&!el.disabled;};
      if(!available())continue;
      ops.set("preference."+id,{validate:a=>exact(a,["value"])&&preferenceValue(id,a.value)&&available()&&
          (!["cameraFov","cameraNear","cameraFar"].includes(id)||!!projectionValid?.({...getState().config,[id]:a.value})),
        apply:a=>transaction(()=>{
          getControl(id).value=String(a.value);
          readControls(true,id,true);render(id);
          if(getState().config[id]!==a.value)throw Error("Preference operation not applied");
        },true)});
    }
    if(bondColorbar)for(const [id,rule] of Object.entries(bondColorbar.rules))ops.set("bondColorbar."+id,{
      validate:a=>exact(a,["value"])&&(rule.enum?rule.enum.includes(a.value):rule.type==="boolean"?typeof a.value==="boolean":Number.isFinite(a.value)),
      apply:a=>transaction(()=>bondColorbar.apply(id,a.value),true)});
    if(polySettings){
      const apply=(id,args)=>{
        const built=polySettings.built();
        try{transaction(()=>polySettings.apply(id,args),true);}
        catch(e){try{polySettings.restore(built);}catch(_){fatal=true;}throw e;}
      };
      for(const id of Object.keys(polySettings.rules))ops.set("polyhedra.setting."+id,{
        validate:a=>exact(a,["value"])&&polySettings.valid(id,a.value),
        apply:a=>apply(id,a)});
      ops.set("polyhedra.centerStyle",{validate:a=>exact(a,["symbol","field","value"])&&polySettings.validStyle(a),
        apply:a=>apply("centerStyle",a)});
      for(const id of ["build","clear"])ops.set("polyhedra."+id,{validate:a=>exact(a,[]),apply:a=>apply(id,a)});
    }
    if(polyLight){
      for(const [id,rule] of Object.entries(polyLightRules))ops.set("polyhedra.light."+id,{
        validate:a=>exact(a,["value"])&&(rule.enum?rule.enum.includes(a.value):Number.isFinite(a.value)),
        apply:a=>transaction(()=>polyLight.apply(id,a.value),true)});
      ops.set("polyhedra.light.reset",{validate:a=>exact(a,[]),apply:()=>transaction(()=>polyLight.apply(null,null),true)});
    }
    if(keymap){
      const defaults=keymap.defaults;
      const validMap=m=>m&&typeof m==="object"&&!Array.isArray(m)&&Object.entries(m).every(([k,v])=>own(defaults,k)&&typeof v==="string");
      const apply=(map,action=null)=>transaction(()=>{
        getState().config.keymap=map;
        keymap.refresh(action);
        if(JSON.stringify(getState().config.keymap)!==JSON.stringify(map))throw Error("Keymap operation not applied");
      },true);
      ops.set("keymap.set",{validate:a=>exact(a,["action","value"])&&own(defaults,a.action)&&typeof a.value==="string",
        apply:a=>apply({...defaults,...getState().config.keymap,[a.action]:keymap.normalize(a.value)},a.action)});
      ops.set("keymap.reset",{validate:a=>exact(a,[]),apply:()=>apply({...defaults})});
      ops.set("keymap.import",{validate:a=>exact(a,["map"])&&validMap(a.map),apply:a=>apply({...defaults,...a.map})});
    }
    if(periodicCompletion&&atomEditing){
      const commitPeriodic=(patch,history,apply)=>{
        const s=getState(),before=snapshot(),keys=atomRows(),oldId=structureId;
        return atomTransaction(history,apply,()=>{
          const after=snapshot(),validKeys=new Set(s.displayAtoms.map(a=>a.selKey));
          const expected=before.selectedAtoms.filter(a=>validKeys.has(a.key));
          const primary=before.primarySelection&&validKeys.has(before.primarySelection.key)?before.primarySelection:expected[0]||null;
          const config={...before.config,...patch};
          return structureId===oldId&&stackSame(keys,atomRows())&&JSON.stringify(config)===JSON.stringify(after.config)&&
            ["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","camera","manualPivot"].every(k=>JSON.stringify(before[k])===JSON.stringify(after[k]))&&
            JSON.stringify(s.selectedAtoms)===JSON.stringify(expected)&&JSON.stringify(s.primarySelection)===JSON.stringify(primary)&&
            (!s.activePivotKey||validKeys.has(s.activePivotKey));
        });
      };
      const applyPeriodic=(id,value)=>{
        if(id!==null&&getState().config[id]===value)return;
        const history=id!==null&&own(periodicRules,id);
        return commitPeriodic(id?{[id]:value}:{},history,()=>periodicCompletion.apply(id,value,history));
      };
      if(periodicCompletion.applyPreview)ops.set("periodic.preview",{
        validate:a=>exact(a,["dims"])&&Array.isArray(a.dims)&&a.dims.length===3&&
          ["repX","repY","repZ"].every((id,i)=>own(a.dims,i)&&Number.isSafeInteger(a.dims[i])&&a.dims[i]>=1&&a.dims[i]<=8),
        apply:({dims:[repX,repY,repZ]})=>{
          const patch={repX,repY,repZ,showCell:true,showSubcellLines:true};
          if(Object.entries(patch).every(([id,value])=>getState().config[id]===value))return;
          commitPeriodic(patch,false,()=>periodicCompletion.applyPreview(patch));
        }
      });
      for(const id of Object.keys(periodicRules))if(panels.control?.contains(getControl(id)))ops.set("periodic."+id,{
        validate:a=>exact(a,["value"])&&periodicValue(id,a.value)&&!!getControl(id)&&panels.control.contains(getControl(id))&&!getControl(id).disabled,
        apply:a=>applyPeriodic(id,a.value)});
      for(const id of Object.keys(periodicDisplayRules))if(panels.control?.contains(getControl(id)))ops.set("periodic."+id,{
        validate:a=>exact(a,["value"])&&!!getControl(id)&&panels.control.contains(getControl(id))&&!getControl(id).disabled&&
          (id==="repOrigin"?["zero","centered"].includes(a.value):id==="bondFactor"?Number.isFinite(a.value):Number.isSafeInteger(a.value)&&a.value>=1&&a.value<=8),
        apply:a=>applyPeriodic(id,a.value)});
      if(panels.control?.contains(getControl("periodicCompleteRebuildBtn")))ops.set("periodic.rebuild",{
        validate:a=>exact(a,[]),apply:()=>applyPeriodic(null,null)});
    }
    if(atomEditing?.history)for(const action of ["undo","redo"])ops.set("history."+action,historyOperation(action));
    if(pivot)for(const id of ["pivot.select","pivot.active","pivot.moveToActive"]){
      ops.set(id,{validate:a=>exact(a,[]),apply:()=>{const s=getState(),before=snapshot(),keys=atomRows();atomTransaction(false,()=>pivot.apply(id),()=>{const after=snapshot();return coordBound(s.manualPivot)&&stackSame(atomRows(),keys)&&["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","selectedAtoms","primarySelection","camera"].every(k=>JSON.stringify(after[k])===JSON.stringify(before[k]));});}});
    }
    if(cameraView)for(const id of ["camera.align","camera.fit"]){
      ops.set(id,{validate:a=>id==="camera.fit"?exact(a,[]):exact(a,["direction","up"])&&coordBound(a.direction)&&coordBound(a.up)&&Math.hypot(...a.direction)>1e-12&&Math.hypot(...a.up)>1e-12,
        apply:a=>{
          const s=getState(),before=snapshot(),keys=atomRows();
          atomTransaction(false,()=>cameraView.apply(id,a),()=>{
            const after=snapshot();
            return stackSame(atomRows(),keys)&&["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","selectedAtoms","primarySelection"].every(k=>JSON.stringify(after[k])===JSON.stringify(before[k]))&&
              coordBound(s.camera.target)&&Number.isFinite(s.camera.distance)&&s.camera.distance>0&&s.camera.quat.length===4&&s.camera.quat.every(Number.isFinite);
          },true,false,true);
        }});
    }
    if(structureLoad)ops.set("structure.load",{validate:a=>exact(a,["files"])&&Array.isArray(a.files)&&a.files.length>=1&&a.files.length<=4&&
      Array.from({length:a.files.length},(_,i)=>i).every(i=>own(a.files,i)&&exact(a.files[i],["name","text","format"])&&structureFormatIds.includes(a.files[i].format)),
      apply:a=>commitStructureFiles(a.files)});
    if(canvasSelection)for(const [id,n] of [["canvasPick",2],["canvasRect",4]]){
      ops.set("selection."+id,{validate:a=>exact(a,["points","mode"])&&Array.isArray(a.points)&&a.points.length===n&&
        Array.from({length:n},(_,i)=>i).every(i=>own(a.points,i)&&Number.isFinite(a.points[i])&&Math.abs(a.points[i])<=1e5)&&["replace","add","toggle"].includes(a.mode),
        apply:a=>{
          if(hasSource()||frameSession||cropActive())return selectionTransaction(()=>canvasSelection.apply(id,a.points,a.mode));
          const s=getState(),before=snapshot(),keys=atomRows();
          atomTransaction(false,()=>canvasSelection.apply(id,a.points,a.mode),()=>{
            const after=snapshot();
            return JSON.stringify(atomRows())===JSON.stringify(keys)&&["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId"].every(k=>JSON.stringify(after[k])===JSON.stringify(before[k]));
          });
        }});
    }
    if(quickDisplay)for(const id of ["cell","projection","label"]){
      const allowed=id==="cell"?null:id==="projection"?["orthographic","perspective"]:["none","symbol","number","both"];
      ops.set("quick."+id,{validate:a=>exact(a,["value"])&&(allowed?allowed.includes(a.value):typeof a.value==="boolean"),
        apply:a=>transaction(()=>{quickDisplay.apply(id,a.value);if(quickDisplay.read(id)!==a.value)throw Error("Quick display operation not applied");})});
    }
    const disposers=[];
    try{
      if(atomGesture)for(const id of ["builder.grabCommit",...(pivot?["pivot.commit"]:[])])disposers.push(commands.registerOwned({id,title:id,effect:"scene-write",inputSchema:commandSchema(id)},{readRevision,isBlocked:()=>!terminal||(id==="pivot.commit")!==(terminal==="pivotGrab")||!gestureAllowed("terminal",terminal)||!gestureValid()},{validate:a=>exact(a,[])&&!!terminal,apply:commitGesture}));
      if(typedElement)disposers.push(commands.registerOwned({id:"builder.typedCommit",title:"builder.typedCommit",effect:"scene-write",inputSchema:commandSchema("builder.typedCommit")},{readRevision,isBlocked:()=>!typedTerminal||cameraBlocked()||cropActive()||!typedValid()},{validate:a=>exact(a,["symbol"])&&atomEditing.known(a.symbol),apply:a=>commitTyped(a.symbol)}));
      for(const [id,op] of ops)disposers.push(commands.registerOwned({id,title:id,effect:id==="coordinate.load"?"read":"scene-write",inputSchema:commandSchema(id)},(id.startsWith("appearance.")||id.startsWith("preference.")||id.startsWith("keymap.")||id.startsWith("polyhedra.")||id.startsWith("bondColorbar."))?{readRevision,isBlocked:()=>fatal||active||reading}:(id.startsWith("camera.")||id.startsWith("display.")||id.startsWith("quick."))?{readRevision,isBlocked:()=>typed?cameraBlocked()||cropActive():id.startsWith("camera.")?cameraBlocked():frameSession&&mdSceneDisplay.has(id)?selectionBlocked():isBlocked()}:["atom.pick","selection.clear","selection.canvasPick","selection.canvasRect"].includes(id)?selectionBoundary:ownerBoundary,op));
    }catch(e){for(const dispose of disposers.reverse())dispose();throw e;}
    registry=commands;registeredOperations=ops;
    return Object.freeze({readRevision,execute:(id,args,expected)=>commands.executeOwned(id,args,expected),
      subscribe:fn=>commands.subscribe(fn),list:()=>commands.list()});
  }
  // Shared commit for the public text command and trusted local Blob input.
  function commitStructureFiles(files){
    const s=getState(),previousKeys=new Set(atomRows());let sourceRecord;
    atomTransaction(true,()=>{sourceRecord=structureLoad.apply(files);structureId="legacy-panel-"+newPopoutToken();},()=>{
      const c=s.config;
      return s.atoms.length>0&&s.atoms.length*c.repX*c.repY*c.repZ<=2000&&s.atoms.every(a=>atomEditing.known(a.symbol)&&coordBound(a.position))&&
        coordBound(s.origin)&&Array.isArray(s.cell)&&s.cell.length===3&&s.cell.every(coordBound)&&
        atomRows().every(k=>!previousKeys.has(k));
    });
    structureLoad.committed?.(structureId,sourceRecord);
  }
  // Read phase owns no committed model; reject any intervening legacy writer.
  async function readStructureFiles(read,local=false){
    if(!structureLoad||!registry||isBlocked())throw Error("Busy owner");
    reading=true;epoch++;
    try{
      const expected=readRevision(),files=await read();
      const current=readRevision();
      if(fatal||blocked()||Object.keys(expected).some(k=>expected[k]!==current[k]))throw Error("Stale structure read");
      reading=false;epoch++;
      if(!files.length)return null;
      // Local results never traverse the public command schema or message transport.
      if(local&&files.some(f=>f.result)){
        if(files.length>4||files.some(f=>!structureFormatIds.includes(f.format)))throw Error("Invalid local structure batch");
        commitStructureFiles(files);return {revision:readRevision()};
      }
      return registry.executeOwned("structure.load",{files},readRevision());
    }finally{if(reading){reading=false;epoch++;}}
  }
  // Trusted local source adapter only. Bulk arrays stay in S; checkpoints keep references.
  function sourceCanWrite(){return !!sourceAccess&&!fatal&&!active&&!reading&&!gesture&&!typed&&!cropCheckpoint&&!frameSession&&!sourceAccess.blocked();}
  function sourceBusy(){return fatal||active||reading||!!gesture||!!typed||!!frameSession||!!sourceAccess?.blocked();}
  function commitSource(apply){
    const s=getState(),keys=atomRows(),oldId=structureId,oldAtoms=s.atoms,undo=s.undoStack.slice(),redo=s.redoStack.slice(),anchor=atomEditing.getAnchor();
    const small=["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","config","camera","manualPivot","selectedAtoms","primarySelection","pivotSelected","activePivotKey"];
    const saved=Object.fromEntries(small.map(k=>[k,structuredClone(s[k])]));
    const refs=["volumes","fields","isoMeshes","isoMeshCache","activeVolume","activeField","colorVolumeIndex"];
    const prior=Object.fromEntries(refs.map(k=>[k,s[k]])),entries={volumes:s.volumes.slice(),fields:s.fields.slice()};
    active=true;
    try{
      apply();
      const replaced=s.atoms!==oldAtoms;
      if(replaced){clearSelection();updateHighlight();updateSelection();atomEditing.refresh();}
      if(!stackSame(s.undoStack,undo)||!stackSame(s.redoStack,redo)||!coordBound(s.origin)||!Array.isArray(s.cell)||s.cell.length!==3||!s.cell.every(coordBound)||!s.atoms.every(a=>atomEditing.known(a.symbol)&&coordBound(a.position)))throw Error("Invalid source commit");
      if(replaced){structureId="legacy-panel-"+newPopoutToken();s.undoStack=[];s.redoStack=[];sourceAccess.historyChanged();}
      sourceEpoch++;epoch++;
    }catch(e){
      try{
        Object.assign(s,saved,prior);
        for(const k of ["volumes","fields"]){s[k].splice(0,s[k].length,...entries[k]);}
        structureId=oldId;bindKeys(s.atoms,keys);s.undoStack=undo;s.redoStack=redo;atomEditing.setAnchor(anchor);
        sourceAccess.restore();writeControls();rebuild();updateHighlight();updateSelection();atomEditing.refresh();sourceAccess.historyChanged();render();
        if(!stackSame(atomRows(),keys)||!stackSame(s.volumes,entries.volumes)||!stackSame(s.fields,entries.fields))throw Error("Source rollback mismatch");
        epoch++;
      }catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  async function readSource(prepare,apply){
    if(!sourceCanWrite())throw Error("Busy source owner");
    reading=true;epoch++;
    try{
      const expected=readRevision(),obj=await prepare();
      const current=readRevision();
      if(fatal||gesture||sourceAccess.blocked()||Object.keys(expected).some(k=>expected[k]!==current[k]))throw Error("Stale source read");
      if(obj===null)return false;
      sourceAccess.validate(obj);
      commitSource(()=>apply(obj));return true;
    }finally{reading=false;epoch++;}
  }
  function clearSource(apply){
    if(!sourceCanWrite())throw Error("Busy source owner");
    commitSource(apply);
  }
  // The original crop math owns the subset; the common owner owns its lifetime and IDs.
  function previewStructureCrop(apply,beforeCrop=null){
    if(typeof apply!=="function"||!sourceAccess||fatal||active||reading||gesture||typed||sourceAccess.blocked())throw Error("Busy structure crop owner");
    const s=getState(),fields=["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","config","camera","manualPivot","selectedAtoms","primarySelection","pivotSelected","activePivotKey"];
    const saved=Object.fromEntries(fields.map(k=>[k,structuredClone(s[k])])),keys=atomRows(),undo=s.undoStack.slice(),redo=s.redoStack.slice(),prior=cropCheckpoint,bak=s._pqvStructureCropBackupV4,anchor=atomEditing.getAnchor(),id=structureId;
    let mapped=false;
    active=true;
    try{
      if(beforeCrop){
        if(prior)throw Error("Finish current crop before restoring View");
        beforeCrop();
        const geometry=rows=>rows.map(({customColor,customRadius,visible,opacity,...a})=>a);
        if(!stackSame(atomRows(),keys)||JSON.stringify(geometry(s.atoms))!==JSON.stringify(geometry(saved.atoms))||["cell","origin","manualBonds","deletedBonds","nextGroupId"].some(k=>JSON.stringify(s[k])!==JSON.stringify(saved[k])))throw Error("Crop View changed scientific structure");
      }
      const base=prior||{keys,groups:structuredClone(s.atomGroups),nextGroupId:s.nextGroupId,id,atoms:structuredClone(s.atoms)};
      apply((indices,on)=>{
        if(!Array.isArray(indices)||indices.length!==s.atoms.length||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=base.keys.length)||indices.some((i,j)=>JSON.stringify(s.atoms[j])!==JSON.stringify(base.atoms[i])))throw Error("Invalid crop identity mapping");
        const mappedKeys=indices.map(i=>base.keys[i]),newIndex=new Map(mappedKeys.map((key,i)=>[key,i]));
        const remap=entry=>{const i=newIndex.get(keys[entry?.baseIndex]);return i===undefined?null:{...entry,baseIndex:i,key:i+'|'+entry.repKey};};
        s.selectedAtoms=s.selectedAtoms.map(remap).filter(Boolean);s.primarySelection=remap(s.primarySelection)||s.selectedAtoms.at(-1)||null;
        if(s.activePivotKey){const [index,rep]=s.activePivotKey.split('|'),i=newIndex.get(keys[Number(index)]);s.activePivotKey=i===undefined?null:i+'|'+rep;}
        bindKeys(s.atoms,mappedKeys);
        s.atomGroups=structuredClone(base.groups);s.nextGroupId=base.nextGroupId;
        cropCheckpoint=on?base:null;mapped=true;
      });
      if(!mapped&&prior)throw Error("Missing crop mapping");
      if(!stackSame(s.undoStack,undo)||!stackSame(s.redoStack,redo)||structureId!==id||!!s._pqvStructureCropBackupV4!==!!cropCheckpoint)throw Error("Unexpected crop commit");
      epoch++;
    }catch(e){
      try{
        Object.assign(s,saved);if(bak)s._pqvStructureCropBackupV4=bak;else delete s._pqvStructureCropBackupV4;
        cropCheckpoint=prior;structureId=id;bindKeys(s.atoms,keys);s.undoStack=undo;s.redoStack=redo;atomEditing.setAnchor(anchor);
        writeControls();rebuild();updateHighlight();updateSelection();atomEditing.refresh();sourceAccess.historyChanged();render();epoch++;
      }catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  // Trusted legacy Frame/site actions share the existing rollback and history boundary.
  function legacyViewEdit(kind,args){
    if(isBlocked()||!cameraView)throw Error("Busy view owner");
    if(kind==="pivotMarker"){
      if(!exact(args,["visible"])||typeof args.visible!=="boolean")throw Error("Invalid pivot visibility");
      transaction(()=>{getState().config.showPivotMarker=args.visible;render();});
      return true;
    }
    // The existing Main controls are local operations, not new SDK commands.
    if(kind==="activePivot"||kind==="groupSelection"||kind==="neighborSelection"){
      const s=getState(),before=snapshot(),keys=atomRows(),oldId=structureId;
      const pivotKey=kind==="activePivot",neighbor=kind==="neighborSelection";
      if(pivotKey?(!exact(args,["key"])||typeof args.key!=="string"||(args.key!==""&&!s.displayAtoms.some(a=>a.selKey===args.key))):
        (neighbor?(!exact(args,["indices"])||!Array.isArray(args.indices)||args.indices.some(i=>!Number.isSafeInteger(i)||!s.atoms[i])):(!exact(args,["groupId"])||!Number.isSafeInteger(args.groupId)||!s.atomGroups.some(g=>g.id===args.groupId))))throw Error("Invalid local view target");
      const indices=pivotKey?[]:neighbor?[...new Set(args.indices)].sort((a,b)=>a-b):s.atoms.flatMap((a,i)=>a.groupId===args.groupId?[i]:[]);
      const displayed=indices.map(i=>s.displayAtoms.find(a=>a.baseIndex===i)).filter(Boolean);
      const expectedSelection=displayed.map(a=>({key:a.selKey,baseIndex:a.baseIndex,repKey:a.repKey}));
      const prior={key:s.activePivotKey,selected:s.pivotSelected};
      const config={...before.config,...(pivotKey&&args.key?{pivotMode:"active"}:{})};
      atomTransaction(false,()=>{
        if(pivotKey){s.activePivotKey=args.key||null;if(args.key)s.config.pivotMode="active";s.pivotSelected=true;writeControls();}
        else cameraView.selectSiteAtoms(indices);
        render();
      },()=>{
        const after=snapshot();
        return structureId===oldId&&stackSame(atomRows(),keys)&&
          ["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","camera","manualPivot"].every(k=>JSON.stringify(after[k])===JSON.stringify(before[k]))&&
          JSON.stringify(after.config)===JSON.stringify(config)&&
          (pivotKey?s.activePivotKey===(args.key||null)&&s.pivotSelected===true&&JSON.stringify(after.selectedAtoms)===JSON.stringify(before.selectedAtoms)&&JSON.stringify(after.primarySelection)===JSON.stringify(before.primarySelection):
            s.activePivotKey===prior.key&&s.pivotSelected===prior.selected&&JSON.stringify(after.selectedAtoms)===JSON.stringify(expectedSelection)&&JSON.stringify(after.primarySelection)===JSON.stringify(expectedSelection.at(-1)||null));
      });
      epoch++;return true;
    }
    const frame=kind==="objectFrame",site=kind==="siteList"||kind==="sitePivot";
    if(!frame&&!site)throw Error("Unsupported legacy view operation");
    const s=getState();
    if(!coordBound(args?.position)||frame&&(!exact(args,["position","scale","distance"])||!Number.isFinite(args.scale)||args.scale<=0||!Number.isFinite(args.distance)||args.distance<=0)||
       site&&(!exact(args,["position","indices","move"])||typeof args.move!=="boolean"||!Array.isArray(args.indices)||args.indices.some(i=>!Number.isInteger(i)||!s.atoms[i])))throw Error("Invalid legacy view operation");
    const before=snapshot(),keys=atomRows();
    atomTransaction(false,()=>{
      if(frame){s.manualPivot=args.position.slice();s.config.orthoScale=args.scale;s.camera.distance=args.distance;}
      else{
        if(kind==="siteList")cameraView.selectSiteAtoms(args.indices);
        if(args.move){s.manualPivot=args.position.slice();s.config.pivotMode="custom";}
      }
      writeControls();render();
    },()=>{
      const after=snapshot();
      return stackSame(atomRows(),keys)&&["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId"].every(k=>JSON.stringify(after[k])===JSON.stringify(before[k]))&&
        (frame||args.move?JSON.stringify(s.manualPivot)===JSON.stringify(args.position):JSON.stringify(s.manualPivot)===JSON.stringify(before.manualPivot))&&
        (frame?s.config.orthoScale===args.scale&&s.camera.distance===args.distance:JSON.stringify(s.camera)===JSON.stringify(before.camera))&&
        (kind==="siteList"?stackSame(atomEditing.selected().slice().sort((a,b)=>a-b),[...new Set(args.indices)].sort((a,b)=>a-b)):JSON.stringify(after.selectedAtoms)===JSON.stringify(before.selectedAtoms));
    });
    epoch++;return true;
  }
  // Only fixed local legacy operations may use this adapter; never register raw callbacks as commands.
  function legacyStructureEdit(kind,apply,expected=null){
    if(expected!==null&&JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error('Stale structure prepare');
    if(!["cell","group","ungroup","supercell","merge","groupStyle","demo","polyhedraDemo","interfaceAppend","interfaceReplace","preparedReplace","preparedAppend","preserveRows","subset","reorder","bond","style"].includes(kind)||typeof apply!=="function"||isBlocked())throw Error("Busy or unsupported structure owner");
    const s=getState(),before=snapshot(),keys=atomRows();
    let value;
    const replacement=["demo","polyhedraDemo","interfaceReplace","preparedReplace"].includes(kind);
    atomTransaction(["groupStyle","style"].includes(kind)?false:["demo","polyhedraDemo","interfaceAppend","interfaceReplace","preparedReplace"].includes(kind)?true:"optional",()=>{
      value=apply();
      if(replacement)structureId="legacy-panel-"+newPopoutToken();
      if(kind==="preserveRows"){if(s.atoms.length!==keys.length||s.atoms.some((a,i)=>a.symbol!==before.atoms[i].symbol))throw Error("Invalid row correspondence");bindKeys(s.atoms,keys);}
    },()=>{
      const det=s.cell?.length===3&&s.cell[0][0]*(s.cell[1][1]*s.cell[2][2]-s.cell[1][2]*s.cell[2][1])-s.cell[0][1]*(s.cell[1][0]*s.cell[2][2]-s.cell[1][2]*s.cell[2][0])+s.cell[0][2]*(s.cell[1][0]*s.cell[2][1]-s.cell[1][1]*s.cell[2][0]);
      if(!coordBound(s.origin)||!Array.isArray(s.cell)||s.cell.length!==3||!s.cell.every(coordBound)||!Number.isFinite(det)||Math.abs(det)<1e-12||!s.atoms.every(a=>atomEditing.known(a.symbol)&&coordBound(a.position))||s.atoms.length*s.config.repX*s.config.repY*s.config.repZ>2000)return false;
      if(kind==="merge"||kind==="subset"){const remaining=atomRows();if(remaining.some(k=>!keys.includes(k)))return false;}
      else if(kind==="reorder"){if(!stackSame(atomRows().slice().sort(),keys.slice().sort()))return false;}
      else if(kind==="interfaceAppend"||kind==="preparedAppend"){const now=atomRows();if(now.length<keys.length||(kind==="interfaceAppend"&&now.length===keys.length)||!stackSame(now.slice(0,keys.length),keys)||JSON.stringify(s.atoms.slice(0,keys.length))!==JSON.stringify(before.atoms))return false;}
      else if(kind==="interfaceReplace"||kind==="preparedReplace"){if(!s.atoms.length||atomRows().some(k=>keys.includes(k)))return false;}
      else if(kind==="demo"||kind==="polyhedraDemo"){if(s.atoms.length!==(kind==="demo"?7:40)||atomRows().some(k=>keys.includes(k)))return false;}
      else if(kind!=="supercell"&&!stackSame(atomRows(),keys))return false;
      if(kind==="groupStyle"&&JSON.stringify(s.atoms)!==JSON.stringify(before.atoms))return false;
      return true;
    });
    epoch++;return value;
  }
  // Settings-only transaction on an already loaded scientific source.
  function sourceViewEdit(apply,expected,selectionAndGroup=false){
    if(!hasSource()||!sourceCanWrite()||JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error("Busy or stale source View");
    const s=getState(),before=snapshot(),keys=atomRows(),volumes=s.volumes.slice(),fields=s.fields.slice(),id=structureId;
    const geometry=rows=>rows.map(({customColor,customRadius,visible,opacity,...a})=>a);
    atomTransaction(false,apply,()=>{
      const after=snapshot();
      return structureId===id&&stackSame(atomRows(),keys)&&stackSame(s.volumes,volumes)&&stackSame(s.fields,fields)&&JSON.stringify(geometry(after.atoms))===JSON.stringify(geometry(before.atoms))&&["cell","origin","manualBonds","deletedBonds","nextGroupId",...(selectionAndGroup?[]:["atomGroups","selectedAtoms","primarySelection"])].every(k=>JSON.stringify(after[k])===JSON.stringify(before[k]))&&(!selectionAndGroup||JSON.stringify(after.atomGroups.map(({visible,opacity,...g})=>g))===JSON.stringify(before.atomGroups.map(({visible,opacity,...g})=>g)));
    },false,true);
    epoch++;return true;
  }
  function applyElementStyles(colors,radii){
    if(!elementStyleModal?.()||fatal||active||reading||gesture||typed||cropCheckpoint||blocked(true))throw Error("Busy element style owner");
    const validMap=(map,valid)=>map&&typeof map==="object"&&!Array.isArray(map)&&Object.entries(map).every(([symbol,value])=>atomEditing.known(symbol)&&valid(value));
    if(!validMap(colors,v=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v))||!validMap(radii,v=>Number.isFinite(v)&&v>0))throw Error("Invalid element style");
    transaction(()=>{
      const c=getState().config;
      c.customAtomColors={...colors};c.customAtomRadii={...radii};c.atomPreset="custom";
      getControl("atomPreset").value="custom";rebuild();render("atomPreset");
    },true);
  }
  // A time-dependent representation owns one exclusive structure session, not a second history.
  const frameFields=["atoms","cell","origin","manualBonds","deletedBonds","atomGroups","nextGroupId","selectedAtoms","primarySelection","pivotSelected","activePivotKey","manualPivot"];
  function beginFrameSession(expected){
    if(isBlocked()||hasSource()||JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error("Busy or stale frame owner");
    const s=getState(),before=captureHistory(snapshot()),token=newPopoutToken();
    frameSession={token,before,oldId:structureId,oldKeys:atomRows(),saved:Object.fromEntries(frameFields.map(k=>[k,structuredClone(s[k])])),undo:s.undoStack.slice(),redo:s.redoStack.slice(),anchor:atomEditing.getAnchor(),keys:null,symbols:null,baseColors:null};
    epoch++;return token;
  }
  function requireFrameSession(token){
    const q=frameSession,s=getState();
    if(!q||q.token!==token||fatal||active||reading||gesture||typed||cropCheckpoint||hasSource()||!stackSame(s.undoStack,q.undo)||!stackSame(s.redoStack,q.redo)||q.keys&&!stackSame(atomRows(),q.keys))throw Error("Invalid frame session");
    return q;
  }
  function refreshFrame(){writeControls();rebuild();updateHighlight();updateSelection();atomEditing.refresh();sourceAccess?.historyChanged();render();}
  function endFrameSession(token,keep=false){
    const q=requireFrameSession(token),s=getState();active=true;
    try{
      if(keep&&q.keys){
        s.atoms.forEach((a,i)=>{if(q.baseColors[i]==null)delete a.customColor;else a.customColor=q.baseColors[i];});
        s.undoStack=[...q.undo.slice(Math.max(0,q.undo.length-99)),q.before];s.redoStack=[];
      }else{
        Object.assign(s,structuredClone(q.saved));structureId=q.oldId;bindKeys(s.atoms,q.oldKeys);
        s.undoStack=q.undo;s.redoStack=q.redo;atomEditing.setAnchor(q.anchor);
      }
      frameSession=null;epoch++;refreshFrame();
    }catch(e){try{Object.assign(s,structuredClone(q.saved));structureId=q.oldId;bindKeys(s.atoms,q.oldKeys);s.undoStack=q.undo;s.redoStack=q.redo;atomEditing.setAnchor(q.anchor);frameSession=null;refreshFrame();}catch(_){fatal=true;}throw e;}
    finally{active=false;}
  }
  function checkedFrameColors(colors,n){
    if(colors===null)return;
    if(!Array.isArray(colors)||colors.length!==n||colors.some(c=>c!==null&&(typeof c!=="string"||!/^#[0-9a-f]{6}$/i.test(c))))throw Error("Invalid frame colors");
  }
  function applyFrameColors(q,s,colors){
    s.atoms.forEach((a,i)=>{const v=colors?.[i]??q.baseColors[i];if(v==null)delete a.customColor;else a.customColor=v;});
  }
  function applyStructureFrame(token,frame,colors=null,fit=false){
    const q=requireFrameSession(token),s=getState(),rows=frame?.atoms,cell=frame?.cell;
    if(!Array.isArray(rows)||!rows.length||rows.length*s.config.repX*s.config.repY*s.config.repZ>2000||rows.some(a=>!atomEditing.known(a.symbol)||!coordBound(a.position))||!Array.isArray(cell)||cell.length!==3||!cell.every(coordBound))throw Error("Invalid or oversized structure frame");
    const [a,b,c]=cell,det=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]);
    if(!Number.isFinite(det)||Math.abs(det)<1e-12)throw Error("Degenerate frame cell");
    if(q.symbols&&(rows.length!==q.symbols.length||rows.some((a,i)=>a.symbol!==q.symbols[i])))throw Error("Frame atom identity differs");
    checkedFrameColors(colors,rows.length);
    const first=!q.keys,priorCell=s.cell,priorRows=s.atoms,positions=first?null:s.atoms.map(a=>a.position),priorColors=first?null:s.atoms.map(a=>a.customColor);
    active=true;
    try{
      if(first){
        const compatible=s.atoms.length===rows.length&&rows.every((a,i)=>a.symbol===s.atoms[i].symbol);
        s.atoms=rows.map((a,i)=>{const atom={...compatible?structuredClone(s.atoms[i]):{symbol:a.symbol},position:a.position.slice()};delete atom.openmxInitialSpin;return atom;});
        if(!compatible){s.manualBonds=[];s.deletedBonds=[];}
        clearSelection();s.activePivotKey=null;s.pivotSelected=false;structureId="legacy-panel-"+newPopoutToken();
        q.keys=atomRows();q.symbols=rows.map(a=>a.symbol);q.baseColors=s.atoms.map(a=>a.customColor??null);
      }else rows.forEach((a,i)=>{s.atoms[i].position=a.position.slice();});
      s.cell=cell.map(v=>v.slice());applyFrameColors(q,s,colors);
      refreshFrame();if(first&&fit)cameraView?.apply("camera.fit",{});
      epoch++;
    }catch(e){
      if(first){active=false;try{endFrameSession(token,false);}catch(_){fatal=true;}}
      else try{s.cell=priorCell;s.atoms=priorRows;s.atoms.forEach((a,i)=>{a.position=positions[i];if(priorColors[i]===undefined)delete a.customColor;else a.customColor=priorColors[i];});refreshFrame();}catch(_){fatal=true;}
      throw e;
    }finally{active=false;}
  }
  function setFrameColors(token,colors){
    const q=requireFrameSession(token),s=getState();
    if(!q.keys)throw Error("No current frame");checkedFrameColors(colors,s.atoms.length);
    const before=s.atoms.map(a=>a.customColor);active=true;
    try{applyFrameColors(q,s,colors);rebuild();render();epoch++;}
    catch(e){try{s.atoms.forEach((a,i)=>{if(before[i]===undefined)delete a.customColor;else a.customColor=before[i];});rebuild();render();}catch(_){fatal=true;}throw e;}
    finally{active=false;}
  }
  function panelOperations(kind,panel){
    const ops=operations(kind,panel);if(!registry)return ops;
    if(kind==="control")for(const [control,id] of Object.entries({...controlSettings,...controlSettingButtons})){
      const original=registeredOperations?.get(id);
      if(!original||!panel.contains(getControl(control)))continue;
      ops.set(id,{validate:a=>{const el=getControl(control);return !!el&&panel.contains(el)&&!el.disabled&&original.validate(a);}});
    }
    if(kind==="control"&&registeredOperations?.has("polyhedra.centerStyle")){
      const op=registeredOperations.get("polyhedra.centerStyle");
      ops.set("polyhedra.centerStyle",{validate:a=>op.validate(a)&&[...panel.querySelectorAll("#polyCenterStyleEditor input[data-poly-center]")].some(el=>!el.disabled&&el.dataset.polyCenter===a.symbol&&centerFields[centerField(el)]===a.field)});
    }
    if(kind==="control"&&registeredOperations?.has("keymap.set")){
      const op=registeredOperations.get("keymap.set");
      ops.set("keymap.set",{validate:a=>op.validate(a)&&[...panel.querySelectorAll(".keymapInput[data-action]")].some(el=>!el.disabled&&el.dataset.action===a.action)});
    }
    if(kind==="control"&&registeredOperations?.has("keymap.import")){
      const op=registeredOperations.get("keymap.import");
      ops.set("keymap.import",{validate:a=>panel.contains(getControl("importKeymapFile"))&&!getControl("importKeymapFile").disabled&&op.validate(a)});
    }
    for(const [id,op] of ops)ops.set(id,{validate:op.validate,apply:(args,expected)=>{registry.executeOwned(id,args,expected);}});
    if(legacyPanelAction){const id=kind==="control"?"editCustomAtomColorsBtn":"atomVisualEditElementColors";if(panel.contains(getControl(id)))ops.set("view.elementEditor",{validate:a=>exact(a,[])&&panel.contains(getControl(id))&&!getControl(id).disabled,apply:()=>{legacyPanelAction("view.elementEditor",{});}});}
    if(kind==="selection"&&legacyPanelAction){
      for(const [button,action] of [["applySelectedAtomColorBtn","selection.color"],["clearSelectedAtomColorBtn","selection.clearColor"]])if(panel.contains(getControl(button)))ops.set(action,{
        validate:a=>panel.contains(getControl(button))&&!getControl(button).disabled&&atomEditing.selected().length>0&&(action==="selection.color"?exact(a,["color"])&&/^#[0-9a-f]{6}$/.test(a.color):exact(a,[])),
        apply:a=>{legacyPanelAction(action,a);}
      });
    }
    if(kind==="control"){
      const available=id=>{const el=getControl(id);return !!el&&panel.contains(el)&&!el.disabled;};
      if(legacyPanelAction){
        ops.set("extension.setting",{validate:a=>exact(a,["id","value"])&&extensionFields.includes(a.id)&&available(a.id)&&(!isBlocked()||!(cropActive()||hasSource())||/^(?:pqseekpath|twoD|threeDBZ|reciprocal|pqunfold|lsl)/.test(a.id)),apply:a=>{legacyPanelAction("extension.setting",a);}});
        for(const [family,buttons] of [["surface",surfaceButtons],["interface",interfaceButtons]])ops.set(family+".control",{
          validate:a=>exact(a,["action","value"])&&(Object.entries(buttons).some(([id,v])=>v===a.action&&available(id))&&a.value===null||family==="surface"&&a.action==="selectMove"&&typeof a.value==="string"&&[...panel.querySelectorAll(".surfaceSiteRow")].some(el=>el.dataset.id===a.value)||family==="interface"&&["candidate","registry"].includes(a.action)&&typeof a.value==="string"&&[...panel.querySelectorAll('input[name="'+(a.action==="candidate"?"ibCandidate":"ibRegistry")+'"]')].some(el=>el.value===a.value)),
          apply:a=>{legacyPanelAction(family+".control",a);}
        });
        for(const [action,id] of [["interface.filesA","ibFileA"],["interface.filesB","ibFileB"],["objects.files","pqcaObjImportFile"]])if(available(id))ops.set(action,{files:true,validate:a=>exact(a,["files"])&&a.files.length===1,applyAsync:(a,expected,alive)=>legacyPanelAction(action,a,alive,expected)});
        ops.set("objects.control",{validate:a=>{
          if(!exact(a,["action","id","field","value"]))return false;
          const row=[...panel.querySelectorAll(".pqcaObjectRow")].find(x=>x.dataset.id===a.id);
          if(a.action==="select")return !!row&&a.field===null&&typeof a.value==="boolean";
          if(a.action==="material")return !!row&&panel.querySelector("#pqcaObjTransformEditor")?.dataset.objectId===a.id&&
            available("pqcaObjFinish")&&(a.field==="preset"?["original","matte","gloss","metal","custom"].includes(a.value):
            ["roughness","metallic"].includes(a.field)&&Number.isFinite(a.value)&&a.value>=0&&a.value<=1);
          if(a.action==="property")return !!row&&Object.entries(objectRowFields).some(([cl,f])=>f===a.field&&row.querySelector("."+cl));
          if(["transform","reset","mesh","orbital"].includes(a.action))return !!row&&Object.entries(objectButtons).some(([id,v])=>a.action===v&&available(id))&&panel.querySelector("#pqcaObjTransformEditor")?.dataset.objectId===a.id;
          return a.id===null&&a.field===null&&(Object.entries(objectButtons).some(([id,v])=>a.action===v&&available(id))||Object.entries(objectClassButtons).some(([cl,v])=>a.action===v&&panel.querySelector("."+cl+":not(:disabled)")))&&(a.action==="add"?typeof a.value==="string"&&[...getControl("pqcaObjType").options].some(o=>o.value===a.value):a.value===null);
        },apply:a=>{legacyPanelAction("objects.control",a);}});
        if(available("pqviewerFeaturesFileInput"))ops.set("source.files",{files:true,validate:a=>exact(a,["files"])&&Array.isArray(a.files)&&a.files.length>0&&a.files.every(f=>/\.(cube|fieldcube)$/i.test(f.name)),applyAsync:(a,expected,alive)=>legacyPanelAction("source.files",a,alive,expected)});
        ops.set("source.setting",{validate:a=>exact(a,["id","value"])&&localSourceSetting(a.id)&&available(a.id),applyAsync:(a,expected,alive)=>legacyPanelAction("source.setting",a,alive,expected)});
        ops.set("crop.setting",{validate:a=>exact(a,["id","value"])&&structureCropSetting(a.id)&&available(a.id),applyAsync:(a,expected,alive)=>legacyPanelAction("crop.setting",a,alive,expected)});
        ops.set("reciprocal.control",{validate:a=>exact(a,["action"])&&Object.entries(reciprocalButtons).some(([id,action])=>action===a.action&&available(id)),applyAsync:(a,expected,alive)=>legacyPanelAction("reciprocal.control",a,alive,expected)});
        ops.set("unfolding.control",{validate:a=>exact(a,["action"])&&Object.entries(unfoldingButtons).some(([id,action])=>action===a.action&&available(id)),applyAsync:(a,expected,alive)=>legacyPanelAction("unfolding.control",a,alive,expected)});
        ops.set("unfolding.select",{validate:a=>exact(a,["rank"])&&Number.isSafeInteger(a.rank)&&[...panel.querySelectorAll("#pqunfoldCandidateList button[data-pqunfold-rank]")].some(b=>Number(b.dataset.pqunfoldRank)===a.rank),apply:a=>legacyPanelAction("unfolding.select",a)});
        ops.set("lagrange.setting",{validate:a=>exact(a,["id","value"])&&lagrangeFields.includes(a.id)&&available(a.id),applyAsync:(a,expected,alive)=>legacyPanelAction("lagrange.setting",a,alive,expected)});
        ops.set("lagrange.control",{validate:a=>exact(a,["action"])&&Object.entries(lagrangeButtons).some(([id,action])=>action===a.action&&available(id)),applyAsync:(a,expected,alive)=>legacyPanelAction("lagrange.control",a,alive,expected)});
        ops.set("userPlugin.setting",{validate:a=>exact(a,["id","value"])&&typeof a.id==="string"&&a.id.startsWith("pqv-user-")&&available(a.id)&&getControl(a.id).dataset.pqvUserSetting==="1"&&(typeof a.value==="boolean"||typeof a.value==="string"&&a.value.length<=1024||Number.isFinite(a.value)),applyAsync:(a,expected,alive)=>legacyPanelAction("userPlugin.setting",a,alive,expected)});
        ops.set("userPlugin.command",{validate:a=>exact(a,["id"])&&typeof a.id==="string"&&a.id.startsWith("pqv-user-")&&available(a.id)&&getControl(a.id).dataset.pqvUserCommand==="1",applyAsync:(a,expected,alive)=>legacyPanelAction("userPlugin.command",a,alive,expected)});
        ops.set("bader.setting",{validate:a=>exact(a,["id","value"])&&baderFields.includes(a.id)&&available(a.id),applyAsync:(a,expected,alive)=>legacyPanelAction("bader.setting",a,alive,expected)});
        ops.set("bader.control",{validate:a=>exact(a,["action"])&&Object.entries(baderButtons).some(([id,action])=>action===a.action&&available(id)),applyAsync:(a,expected,alive)=>legacyPanelAction("bader.control",a,alive,expected)});
        ops.set("source.control",{validate:a=>exact(a,["action"])&&Object.entries(sourceButtons).some(([id,action])=>action===a.action&&available(id)),applyAsync:(a,expected,alive)=>legacyPanelAction("source.control",a,alive,expected)});
        if(available("periodicIso")||available("pqviewerPeriodicIso"))ops.set("source.periodic",{validate:a=>exact(a,["value"])&&typeof a.value==="boolean",applyAsync:(a,expected,alive)=>legacyPanelAction("source.periodic",a,alive,expected)});
        if(available("pqcaMdFileInput"))ops.set("md.files",{files:true,validate:a=>exact(a,["files"])&&Array.isArray(a.files)&&a.files.length===1&&/\.md$/i.test(a.files[0].name),applyAsync:(a,expected,alive)=>legacyPanelAction("md.files",a,alive,expected)});
        if(available("pqcaMdOpen"))ops.set("md.control",{
          validate:a=>exact(a,["id","value"])&&available(a.id)&&(mdButtons.includes(a.id)?a.value===null:mdFields.includes(a.id)&&(typeof a.value==="boolean"||typeof a.value==="string"||Number.isFinite(a.value))),
          matchRevision:(expected,current)=>frameSession?expected.structureId===current.structureId&&expected.revision<=current.revision&&expected.stateEpoch<=current.stateEpoch:JSON.stringify(expected)===JSON.stringify(current),
          apply:a=>{legacyPanelAction("md.control",a);}
        });
        if(available("loadXYZ"))ops.set("io.files",{files:true,validate:a=>exact(a,["files"])&&Array.isArray(a.files),applyAsync:(a,expected,alive)=>legacyPanelAction("io.files",a,alive,expected)});
        for(const [id,action] of Object.entries({...asyncButtons,...clipboardButtons}))if(available(id))ops.set(action,{
          blob:action.startsWith("clipboard."),validate:a=>available(id)&&exact(a,[]),
          applyAsync:(a,expected,alive)=>legacyPanelAction(action,a,alive,expected)
        });
        if(available("interactionMode"))ops.set("view.mode",{
          validate:a=>available("interactionMode")&&exact(a,["value"])&&["navigate","select","grab","rotate"].includes(a.value),
          apply:a=>{legacyPanelAction("view.mode",a);}
        });
        if(available("togglePivotMarkerBtn"))ops.set("view.pivotMarker",{validate:a=>exact(a,[])&&available("togglePivotMarkerBtn"),apply:()=>{legacyPanelAction("view.pivotMarker",{});}});
        for(const [id,action] of Object.entries(networkButtons))ops.set("analysis."+action,{validate:a=>exact(a,[])&&available(id),apply:()=>{legacyPanelAction("analysis."+action,{});}});
        for(const [id,type] of Object.entries(networkFields))ops.set("analysis.networkSetting."+id,{validate:a=>available(id)&&exact(a,["value"])&&(type==="boolean"?typeof a.value==="boolean":Number.isFinite(a.value)),apply:a=>{legacyPanelAction("analysis.networkSetting."+id,a);}});
        for(const [id,action] of Object.entries(recommendationButtons))ops.set("analysis.recommend."+action,{
          validate:a=>exact(a,[])&&available(id),apply:()=>{legacyPanelAction("analysis.recommend."+action,{});}
        });
        for(const id of recommendationFields)ops.set("analysis.recommendSetting."+id,{
          validate:a=>available(id)&&exact(a,["value"])&&(id==="polyCenterCandidateSelect"?typeof a.value==="string"&&[...getControl(id).options].some(o=>o.value===a.value):Number.isFinite(a.value)),
          apply:a=>{legacyPanelAction("analysis.recommendSetting."+id,a);}
        });
        for(const [id,action] of Object.entries(ioButtons))if(available(id))ops.set("io."+action,{
          validate:a=>available(id)&&exact(a,[]),
          apply:()=>{legacyPanelAction("io."+action,{});}
        });
        if(getControl("fpLoadedList")&&panel.contains(getControl("fpLoadedList")))ops.set("io.fileCheck",{
          validate:a=>exact(a,["key","value"])&&typeof a.key==="string"&&typeof a.value==="boolean"&&[...panel.querySelectorAll("#fpLoadedList input[data-fp-key]")].some(el=>!el.disabled&&el.dataset.fpKey===a.key),
          apply:a=>{legacyPanelAction("io.fileCheck",a);}
        });
        for(const id of Object.keys(ioSettings))if(available(id))ops.set("io.setting."+id,{
          validate:a=>available(id)&&exact(a,["value"])&&ioValue(id,a.value),
          apply:a=>{legacyPanelAction("io.setting."+id,a);}
        });
      }
      if(legacyPanelAction)for(const [button,[action,rules]] of Object.entries(structureActions))if(available(button))ops.set("structure."+action,{
        validate:a=>available(button)&&validStructureArgs(rules,a)&&Object.keys(rules).every(available),
        apply:(a,expected)=>{if(JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error("Stale structure operation");legacyPanelAction(action,a);}
      });
      if(cameraView&&available("activeAtomSelect"))ops.set("pivot.choose",{
        validate:a=>available("activeAtomSelect")&&exact(a,["key"])&&typeof a.key==="string"&&(a.key===""||getState().displayAtoms.some(v=>v.selKey===a.key)),
        apply:(a,expected)=>{if(JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error("Stale active pivot");const el=getControl("activeAtomSelect"),old=el.value;el.value=a.key;try{legacyViewEdit("activePivot",a);}catch(e){el.value=old;throw e;}}
      });
      if(legacyPanelAction&&getControl("atomGroupVisibilityBox")&&panel.contains(getControl("atomGroupVisibilityBox")))ops.set("structure.groupStyle",{
        validate:a=>exact(a,["groupId","field","value"])&&Number.isSafeInteger(a.groupId)&&getState().atomGroups.some(g=>g.id===a.groupId)&&
          (a.field==="visible"?typeof a.value==="boolean":a.field==="opacity"&&Number.isFinite(a.value))&&
          [...panel.querySelectorAll("#atomGroupVisibilityBox input[data-pqca-group-id]")].some(el=>!el.disabled&&Number(el.dataset.pqcaGroupId)===a.groupId&&el.dataset.pqcaGroupField===a.field),
        apply:(a,expected)=>{if(JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error("Stale group style");legacyPanelAction("groupStyle",a);}
      });
      const latticeDelta=a=>getState().cell[["a","b","c"].indexOf(a.axis)].map(v=>v*a.cells);
      const duplicate=registeredOperations?.get("builder.duplicateOffset");
      if(duplicate&&available("duplicateLatticeBtn"))ops.set("builder.lattice",{
        validate:a=>available("duplicateLatticeBtn")&&exact(a,["axis","cells"])&&["a","b","c"].includes(a.axis)&&Number.isFinite(a.cells)&&duplicate.validate({delta:latticeDelta(a)}),
        apply:(a,expected)=>{registry.executeOwned("builder.duplicateOffset",{delta:latticeDelta(a)},expected);}
      });
      if(cameraView&&available("selectAtomGroupBtn"))ops.set("builder.selectGroup",{
        validate:a=>available("selectAtomGroupBtn")&&exact(a,["groupId"])&&Number.isSafeInteger(a.groupId)&&getState().atomGroups.some(g=>g.id===a.groupId),
        apply:(a,expected)=>{if(JSON.stringify(expected)!==JSON.stringify(readRevision()))throw Error("Stale group selection");legacyViewEdit("groupSelection",a);}
      });
    }
    return ops;
  }
  return Object.freeze({readRevision,isBlocked,operations:panelOperations,atomRows:atomEditing?atomRows:null,
    frameActive:()=>!!frameSession,sourceActive:hasSource,sourceViewEdit,selectionBlocked,captureHistory,restoreHistoryAtoms,restoreHistoryExtras,connectCommands,applyElementStyles,readStructureFiles,beginFrameSession,applyStructureFrame,setFrameColors,endFrameSession,canStartGesture,beginGesture,previewGesture,finishGesture,beginTyped,finishTyped,cancelTyped,typedActive:()=>!!typed,typedHistoryAllowed:()=>!typed||(typedTerminal&&active),previewCamera,canStartCamera,sourceCanWrite,sourceBusy,sourceStamp,readSource,clearSource,legacyStructureEdit,legacyViewEdit,previewStructureCrop,cropActive,cropBaseKeys:()=>cropCheckpoint?.keys.slice()??null,cropBaseGroups:()=>cropCheckpoint?structuredClone(cropCheckpoint.groups):null,cameraBlocked});
}
// Pair the trusted source and its exact clone before the original sanitization removes nodes.
// Tokens identify registered presentation operations, not caller-provided selectors or paths.
export function registerPanelFolds(srcPanel,clone,state){
  const map=new Map(),a=[srcPanel,...srcPanel.querySelectorAll("*")],b=[clone,...clone.querySelectorAll("*")];
  if(a.length!==b.length)throw Error("Panel clone structure mismatch");
  for(let i=1;i<a.length;i++){
    const x=a[i],y=b[i];
    if(x.tagName!==y.tagName)throw Error("Panel clone tag mismatch");
    const kind=x.tagName==="DETAILS"?"details":x.classList.contains("grp")?"group":null;
    if(!kind)continue;
    const token=newPopoutToken();y.dataset.pqcaFold=token;map.set(token,{node:x,kind});
  }
  state.folds=map;
}
// Same-origin trusted source clone is parent-owned; never interpret child-supplied HTML or selectors.
export function openLegacyPanel({local=window,kind,srcPanel,features,owner,copyStyles,renderClone,syncClone,searchApply,onClose,status}){
  if(!["control","selection"].includes(kind)||!srcPanel||owner.isBlocked()&&!owner.frameActive()&&!(owner.sourceActive()&&!owner.selectionBlocked())&&!(owner.cropActive()&&!owner.selectionBlocked()))return null;
  const token=newPopoutToken(),url=new URL("panel-"+kind+".html",local.location.href);
  url.hash=token;
  const peer=local.open(url.href,"_blank",features);
  if(!peer||peer===local)return null;
  const origin=local.location.origin,state={clone:null,folds:new Map()};
  let root=null,initialized=false,timer=null,host;
  function samePage(){try{return !peer.closed&&peer.location.origin===origin&&peer.location.pathname===url.pathname&&peer.location.hash===url.hash;}catch(_){return false;}}
  function cleanup(){local.clearInterval(timer);onClose(peer);}
  function syncAtomRows(rev){
    if(kind!=="selection"||!owner.atomRows||root.dataset.pqcaAtomDraft)return;
    const src=srcPanel.querySelector("#atomVisualList"),dst=state.clone?.querySelector("#atomVisualList");
    if(!src||!dst)return;
    const keys=owner.atomRows(),rows=[...src.querySelectorAll("tr[data-index]")];
    if(rows.length!==keys.length||rows.some((r,i)=>Number(r.dataset.index)!==i))throw Error("Original atom row mismatch");
    const signature=JSON.stringify([keys,src.innerHTML]);
    if(state.atomSignature!==signature||dst.querySelectorAll("tr[data-index]").length!==keys.length){
      const scroll=dst.scrollTop,left=dst.scrollLeft;dst.replaceChildren(...[...src.childNodes].map(n=>n.cloneNode(true)));dst.scrollTop=scroll;dst.scrollLeft=left;state.atomSignature=signature;
    }
    [...dst.querySelectorAll("tr[data-index]")].forEach((row,i)=>{if(row.dataset.pqcaAtom!==keys[i])row.dataset.pqcaAtom=keys[i];if(row.dataset.pqcaRevision!==rev)row.dataset.pqcaRevision=rev;});
  }
  function syncDynamicSettings(rev){
    // Copy only the existing parent-generated controls, never child markup.
    const src=srcPanel.querySelector("#polyCenterStyleEditor"),dst=state.clone?.querySelector("#polyCenterStyleEditor");
    if(src&&dst){
      const inputs=n=>[...n.querySelectorAll("input[data-poly-center]")];
      const key=el=>el.dataset.polyCenter+":"+centerField(el);
      const signature=n=>JSON.stringify(inputs(n).map(key));
      if(!dst.querySelector("[data-pqca-setting-draft]")&&signature(src)!==signature(dst))dst.replaceChildren(...[...src.childNodes].map(n=>n.cloneNode(true)));
      const originals=new Map(inputs(src).map(el=>[key(el),el]));
      for(const el of inputs(dst)){
        const original=originals.get(key(el));
        if(!el.dataset.pqcaSettingDraft&&original){el.value=original.value;el.disabled=original.disabled;el.dataset.pqcaRevision=rev;}
      }
    }
    for(const id of ["pqvStructureExportCount","pqvStructureExportStatus","pqvStructureExportDownload"]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);
      if(a&&b){if(a.textContent!==b.textContent)b.textContent=a.textContent;b.hidden=a.hidden;if(id==="pqvStructureExportDownload")b.disabled=a.disabled;}
    }
    for(const id of ["pqcaMdPlayPause","pqcaMdFrame"]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);
      if(a&&b){if(id==="pqcaMdFrame"){b.max=a.max;if(b!==b.ownerDocument.activeElement)b.value=a.value;}else if(a.textContent!==b.textContent)b.textContent=a.textContent;}
    }
    // Reconcile parent-generated dynamic regions without overwriting editor drafts.
    for(const id of ["pqcaObjectList","pqcaObjTransformEditor","surfaceSiteList","ibCandidates","ibRegistryBox","pqunfoldCandidateList"]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);if(!a||!b)continue;
      if(b.contains(b.ownerDocument.activeElement)&&b.ownerDocument.activeElement.matches("input,textarea,select")||id==="pqcaObjTransformEditor"&&root.dataset.pqcaObjectDraft)continue;
      const sig=n=>JSON.stringify([n.innerHTML,n.dataset.objectId,[...n.querySelectorAll("input,select,textarea")].map(e=>[e.value,e.checked])]);
      const signature=sig(a);
      if(state["extension:"+id]!==signature){
        b.replaceChildren(...[...a.childNodes].map(n=>n.cloneNode(true)));b.dataset.objectId=a.dataset.objectId||"";
        const originals=[...a.querySelectorAll("input,select,textarea")],copies=[...b.querySelectorAll("input,select,textarea")];
        originals.forEach((e,i)=>{copies[i].value=e.value;if(e.type==="checkbox"||e.type==="radio")copies[i].checked=e.checked;});
        state["extension:"+id]=signature;
      }
    }
    for(const id of ["surfaceRotationCandidate","surfaceSelectedSite","surfaceTopTermination","surfaceBottomTermination","adsMolAnchor","lagrangeFieldSelect","lagrangeClipVolumeSelect","lagrangePairSelect","lagrangeIntegralSourceSelect","lagrangeIntegralQuantity","baderSource","baderIntegrationSource","baderBasin","baderIntegralField","baderKineticField"]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);if(a?.tagName==="SELECT"&&b?.tagName==="SELECT"&&!b.dataset.pqcaSettingDraft){if(a.innerHTML!==b.innerHTML)b.replaceChildren(...[...a.childNodes].map(n=>n.cloneNode(true)));if(a.value!==b.value)b.value=a.value;}
    }
    for(const id of ["ibSourceBlockA","ibSourceBlockB","ibPatternWrapA","ibPatternWrapB","adsMolBox"]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);if(!a||!b)continue;
      for(const cl of ["ibShowSourceCurrent","ibShowSourcePaste","ibShowSourceFile","ibShowSourcePreset","ibShowCustomPattern","atomMode"])b.classList.toggle(cl,a.classList.contains(cl));
    }
    for(const id of ["ibFileStatusA","ibFileStatusB","ibStatus","ibNegfStatus","adsMolStatus","surfaceBuilderStatus","surfaceMatrixInfo","surfaceCellMessage","surfaceTerminationTable","pqcaObjStatus","ngStatus","ngHistogram","ngSelectionInfo","lslStatus","lslOutput","reciprocalUnifiedStatus","pqseekpathStatus","twoDDetectedStatus","twoDBZStatus","threeDBZStatus","twoDKPathPreview","twoDMeshStatus","pqunfoldStatus","lagrangeStatus","lagrangeIntegralStatus","baderStatus","baderMeshStatus","baderTotals","baderRows","baderSliceStatus","baderCPStatus","baderPathStatus","baderLPStatus","baderCPRows","baderPathRows","baderLPRows","baderIntegralStatus","baderSurfaceStatus","baderIntegralRows","baderSurfaceRows"]){const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);if(a&&b&&a.textContent!==b.textContent)b.replaceChildren(...[...a.childNodes].map(n=>n.cloneNode(true)));}
    for(const id of Object.keys(baderButtons)){const a=srcPanel.querySelector('#'+id),b=state.clone?.querySelector('#'+id);if(a&&b)b.disabled=a.disabled;}
    const bs=srcPanel.querySelector('#baderSliceCanvas'),bd=state.clone?.querySelector('#baderSliceCanvas');if(bs&&bd){bd.style.display=bs.style.display;if(bs.style.display!=='none'&&bs.width&&bs.height&&(bs.dataset.baderSliceRevision!==bd.dataset.baderSliceRevision||!bd.dataset.baderSliceCopied)){bd.width=bs.width;bd.height=bs.height;bd.getContext('2d').drawImage(bs,0,0);bd.dataset.baderSliceRevision=bs.dataset.baderSliceRevision||'';bd.dataset.baderSliceCopied='1';}}
    for(const id of ["pqseekpathOutput","reciprocalUnifiedOutput","pqunfoldOutput"]){const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);if(a&&b&&b!==b.ownerDocument.activeElement&&a.value!==b.value)b.value=a.value;}
    for(const b of state.clone.querySelectorAll("#pqunfoldCandidateList button[data-pqunfold-rank]"))b.dataset.pqcaRevision=rev;
    for(const cl of Object.keys(objectClassButtons)){const a=srcPanel.querySelector("."+cl),b=state.clone?.querySelector("."+cl);if(a&&b)b.disabled=a.disabled;}
    const pivotButton=srcPanel.querySelector("#togglePivotMarkerBtn"),clonePivot=state.clone?.querySelector("#togglePivotMarkerBtn");
    if(pivotButton&&clonePivot&&clonePivot.textContent!==pivotButton.textContent)clonePivot.textContent=pivotButton.textContent;
    const keymaps=new Map([...srcPanel.querySelectorAll(".keymapInput[data-action]")].map(el=>[el.dataset.action,el]));
    for(const el of state.clone.querySelectorAll(".keymapInput[data-action]")){
      const original=keymaps.get(el.dataset.action);
      if(original&&!el.dataset.pqcaSettingDraft){el.value=original.value;el.dataset.pqcaRevision=rev;}
    }
    for(const id of ["polyGroupFilter","atomGroupSelect","activeAtomSelect","polyCenterCandidateSelect"]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);
      if(a&&b&&!b.dataset.pqcaSettingDraft&&!(id==="atomGroupSelect"&&root.dataset.pqcaBuilderDraft)){
        if(a.innerHTML!==b.innerHTML)b.replaceChildren(...[...a.childNodes].map(n=>n.cloneNode(true)));
        if(id==="activeAtomSelect"){b.value=a.value;b.dataset.pqcaRevision=rev;}
      }
    }
    const gs=srcPanel.querySelector("#atomGroupVisibilityBox"),gd=state.clone?.querySelector("#atomGroupVisibilityBox");
    if(gs&&gd){
      const inputs=n=>[...n.querySelectorAll("input[data-pqca-group-id]")],key=el=>el.dataset.pqcaGroupId+":"+el.dataset.pqcaGroupField;
      const signature=n=>JSON.stringify([n.textContent,inputs(n).map(key)]);
      if(!gd.querySelector("[data-pqca-setting-draft]")&&signature(gs)!==signature(gd))gd.replaceChildren(...[...gs.childNodes].map(n=>n.cloneNode(true)));
      const originals=new Map(inputs(gs).map(el=>[key(el),el]));
      for(const el of inputs(gd)){const original=originals.get(key(el));if(original&&!el.dataset.pqcaSettingDraft){if(el.type==="checkbox")el.checked=original.checked;else el.value=original.value;el.dataset.pqcaRevision=rev;}}
    }
    const fs=srcPanel.querySelector("#fpLoadedList"),fd=state.clone?.querySelector("#fpLoadedList");
    if(fs&&fd){
      const inputs=n=>[...n.querySelectorAll("input[data-fp-key]")];
      const signature=n=>JSON.stringify([n.textContent,inputs(n).map(el=>el.dataset.fpKey)]);
      if(!fd.querySelector("[data-pqca-setting-draft]")&&signature(fs)!==signature(fd))fd.replaceChildren(...[...fs.childNodes].map(n=>n.cloneNode(true)));
      const originals=new Map(inputs(fs).map(el=>[el.dataset.fpKey,el]));
      for(const el of inputs(fd)){const original=originals.get(el.dataset.fpKey);if(original&&!el.dataset.pqcaSettingDraft){el.checked=original.checked;el.dataset.pqcaRevision=rev;}}
    }
    for(const id of ["pqviewerFieldOpacity","pqviewerFieldSolidColor","pqviewerFieldScale","pqviewerFieldStride"]){
      const original=srcPanel.querySelector("#"+id),el=state.clone.querySelector("#"+id);
      const row=el?.closest("[data-pqv-glyph-style]");
      if(original&&row&&!row.querySelector("[data-pqca-setting-draft]")&&el.value!==original.value)el.value=original.value;
    }
    syncGlyphAppearance(state.clone);
    // Crop domains change with the owner coordinate system; cloned ranges must follow.
    for(const el of state.clone.querySelectorAll("#pqvCropPanel input[type=range][id]")){
      if(el.dataset.pqcaSettingDraft)continue;
      const original=srcPanel.querySelector("#"+el.id);
      if(!original)continue;
      for(const k of ["min","max","step","value"])if(el[k]!==original[k])el[k]=original[k];
      el.dataset.pqcaRevision=rev;
    }
    const ownerCropStatus=srcPanel.querySelector("#pqvCropStatus");
    const cloneCropStatus=state.clone.querySelector("#pqvCropStatus");
    if(ownerCropStatus&&cloneCropStatus&&ownerCropStatus.textContent!==cloneCropStatus.textContent){
      cloneCropStatus.textContent=ownerCropStatus.textContent;
    }
    for(const [slider,id] of Object.entries(settingSliders)){
      const original=srcPanel.querySelector("#"+id),el=state.clone?.querySelector("#"+slider);
      if(original&&el&&!el.dataset.pqcaSettingDraft){el.value=original.value;el.dataset.pqcaRevision=rev;}
    }
  }
  function stamp(){
    // Keep the complete owner signature; publish only changed revision attributes.
    const rev=JSON.stringify(owner.readRevision());if(root.dataset.pqcaRevision!==rev)root.dataset.pqcaRevision=rev;
    if(kind==="selection"&&!root.dataset.pqcaCoordDraft&&root.dataset.pqcaCoordRevision!==rev)root.dataset.pqcaCoordRevision=rev;
    if(kind==="selection"&&!root.dataset.pqcaColorDraft){
      for(const id of selectedColorFields){const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);if(a&&b)b.value=a.value;}
      root.dataset.pqcaColorRevision=rev;
    }
    if(kind==="control"&&!root.dataset.pqcaBuilderDraft&&root.dataset.pqcaBuilderRevision!==rev)root.dataset.pqcaBuilderRevision=rev;
    syncAtomRows(rev);
    if(kind==="control")syncDynamicSettings(rev);
    for(const id of [...Object.keys(displayRules),...(kind==="control"?[...Object.keys(controlSettings),...u6Settings,...baderFields]:[])]){
      const a=srcPanel.querySelector("#"+id),b=state.clone?.querySelector("#"+id);
      if(a&&b&&!b.dataset.pqcaSettingDraft){
        // Reconcile a completed or rejected setting even while it still has focus.
        if(kind==="control"&&(own(controlSettings,id)||u6Settings.includes(id)||baderFields.includes(id))){if(a.type==="checkbox")b.checked=a.checked;else if(b.value!==a.value)b.value=a.value;}
        if(b.dataset.pqcaRevision!==rev&&(a.type==="checkbox"?a.checked===b.checked:a.value===b.value))b.dataset.pqcaRevision=rev;
      }
    }
  }
  function syncSearch(){
    if(kind!=="control"||!searchApply||!state.clone)return;
    const src=srcPanel.querySelector("#controlSearchInput"),dst=state.clone.querySelector("#controlSearchInput");
    if(!src||!dst||root.dataset.pqcaSearchDraft)return;
    if(state.searchQuery!==src.value||dst.value!==src.value){
      dst.value=src.value;if(src.value.trim())setControlSearchOpen(state.clone,true);searchApply(state.clone);state.searchQuery=src.value;
    }
  }
  const operations=owner.operations(kind,srcPanel);
  if(kind==="control"&&searchApply)operations.set("panel.search",{
    validate:a=>exact(a,["query"])&&typeof a.query==="string"&&!!srcPanel.querySelector("#controlSearchInput"),
    apply:a=>{
      const src=srcPanel.querySelector("#controlSearchInput");
      src.value=a.query;if(a.query.trim())setControlSearchOpen(srcPanel,true);searchApply(srcPanel);
      // Keep newer input typed while the previous query was in flight.
      searchApply(state.clone);state.searchQuery=state.clone.querySelector("#controlSearchInput").value;
    }
  });
  operations.set("panel.fold",{validate:a=>exact(a,["key","kind","open"])&&typeof a.key==="string"&&typeof a.open==="boolean"&&
    state.folds.get(a.key)?.kind===a.kind&&srcPanel.contains(state.folds.get(a.key).node),apply:a=>{
      const {node,kind}=state.folds.get(a.key);
      if(kind==="details")node.open=a.open;else{node.classList.toggle("grpCollapsed",!a.open);const b=node.querySelector(":scope > h4 .grpToggle");if(b)b.textContent=a.open?"−":"+";}
    }});
  if(kind==="control")operations.set("panel.collapseAll",{validate:a=>exact(a,[])&&!!srcPanel.querySelector("#collapseAll"),apply:()=>{
    for(const g of srcPanel.querySelectorAll(".grp")){g.classList.add("grpCollapsed");const b=g.querySelector(".grpToggle");if(b)b.textContent="+";}
    for(const d of srcPanel.querySelectorAll(".foldTab"))d.open=false;
    syncClone(srcPanel,state.clone,state);
  }});
  operations.set("panel.refresh",{validate:a=>exact(a,[])&&initialized&&samePage(),apply:()=>{renderClone(peer,srcPanel,root,state);state.atomSignature=null;state.searchQuery=undefined;stamp();syncSearch();}});
  host=createPopoutHost({local,peer,origin,kind,token,operations,readRevision:owner.readRevision,
    isBlocked:action=>!samePage()||owner.isBlocked()&&!(!owner.selectionBlocked()&&(owner.frameActive()&&(action==="md.control"||action==="md.files"||mdSceneDisplay.has(action)||action==="appearance.structureOpacity")||owner.sourceActive()&&!owner.cropActive()&&["source.periodic","source.files","source.control","source.setting","io.files","io.exportView","lagrange.setting","lagrange.control"].includes(action)||owner.cropActive()&&["crop.setting","io.exportView"].includes(action)||(owner.cropActive()||owner.sourceActive())&&!owner.sourceBusy()&&["reciprocal.control","unfolding.control","unfolding.select","analysis.localSymmetry","extension.setting","userPlugin.command"].includes(action)||(owner.frameActive()||owner.sourceActive()||owner.cropActive())&&["panel.fold","panel.refresh","panel.collapseAll","panel.search","atom.pick","selection.clear"].includes(action))),onClose:cleanup});
  timer=local.setInterval(()=>{
    if(peer.closed){host.dispose();return;}
    if(!host.ready)return;
    if(!samePage()){host.dispose();return;}
    try{
      if(!initialized){
        root=peer.document.getElementById("pqcaPopoutRoot");
        if(!root)throw Error("Original panel root missing");
        copyStyles(peer.document);renderClone(peer,srcPanel,root,state);stamp();syncSearch();initialized=true;
      }else if(peer.document.getElementById("pqcaPopoutLiveSync")?.checked&&(!owner.isBlocked()||owner.frameActive()||(owner.sourceActive()||owner.cropActive())&&!owner.selectionBlocked())){
        // Lifecycle changes can add or remove entire plugin groups after the popup opens.
        if(kind==="control"&&!root.dataset.pqcaBuilderDraft&&!root.dataset.pqcaObjectDraft&&!root.dataset.pqcaSearchDraft&&!state.clone.querySelector("[data-pqca-setting-draft]")&&!state.clone.ownerDocument.activeElement?.matches("input,select,textarea")){
          const signature=panel=>[...panel.querySelectorAll(".grp[id],details.foldTab[id]")].map(n=>n.id).sort().join("|");
          if(signature(srcPanel)!==signature(state.clone)){renderClone(peer,srcPanel,root,state);state.atomSignature=null;state.searchQuery=undefined;stamp();syncSearch();return;}
        }
        const draftIds=kind==="selection"?[...(root.dataset.pqcaCoordDraft?Object.values(coordFields).flat():[]),...(root.dataset.pqcaColorDraft?selectedColorFields:[])]:kind==="control"&&root.dataset.pqcaBuilderDraft?builderFields:[];
        if(kind==="control"&&root.dataset.pqcaObjectDraft)draftIds.push(...[...state.clone.querySelectorAll("#pqcaObjTransformEditor input[id],#pqcaObjTransformEditor select[id]")].map(el=>el.id));
        const draft=draftIds.map(id=>{const el=state.clone.querySelector("#"+id);return [id,el?.value,el?.type==="checkbox"?el.checked:null];});
        const settingDrafts=kind==="control"?[...state.clone.querySelectorAll("[data-pqca-setting-draft]")].map(el=>[el,controlSettingValue(el),el.value]):[];
        const searchDraft=root.dataset.pqcaSearchDraft?state.clone.querySelector('#controlSearchInput')?.value:undefined;
        syncClone(srcPanel,state.clone,state);
        if(searchDraft!==undefined)state.clone.querySelector('#controlSearchInput').value=searchDraft;
        for(const [el,value,raw] of settingDrafts){if(el.type==="checkbox")el.checked=value;else el.value=raw;}
        for(const [id,value,checked] of draft){const e=state.clone.querySelector("#"+id);if(e&&value!==undefined&&e.value!==value)e.value=value;if(e&&checked!==null)e.checked=checked;}stamp();syncSearch();
      }
    }catch(e){status("Panel synchronization failed: "+e.message);host.dispose();}
  },350);
  return peer;
}
export function startLegacyPanelClient(local=window){
  const kind=local.location.pathname.endsWith("panel-control.html")?"control":"selection";
  const token=local.location.hash.slice(1),root=local.document.getElementById("pqcaPopoutRoot");
  if(!root||!local.opener)return;
  let refresh=false,timer=null,client,inFlight=null,pendingModifier=null;const queued=[];
  let ownChain=null;
  const dispose=()=>{inFlight?.reject?.(Error("Panel closed"));local.clearInterval(timer);root.removeEventListener("focusout",releaseU6Draft);root.removeEventListener("input",input);root.removeEventListener("change",change);root.removeEventListener("click",click);root.removeEventListener("keydown",keydown);root.removeEventListener("keyup",keyup);local.document.getElementById("pqcaPopoutRefreshBtn")?.removeEventListener("click",refreshClick);local.document.removeEventListener("keydown",searchShortcut);};
  client=createPopoutClient({local,peer:local.opener,origin:local.location.origin,kind,token,
    onClose:dispose,onAck:a=>{
      if(inFlight?.action.startsWith("coordinate.")||inFlight?.action==="panel.refresh"){if(a.code==="COMMITTED")delete root.dataset.pqcaCoordDraft;}
      if(inFlight?.action.startsWith("atom.")||inFlight?.action==="panel.refresh")delete root.dataset.pqcaAtomDraft;
      if(["selection.color","selection.clearColor","panel.refresh"].includes(inFlight?.action)&&a.code==="COMMITTED")delete root.dataset.pqcaColorDraft;
      if(inFlight?.action.startsWith("builder.")||(inFlight?.action.startsWith("structure.")&&inFlight.action!=="structure.groupStyle")||inFlight?.action==="panel.refresh"){if(a.code==="COMMITTED")delete root.dataset.pqcaBuilderDraft;}
      if(inFlight?.setting&&!queued.some(q=>q.setting===inFlight.setting)){delete inFlight.setting.dataset.pqcaSettingDraft;delete inFlight.setting.dataset.pqcaRevision;}
      if(inFlight?.action==="panel.search"&&!queued.some(q=>q.action==="panel.search"))delete root.dataset.pqcaSearchDraft;
      if(inFlight?.action==="objects.control"||inFlight?.action==="panel.refresh")delete root.dataset.pqcaObjectDraft;
       if(inFlight?.action==="keymap.import"&&a.code!=="COMMITTED")local.alert("Keymap import failed: "+a.code);
      if(inFlight?.resolve){
        if(a.code==="COMMITTED"&&a.blob)inFlight.resolve(a.blob);else inFlight.reject(Error(a.code));
      }else if(inFlight?.async&&a.code!=="COMMITTED")local.alert("Operation failed: "+a.code);
      if(inFlight?.chain&&a.code==="COMMITTED"&&a.revision&&a.revision.structureId===inFlight.sentRevision.structureId){
        const keys=new Set(ownChain&&revisionKey(ownChain.latest)===revisionKey(inFlight.sentRevision)?ownChain.keys:[]);
        keys.add(revisionKey(inFlight.sentRevision));keys.add(revisionKey(inFlight.revision));
        // Bound the chain to the current visible snapshot and this session's own ACKs.
        ownChain={keys:new Set([...keys].slice(-64)),latest:a.revision};
      }else if(inFlight)ownChain=null;
      inFlight=null;
      if(refresh){refresh=false;if(a.code==="COMMITTED")queued.unshift({action:"panel.refresh",args:{},revision:null});}pump();
    }});
  function beginAsync(action,args={},files=null,completion=null){
    if(inFlight||queued.length)return false;
    let revision;try{revision=JSON.parse(root.dataset.pqcaRevision);}catch(_){return false;}
    const sent=files?client.filesAt(revision,action,files):client.asyncAt(revision,action,args);
    if(sent)inFlight={action,async:true,...completion};
    return sent;
  }
  function copyCommitted(action){
    let resolve,reject;
    const blob=new Promise((yes,no)=>{resolve=yes;reject=no;});
    if(!beginAsync(action,{},null,{resolve,reject})){local.alert("Panel busy or stale");return;}
    let write;
    try{
      if(local.ClipboardItem&&local.navigator.clipboard?.write)write=local.navigator.clipboard.write([new local.ClipboardItem({"text/plain":blob})]);
      else write=blob.then(async b=>local.navigator.clipboard.writeText(await b.text()));
    }catch(e){write=Promise.reject(e);}
    Promise.resolve(write).catch(async()=>{
      try{
        const value=await blob;
        if(action==="clipboard.network"||action==="clipboard.localSymmetry"){local.alert("Copy failed; select the report text manually.");return;}
        const url=local.URL.createObjectURL(value),a=local.document.createElement("a");
        a.href=url;a.download=action==="clipboard.xyz"?"pqviewer_structure.xyz":action==="clipboard.interface"?"interface_report.txt":action==="clipboard.negf"?"negf_report.txt":"openmx_MD.Fixed.XYZ.dat";
        local.document.body.append(a);a.click();a.remove();local.setTimeout(()=>local.URL.revokeObjectURL(url),1000);
      }catch(e){local.alert("Copy failed: "+e.message);}
    });
  }
  function pump(){
    if(!queued.length)return;
    const q=queued[0],expected=q.chain&&ownChain?.keys.has(revisionKey(q.revision))?ownChain.latest:q.revision;
    if(expected?client.commandAt(expected,q.action,q.args):client.command(q.action,q.args)){
      q.sentRevision=expected;inFlight=q;queued.shift();
    }
  }
  function submit(action,args,node){
    if(queued.length>=32)return false;
    let revision;try{revision=JSON.parse(node.dataset.pqcaRevision);}catch(_){return false;}
    const chain=action==="extension.setting"&&chainedSetting(args.id);
    queued.push({action,args,revision,chain,setting:kind==="control"&&(settingAction(node)||action==="extension.setting"&&u6Settings.includes(args.id))?node:null});pump();return true;
  }
  function submitSearch(){
    const el=root.querySelector("#controlSearchInput");if(!el)return;
    for(let i=queued.length-1;i>=0;i--)if(queued[i].action==="panel.search")queued.splice(i,1);
    root.dataset.pqcaSearchDraft="1";
    if(!submit("panel.search",{query:el.value},root))delete root.dataset.pqcaSearchDraft;
  }
  function input(e){if(!e.isTrusted||!root.contains(e.target))return;
    if(kind==="control"&&e.target.closest("#pqcaObjTransformEditor")){
      const el=e.target, id=el.id.match(/^pqcaObj(Uniform|Roughness|Metallic)(Range|Value)$/);
      if(id&&Number.isFinite(el.valueAsNumber)&&el.validity.valid){
        const other=root.querySelector("#pqcaObj"+id[1]+(id[2]==="Range"?"Value":"Range"));
        if(other)other.value=el.value;
      }
      if(!root.dataset.pqcaObjectDraft)root.dataset.pqcaObjectDraft=root.dataset.pqcaRevision;
    }
    if(kind==="control"&&e.target.id==="controlSearchInput"){submitSearch();return;}
    if(kind==="selection"&&selectedColorFields.includes(e.target.id)){
      root.dataset.pqcaColorDraft="1";
      if(e.target.id==="selectedAtomColor")syncSelectedColor(root,e.target.value);
    }
    if(kind==="selection"&&Object.values(coordFields).flat().includes(e.target.id))root.dataset.pqcaCoordDraft="1";
    if(kind==="selection"&&e.target.closest("tr[data-pqca-atom]"))root.dataset.pqcaAtomDraft="1";
    if(kind==="control"&&builderFields.includes(e.target.id))root.dataset.pqcaBuilderDraft="1";
    if(kind==="control"&&u6Settings.includes(e.target.id)){
      e.target.dataset.pqcaRevision=e.target.dataset.pqcaRevision||root.dataset.pqcaRevision;
      e.target.dataset.pqcaSettingDraft="1";
    }
    if(kind==="control"&&glyphStyleSetting(e.target))e.target.dataset.pqcaSettingDraft="1";
    if(kind==="control"&&settingAction(e.target)&&e.target.dataset.pqcaRevision)e.target.dataset.pqcaSettingDraft="1";
  }
  async function importKeymap(el){
    const file=el.files?.[0];el.value="";if(!file)return;
    try{
      const revision=JSON.parse(root.dataset.pqcaRevision);
      const obj=JSON.parse(await file.text());
      if(!obj||typeof obj!=="object"||Array.isArray(obj))throw Error("Invalid keymap");
      // Prepare locally; the existing bounded command and revision check own the commit.
      if(inFlight||queued.length||!client.commandAt(revision,"keymap.import",{map:obj.keymap??obj}))throw Error("Command unavailable or exceeds the existing payload limit");
      inFlight={action:"keymap.import"};
    }catch(e){local.alert("Keymap import failed: "+e.message);}
  }
  function change(e){
    if(!e.isTrusted)return;
    const el=e.target;
    if(!root.contains(el))return;
    if(kind==="control"&&el.id==="pqviewerFeaturesFileInput"){const files=Array.from(el.files||[],f=>f instanceof local.File?f:new local.File([f],f.name,{type:f.type,lastModified:f.lastModified}));el.value="";if(files.length&&!beginAsync("source.files",{},files))local.alert("Source file request unavailable");return;}
    if(kind==="control"&&["ibFileA","ibFileB","pqcaObjImportFile"].includes(el.id)){const f=el.files?.[0],action=el.id==="pqcaObjImportFile"?"objects.files":"interface.files"+el.id.at(-1);el.value="";if(f&&!beginAsync(action,{},[f instanceof local.File?f:new local.File([f],f.name,{type:f.type,lastModified:f.lastModified})]))local.alert("File request unavailable");return;}
    if(kind==="control"&&extensionFields.includes(el.id)){
      if(u6Settings.includes(el.id)){
        el.dataset.pqcaRevision=el.dataset.pqcaRevision||root.dataset.pqcaRevision;
        el.dataset.pqcaSettingDraft="1";
        if(!submit("extension.setting",{id:el.id,value:controlSettingValue(el)},el)){delete el.dataset.pqcaSettingDraft;delete el.dataset.pqcaRevision;}
      }else submit("extension.setting",{id:el.id,value:controlSettingValue(el)},root);
      return;
    }
    if(kind==="control"&&el.matches('input[name="ibCandidate"],input[name="ibRegistry"]')){submit("interface.control",{action:el.name==="ibCandidate"?"candidate":"registry",value:el.value},root);return;}
    if(kind==="control"&&el.closest(".pqcaObjectRow")){
      const field=Object.keys(objectRowFields).find(cl=>el.classList.contains(cl));if(field)submit("objects.control",{action:"property",id:el.closest(".pqcaObjectRow").dataset.id,field:objectRowFields[field],value:controlSettingValue(el)},root);return;
    }
    if(kind==="control"&&el.closest("#pqcaObjTransformEditor")){
      const editor=el.closest("#pqcaObjTransformEditor"), material=el.id.match(/^pqcaObj(Roughness|Metallic)(Range|Value)$/);
      const field=el.id==="pqcaObjFinish"?"preset":material?.[1].toLowerCase();
      if(field&&editor.dataset.objectId&&el.validity.valid)submit("objects.control",{action:"material",id:editor.dataset.objectId,field,value:controlSettingValue(el)},root);
      return;
    }
    if(kind==="control"&&structureCropSetting(el.id)){if(!beginAsync("crop.setting",{id:el.id,value:controlSettingValue(el)}))local.alert("Crop setting unavailable");return;}
    if(kind==="control"&&el.dataset.pqvUserSetting==="1"){if(!beginAsync("userPlugin.setting",{id:el.id,value:controlSettingValue(el)}))local.alert("Plugin setting unavailable");return;}
    if(kind==="control"&&baderFields.includes(el.id)){if(!beginAsync("bader.setting",{id:el.id,value:controlSettingValue(el)}))local.alert("Bader setting unavailable");return;}
    if(kind==="control"&&lagrangeFields.includes(el.id)){if(!beginAsync("lagrange.setting",{id:el.id,value:controlSettingValue(el)}))local.alert("Lagrange setting unavailable");return;}
    const glyphId=kind==="control"&&glyphStyleSetting(el);
    if(glyphId){
      const value=controlSettingValue(el);
      if((typeof value==="number"&&!Number.isFinite(value))||!beginAsync("source.setting",{id:glyphId,value},null,{setting:el})){
        delete el.dataset.pqcaSettingDraft;
        local.alert("Field appearance setting unavailable");
      }
      return;
    }
    if(kind==="control"&&localSourceSetting(el.id)){if(!beginAsync("source.setting",{id:el.id,value:controlSettingValue(el)}))local.alert("Source setting unavailable");return;}
    if(kind==="control"&&["periodicIso","pqviewerPeriodicIso"].includes(el.id)){if(!beginAsync("source.periodic",{value:el.checked}))local.alert("Source operation unavailable");return;}
    if(kind==="control"&&el.id==="pqcaMdFileInput"){const files=Array.from(el.files||[],f=>f instanceof local.File?f:new local.File([f],f.name,{type:f.type,lastModified:f.lastModified}));el.value="";if(files.length&&!beginAsync("md.files",{},files))local.alert("MD request unavailable");return;}
    if(kind==="control"&&mdFields.includes(el.id)){const value=controlSettingValue(el);if(typeof value!=="number"||Number.isFinite(value))submit("md.control",{id:el.id,value},root);return;}
    if(kind==="control"&&el.id==="loadXYZ"){const files=Array.from(el.files||[],f=>f instanceof local.File?f:new local.File([f],f.name,{type:f.type,lastModified:f.lastModified}));el.value="";if(files.length&&!beginAsync("io.files",{},files))local.alert("File request unavailable or exceeds the supported count");return;}
    if(kind==="control"&&el.id==="importKeymapFile"){void importKeymap(el);return;}
    if(kind==="selection"&&selectedColorFields.includes(el.id)){
      root.dataset.pqcaColorDraft="1";
      if(el.id==="selectedAtomColorRgb"){
        const rgb=el.value.match(/[-+]?\d*\.?\d+/g);
        if(rgb?.length>=3)syncSelectedColor(root,"#"+rgb.slice(0,3).map(x=>Math.max(0,Math.min(255,Math.round(Number(x)||0))).toString(16).padStart(2,"0")).join(""));
      }else syncSelectedColor(root,el.value);
      return;
    }
    if(kind==="control"&&builderFields.includes(el.id)){
      root.dataset.pqcaBuilderDraft="1";
      if(el.id==="builderElementSelect")root.querySelector("#builderSymbol").value=el.value;
      if(el.id==="builderSymbol"){const v=el.value.trim();el.value=v?v[0].toUpperCase()+v.slice(1).toLowerCase():v;const sel=root.querySelector("#builderElementSelect");if([...sel.options].some(o=>o.value===el.value))sel.value=el.value;}
      return;
    }
    const row=el.closest("tr[data-pqca-atom]");
    if(kind==="selection"&&row){
      const field=Object.keys(visualFields).find(k=>el.classList.contains(visualFields[k]));
      if(field){const value=field==="visible"?el.checked:field==="color"?el.value:el.value===""?NaN:Number(el.value);
        if(validVisual(field,value))submit("atom.visual",{key:row.dataset.pqcaAtom,field,value},row);else delete root.dataset.pqcaAtomDraft;
        return;}
    }
    if(kind==="control"&&settingAction(el)){
      const value=controlSettingValue(el);
      if(typeof value==="number"&&!Number.isFinite(value)){delete el.dataset.pqcaSettingDraft;return;}
      if(el.dataset.pqcaRevision){el.dataset.pqcaSettingDraft="1";if(!submit(settingAction(el),settingArgs(el,value),el))delete el.dataset.pqcaSettingDraft;}
      return;
    }
    if(!own(displayRules,el.id))return;
    const value=displayRules[el.id]==="boolean"?el.checked:el.value;
    if(validValue(el.id,value))submit("display."+el.id,{value},el);
  }
  function commitShortcut(el,value){
    if(!el.dataset.pqcaRevision)return;
    el.dataset.pqcaSettingDraft="1";el.value=value;
    if(!submit("keymap.set",settingArgs(el,value),el))delete el.dataset.pqcaSettingDraft;
  }
  function keydown(e){
    const el=e.target;if(!e.isTrusted||kind!=="control"||!root.contains(el))return;
    if(el.id==="controlSearchInput"&&e.key==="Escape"){e.preventDefault();el.value="";submitSearch();el.blur();setControlSearchOpen(root.querySelector("#controlPanel"),false);root.querySelector("#pqvControlSearchToggle")?.focus({preventScroll:true});return;}
    if(settingAction(el)!=="keymap.set")return;
    if(["Tab","Escape"].includes(e.key)){if(pendingModifier)delete pendingModifier.el.dataset.pqcaSettingDraft;pendingModifier=null;return;}
    e.preventDefault();e.stopPropagation();
    if(e.repeat)return;
    const value=["Backspace","Delete"].includes(e.key)?"":shortcutFromEvent(e,local.navigator.platform);
    // A chord must submit only once; a modifier on its own is committed on release.
    if(["Control","Alt","Shift","Meta"].includes(e.key)){
      if(el.dataset.pqcaRevision){el.dataset.pqcaSettingDraft="1";pendingModifier={el,key:e.key,value};}
      return;
    }
    pendingModifier=null;commitShortcut(el,value);
  }
  function keyup(e){
    if(!e.isTrusted||!pendingModifier||pendingModifier.key!==e.key)return;
    const {el,value}=pendingModifier;pendingModifier=null;
    if(e.target!==el||!root.contains(el)){delete el.dataset.pqcaSettingDraft;return;}
    e.preventDefault();e.stopPropagation();commitShortcut(el,value);
  }
  function click(e){
    if(!e.isTrusted)return;
    const b=e.target.closest?.("button");
    if(kind==="control"&&b&&root.contains(b)){
      const command=glyphSamplingCommand(root,b);
      if(command){
        e.preventDefault();
        const {el,id,value}=command;
        if(Number(el.value)!==value&&beginAsync("source.setting",{id,value},null,{setting:el})){
          el.dataset.pqcaSettingDraft="1";
          el.value=String(value);
          syncGlyphAppearance(root);
        }
        return;
      }
    }
    // Open registered folds for a trusted Navigator click through the existing panel.fold route.
    if(kind==="control"&&b?.matches(".pqNavRail button[data-nav-key]")&&root.contains(b)){
      const panel=root.querySelector("#controlPanel");
      const group=[...panel.children].find(g=>g.matches(".grp")&&(g.dataset.pqvParent||g.dataset.pqvGroupKey)===b.dataset.navKey&&!g.classList.contains("pqNavExcluded")&&g.getClientRects().length);
      if(group?.dataset.pqcaFold&&group.classList.contains("grpCollapsed")){
        group.classList.remove("grpCollapsed");const toggle=group.querySelector(":scope > h4 .grpToggle");if(toggle)toggle.textContent="−";
        submit("panel.fold",{key:group.dataset.pqcaFold,kind:"group",open:true},root);
      }
      return;
    }
    if(kind==="control"&&b?.matches(".pqDetailStrip button[data-section]")&&root.contains(b)){
      if(b.dataset.section==="All")return;
      const strip=b.closest(".pqDetailStrip"),grid=strip.closest(".foldTabBody")||strip.nextElementSibling;
      for(const row of grid?.children||[]){
        if(row.matches("details[data-pqca-fold]")&&row.dataset.pqSection===b.dataset.section)
          submit("panel.fold",{key:row.dataset.pqcaFold,kind:"details",open:true},root);
      }
      return;
    }
    if(kind==="control"&&b?.dataset.pqvUserCommand==="1"&&root.contains(b)){e.preventDefault();if(!beginAsync("userPlugin.command",{id:b.id}))local.alert("Plugin command unavailable");return;}
    if(kind==="selection"&&b&&root.contains(b)){
      if(["applySelectedAtomColorBtn","clearSelectedAtomColorBtn"].includes(b.id)){
        e.preventDefault();const action=b.id==="applySelectedAtomColorBtn"?"selection.color":"selection.clearColor";
        const args=action==="selection.color"?{color:selectedColorHex(root.querySelector("#selectedAtomColorHex").value||root.querySelector("#selectedAtomColor").value)}:{};
        try{const revision=JSON.parse(root.dataset.pqcaColorRevision);if(queued.length<32){queued.push({action,args,revision});pump();}}catch(_){}return;
      }
      const row=b.closest("tr[data-pqca-atom]");
      if(row&&b.classList.contains("atomVisualPick")){e.preventDefault();submit("atom.pick",{key:row.dataset.pqcaAtom,range:e.shiftKey},row);return;}
      if(own(toolbarButtons,b.id)){e.preventDefault();submit("atom."+toolbarButtons[b.id],{},root);return;}
    }
    if(b&&root.contains(b)&&["editCustomAtomColorsBtn","atomVisualEditElementColors"].includes(b.id)){e.preventDefault();submit("view.elementEditor",{},root);return;}
    if(kind==="control"&&b?.id==="pqvControlSearchToggle"&&root.contains(b)){if(b.getAttribute("aria-expanded")==="false")submitSearch();return;}
    if(kind==="control"&&b?.id==="controlSearchClear"&&root.contains(b)){e.preventDefault();const el=root.querySelector("#controlSearchInput");el.value="";submitSearch();el.focus();return;}
    if(kind==="control"&&b&&root.contains(b)&&["loadXYZBtn","fpOpenFilesBtn"].includes(b.id)){e.preventDefault();root.querySelector("#loadXYZ")?.click();return;}
    if(kind==="control"){
      if(b?.matches("#pqunfoldCandidateList button[data-pqunfold-rank]")&&root.contains(b)){e.preventDefault();submit("unfolding.select",{rank:Number(b.dataset.pqunfoldRank)},b);return;}
      if(b&&root.contains(b)&&own(reciprocalButtons,b.id)){e.preventDefault();if(!beginAsync("reciprocal.control",{action:reciprocalButtons[b.id]}))local.alert("Reciprocal operation unavailable");return;}
      if(b&&root.contains(b)&&own(unfoldingButtons,b.id)){e.preventDefault();if(!beginAsync("unfolding.control",{action:unfoldingButtons[b.id]}))local.alert("Unfolding operation unavailable");return;}
      const site=e.target.closest(".surfaceSiteRow");if(site&&root.contains(site)){submit("surface.control",{action:"selectMove",value:site.dataset.id},root);return;}
      const row=e.target.closest(".pqcaObjectRow");if(row&&!e.target.closest("input,select,textarea")&&root.contains(row)){submit("objects.control",{action:"select",id:row.dataset.id,field:null,value:e.shiftKey},root);return;}
      if(b&&root.contains(b)){
        if(b.id==="pqcaObjImport"){root.querySelector("#pqcaObjImportFile")?.click();return;}
        if(own(surfaceButtons,b.id)){submit("surface.control",{action:surfaceButtons[b.id],value:null},root);return;}
        if(own(interfaceButtons,b.id)){submit("interface.control",{action:interfaceButtons[b.id],value:null},root);return;}
        const cl=Object.keys(objectClassButtons).find(k=>b.classList.contains(k)),action=objectButtons[b.id]||objectClassButtons[cl];
        if(action){
          const editor=root.querySelector("#pqcaObjTransformEditor");let id=null,value=null;
          if(action==="add")value=root.querySelector("#pqcaObjType")?.value;
          if(["transform","reset","mesh","orbital"].includes(action)){
            id=editor?.dataset.objectId;const group=action==="mesh"?editor?.querySelector(".pqcaPhase3Geometry"):action==="orbital"?editor?.querySelector(".pqcaPhase4Geometry"):editor;
            if(!group||!id)return;
            if(action!=="reset")value=Object.fromEntries([...group.querySelectorAll("input[id],select[id]")].filter(el=>action!=="transform"||/^pqca(?:Pos|Rot|Scale|Geo)\d$|^pqcaObjUniformValue$/.test(el.id)).map(el=>[el.id,controlSettingValue(el)]));
            if(root.dataset.pqcaObjectDraft){if(queued.length>=32)return;const revision=JSON.parse(root.dataset.pqcaObjectDraft);queued.push({action:"objects.control",args:{action,id,field:null,value},revision});pump();return;}
          }
          submit("objects.control",{action,id,field:null,value},root);return;
        }
      }
    }
    if(kind==="control"&&b?.id==="pqviewerFeaturesOpenBtn"&&root.contains(b)){e.preventDefault();root.querySelector("#pqviewerFeaturesFileInput")?.click();return;}
    if(kind==="control"&&b&&root.contains(b)&&own(baderButtons,b.id)){e.preventDefault();if(!beginAsync("bader.control",{action:baderButtons[b.id]}))local.alert("Bader operation unavailable");return;}
    if(kind==="control"&&b&&root.contains(b)&&own(lagrangeButtons,b.id)){e.preventDefault();if(!beginAsync("lagrange.control",{action:lagrangeButtons[b.id]}))local.alert("Lagrange operation unavailable");return;}
    if(kind==="control"&&b&&root.contains(b)&&own(sourceButtons,b.id)){e.preventDefault();if(!beginAsync("source.control",{action:sourceButtons[b.id]}))local.alert("Source operation unavailable");return;}
    if(kind==="control"&&b?.id==="pqcaMdOpen"&&root.contains(b)){e.preventDefault();root.querySelector("#pqcaMdFileInput")?.click();return;}
    if(kind==="control"&&b&&root.contains(b)&&mdButtons.includes(b.id)){e.preventDefault();submit("md.control",{id:b.id,value:null},root);return;}
    if(kind==="control"&&b&&root.contains(b)&&own(asyncButtons,b.id)){e.preventDefault();if(!beginAsync(asyncButtons[b.id]))local.alert("Panel busy or stale");return;}
    if(kind==="control"&&b&&root.contains(b)&&own(clipboardButtons,b.id)){e.preventDefault();copyCommitted(clipboardButtons[b.id]);return;}
    if(kind==="control"&&b?.id==="importKeymapBtn"&&root.contains(b)){e.preventDefault();root.querySelector("#importKeymapFile")?.click();return;}
    if(kind==="control"&&b?.id==="collapseAll"&&root.contains(b)){e.preventDefault();submit("panel.collapseAll",{},root);return;}
    if(kind==="control"&&b?.id==="togglePivotMarkerBtn"&&root.contains(b)){e.preventDefault();submit("view.pivotMarker",{},root);return;}
    if(kind==="control"&&b&&root.contains(b)&&own(networkButtons,b.id)){e.preventDefault();submit("analysis."+networkButtons[b.id],{},root);return;}
    if(kind==="control"&&b&&root.contains(b)&&own(recommendationButtons,b.id)){e.preventDefault();submit("analysis.recommend."+recommendationButtons[b.id],{},root);return;}
    if(kind==="control"&&b&&root.contains(b)&&own(ioButtons,b.id)){
      e.preventDefault();submit("io."+ioButtons[b.id],{},root);return;
    }
    if(kind==="control"&&b&&root.contains(b)&&own(controlSettingButtons,b.id)){
      e.preventDefault();submit(controlSettingButtons[b.id],{},root);return;
    }
    if(kind==="control"&&b&&root.contains(b)&&own(structureActions,b.id)){
      e.preventDefault();const [action,rules]=structureActions[b.id],args={};
      for(const [id,rule] of Object.entries(rules)){
        const el=root.querySelector("#"+id);if(!el)return;
        args[id]=rule==="boolean"?el.checked:Array.isArray(rule)||rule==="name"?el.value:el.value===""?NaN:Number(el.value);
      }
      if(!validStructureArgs(rules,args))return;
      try{const revision=JSON.parse(root.dataset.pqcaBuilderRevision);if(queued.length<32){queued.push({action:"structure."+action,args,revision});pump();}}catch(_){}return;
    }
    if(kind==="control"&&b&&root.contains(b)&&["duplicateLatticeBtn","selectAtomGroupBtn"].includes(b.id)){
      e.preventDefault();
      const action=b.id==="duplicateLatticeBtn"?"builder.lattice":"builder.selectGroup";
      const args=action==="builder.lattice"?{axis:root.querySelector("#dupLatticeAxis").value,cells:Number(root.querySelector("#dupLatticeCells").value)}:{groupId:Number(root.querySelector("#atomGroupSelect").value)};
      if(action==="builder.lattice"&&!Number.isFinite(args.cells)||action==="builder.selectGroup"&&!args.groupId)return;
      try{const revision=JSON.parse(root.dataset.pqcaBuilderRevision);if(queued.length<32){queued.push({action,args,revision});pump();}}catch(_){}return;
    }
    if(kind==="control"&&b&&root.contains(b)&&own(builderButtons,b.id)){
      e.preventDefault();const action=builderButtons[b.id];let args={};
      if(action==="add"||action==="replace")args={symbol:root.querySelector("#builderSymbol").value};
      if(action==="move"||action==="duplicate"){const delta=["dupDx","dupDy","dupDz"].map(id=>{const v=root.querySelector("#"+id).value;return v===""?NaN:Number(v);});if(!coordBound(delta))return;args={delta};}
      try{const revision=JSON.parse(root.dataset.pqcaBuilderRevision);if(queued.length<32){queued.push({action:"builder."+action,args,revision});pump();}}catch(_){}return;
    }
    if(kind==="selection"&&b?.id==="clearSelectionBtn"&&root.contains(b)){e.preventDefault();submit("selection.clear",{},root);return;}
    if(kind==="selection"&&b&&root.contains(b)&&own(coordButtons,b.id)){
      e.preventDefault();const mode=coordButtons[b.id],values=coordFields[mode].map(id=>{const v=root.querySelector("#"+id)?.value;return v===""||v===undefined?NaN:Number(v);});
      if(!coordBound(values))return;
      try{const revision=JSON.parse(root.dataset.pqcaCoordRevision);if(queued.length<32){queued.push({action:"coordinate."+mode,args:{values},revision});pump();}}catch(_){}return;
    }
    if(kind==="selection"&&b?.id==="loadActiveCoordBtn"&&root.contains(b)){e.preventDefault();submit("coordinate.load",{},root);return;}
    const summary=e.target.closest?.("summary"),details=summary?.parentElement;
    if(details?.dataset.pqcaFold&&root.contains(details)&&!e.target.closest("button,input,select,textarea,a")){
      submit("panel.fold",{key:details.dataset.pqcaFold,kind:"details",open:!details.open},root);return;
    }
    const heading=e.target.closest?.(".grp h4"),group=heading?.parentElement;
    if(group?.dataset.pqcaFold&&root.contains(group)&&!e.target.closest(".helpBtn")){
      const open=group.classList.contains("grpCollapsed");group.classList.toggle("grpCollapsed",!open);
      const toggle=group.querySelector(":scope > h4 .grpToggle");if(toggle)toggle.textContent=open?"−":"+";
      submit("panel.fold",{key:group.dataset.pqcaFold,kind:"group",open},root);
    }
  }
  function searchShortcut(e){if(kind==="control"&&e.isTrusted&&(e.ctrlKey||e.metaKey)&&e.key==="/"){const el=root.querySelector("#controlSearchInput");if(el){e.preventDefault();setControlSearchOpen(root.querySelector("#controlPanel"),true);el.focus();el.select();}}}
  function refreshClick(e){if(e.isTrusted&&client.sync())refresh=true;}
  function releaseU6Draft(e){
    const el=e.target;
    if((!u6Settings.includes(el.id)&&!glyphStyleSetting(el))||inFlight?.setting===el||queued.some(q=>q.setting===el))return;
    delete el.dataset.pqcaSettingDraft;delete el.dataset.pqcaRevision;
  }
  root.addEventListener("focusout",releaseU6Draft);
  root.addEventListener("input",input);root.addEventListener("change",change);root.addEventListener("click",click);root.addEventListener("keydown",keydown);root.addEventListener("keyup",keyup);
  local.document.getElementById("pqcaPopoutRefreshBtn")?.addEventListener("click",refreshClick);
  local.document.addEventListener("keydown",searchShortcut);
  timer=local.setInterval(()=>{pump();},350);
  client.start();
  return client;
}
