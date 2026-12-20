// Portable Slice View uses legacy control strings and booleans, not parsed grid data.
const keys="srcVol srcField planeMode axis coord coordMode axisUnit p0 p1 p2 p1X p1Y p1Z p2X p2Y p2Z p3X p3Y p3Z pnX pnY pnZ nnX nnY nnZ normal atomTol atomLabelMode atomSize labelSize axesColor axesFont axesFontSize axisTickScale cbDecimals cbDigits cbFmt cbFont cbFontSize cmap contourAlpha contourColor contourMode contourValues contourWidth contours deferMs gHeads gNorm gScale gStride glyphCb glyphCbCmap glyphCbDecimals glyphCbDigits glyphCbFmt glyphCbFont glyphCbFontSize glyphCbLabel glyphCbMax glyphCbMin glyphCbRange glyphCbScale glyphColor levels liveSliderUpdate maxPx planeColor planeOpacity planeOutline planeOutlineColor planeOutlineWidth previewMaxPx rangeMode rmax rmin scalarCb scalarCbDecimals scalarCbDigits scalarCbFmt scalarCbFont scalarCbFontSize scalarCbLabel scalarCbMax scalarCbMin scalarCbRange scalarCbScale showAtoms showAxes showGlyphs showPlane3D sliceGlyphAnchor sliceGlyphArrowHead sliceGlyphColorMode sliceGlyphComponent sliceGlyphLineWidth sliceGlyphOpacity sliceGlyphSolidColor sliceTensorFill tensorMode tickCount tickFmt xLabel yLabel".split(" ");
const basic=new Set("srcVol srcField planeMode axis coord coordMode axisUnit cmap contours rangeMode rmin rmax showAtoms showGlyphs showAxes showPlane3D scalarCb glyphCb".split(" "));
const expert=new Set("maxPx previewMaxPx deferMs liveSliderUpdate".split(" "));
const boolean=new Set("contours gHeads gNorm glyphCb liveSliderUpdate planeOutline scalarCb showAtoms showAxes showGlyphs showPlane3D".split(" "));
const compute=new Set("srcVol srcField planeMode axis coord coordMode axisUnit p0 p1 p2 p1X p1Y p1Z p2X p2Y p2Z p3X p3Y p3Z pnX pnY pnZ nnX nnY nnZ normal maxPx previewMaxPx contours contourMode contourValues levels atomTol gStride".split(" "));
export const sliceParameterSchemas=Object.freeze(Object.fromEntries(keys.map(key=>[key,Object.freeze({
  key,controlId:key,type:boolean.has(key)?"boolean":"string",
  ...(!boolean.has(key)?{maxLength:1024}:{}),
  label:key,group:"Slice",level:basic.has(key)?"basic":expert.has(key)?"expert":"advanced",
  scope:Object.freeze(["view"]),updateImpact:compute.has(key)?"compute":"style"
})])));
export const sliceViewControlIds=Object.freeze(Object.keys(sliceParameterSchemas));
// Keep the v1 transport compatibility check; the window checks actual input types and ranges.
export function validSliceControlRecord(controls){
  return controls&&typeof controls==="object"&&!Array.isArray(controls)&&
    Object.keys(controls).every(k=>Object.hasOwn(sliceParameterSchemas,k))&&
    Object.values(controls).every(v=>typeof v==="boolean"||typeof v==="string"&&v.length<=1024);
}
