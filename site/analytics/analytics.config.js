// Viewer-specific analytics configuration; shared implementation has no product IDs.
const stableRoot='https://mfukudaqed.github.io/PQViewer_3DXR/';
export const analyticsConfig=Object.freeze({
  measurementId:'G-79KR9LTC52',
  stableOrigin:new URL(stableRoot).origin,
  stablePaths:Object.freeze([new URL('viewer3d/preview/index.html',stableRoot).pathname]),
  storageKey:'pqviewer.3dxr.analytics.consent.v1',
  pageLocation:stableRoot,
  pageTitle:'PQViewer 3DXR',
  cookiePrefix:'pqv3dxr'
});
