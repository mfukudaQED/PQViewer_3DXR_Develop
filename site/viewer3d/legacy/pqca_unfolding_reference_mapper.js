
/*
 * PQCrystalAnalyzer Unfolding Reference Mapper v1.1
 *
 * This standalone plugin proposes OpenMX band-unfolding reference cells and
 * atom maps from the current PQCrystalAnalyzer scene.  It also adds contextual
 * help buttons and lightweight viewer overlays for the selected reference cell
 * and Unfolding.Map reference indices.
 *
 * Add this file after the reciprocal/k-path bundle:
 *   <script src="pqca_unfolding_reference_mapper_v1.js"></script>
 */
(function (global) {
  'use strict';

  const PQCA = global.PQCA = global.PQCA || {};
  const VERSION = '0.1.5';
  const EPS = 1.0e-12;

  function $(id) { return global.document ? global.document.getElementById(id) : null; }
  function finiteNumber(x) { return typeof x === 'number' && Number.isFinite(x); }
  function asNumber(x, fallback) { const v = Number(x); return Number.isFinite(v) ? v : fallback; }
  function clone3(v) { return [Number(v && v[0]) || 0, Number(v && v[1]) || 0, Number(v && v[2]) || 0]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function scale(v, s) { return [v[0] * s, v[1] * s, v[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(v) { return Math.hypot(v[0], v[1], v[2]); }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function mod1(x) { const y = x - Math.floor(x); return y >= 1 ? y - 1 : y; }
  function wrapFrac(f) { return [mod1(f[0]), mod1(f[1]), mod1(f[2])]; }
  function nearestDelta(x) { return x - Math.round(x); }

  function msg(text) {
    if (typeof global.msg === 'function') global.msg(text);
    const s = $('pqunfoldStatus');
    if (s) s.textContent = String(text || '');
  }

  function escapeHTML(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function angleDeg(a, b) {
    const na = norm(a), nb = norm(b);
    if (na <= EPS || nb <= EPS) return NaN;
    return Math.acos(clamp(dot(a, b) / (na * nb), -1, 1)) * 180 / Math.PI;
  }

  function validateCell(cell) {
    if (!Array.isArray(cell) || cell.length !== 3) throw new Error('Cell must be a 3x3 array.');
    const out = cell.map(clone3);
    const vol = dot(out[0], cross(out[1], out[2]));
    if (Math.abs(vol) <= EPS) throw new Error('Cell volume is zero or too small.');
    return out;
  }

  function cellVolume(cell) { return dot(cell[0], cross(cell[1], cell[2])); }

  function cellMetric(cell) {
    return {
      a: norm(cell[0]), b: norm(cell[1]), c: norm(cell[2]),
      alpha: angleDeg(cell[1], cell[2]),
      beta: angleDeg(cell[2], cell[0]),
      gamma: angleDeg(cell[0], cell[1]),
      volume: cellVolume(cell)
    };
  }

  function mat3Det(m) {
    return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
      - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
      + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  }

  function mat3Inverse(m) {
    const det = mat3Det(m);
    if (Math.abs(det) <= EPS) throw new Error('Matrix is singular.');
    return [
      [(m[1][1] * m[2][2] - m[1][2] * m[2][1]) / det, (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / det, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det],
      [(m[1][2] * m[2][0] - m[1][0] * m[2][2]) / det, (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / det, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / det],
      [(m[1][0] * m[2][1] - m[1][1] * m[2][0]) / det, (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / det, (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / det]
    ];
  }

  function matMul(a, b) {
    const out = [[0,0,0],[0,0,0],[0,0,0]];
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) out[i][j] = a[i][0]*b[0][j] + a[i][1]*b[1][j] + a[i][2]*b[2][j];
    }
    return out;
  }

  function rowVecMat(v, m) {
    return [
      v[0]*m[0][0] + v[1]*m[1][0] + v[2]*m[2][0],
      v[0]*m[0][1] + v[1]*m[1][1] + v[2]*m[2][1],
      v[0]*m[0][2] + v[1]*m[1][2] + v[2]*m[2][2]
    ];
  }

  function fracToCart(f, cell) { return rowVecMat(f, cell); }

  function fracDistanceAng(f1, f2, cell) {
    const d = [nearestDelta(f1[0]-f2[0]), nearestDelta(f1[1]-f2[1]), nearestDelta(f1[2]-f2[2])];
    return norm(fracToCart(d, cell));
  }

  function circularMeanFrac(points) {
    if (!points.length) return [0,0,0];
    const out = [0,0,0];
    for (let k = 0; k < 3; k += 1) {
      let c = 0, s = 0;
      points.forEach(function (p) { const t = 2 * Math.PI * mod1(p[k]); c += Math.cos(t); s += Math.sin(t); });
      out[k] = mod1(Math.atan2(s, c) / (2 * Math.PI));
    }
    return out;
  }

  function formatNumber(x, digits) {
    const d = Math.max(0, Math.round(digits == null ? 10 : digits));
    const y = Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x;
    return Number(y).toFixed(d);
  }

  function matrixToInline(m) { return '[[' + m.map(function (r) { return r.join(','); }).join('],[') + ']]'; }

  function parseSpeciesAlias(text) {
    const alias = {};
    String(text || '').split(/[;,\n]+/).forEach(function (part) {
      const p = part.trim();
      if (!p) return;
      const m = p.split(/\s*(?:->|:|=)\s*/);
      if (m.length >= 2 && m[0] && m[1]) alias[m[0].trim()] = m[1].trim();
    });
    return alias;
  }

  function effectiveSpecies(symbol, options) {
    const mode = options.speciesMode || 'strict';
    if (mode === 'ignore') return '*';
    if (mode === 'alias' && options.speciesAlias && options.speciesAlias[symbol]) return options.speciesAlias[symbol];
    return symbol;
  }

  function normalizeStructure(input) {
    if (!input) throw new Error('Structure is not available.');
    const cell = validateCell(input.cell || input.lattice);
    let atoms = [];
    if (Array.isArray(input.atoms)) {
      atoms = input.atoms.map(function (a, i) {
        const frac = a.frac || a.fractional || a.scaled || a.positionFrac || a.position_frac;
        if (!Array.isArray(frac)) throw new Error('Atom ' + (i + 1) + ' has no fractional coordinate.');
        return {
          index: i + 1,
          symbol: String(a.symbol || a.element || 'X'),
          number: Number(a.number || a.atomicNumber || a.Z) || 0,
          frac: wrapFrac(clone3(frac))
        };
      });
    } else if (Array.isArray(input.positions) && Array.isArray(input.numbers)) {
      atoms = input.positions.map(function (p, i) {
        return { index: i + 1, symbol: String((input.symbols && input.symbols[i]) || input.numbers[i] || 'X'), number: Number(input.numbers[i]) || 0, frac: wrapFrac(clone3(p)) };
      });
    }
    if (!atoms.length) throw new Error('Structure has no atoms.');
    return { cell: cell, atoms: atoms };
  }

  function structureFromScene() {
    if (global.PQSeekPathSpglibBridge && typeof global.PQSeekPathSpglibBridge.structureFromCurrentScene === 'function') return normalizeStructure(global.PQSeekPathSpglibBridge.structureFromCurrentScene());
    if (typeof global.sceneJSON === 'function') return normalizeStructure(global.sceneJSON());
    if (global.PQSharedCore && typeof global.PQSharedCore.sceneJSON === 'function') return normalizeStructure(global.PQSharedCore.sceneJSON());
    if (global.S && Array.isArray(global.S.cell) && Array.isArray(global.S.atoms)) return normalizeStructure(global.S);
    throw new Error('Current PQCrystalAnalyzer scene is not available.');
  }

  function detectVacuumAxis(cell) {
    const lengths = cell.map(norm);
    let idx = 0;
    for (let i = 1; i < 3; i += 1) if (lengths[i] > lengths[idx]) idx = i;
    return idx;
  }

  function axisNameToIndex(axis, cell) {
    const key = String(axis || 'auto').toLowerCase();
    if (key === 'a' || key === 'x' || key === '0') return 0;
    if (key === 'b' || key === 'y' || key === '1') return 1;
    if (key === 'c' || key === 'z' || key === '2') return 2;
    return detectVacuumAxis(cell);
  }

  function divisors(n) {
    const out = [];
    for (let i = 1; i <= n; i += 1) if (n % i === 0) out.push(i);
    return out;
  }

  function isVacuumConstrainedMatrix(m, axis) {
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        if (i === axis && j === axis && m[i][j] !== 1) return false;
        if ((i === axis || j === axis) && i !== j && m[i][j] !== 0) return false;
      }
    }
    return true;
  }

  function generateHnfMatrices(maxDet, options) {
    options = options || {};
    const minD = Math.max(1, Math.round(asNumber(options.minDet, 2)));
    const maxD = Math.max(minD, Math.round(asNumber(maxDet, 16)));
    const limit = Math.max(1, Math.round(asNumber(options.maxMatrices || options.maxCandidates, 5000)));
    const mode = String(options.mode || 'auto').toLowerCase();
    const vac = Number.isInteger(options.vacuumAxisIndex) ? options.vacuumAxisIndex : null;
    // Old rank-only Views must reproduce the original enumeration.
    const legacy = options.searchVersion === 1;
    const out = [];
    for (let D = minD; D <= maxD; D += 1) {
      divisors(D).forEach(function (h11) {
        const rem1 = D / h11;
        divisors(rem1).forEach(function (h22) {
          const h33 = rem1 / h22;
          // A = M a (row vectors): M is canonical under column operations.
          for (let h12 = 0; h12 < (legacy ? h22 : h11); h12 += 1) {
            for (let h13 = 0; h13 < (legacy ? h33 : h11); h13 += 1) {
              for (let h23 = 0; h23 < (legacy ? h33 : h22); h23 += 1) {
                if (!legacy && out.length >= limit) return;
                const m = [[h11,h12,h13],[0,h22,h23],[0,0,h33]];
                if ((mode === '2d' || mode === 'slab') && vac !== null && !isVacuumConstrainedMatrix(m, vac)) continue;
                out.push(m);
                if (out.length >= limit) return;
              }
              if (out.length >= limit) return;
            }
            if (out.length >= limit) return;
          }
        });
      });
      if (out.length >= limit) break;
    }
    return out;
  }

  function reducePlanarMatrix(M, superCell, axis) {
    const [i, j] = [0,1,2].filter(k => k !== axis);
    const ref = matMul(mat3Inverse(M), superCell);
    let a = ref[i], b = ref[j];
    const initialSize = dot(a, a) + dot(b, b);
    const out = M.map(row => row.slice());
    // Apply the inverse of each determinant-one basis change to M's columns.
    function shear(q) {
      b = sub(b, scale(a, q));
      for (const row of out) row[i] += q * row[j];
    }
    for (let step = 0; step < 64; step += 1) {
      let aa = dot(a, a), bb = dot(b, b);
      if (!(aa > 0 && bb > 0 && Number.isFinite(aa + bb))) return M;
      if (bb < aa * (1 - EPS)) {
        [a, b] = [b, scale(a, -1)];
        for (const row of out) [row[i], row[j]] = [row[j], -row[i]];
        [aa, bb] = [bb, aa];
      }
      const ab = dot(a, b);
      if (Math.abs(ab) <= aa * (0.5 + EPS)) {
        if (aa + bb >= initialSize * (1 - EPS)) return M;
        // Use the obtuse setting for a reduced hexagonal basis.
        if (Math.abs(bb / aa - 1) <= EPS && Math.abs(ab / aa - 0.5) <= EPS) shear(1);
        if (out.some(row => row.some(x => !Number.isSafeInteger(x))) || mat3Det(out) !== mat3Det(M)) return M;
        return out;
      }
      shear(Math.round(ab / aa));
    }
    return M;
  }

  function shapePenaltyForCell(cell) {
    const m = cellMetric(cell);
    const lens = [m.a, m.b, m.c].filter(function (x) { return x > EPS; });
    const ratio = Math.max.apply(null, lens) / Math.max(Math.min.apply(null, lens), EPS);
    let anglePenalty = 0;
    [m.alpha, m.beta, m.gamma].forEach(function (ang) { if (!finiteNumber(ang) || ang < 25 || ang > 155) anglePenalty += 2; });
    return Math.log(Math.max(ratio, 1)) + anglePenalty;
  }

  function clusterReferenceSites(transformedAtoms, refCell, options) {
    const tol = asNumber(options.positionTolerance, 0.08);
    const byKey = new Map();
    transformedAtoms.forEach(function (a) { if (!byKey.has(a.effectiveSpecies)) byKey.set(a.effectiveSpecies, []); byKey.get(a.effectiveSpecies).push(a); });
    const clusters = [];
    Array.from(byKey.keys()).sort().forEach(function (key) {
      const atoms = byKey.get(key).slice().sort(function (a, b) { return a.superIndex - b.superIndex; });
      const local = [];
      atoms.forEach(function (atom) {
        let best = null, bestDist = Infinity;
        local.forEach(function (c) {
          const d = fracDistanceAng(atom.refFrac, c.center, refCell);
          if (d < bestDist) { bestDist = d; best = c; }
        });
        if (best && bestDist <= tol) {
          best.members.push(atom);
          best.center = circularMeanFrac(best.members.map(function (m) { return m.refFrac; }));
        } else {
          local.push({ key: key, symbol: atom.referenceSymbol, center: atom.refFrac.slice(), members: [atom] });
        }
      });
      local.forEach(function (c) { clusters.push(c); });
    });
    clusters.sort(function (a, b) {
      const ai = Math.min.apply(null, a.members.map(function (m) { return m.superIndex; }));
      const bi = Math.min.apply(null, b.members.map(function (m) { return m.superIndex; }));
      return ai - bi;
    });
    clusters.forEach(function (c, i) { c.refIndex = i + 1; });

    const mapping = [];
    let sum2 = 0, maxResidual = 0, count = 0;
    clusters.forEach(function (c) {
      c.members.forEach(function (atom) {
        const d = fracDistanceAng(atom.refFrac, c.center, refCell);
        sum2 += d*d; maxResidual = Math.max(maxResidual, d); count += 1;
        mapping.push({ superIndex: atom.superIndex, refIndex: c.refIndex, symbol: atom.originalSymbol, referenceSymbol: c.symbol, effectiveSpecies: atom.effectiveSpecies, refFrac: atom.refFrac.slice(), residualAng: d });
      });
    });
    mapping.sort(function (a, b) { return a.superIndex - b.superIndex; });
    return { clusters: clusters, mapping: mapping, rmsResidualAng: count ? Math.sqrt(sum2 / count) : Infinity, maxResidualAng: maxResidual };
  }

  function candidateFromMatrix(structure, M, options) {
    options = options || {};
    const s = normalizeStructure(structure);
    const det = Math.round(mat3Det(M));
    if (!Number.isFinite(det) || det <= 0) throw new Error('Transformation matrix determinant must be positive.');
    const refCell = validateCell(matMul(mat3Inverse(M), s.cell));
    const alias = options.speciesAlias || parseSpeciesAlias(options.speciesAliasText || '');
    const opt = Object.assign({}, options, { speciesAlias: alias });
    const transformed = s.atoms.map(function (atom) {
      const eff = effectiveSpecies(atom.symbol, opt);
      return { superIndex: atom.index, originalSymbol: atom.symbol, referenceSymbol: eff === '*' ? atom.symbol : eff, effectiveSpecies: eff, refFrac: wrapFrac(rowVecMat(atom.frac, M)) };
    });
    const cl = clusterReferenceSites(transformed, refCell, opt);
    let countPenalty = 0;
    cl.clusters.forEach(function (c) { countPenalty += Math.abs(c.members.length - det) / Math.max(det, 1); });
    const speciesPenalty = opt.speciesMode === 'ignore' ? 1 : 0;
    const shapePenalty = shapePenaltyForCell(refCell);
    const score = asNumber(options.wRms, 1) * cl.rmsResidualAng
      + asNumber(options.wMax, 2) * cl.maxResidualAng
      + asNumber(options.wCount, 10) * countPenalty
      + asNumber(options.wSpecies, 50) * speciesPenalty
      + asNumber(options.wShape, 0.1) * shapePenalty;
    const warnings = [];
    if (s.atoms.length % det !== 0) warnings.push('Atom count is not divisible by det(M); defect or non-commensurate mapping may exist.');
    if (cl.maxResidualAng > asNumber(options.positionTolerance, 0.08)) warnings.push('Some atoms exceed the position tolerance.');
    if (opt.speciesMode === 'ignore') warnings.push('Species were ignored while constructing the map.');
    if (opt.speciesMode === 'alias' && Object.keys(alias).length) warnings.push('Species aliases were applied.');
    const refAtoms = cl.clusters.map(function (c) {
      return { index: c.refIndex, symbol: c.symbol, frac: wrapFrac(c.center.slice()), multiplicity: c.members.length, representativeSuperIndex: Math.min.apply(null, c.members.map(function (m) { return m.superIndex; })) };
    });
    return {
      ok: Number.isFinite(score), version: VERSION, searchVersion: options.searchVersion === 1 ? 1 : 2, rank: null, transform: M.map(function (r) { return r.slice(); }), det: det,
      supercell: { cell: s.cell.map(function (r) { return r.slice(); }), atomCount: s.atoms.length },
      reference: { cell: refCell, metric: cellMetric(refCell), atomCount: refAtoms.length, atoms: refAtoms },
      mapping: cl.mapping,
      metrics: { rmsResidualAng: cl.rmsResidualAng, maxResidualAng: cl.maxResidualAng, countPenalty: countPenalty, speciesPenalty: speciesPenalty, shapePenalty: shapePenalty, score: score },
      warnings: warnings
    };
  }

  function parseSupercellSize(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const parts = raw.replace(/[×＊*]/g, 'x').split(/[x,;\s]+/).filter(Boolean);
    if (!parts.length || parts.length > 3) throw new Error('Supercell size must be like 2x2x2, 2x2x1, or 2 2 1.');
    const out = parts.map(function (p) {
      const v = Number(p);
      if (!Number.isInteger(v) || v < 1) throw new Error('Supercell size entries must be positive integers.');
      return v;
    });
    while (out.length < 3) out.push(1);
    return out.slice(0, 3);
  }

  function matrixFromSupercellSize(size) {
    return [[size[0],0,0],[0,size[1],0],[0,0,size[2]]];
  }

  function matrixKey(m) { return m.map(function (r) { return r.join(','); }).join(';'); }

  function rankCandidates(structure, options) {
    options = options || {};
    const s = normalizeStructure(structure);
    const mode = String(options.mode || 'auto').toLowerCase();
    const sizeMode = String(options.sizeMode || 'hnf').toLowerCase();
    const vacuumAxisIndex = (mode === '2d' || mode === 'slab') ? axisNameToIndex(options.vacuumAxis || 'auto', s.cell) : null;
    const matrices = [];
    const seen = new Set();
    function addMatrix(M) {
      const key = matrixKey(M);
      if (!seen.has(key)) { seen.add(key); matrices.push(M); }
    }

    let sizeVec = null;
    try { sizeVec = parseSupercellSize(options.supercellSizeText || options.supercellSize || ''); }
    catch (e) { throw e; }
    if (sizeVec) addMatrix(matrixFromSupercellSize(sizeVec));

    if (sizeMode !== 'exact' || !sizeVec) {
      const searchOptions = Object.assign({}, options, { vacuumAxisIndex: vacuumAxisIndex });
      for (const M of generateHnfMatrices(asNumber(options.maxDet, 16), searchOptions)) {
        let axis = vacuumAxisIndex;
        if (options.searchVersion !== 1 && mode === 'auto') {
          // Reduce a planar sublattice without assuming a vacuum axis in full 3D.
          const fixed = [0,1,2].filter(k => isVacuumConstrainedMatrix(M, k));
          if (fixed.length === 1) axis = fixed[0];
        }
        addMatrix(options.searchVersion === 1 || axis === null ? M : reducePlanarMatrix(M, s.cell, axis));
      }
    }

    const out = [];
    matrices.forEach(function (M) {
      try {
        const c = candidateFromMatrix(s, M, options);
        if (c.ok) {
          if (sizeVec && matrixKey(M) === matrixKey(matrixFromSupercellSize(sizeVec))) {
            c.warnings = c.warnings || [];
            c.warnings.push('Candidate was generated from the requested supercell size ' + sizeVec.join('x') + '.');
          }
          out.push(c);
        }
      } catch (_) {}
    });
    out.sort(function (a, b) {
      const aSize = sizeVec && matrixKey(a.transform) === matrixKey(matrixFromSupercellSize(sizeVec));
      const bSize = sizeVec && matrixKey(b.transform) === matrixKey(matrixFromSupercellSize(sizeVec));
      if (sizeMode === 'prefer' && aSize !== bSize) return aSize ? -1 : 1;
      if (a.metrics.score !== b.metrics.score) return a.metrics.score - b.metrics.score;
      if (b.det !== a.det) return b.det - a.det;
      return a.reference.atomCount - b.reference.atomCount;
    });
    out.forEach(function (c, i) { c.rank = i + 1; });
    return out.slice(0, Math.max(1, Math.round(asNumber(options.topN, 20))));
  }

  function exportOpenMX(candidate, options) {
    options = options || {};
    if (!candidate) throw new Error('Candidate is required.');
    const digits = Math.max(4, Math.round(asNumber(options.digits, 10)));
    const lines = [];
    lines.push('# PQCrystalAnalyzer unfolding reference mapper v' + VERSION);
    lines.push('# det(M) = ' + candidate.det);
    lines.push('# M = ' + matrixToInline(candidate.transform));
    lines.push('# reference atoms = ' + candidate.reference.atomCount + ', supercell atoms = ' + candidate.supercell.atomCount);
    lines.push('# RMS residual = ' + formatNumber(candidate.metrics.rmsResidualAng, 6) + ' Ang, max residual = ' + formatNumber(candidate.metrics.maxResidualAng, 6) + ' Ang');
    if (candidate.warnings && candidate.warnings.length) candidate.warnings.forEach(function (w) { lines.push('# WARNING: ' + w); });
    lines.push('# Please verify this reference cell and atom correspondence before production runs.');
    lines.push('<Unfolding.ReferenceVectors');
    candidate.reference.cell.forEach(function (v) { lines.push('  ' + v.map(function (x) { return formatNumber(x, digits); }).join('  ')); });
    lines.push('Unfolding.ReferenceVectors>');
    lines.push('');
    lines.push('<Unfolding.Map');
    candidate.mapping.forEach(function (m) { lines.push('  ' + m.superIndex + '  ' + m.refIndex); });
    lines.push('Unfolding.Map>');
    lines.push('');
    return lines.join('\n');
  }

  function csvEscape(x) { const s = String(x == null ? '' : x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

  function exportMappingCSV(candidate) {
    if (!candidate) throw new Error('Candidate is required.');
    const rows = [['super_index','ref_index','symbol','reference_symbol','residual_A','ref_f1','ref_f2','ref_f3'].join(',')];
    candidate.mapping.forEach(function (m) { rows.push([m.superIndex, m.refIndex, m.symbol, m.referenceSymbol, m.residualAng, m.refFrac[0], m.refFrac[1], m.refFrac[2]].map(csvEscape).join(',')); });
    return rows.join('\n') + '\n';
  }

  function exportReferenceXYZ(candidate) {
    if (!candidate) throw new Error('Candidate is required.');
    const lines = [String(candidate.reference.atoms.length), 'Reference cell generated by PQCrystalAnalyzer unfolding mapper v' + VERSION];
    candidate.reference.atoms.forEach(function (a) { const c = fracToCart(a.frac, candidate.reference.cell); lines.push([a.symbol, formatNumber(c[0], 10), formatNumber(c[1], 10), formatNumber(c[2], 10)].join(' ')); });
    return lines.join('\n') + '\n';
  }

  function exportJSON(candidate) { if (!candidate) throw new Error('Candidate is required.'); return JSON.stringify(candidate, null, 2); }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain' });
    if (typeof global.downloadBlob === 'function') { global.downloadBlob(filename, blob); return; }
    const a = global.document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    global.document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  const HELP_TEXT = {
    mode: 'auto/3D searches full 3D HNF candidates. 2D slab keeps the selected vacuum axis uncontracted and is suitable for slabs.',
    vacuumAxis: 'Used in 2D slab mode. auto chooses the longest lattice vector. Choose a, b, or c manually when the slab vacuum direction is known.',
    maxDet: 'Maximum volume ratio det(M)=V_super/V_reference. For a 2x2x1 supercell use at least 4; for 2x2x2 use at least 8.',
    topN: 'Number of ranked candidates displayed. The top candidate is selected automatically after a search.',
    maxCandidates: 'Safety limit for candidate matrices. Increase it if max det is large and expected candidates are missing.',
    positionTol: 'Tolerance in Angstrom for grouping equivalent atomic sites in the reference cell. 0.05-0.10 A is typical for mildly relaxed structures.',
    speciesMode: 'strict keeps species identical. alias maps dopants to host species using the alias field. ignore maps by geometry only and should be checked carefully.',
    alias: 'Species alias list for doped systems, e.g. Al->Si, Ga->Si. This is used only when species mode is alias.',
    digits: 'Decimal places used for Unfolding.ReferenceVectors export.',
    showRefCell: 'Displays the selected reference cell as an orange dashed cell overlay anchored at the current scene origin.',
    showMapLabels: 'Displays the reference atom index from Unfolding.Map on each supercell atom.',
    find: 'Enumerates integer matrices M, computes a=M^-1 A, clusters atoms in the reference cell, and ranks candidates.',
    export: 'Exports OpenMX blocks, mapping CSV, full JSON candidate data, or a reference-cell XYZ preview.'
  };

  function helpButton(key) { return '<button class="helpBtn" data-pqunfold-help="' + key + '" data-pqv-help-text="' + escapeHTML(HELP_TEXT[key] || 'No help text is available.') + '" type="button">?</button>'; }

  function closeHelpPopover() {
    const old = $('pqunfoldHelpPopover');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  function showHelpPopover(key, anchor) {
    if (!global.document) return;
    closeHelpPopover();
    const pop = global.document.createElement('div');
    pop.id = 'pqunfoldHelpPopover';
    pop.className = 'helpPopover';
    pop.style.zIndex = '5000';
    pop.innerHTML = '<button class="helpClose" type="button" aria-label="Close">x</button><b>Band unfolding help</b><br>' + escapeHTML(HELP_TEXT[key] || 'No help text is available.');
    global.document.body.appendChild(pop);
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 20, bottom: 20 };
    pop.style.left = Math.min(Math.max(8, r.left), Math.max(8, global.innerWidth - 420)) + 'px';
    pop.style.top = Math.min(Math.max(8, r.bottom + 6), Math.max(8, global.innerHeight - pop.offsetHeight - 8)) + 'px';
    const close = pop.querySelector('.helpClose');
    if (close) close.addEventListener('click', closeHelpPopover);
  }

  function bindHelpButtons(root) {
    if (!root || !root.querySelectorAll) return;
    if (global.pqvBindHelp) { global.pqvBindHelp(root); return; }
    root.querySelectorAll('[data-pqunfold-help]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); showHelpPopover(btn.getAttribute('data-pqunfold-help'), btn); });
    });
  }

  const Core = {
    version: VERSION,
    normalizeStructure: normalizeStructure,
    getCurrentStructure: structureFromScene,
    generateHnfMatrices: generateHnfMatrices,
    candidateFromMatrix: candidateFromMatrix,
    rankCandidates: rankCandidates,
    exportOpenMX: exportOpenMX,
    exportMappingCSV: exportMappingCSV,
    exportReferenceXYZ: exportReferenceXYZ,
    exportJSON: exportJSON,
    _math: { dot: dot, cross: cross, norm: norm, mat3Det: mat3Det, mat3Inverse: mat3Inverse, matMul: matMul, rowVecMat: rowVecMat, cellMetric: cellMetric, fracDistanceAng: fracDistanceAng }
  };

  const UIState = { candidates: [], selected: null, overlayTimer: null, sourceKey:null };
  let active=false,generation=0,overlayListeners=null,overlayFrame=null;

  function numberValue(id, fallback) { const el = $(id); return el ? asNumber(el.value, fallback) : fallback; }
  function selectValue(id, fallback) { const el = $(id); return el ? el.value : fallback; }
  function textValue(id, fallback) { const el = $(id); return el ? el.value : fallback; }

  function optionsFromUI() {
    return {
      maxDet: numberValue('pqunfoldMaxDet', 16), minDet: 2, topN: numberValue('pqunfoldTopN', 20), maxCandidates: numberValue('pqunfoldMaxCandidates', 5000),
      sizeMode: selectValue('pqunfoldSizeMode', 'hnf'), supercellSizeText: textValue('pqunfoldSupercellSize', ''),
      mode: selectValue('pqunfoldMode', 'auto'), vacuumAxis: selectValue('pqunfoldVacuumAxis', 'auto'), positionTolerance: numberValue('pqunfoldPositionTol', 0.08),
      speciesMode: selectValue('pqunfoldSpeciesMode', 'strict'), speciesAliasText: textValue('pqunfoldSpeciesAlias', ''), speciesAlias: parseSpeciesAlias(textValue('pqunfoldSpeciesAlias', '')),
      digits: numberValue('pqunfoldDigits', 10), wRms: 1.0, wMax: 2.0, wCount: 10.0, wSpecies: 50.0, wShape: 0.1
    };
  }

  function getViewerState() {
    if (PQCA.LegacyBridge && typeof PQCA.LegacyBridge.getState === 'function') { try { return PQCA.LegacyBridge.getState(); } catch (_) {} }
    if (global.S) return global.S;
    return null;
  }

  function sceneOrigin() {
    const st = getViewerState();
    if (st && Array.isArray(st.origin)) return clone3(st.origin);
    try { const sc = typeof global.sceneJSON === 'function' ? global.sceneJSON() : null; if (sc && Array.isArray(sc.origin)) return clone3(sc.origin); } catch (_) {}
    return [0,0,0];
  }

  function plotBox() { const p = $('plot'); return p ? p.parentElement : null; }

  function ensureViewerOverlay() {
    const box = plotBox();
    if (!box || !global.document) return null;
    let overlay = $('pqunfoldViewerOverlay');
    if (!overlay) {
      overlay = global.document.createElement('div');
      overlay.id = 'pqunfoldViewerOverlay';
      overlay.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:16;overflow:hidden;';
      overlay.innerHTML = '<svg id="pqunfoldRefCellSvg" style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;"></svg><div id="pqunfoldMapLabelLayer" style="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;"></div>';
      box.appendChild(overlay);
    }
    return overlay;
  }

  function clearViewerOverlay() {
    const svg = $('pqunfoldRefCellSvg');
    const layer = $('pqunfoldMapLabelLayer');
    if (svg) svg.innerHTML = '';
    if (layer) layer.innerHTML = '';
  }

  function quatRotate(q, v) {
    if (!Array.isArray(q) || q.length < 4) return v.slice();
    const qv = [q[0], q[1], q[2]], w = q[3];
    const uv = cross(qv, v), uuv = cross(qv, uv);
    return add(v, add(scale(uv, 2*w), scale(uuv, 2)));
  }

  function unit(v, fallback) { const n = norm(v); return n > EPS ? scale(v, 1/n) : (fallback || [0,0,1]).slice(); }

  function projectWorldFallback(pos, box) {
    const st = getViewerState() || {}, cam = st.camera || {}, cfg = st.config || {};
    const target = clone3(cam.target || [0,0,0]);
    const q = cam.q || cam.quat || cam.quaternion || [0,0,0,1];
    const eye = add(target, quatRotate(q, [0,0,asNumber(cam.distance, 10)]));
    const forward = unit(sub(target, eye), [0,0,-1]);
    const up0 = unit(quatRotate(q, [0,1,0]), [0,1,0]);
    const right = unit(cross(forward, up0), [1,0,0]);
    const up = unit(cross(right, forward), [0,1,0]);
    const rel = sub(pos, eye);
    const cx = dot(rel, right), cy = dot(rel, up), cz = dot(rel, forward);
    const w = Math.max(1, box.clientWidth || 1), h = Math.max(1, box.clientHeight || 1), aspect = w / h;
    let ndcX, ndcY;
    if ((cfg.projectionMode || cfg.projection) === 'perspective') {
      if (cz <= 1.0e-6) return null;
      const ff = 1 / Math.tan(asNumber(cfg.cameraFov, 45) * Math.PI / 360);
      ndcX = (cx * ff / aspect) / cz; ndcY = (cy * ff) / cz;
    } else {
      const os = asNumber(cfg.orthoScale, asNumber(cam.orthoScale, 10));
      ndcX = cx / (os * aspect); ndcY = cy / os;
    }
    if (!finiteNumber(ndcX) || !finiteNumber(ndcY)) return null;
    return { x: (ndcX * 0.5 + 0.5) * w, y: (-ndcY * 0.5 + 0.5) * h, z: cz, visible: ndcX > -2 && ndcX < 2 && ndcY > -2 && ndcY < 2 };
  }

  function normalizeScreenPointForOverlay(p, box) {
    if (!p || !box || !box.getBoundingClientRect) return null;
    const rect = box.getBoundingClientRect();
    const w = Math.max(1, box.clientWidth || rect.width || 1);
    const h = Math.max(1, box.clientHeight || rect.height || 1);
    let x = Number(p.x), y = Number(p.y);
    if (!finiteNumber(x) || !finiteNumber(y)) return null;
    const looksClient = (x >= rect.left - 2 && x <= rect.right + 2) ||
      (y >= rect.top - 2 && y <= rect.bottom + 2);
    if (looksClient) { x -= rect.left; y -= rect.top; }
    const depth = finiteNumber(p.depth) ? p.depth : (finiteNumber(p.z) ? p.z : 0);
    const visible = p.visible === false ? false :
      x >= -80 && x <= w + 80 && y >= -80 && y <= h + 80 &&
      (!finiteNumber(depth) || depth > 0);
    return { x: x, y: y, z: depth, depth: depth, visible: visible };
  }

  function projectWorld(pos, box) {
    if (typeof global.worldToScreen === 'function') {
      try {
        const p = global.worldToScreen(pos);
        if (Array.isArray(p) && p.length >= 2) return normalizeScreenPointForOverlay({ x: p[0], y: p[1], depth: p[2] || 0 }, box);
        if (p && finiteNumber(p.x) && finiteNumber(p.y)) return normalizeScreenPointForOverlay(p, box);
      } catch (_) {}
    }
    const p = projectWorldFallback(pos, box);
    if (p) p.depth = p.z;
    return p;
  }

  function projectWorldClient(pos) {
    if (typeof global.worldToScreen !== 'function') return null;
    try {
      const p = global.worldToScreen(pos);
      if (Array.isArray(p) && p.length >= 2) return { x: p[0], y: p[1], depth: p[2] || 0 };
      if (p && finiteNumber(p.x) && finiteNumber(p.y)) {
        const depth = finiteNumber(p.depth) ? p.depth : (finiteNumber(p.z) ? p.z : 0);
        return { x: p.x, y: p.y, depth: depth, visible: p.visible !== false };
      }
    } catch (_) {}
    return null;
  }

  function fontCssFallback(name) {
    if (typeof global.fontCss === 'function') { try { return global.fontCss(name); } catch (_) {} }
    return name || 'Arial';
  }

  function nativeProjectedAtomRadiusPx(atom, rect, depth) {
    if (typeof global.projectedAtomRadiusPx === 'function') { try { return global.projectedAtomRadiusPx(atom, rect, depth); } catch (_) {} }
    const st = getViewerState() || {}, cfg = st.config || {};
    const denom = (cfg.projectionMode === 'orthographic') ? Math.max(0.001, asNumber(cfg.orthoScale, 10)) : Math.max(0.001, depth);
    const baseRadius = 0.7;
    return baseRadius * asNumber(cfg.atomScale, 0.55) * (rect.height * 1.25) / denom;
  }

  function nativeLabelOccluded(atom, sp, rect) {
    if (typeof global.isLabelOccludedByAtom === 'function') { try { return global.isLabelOccludedByAtom(atom, sp, rect); } catch (_) {} }
    return false;
  }

  function nativeMapColor() { return '#ff6f00'; }

  function svgLine(svg, p1, p2, color, width, dash) {
    const ln = global.document.createElementNS('http://www.w3.org/2000/svg', 'line');
    ln.setAttribute('x1', String(p1.x)); ln.setAttribute('y1', String(p1.y)); ln.setAttribute('x2', String(p2.x)); ln.setAttribute('y2', String(p2.y));
    ln.setAttribute('stroke', color); ln.setAttribute('stroke-width', String(width)); ln.setAttribute('stroke-linecap', 'round');
    if (dash) ln.setAttribute('stroke-dasharray', dash);
    svg.appendChild(ln);
  }

  function svgText(svg, p, text) {
    const t = global.document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', String(p.x + 4)); t.setAttribute('y', String(p.y - 4));
    t.setAttribute('fill', '#e65100'); t.setAttribute('font-size', '13'); t.setAttribute('font-weight', '700');
    t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke', 'white'); t.setAttribute('stroke-width', '3');
    t.textContent = text; svg.appendChild(t);
  }

  function cellCorners(origin, cell) {
    const a = cell[0], b = cell[1], c = cell[2], o = origin.slice();
    return [o, add(o,a), add(o,b), add(o,c), add(add(o,a),b), add(add(o,a),c), add(add(o,b),c), add(add(add(o,a),b),c)];
  }

  function updateViewerOverlay() {
    if(!active)return;
    const showCell = $('pqunfoldShowRefCell') && $('pqunfoldShowRefCell').checked;
    const showLabels = $('pqunfoldShowMapLabels') && $('pqunfoldShowMapLabels').checked;
    const c = UIState.selected;
    if (!showCell && !showLabels) { clearViewerOverlay(); return; }
    if (!c) return;
    ensureViewerOverlay();
    const box = plotBox(), svg = $('pqunfoldRefCellSvg'), layer = $('pqunfoldMapLabelLayer');
    if (!box || !svg || !layer) return;
    svg.innerHTML = ''; layer.innerHTML = '';
    const origin = sceneOrigin();
    if (showCell) {
      const pts = cellCorners(origin, c.reference.cell).map(function (w) { return projectWorld(w, box); });
      [[0,1],[0,2],[0,3],[1,4],[1,5],[2,4],[2,6],[3,5],[3,6],[4,7],[5,7],[6,7]].forEach(function (e) {
        const p1 = pts[e[0]], p2 = pts[e[1]];
        if (p1 && p2 && (p1.visible || p2.visible)) svgLine(svg, p1, p2, '#ff6f00', 2.2, '6 3');
      });
      const pa = projectWorld(add(origin, c.reference.cell[0]), box), pb = projectWorld(add(origin, c.reference.cell[1]), box), pc = projectWorld(add(origin, c.reference.cell[2]), box);
      if (pa) svgText(svg, pa, 'a_ref'); if (pb) svgText(svg, pb, 'b_ref'); if (pc) svgText(svg, pc, 'c_ref');
    }
    if (showLabels) {
      const st = getViewerState() || {}, cfg = st.config || {};
      const displayAtoms = Array.isArray(st.displayAtoms) ? st.displayAtoms : null;
      const mapBySuperIndex = new Map();
      c.mapping.forEach(function (m) { mapBySuperIndex.set(m.superIndex, m); });
      const rect = box.getBoundingClientRect();
      const frag = global.document.createDocumentFragment();
      let count = 0;
      if (displayAtoms && displayAtoms.length && typeof global.worldToScreen === 'function') {
        displayAtoms.forEach(function (atom) {
          const superIndex = Number(atom.baseIndex) + 1;
          const m = mapBySuperIndex.get(superIndex);
          if (!m || !Array.isArray(atom.position)) return;
          const sp = projectWorldClient(atom.position);
          if (!sp || sp.visible === false || sp.depth <= 0) return;
          if (nativeLabelOccluded(atom, sp, rect)) return;
          if (count++ > 800) return;
          const el = global.document.createElement('span');
          el.className = 'atomLabel pqunfoldMapLabel';
          el.textContent = String(m.refIndex);
          const atomPx = nativeProjectedAtomRadiusPx(atom, rect, sp.depth);
          const scaleFactor = clamp(atomPx / 42, 0.08, 2.6);
          el.style.left = (sp.x - rect.left) + 'px';
          el.style.top = (sp.y - rect.top) + 'px';
          el.style.fontFamily = fontCssFallback(cfg.labelFont || cfg.uiFont || 'Arial');
          el.style.fontSize = Math.max(1, asNumber(cfg.labelFontSize, 36) * scaleFactor) + 'px';
          el.style.color = nativeMapColor();
          el.style.zIndex = String(Math.max(0, 100000 - Math.round(sp.depth * 100)));
          el.title = 'super atom ' + m.superIndex + ' -> reference atom ' + m.refIndex;
          frag.appendChild(el);
        });
        layer.appendChild(frag);
      } else {
        let structure = null;
        try { structure = structureFromScene(); } catch (_) {}
        if (structure) {
          const byIndex = new Map();
          structure.atoms.forEach(function (a) { byIndex.set(a.index, a); });
          c.mapping.forEach(function (m) {
            const atom = byIndex.get(m.superIndex); if (!atom) return;
            const p = projectWorld(add(origin, fracToCart(atom.frac, structure.cell)), box);
            if (!p || !p.visible) return;
            const el = global.document.createElement('span');
            el.className = 'atomLabel pqunfoldMapLabel';
            el.textContent = String(m.refIndex);
            el.style.left = p.x + 'px';
            el.style.top = p.y + 'px';
            el.style.fontFamily = fontCssFallback(cfg.labelFont || cfg.uiFont || 'Arial');
            el.style.fontSize = Math.max(1, asNumber(cfg.labelFontSize, 36)) + 'px';
            el.style.color = nativeMapColor();
            el.style.zIndex = String(Math.max(0, 100000 - Math.round(asNumber(p.depth || p.z, 0) * 100)));
            el.title = 'super atom ' + m.superIndex + ' -> reference atom ' + m.refIndex;
            layer.appendChild(el);
          });
        }
      }
    }
  }

  function ensureOverlayLoop() {
    if (!active||UIState.overlayTimer) return;
    UIState.overlayTimer = global.setInterval(function () {
      const active = ($('pqunfoldShowRefCell') && $('pqunfoldShowRefCell').checked) || ($('pqunfoldShowMapLabels') && $('pqunfoldShowMapLabels').checked);
      if (active) updateViewerOverlay();
    }, 250);
  }

  function bindOverlayEvents() {
    if(overlayListeners)return;overlayListeners=new AbortController();
    const box=plotBox(),signal=overlayListeners.signal,schedule=()=>{if(overlayFrame!==null)return;overlayFrame=global.requestAnimationFrame(()=>{overlayFrame=null;updateViewerOverlay();});};
    if(box)for(const name of ['mousedown','mousemove','mouseup','wheel','touchstart','touchmove','touchend'])box.addEventListener(name,schedule,{passive:true,signal});
    global.addEventListener('resize',schedule,{signal});
  }

  function candidateSummaryLine(c) {
    const m = c.reference.metric;
    return '#' + c.rank + ' det=' + c.det + ' atoms=' + c.reference.atomCount + ' score=' + formatNumber(c.metrics.score, 5)
      + ' rms=' + formatNumber(c.metrics.rmsResidualAng, 5) + 'A max=' + formatNumber(c.metrics.maxResidualAng, 5) + 'A'
      + ' cell=(' + formatNumber(m.a, 4) + ', ' + formatNumber(m.b, 4) + ', ' + formatNumber(m.c, 4) + ') M=' + matrixToInline(c.transform);
  }

  function sourceKey(structure=structureFromScene(),opts=optionsFromUI()){
    const {digits,...scientific}=opts;return JSON.stringify([structure.cell,structure.atoms,scientific]);
  }
  function invalidate(){
    if(!UIState.sourceKey)return;
    let current=null;try{current=sourceKey();}catch{}
    if(current===UIState.sourceKey)return;
    UIState.sourceKey=null;UIState.candidates=[];UIState.selected=null;
    PQCA.lastUnfoldingReferenceCandidates=[];PQCA.lastUnfoldingReferenceCandidate=null;
    renderCandidateList();clearViewerOverlay();updatePreview('openmx');
    msg('Structure or options changed. Find unfolding reference candidates again.');
  }
  function selectCandidate(rank){
    invalidate();const c=UIState.candidates.find(c=>c.rank===rank);
    if(!c)return false;
    UIState.selected=c;PQCA.lastUnfoldingReferenceCandidate=c;renderCandidateList();updatePreview('openmx');updateViewerOverlay();
    msg('Selected unfolding reference candidate #'+c.rank+' with det(M)='+c.det+'.');return true;
  }
  function updatePreview(kind) {
    const out = $('pqunfoldOutput'), c = UIState.selected;
    if (!out) return;
    if (!c) { out.value = 'No unfolding reference candidate selected.'; return; }
    if (kind === 'csv') out.value = exportMappingCSV(c);
    else if (kind === 'json') out.value = exportJSON(c);
    else if (kind === 'xyz') out.value = exportReferenceXYZ(c);
    else out.value = exportOpenMX(c, optionsFromUI());
  }

  function renderCandidateList() {
    const box = $('pqunfoldCandidateList');
    if (!box) return;
    if (!UIState.candidates.length) { box.innerHTML = '<div class="small">No candidates.</div>'; return; }
    box.innerHTML = '';
    UIState.candidates.forEach(function (c) {
      const row = global.document.createElement('div');
      row.className = 'pqunfoldCandidateRow';
      row.style.cssText = 'display:grid;grid-template-columns:auto 1fr;gap:6px;align-items:start;border-bottom:1px solid #e5e5e5;padding:4px 0;font-size:12px;';
      const btn = global.document.createElement('button');
      btn.type = 'button'; btn.textContent = UIState.selected === c ? 'Selected' : 'Select';
      btn.dataset.pqunfoldRank=String(c.rank);
      btn.addEventListener('click', function () {selectCandidate(c.rank);});
      const desc = global.document.createElement('div');
      const node = (tag, className, value) => Object.assign(global.document.createElement(tag), {className, textContent:value||''});
      const isSelected = UIState.selected === c;
      const short = '#' + c.rank + ' · ' + c.reference.atomCount + ' atoms · det ' + c.det;
      row.classList.toggle('ufSelected', isSelected);
      row.dataset.ufReference = 'Reference ' + short;
      btn.setAttribute('aria-pressed', String(isSelected));
      const warning = c.warnings?.length ? 'Warning: ' + c.warnings.join(' | ') : '';
      const original = node('div', 'ufClassic');
      original.append(node('b', '', candidateSummaryLine(c)));
      if (warning) {
        const oldWarn = node('span', '', warning);
        oldWarn.style.color = '#9a6700';
        original.append(node('br', ''), oldWarn);
      }
      const rich = node('div', 'ufRich');
      rich.hidden = true;
      rich.append(node('b', '', short),
        node('div', '', 'RMS ' + formatNumber(c.metrics.rmsResidualAng, 5) + ' Å'));
      if (warning) rich.append(node('div', 'ufWarning', warning));
      const details = node('details', 'ufCellDetails'), m = c.reference.metric;
      details.append(node('summary', '', 'Cell & matrix'),
        node('div', '', 'Score: ' + formatNumber(c.metrics.score, 5)),
        node('div', '', 'Max residual: ' + formatNumber(c.metrics.maxResidualAng, 5) + ' Å'),
        node('div', '', 'Cell (Å): (' + [m.a, m.b, m.c].map(a => formatNumber(a, 4)).join(', ') + ')'));
      const matrix = node('div', 'ufMatrix');
      matrix.setAttribute('aria-label', 'Transformation matrix');
      for (const line of c.transform) for (const v of line) matrix.append(node('span', '', String(v)));
      details.append(matrix);
      rich.append(details);
      desc.append(original, rich);
      row.appendChild(btn); row.appendChild(desc); box.appendChild(row);
    });
  }

  function setBusy(flag) { const btn = $('pqunfoldFindBtn'); if (btn) btn.disabled = !!flag; }

  function prepareView(rank,snapshot=null,searchVersion=1){
    const structure=snapshot?normalizeStructure(global.PQSeekPathSpglibBridge.structureFromCurrentScene(snapshot)):structureFromScene();
    const candidates=rankCandidates(structure,{...optionsFromUI(),searchVersion});
    if(!candidates.some(c=>c.rank===rank))throw Error('Saved unfolding rank unavailable');
    return {candidates,rank};
  }
  function commitView(prepared){
    UIState.sourceKey=sourceKey();UIState.candidates=prepared.candidates;UIState.selected=prepared.candidates.find(c=>c.rank===prepared.rank);
    PQCA.lastUnfoldingReferenceCandidates=UIState.candidates;PQCA.lastUnfoldingReferenceCandidate=UIState.selected;
    renderCandidateList();updatePreview('openmx');updateViewerOverlay();ensureOverlayLoop();
  }
  function clearView(){UIState.sourceKey=null;UIState.candidates=[];UIState.selected=null;PQCA.lastUnfoldingReferenceCandidates=[];PQCA.lastUnfoldingReferenceCandidate=null;renderCandidateList();clearViewerOverlay();updatePreview('openmx');}
  async function findCandidates(valid=null) {
    if(!active)throw Error('Band unfolding disabled');const token=generation;
    try {
      const owner=global.pqcaValidatedOwner;
      const revision=owner&&JSON.stringify(owner.readRevision());
      const check=typeof valid==='function'?valid:()=>!owner||(!owner.isBlocked()||(owner.cropActive()||owner.sourceActive())&&!owner.selectionBlocked()&&!owner.sourceBusy())&&revision===JSON.stringify(owner.readRevision());
      const structure=structureFromScene(),opts=optionsFromUI(),key=sourceKey(structure,opts);
      setBusy(true); msg('Finding unfolding reference candidates...'); await new Promise(function (resolve) { setTimeout(resolve, 0); });
      if(!active||token!==generation||!check())return null;
      const candidates=rankCandidates(structure,opts);
      if(!active||token!==generation||!check()||key!==sourceKey())return null;
      UIState.sourceKey=key;UIState.candidates=candidates;
      UIState.selected = UIState.candidates[0] || null;
      const showRef = $('pqunfoldShowRefCell');
      if (UIState.selected && showRef) showRef.checked = true;
      PQCA.lastUnfoldingReferenceCandidates = UIState.candidates;
      PQCA.lastUnfoldingReferenceCandidate = UIState.selected;
      renderCandidateList(); updatePreview('openmx'); updateViewerOverlay(); ensureOverlayLoop();
      msg('Found ' + UIState.candidates.length + ' unfolding reference candidate(s).');
      return UIState.candidates;
    } catch (e) {
      console.error(e); msg('Unfolding reference search failed: ' + (e && e.message ? e.message : e)); return [];
    } finally { if(token===generation)setBusy(false); }
  }

  function exportSelected(kind) {
    invalidate();const c = UIState.selected;
    if (!c) { msg('Select or find a candidate first.'); return false; }
    let text = '', filename = '', mime = 'text/plain';
    if (kind === 'openmx') { text = exportOpenMX(c, optionsFromUI()); filename = 'openmx_unfolding_reference.dat'; }
    else if (kind === 'csv') { text = exportMappingCSV(c); filename = 'openmx_unfolding_map.csv'; mime = 'text/csv'; }
    else if (kind === 'json') { text = exportJSON(c); filename = 'unfolding_reference_candidate.json'; mime = 'application/json'; }
    else if (kind === 'xyz') { text = exportReferenceXYZ(c); filename = 'unfolding_reference_cell.xyz'; }
    else return;
    const out = $('pqunfoldOutput'); if (out) out.value = text;
    downloadText(filename, text, mime); msg('Exported ' + filename + '.');return true;
  }

  function usageHTML() {
    return '<ol style="margin:4px 0 4px 1.3em;padding:0;">'
      + '<li>Load or build a supercell structure.</li>'
      + '<li>Set <b>max det</b> to the expected supercell/reference volume ratio or larger. Example: 2x2x1 -> 4.</li>'
      + '<li>For slabs, choose <b>2D slab</b> and set the vacuum axis if auto is ambiguous.</li>'
      + '<li>Click <b>Find reference candidates</b>, inspect the ranked candidates, and select the physically meaningful one.</li>'
      + '<li>A successful search shows the first candidate’s reference cell. You can hide it with <b>show reference cell</b> or turn on <b>show map labels</b> separately.</li>'
      + '<li>Export the OpenMX block and paste it into your OpenMX input file.</li>'
      + '</ol>';
  }

  function installGroupToggle(panel) {
    if (!panel || !panel.classList) return;
    const h = Array.prototype.find.call(panel.children || [], function (el) { return el && el.tagName === 'H4'; });
    if (!h || h.dataset.pqunfoldToggleBound === '1') return;
    let b = h.querySelector('.grpToggle');
    if (!b) { b = global.document.createElement('button'); b.type = 'button'; b.className = 'grpToggle'; h.insertBefore(b, h.firstChild); }
    panel.classList.add('grpCollapsed');
    b.textContent = '+';
    h.dataset.pqunfoldToggleBound = '1';
    h.addEventListener('click', function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest('.helpBtn')) return;
      const collapsed = panel.classList.toggle('grpCollapsed');
      b.textContent = collapsed ? '+' : '−';
    });
  }

  function installPanel() {
    if (!global.document || $('pqunfoldPanel')) return;
    const control = $('controlPanel'); if (!control) return;
    const panel = global.document.createElement('div');
    panel.className = 'grp tone6'; panel.id = 'pqunfoldPanel';
    panel.innerHTML = '<h4>Band unfolding / Reference cell</h4>'
      + '<div class="grid">'
      + '<details class="foldTab"><summary>Usage</summary><div class="foldTabBody"><div class="small" style="flex-basis:100%;line-height:1.45;">' + usageHTML() + '</div>'
      + '<span class="small" style="flex-basis:100%;">Workflow: set search conditions → find candidates → inspect viewer overlay → export OpenMX blocks.</span></div></details>'
      + '<details class="foldTab" open><summary>1. Search setup</summary><div class="foldTabBody">'
      + '<div class="subgrp"><span class="subTitle">&lt;Cell dimensionality&gt;</span>'
      + '<label>mode <select id="pqunfoldMode"><option value="auto" selected>auto</option><option value="3d">3D</option><option value="2d">2D slab</option></select></label>' + helpButton('mode')
      + '<label>vacuum axis <select id="pqunfoldVacuumAxis"><option value="auto" selected>auto</option><option value="a">a</option><option value="b">b</option><option value="c">c</option></select></label>' + helpButton('vacuumAxis')
      + '</div>'
      + '<div class="subgrp"><span class="subTitle">&lt;Candidate limits / known supercell size&gt;</span>'
      + '<label>search <select id="pqunfoldSizeMode"><option value="hnf" selected>max determinant / HNF</option><option value="prefer">prefer nx×ny×nz</option><option value="exact">exact nx×ny×nz only</option></select></label>'
      + '<label>size <input id="pqunfoldSupercellSize" type="text" style="width:7.5em" placeholder="2x2x2"></label>'
      + '<label>max det <input class="miniNum" id="pqunfoldMaxDet" type="number" min="2" step="1" value="16"></label>' + helpButton('maxDet')
      + '<label>top N <input class="miniNum" id="pqunfoldTopN" type="number" min="1" step="1" value="20"></label>' + helpButton('topN')
      + '<label>max candidates <input class="miniNum" id="pqunfoldMaxCandidates" type="number" min="100" step="100" value="5000"></label>' + helpButton('maxCandidates')
      + '<span class="small" style="flex-basis:100%;">Use size = 2x2x2 when the supercell replication is known. exact ignores max det; prefer puts that candidate first while also searching HNF matrices.</span>'
      + '</div>'
      + '<div class="subgrp"><span class="subTitle">&lt;Matching tolerance / species&gt;</span>'
      + '<label>pos tol Å <input class="miniNum" id="pqunfoldPositionTol" type="number" min="0.001" step="0.005" value="0.08"></label>' + helpButton('positionTol')
      + '<label>species <select id="pqunfoldSpeciesMode"><option value="strict" selected>strict</option><option value="alias">alias</option><option value="ignore">ignore</option></select></label>' + helpButton('speciesMode')
      + '<label>alias <input id="pqunfoldSpeciesAlias" type="text" style="width:12em" placeholder="Al->Si, Ga->Si"></label>' + helpButton('alias')
      + '</div>'
      + '<button id="pqunfoldFindBtn" type="button">Find reference candidates</button>' + helpButton('find')
      + '<span class="status" id="pqunfoldStatus">No unfolding reference candidate generated.</span>'
      + '<span class="small" style="flex-basis:100%;">幾何学的周期性に基づく提案です。欠陥・置換・再構成系では、OpenMX に使う前に必ず物理的妥当性を確認してください。</span>'
      + '</div></details>'
      + '<details class="foldTab" open><summary>2. Candidate list</summary><div class="foldTabBody" style="align-items:stretch;">'
      + '<div id="pqunfoldCandidateList" style="flex:1 1 100%;max-height:240px;overflow:auto;border:1px solid #ddd;border-radius:6px;background:#fff;padding:4px;box-sizing:border-box;"><div class="small">No candidates.</div></div>'
      + '</div></details>'
      + '<details class="foldTab" open><summary>3. Viewer overlay</summary><div class="foldTabBody">'
      + '<label><input id="pqunfoldShowRefCell" type="checkbox"> show reference cell</label>' + helpButton('showRefCell')
      + '<label><input id="pqunfoldShowMapLabels" type="checkbox"> show map labels</label>' + helpButton('showMapLabels')
      + '<span class="small" style="flex-basis:100%;">Map labels use the native atom-label placement, scaling, occlusion, and depth order. Their color is changed to orange.</span>'
      + '</div></details>'
      + '<details class="foldTab"><summary>4. Preview / export</summary><div class="foldTabBody">'
      + '<label>digits <input class="miniNum" id="pqunfoldDigits" type="number" min="4" max="16" step="1" value="10"></label>' + helpButton('digits')
      + '<button id="pqunfoldPreviewOpenmxBtn" type="button">Preview OpenMX</button>'
      + '<button id="pqunfoldPreviewCsvBtn" type="button">Preview CSV</button>'
      + '<button id="pqunfoldPreviewJsonBtn" type="button">Preview JSON</button>'
      + '<button id="pqunfoldExportOpenmxBtn" type="button">Export OpenMX block</button>'
      + '<button id="pqunfoldExportCsvBtn" type="button">Export mapping CSV</button>'
      + '<button id="pqunfoldExportJsonBtn" type="button">Export JSON</button>'
      + '<button id="pqunfoldExportXyzBtn" type="button">Export reference XYZ</button>' + helpButton('export')
      + '<textarea id="pqunfoldOutput" spellcheck="false" style="width:100%;min-height:190px;font-family:Consolas,monospace;font-size:12px;box-sizing:border-box;" placeholder="OpenMX unfolding blocks and mapping exports appear here."></textarea>'
      + '</div></details></div>' ;

    const reciprocal = $('pqseekpathPanel');
    if (reciprocal && reciprocal.parentNode === control) control.insertBefore(panel, reciprocal.nextSibling);
    else control.appendChild(panel);
    installGroupToggle(panel);

    const findBtn = $('pqunfoldFindBtn'); if (findBtn) findBtn.addEventListener('click', findCandidates);
    const pOpen = $('pqunfoldPreviewOpenmxBtn'), pCsv = $('pqunfoldPreviewCsvBtn'), pJson = $('pqunfoldPreviewJsonBtn');
    if (pOpen) pOpen.addEventListener('click', function () { updatePreview('openmx'); });
    if (pCsv) pCsv.addEventListener('click', function () { updatePreview('csv'); });
    if (pJson) pJson.addEventListener('click', function () { updatePreview('json'); });
    const eOpen = $('pqunfoldExportOpenmxBtn'), eCsv = $('pqunfoldExportCsvBtn'), eJson = $('pqunfoldExportJsonBtn'), eXyz = $('pqunfoldExportXyzBtn');
    if (eOpen) eOpen.addEventListener('click', function () { exportSelected('openmx'); });
    if (eCsv) eCsv.addEventListener('click', function () { exportSelected('csv'); });
    if (eJson) eJson.addEventListener('click', function () { exportSelected('json'); });
    if (eXyz) eXyz.addEventListener('click', function () { exportSelected('xyz'); });
    const showRef = $('pqunfoldShowRefCell'), showMap = $('pqunfoldShowMapLabels');
    if (showRef) showRef.addEventListener('change', function () { ensureOverlayLoop(); updateViewerOverlay(); });
    if (showMap) showMap.addEventListener('change', function () { ensureOverlayLoop(); updateViewerOverlay(); });
    for(const id of ['pqunfoldMode','pqunfoldVacuumAxis','pqunfoldSizeMode','pqunfoldSupercellSize','pqunfoldMaxDet','pqunfoldTopN','pqunfoldMaxCandidates','pqunfoldPositionTol','pqunfoldSpeciesMode','pqunfoldSpeciesAlias'])$(id)?.addEventListener('change',invalidate);
    bindHelpButtons(panel); bindOverlayEvents();
  }

  PQCA.UnfoldingReferenceMapper = Core;
  function readXRGeometry(){
    if(!active)return {lines:[],labels:[]};
    invalidate();
    const c=UIState.selected;
    if(!c)return {lines:[],labels:[]};
    const lines=[],labels=[];
    if($('pqunfoldShowRefCell')?.checked){
      const pts=cellCorners(sceneOrigin(),c.reference.cell);
      for(const [i,j] of [[0,1],[0,2],[0,3],[1,4],[1,5],[2,4],[2,6],[3,5],[3,6],[4,7],[5,7],[6,7]])lines.push({a:pts[i],b:pts[j],color:[1,.435,0,1]});
    }
    if($('pqunfoldShowMapLabels')?.checked){
      const map=new Map(c.mapping.map(m=>[m.superIndex,m.refIndex]));
      for(const a of getViewerState()?.displayAtoms||[]){const n=map.get(a.baseIndex+1);if(n!==undefined)labels.push({atom:a,text:String(n),color:nativeMapColor()});}
    }
    return {lines,labels};
  }
  function start(){if(active)return;active=true;generation++;installPanel();bindOverlayEvents();}
  function stop(){active=false;generation++;clearInterval(UIState.overlayTimer);UIState.overlayTimer=null;overlayListeners?.abort();overlayListeners=null;if(overlayFrame!==null)global.cancelAnimationFrame(overlayFrame);overlayFrame=null;clearView();setBusy(false);}
  PQCA.UnfoldingReferenceUI = { start,stop,readXRGeometry,version: VERSION, state: UIState, installPanel: installPanel, findCandidates: findCandidates, prepareView, commitView, clearView, selectCandidate, invalidate, exportSelected: exportSelected, updatePreview: updatePreview, updateViewerOverlay: updateViewerOverlay, clearViewerOverlay: clearViewerOverlay };

  if (global.document?.currentScript) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', start,{once:true});
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
