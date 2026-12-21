// SPDX-License-Identifier: MPL-2.0
// Export only committed display data, without rebuilding fields or querying GL per frame.
function readDisplayBuffer(gl, buffer, length) {
  if (!length) return new Float32Array(0);
  if (!buffer || gl.isContextLost()) throw Error("Vector geometry is unavailable; rebuild the glyphs.");
  const saved = gl.getParameter(gl.COPY_READ_BUFFER_BINDING);
  const values = new Float32Array(length);
  try {
    gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
    if (gl.getBufferParameter(gl.COPY_READ_BUFFER, gl.BUFFER_SIZE) !== values.byteLength) {
      throw Error("Vector geometry changed; rebuild the glyphs.");
    }
    gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, values);
  } finally {
    gl.bindBuffer(gl.COPY_READ_BUFFER, saved);
  }
  return values;
}

function triplet(values, i) {
  return [values[i], values[i + 1], values[i + 2]];
}

function style(rgba, opacity = rgba[3] ?? 1) {
  const clamp01 = x => Math.max(0, Math.min(1, x));
  return {color: rgba.slice(0, 3).map(clamp01), opacity: clamp01(opacity)};
}

function readVectorField(g, state, features, enabled) {
  if (!enabled("field") || !state.config.showField || state.fields?.[state.activeField]?.fieldType !== "vector"
      || !["arrow", "line"].includes(state.config.fieldRepresentation)) {
    return null;
  }
  if (!features?._fieldArrowCount && !features?._fieldLineCount) return null;
  const arrows = readDisplayBuffer(g, features._fieldArrowBuffer, (features._fieldArrowCount || 0) * 12);
  const lines = readDisplayBuffer(g, features._fieldLineBuffer, (features._fieldLineCount || 0) * 7);
  const segments = [];
  for (let i = 0; i < arrows.length; i += 12) {
    if (arrows[i + 11] <= 0) continue;
    // The renderer uses the sign of the end radius as a cap flag.
    const endRadius = Math.abs(arrows[i + 7]);
    segments.push({start: triplet(arrows, i), end: triplet(arrows, i + 3),
      radii: [arrows[i + 6], endRadius <= 1.01e-9 ? 0 : endRadius],
      ...style(triplet(arrows, i + 8), arrows[i + 11])});
  }
  for (let i = 0; i < lines.length; i += 14) {
    if (lines[i + 6] <= 0) continue;
    segments.push({start: triplet(lines, i), end: triplet(lines, i + 7), widthPx: 1,
      ...style(triplet(lines, i + 3), lines[i + 6])});
  }
  return segments.length ? {name: String(state.fields[state.activeField].name || "Vector field"), segments} : null;
}

function group(values, size) {
  const rows = [];
  for (let i = 0; i < values.length; i += size) rows.push(values.slice(i, i + size));
  return rows;
}

function readObjects(runtime, enabled) {
  if (!enabled("objects") || !runtime?.state.enabled) return [];
  const result = [];
  for (const object of runtime.state.items) {
    if (!object.visible) continue;
    const {id, name, type, transform, geometry: g, appearance} = object;
    const finish = appearance.material ? {roughness: appearance.material.roughness,
      metallic: appearance.material.metallic} : {};
    const meshEdges = (type === "plane" || type === "polyhedron") && (g.showEdges || g.showGrid);
    if (appearance.opacity <= 0 && !meshEdges) continue;
    const entry = {id, name: name || type, type, transform: {
      position: transform.position.slice(), rotation: transform.rotation.slice(), scale: transform.scale.slice()
    }, ...style(appearance.color, appearance.opacity), ...finish};
    if (type === "sphere") entry.radii = [g.radius, g.radius, g.radius];
    else if (type === "ellipsoid") entry.radii = g.radii.slice();
    else if (type === "cylinder") entry.dimensions = [g.radius, g.length];
    else if (type === "box") entry.dimensions = g.size.slice();
    else if (type === "arrow") entry.dimensions = [g.length, g.shaftRadius, g.headRadius, g.headLength];
    else if (type === "plane" || type === "polyhedron") {
      const mesh = runtime.renderer.exportObjectGeometry(object);
      entry.vertices = group(mesh.vertices, 3);
      entry.parts = g.showFaces === false || appearance.opacity <= 0 ? [] : [{triangles: group(mesh.indices, 3), ...style(appearance.color, appearance.opacity), ...finish}];
      entry.singleSided = type === "plane" && !g.doubleSided;
      if (meshEdges && (g.edgeColor?.[3] ?? 1) > 0) {
        entry.edges = {indices: group(mesh.edges, 2), widthPx: g.edgeWidth || 1,
          ...style(g.edgeColor || [.1, .1, .1, 1])};
      }
      if (!entry.parts.length && !entry.edges?.indices.length) continue;
    } else if (type === "orbital") {
      const mesh = runtime.renderer.exportOrbitalGeometry(g);
      entry.vertices = group(mesh.positions, 3);
      entry.normals = group(mesh.normals, 3);
      entry.parts = ["positive", "negative"].flatMap(key => {
        const rgba = g[key + "Color"];
        return mesh[key].length && rgba[3] > 0 ? [{triangles: group(mesh[key], 3),
          ...style(rgba, rgba[3] * appearance.opacity), ...finish}] : [];
      });
      if (!entry.parts.length) continue;
    } else {
      throw Error("Unsupported visible Objects type: " + type);
    }
    result.push(entry);
  }
  return result;
}

// A compact, lossless copy of the Float32 buffers. Keep copies as offsets, not duplicated vertices.
function encodeFloat32(values, size) {
  if (!(values instanceof Float32Array) || values.length !== size) {
    throw Error("Isosurface buffer is unavailable; rebuild the surface.");
  }
  let bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
  if (new Uint8Array(new Uint32Array([1]).buffer)[0] !== 1) {
    bytes = new Uint8Array(values.byteLength);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < size; i++) view.setFloat32(i * 4, values[i], true);
  }
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 24576) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 24576))));
  }
  return chunks.join("");
}

function readIsosurfaces(features) {
  const snap = features?.blenderIsosurfaceSnapshot?.();
  if (!snap) return [];
  return snap.meshes.map(m => ({
    sign: m.sign < 0 ? -1 : 1, vertexCount: m.count, shifts: snap.shifts,
    positionsF32: encodeFloat32(m.positions, 3 * m.count),
    normalsF32: encodeFloat32(m.normals, 3 * m.count),
    ...style(m.sign < 0 ? snap.negative : snap.positive, snap.opacity),
    ...(snap.colormap ? {colormap: snap.colormap, scalarRange: snap.scalarRange || m.scalarRange || [0, 1],
      scalarsF32: encodeFloat32(m.scalars, m.count)} : {})
  }));
}

export function exportOverlays() {
  const enabled = id => globalThis.pqcaPluginExecutionEnabled?.("pqviewer." + id);
  const core = globalThis.PQSharedCore;
  const vectorField = readVectorField(core.getGL(), core.getViewerState(), globalThis.PQViewerFeatures, enabled);
  const objects = readObjects(globalThis.PQCA?.Objects, enabled);
  const isosurfaces = readIsosurfaces(globalThis.PQViewerFeatures);
  return {...(vectorField ? {vectorField} : {}), ...(objects.length ? {objects} : {}),
    ...(isosurfaces.length ? {isosurfaces} : {})};
}
