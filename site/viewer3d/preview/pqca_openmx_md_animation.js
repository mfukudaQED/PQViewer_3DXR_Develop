/*
 * pqca_openmx_md_animation.js
 * Phase 1: OpenMX MD parser, trajectory model, validation, and diagnostics.
 *
 * This module has no DOM or viewer dependency. It can be loaded in a browser
 * or required from Node.js for automated tests.
 */
(function initOpenMXMDPhase1(globalScope, factory) {
  'use strict';

  const rawApi = factory();
  const deny=function(){throw Error('Use the owned MD runtime instead of constructing an independent viewer adapter.');};
  const api=Object.freeze({...rawApi,ViewerAdapter:deny,PlaybackController:deny,attachViewer:deny,dispose:deny,installRenderHook:()=>false});

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (globalScope) {
    const pqca = globalScope.PQCA = globalScope.PQCA || {};
    pqca.OpenMXMD = Object.assign(pqca.OpenMXMD || {}, api);
    if (globalScope.document?.currentScript && typeof api.installUi === 'function') {
      const install = () => {
        api.mountPlugin();
        // Main owns the frame session and the single draw hook.
      };
      if (globalScope.document.readyState === 'loading') globalScope.document.addEventListener('DOMContentLoaded', install, { once: true });
      else install();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createOpenMXMDPhase1() {
  'use strict';

  const VERSION = '0.7.0-phase5-fieldglyph-panel';
  const REQUIRED_NUMERIC_COLUMNS = 13;
  const DEFAULT_ASYNC_YIELD_LINES = 20000;
  const NUMBER_PATTERN = '[+-]?(?:(?:\\d+(?:\\.\\d*)?)|(?:\\.\\d+))(?:[EeDd][+-]?\\d+)?';

  class OpenMXMDParseError extends Error {
    constructor(message, details = {}) {
      super(message);
      this.name = 'OpenMXMDParseError';
      this.code = details.code || 'OPENMX_MD_PARSE_ERROR';
      this.sourceName = details.sourceName || 'loaded.md';
      this.frameIndex = Number.isInteger(details.frameIndex) ? details.frameIndex : null;
      this.lineNumber = Number.isInteger(details.lineNumber) ? details.lineNumber : null;
      this.expected = details.expected;
      this.actual = details.actual;
      this.context = details.context;
    }

    toJSON() {
      return {
        name: this.name,
        message: this.message,
        code: this.code,
        sourceName: this.sourceName,
        frameIndex: this.frameIndex,
        lineNumber: this.lineNumber,
        expected: this.expected,
        actual: this.actual,
        context: this.context
      };
    }
  }

  class OpenMXMDTrajectory {
    constructor(data) {
      this.kind = 'OpenMX MD trajectory';
      this.version = 1;
      this.sourceName = data.sourceName;
      this.atomCount = data.atomCount;
      this.frameCount = data.frames.length;
      this.symbols = Object.freeze(data.symbols.slice());
      this.frames = Object.freeze(data.frames.slice());
      this.warnings = Object.freeze(data.warnings.slice());
      this.statistics = Object.freeze(Object.assign({}, data.statistics));
      Object.freeze(this);
    }

    getFrame(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.frameCount) {
        throw new RangeError(`Frame index ${index} is outside 0..${this.frameCount - 1}.`);
      }
      return this.frames[index];
    }

    toSummary() {
      return {
        kind: this.kind,
        version: this.version,
        sourceName: this.sourceName,
        atomCount: this.atomCount,
        frameCount: this.frameCount,
        symbols: this.symbols.slice(),
        warningCount: this.warnings.length,
        statistics: Object.assign({}, this.statistics)
      };
    }
  }

  function normalizeText(input) {
    let text = String(input ?? '');
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
    return text.replace(/\r\n?/g, '\n');
  }

  function parseFiniteNumber(token, details) {
    const normalized = String(token).trim().replace(/[dD]/g, 'E');
    const value = Number(normalized);
    if (!normalized || !Number.isFinite(value)) {
      throw new OpenMXMDParseError(`Invalid numeric value "${token}".`, Object.assign({
        code: 'INVALID_NUMBER',
        actual: token
      }, details));
    }
    return value;
  }

  function normalizeSymbol(token, details) {
    const raw = String(token || '').trim();
    const match = raw.match(/^([A-Za-z]{1,3})$/);
    if (!match) {
      throw new OpenMXMDParseError(`Invalid element symbol "${raw}".`, Object.assign({
        code: 'INVALID_ELEMENT_SYMBOL',
        actual: raw
      }, details));
    }
    const letters = match[1];
    return letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase();
  }

  function extractKeywordNumber(comment, keyword) {
    const expression = new RegExp(`${keyword}\\s*=\\s*(${NUMBER_PATTERN})`, 'i');
    const match = comment.match(expression);
    return match ? parseFiniteNumber(match[1], { code: 'INVALID_METADATA_NUMBER' }) : null;
  }

  function extractCell(comment, details) {
    const marker = /Cell_Vectors\s*=/i.exec(comment);
    if (!marker) {
      return null;
    }

    const tail = comment.slice(marker.index + marker[0].length);
    const numberExpression = new RegExp(NUMBER_PATTERN, 'g');
    const matches = tail.match(numberExpression) || [];
    if (matches.length < 9) {
      throw new OpenMXMDParseError('Cell_Vectors requires nine finite values.', Object.assign({
        code: 'INVALID_CELL_VECTOR_COUNT',
        expected: 9,
        actual: matches.length,
        context: comment
      }, details));
    }

    const values = matches.slice(0, 9).map((token) => parseFiniteNumber(token, details));
    return Object.freeze([
      Object.freeze(values.slice(0, 3)),
      Object.freeze(values.slice(3, 6)),
      Object.freeze(values.slice(6, 9))
    ]);
  }

  function extractMetadata(comment) {
    const scfMatch = comment.match(/scf_conv\s*=\s*([01])/i);
    const givenTemperature = extractKeywordNumber(comment, 'Given\\s+Temp\\.');
    return Object.freeze({
      timeFs: extractKeywordNumber(comment, 'time'),
      energyHartree: extractKeywordNumber(comment, 'Energy'),
      temperatureK: extractKeywordNumber(comment, 'Temperature'),
      givenTemperatureK: givenTemperature,
      scfConverged: scfMatch ? scfMatch[1] === '1' : null,
      rawComment: comment
    });
  }

  function parseAtomLine(line, details, options) {
    const tokens = line.trim().split(/\s+/);
    const minimumColumns = options.strict ? 1 + REQUIRED_NUMERIC_COLUMNS : 4;
    if (tokens.length < minimumColumns) {
      throw new OpenMXMDParseError('Atom row has too few columns.', Object.assign({
        code: 'ATOM_COLUMN_COUNT',
        expected: minimumColumns,
        actual: tokens.length,
        context: line
      }, details));
    }

    const symbol = normalizeSymbol(tokens[0], details);
    const numbers = tokens.slice(1).map((token) => parseFiniteNumber(token, details));
    if (numbers.length < 3) {
      throw new OpenMXMDParseError('Atom row does not contain Cartesian coordinates.', Object.assign({
        code: 'MISSING_CARTESIAN_COORDINATES',
        expected: 3,
        actual: numbers.length,
        context: line
      }, details));
    }

    const optional = (start, length) => numbers.length >= start + length
      ? Object.freeze(numbers.slice(start, start + length))
      : null;

    return Object.freeze({
      symbol,
      position: Object.freeze(numbers.slice(0, 3)),
      force: optional(3, 3),
      velocity: optional(6, 3),
      netCharge: numbers.length >= 10 ? numbers[9] : null,
      magneticMoment: numbers.length >= 11 ? numbers[10] : null,
      spinAnglesDeg: optional(11, 2),
      extraColumns: Object.freeze(numbers.slice(REQUIRED_NUMERIC_COLUMNS))
    });
  }

  function warning(code, message, details = {}) {
    return Object.freeze(Object.assign({ severity: 'warning', code, message }, details));
  }

  function parseOpenMXMD(input, options = {}) {
    const settings = Object.assign({
      sourceName: 'loaded.md',
      strict: true,
      allowMissingCellAfterFirst: true,
      allowExtraColumns: true
    }, options);

    const text = normalizeText(input);
    if (!text.trim()) {
      throw new OpenMXMDParseError('The OpenMX MD file is empty.', {
        code: 'EMPTY_FILE',
        sourceName: settings.sourceName
      });
    }

    const lines = text.split('\n');
    const frames = [];
    const warnings = [];
    let cursor = 0;
    let firstSymbols = null;
    let previousCell = null;
    let unconvergedFrameCount = 0;
    let inheritedCellCount = 0;

    while (cursor < lines.length) {
      while (cursor < lines.length && !lines[cursor].trim()) {
        cursor += 1;
      }
      if (cursor >= lines.length) {
        break;
      }

      const frameIndex = frames.length;
      const countLineNumber = cursor + 1;
      const countText = lines[cursor].trim();
      if (!/^\d+$/.test(countText)) {
        throw new OpenMXMDParseError('Expected a positive integer atom count at the start of a frame.', {
          code: 'INVALID_ATOM_COUNT',
          sourceName: settings.sourceName,
          frameIndex,
          lineNumber: countLineNumber,
          actual: countText,
          context: lines[cursor]
        });
      }

      const atomCount = Number(countText);
      if (!Number.isSafeInteger(atomCount) || atomCount <= 0) {
        throw new OpenMXMDParseError('Atom count must be a positive safe integer.', {
          code: 'INVALID_ATOM_COUNT',
          sourceName: settings.sourceName,
          frameIndex,
          lineNumber: countLineNumber,
          actual: countText
        });
      }
      cursor += 1;

      if (cursor >= lines.length) {
        throw new OpenMXMDParseError('Missing comment line after atom count.', {
          code: 'MISSING_COMMENT_LINE',
          sourceName: settings.sourceName,
          frameIndex,
          lineNumber: cursor + 1
        });
      }

      const commentLineNumber = cursor + 1;
      const comment = lines[cursor];
      const detailBase = {
        sourceName: settings.sourceName,
        frameIndex,
        lineNumber: commentLineNumber
      };
      let cell = extractCell(comment, detailBase);
      const metadata = extractMetadata(comment);
      cursor += 1;

      if (!cell) {
        if (frameIndex === 0 || !settings.allowMissingCellAfterFirst || !previousCell) {
          throw new OpenMXMDParseError('Cell_Vectors is missing from the frame comment.', Object.assign({
            code: 'MISSING_CELL_VECTORS',
            context: comment
          }, detailBase));
        }
        cell = previousCell;
        inheritedCellCount += 1;
        warnings.push(warning(
          'INHERITED_CELL_VECTORS',
          `Frame ${frameIndex + 1} inherits Cell_Vectors from the previous frame.`,
          { sourceName: settings.sourceName, frameIndex, lineNumber: commentLineNumber }
        ));
      }
      previousCell = cell;

      const atoms = [];
      for (let atomIndex = 0; atomIndex < atomCount; atomIndex += 1) {
        if (cursor >= lines.length || !lines[cursor].trim()) {
          throw new OpenMXMDParseError('Frame ended before all atom rows were read.', {
            code: 'ATOM_ROWS_TRUNCATED',
            sourceName: settings.sourceName,
            frameIndex,
            lineNumber: cursor + 1,
            expected: atomCount,
            actual: atoms.length
          });
        }
        const atom = parseAtomLine(lines[cursor], {
          sourceName: settings.sourceName,
          frameIndex,
          lineNumber: cursor + 1,
          context: `atomIndex=${atomIndex}`
        }, settings);
        atoms.push(atom);
        if (atom.extraColumns.length && !settings.allowExtraColumns) {
          throw new OpenMXMDParseError('Unexpected extra atom columns.', {
            code: 'EXTRA_ATOM_COLUMNS',
            sourceName: settings.sourceName,
            frameIndex,
            lineNumber: cursor + 1,
            actual: atom.extraColumns.length
          });
        }
        cursor += 1;
      }

      const symbols = atoms.map((atom) => atom.symbol);
      if (firstSymbols === null) {
        firstSymbols = symbols;
      } else {
        if (atomCount !== firstSymbols.length) {
          throw new OpenMXMDParseError('Atom count changes between frames.', {
            code: 'FRAME_ATOM_COUNT_MISMATCH',
            sourceName: settings.sourceName,
            frameIndex,
            lineNumber: countLineNumber,
            expected: firstSymbols.length,
            actual: atomCount
          });
        }
        for (let i = 0; i < symbols.length; i += 1) {
          if (symbols[i] !== firstSymbols[i]) {
            throw new OpenMXMDParseError('Element order changes between frames.', {
              code: 'FRAME_ELEMENT_ORDER_MISMATCH',
              sourceName: settings.sourceName,
              frameIndex,
              lineNumber: countLineNumber,
              expected: firstSymbols[i],
              actual: symbols[i],
              context: `atomIndex=${i}`
            });
          }
        }
      }

      if (metadata.scfConverged === false) {
        unconvergedFrameCount += 1;
        warnings.push(warning(
          'SCF_NOT_CONVERGED',
          `SCF is not converged in frame ${frameIndex + 1}.`,
          { sourceName: settings.sourceName, frameIndex, lineNumber: commentLineNumber }
        ));
      }

      frames.push(Object.freeze({
        index: frameIndex,
        sourceLine: countLineNumber,
        comment,
        cell,
        scfConverged: metadata.scfConverged,
        metadata,
        atoms: Object.freeze(atoms)
      }));
    }

    if (!frames.length) {
      throw new OpenMXMDParseError('No frames were found.', {
        code: 'NO_FRAMES',
        sourceName: settings.sourceName
      });
    }

    return new OpenMXMDTrajectory({
      sourceName: settings.sourceName,
      atomCount: firstSymbols.length,
      symbols: firstSymbols,
      frames,
      warnings,
      statistics: {
        unconvergedFrameCount,
        inheritedCellCount,
        hasVariableCell: detectVariableCell(frames)
      }
    });
  }

  async function parseOpenMXMDAsync(input, options = {}) {
    const text = normalizeText(input);
    const yieldEveryLines = Math.max(1, Number(options.yieldEveryLines) || DEFAULT_ASYNC_YIELD_LINES);

    if (text.split('\n').length <= yieldEveryLines) {
      return parseOpenMXMD(text, options);
    }

    await new Promise((resolve) => setTimeout(resolve, 0));
    return parseOpenMXMD(text, options);
  }

  function detectVariableCell(frames, tolerance = 1e-12) {
    if (frames.length < 2) {
      return false;
    }
    const reference = frames[0].cell;
    return frames.slice(1).some((frame) => {
      for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 3; j += 1) {
          if (Math.abs(frame.cell[i][j] - reference[i][j]) > tolerance) {
            return true;
          }
        }
      }
      return false;
    });
  }

  function cloneValue(value) {
    if (value == null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(cloneValue);
    const copy = {};
    Object.keys(value).forEach((key) => {
      if (typeof value[key] !== 'function') copy[key] = cloneValue(value[key]);
    });
    return copy;
  }

  function copyVector3(value, fallback = [0, 0, 0]) {
    const source = Array.isArray(value) ? value : fallback;
    return [Number(source[0]) || 0, Number(source[1]) || 0, Number(source[2]) || 0];
  }

  function defaultViewerHooks(globalObject) {
    const root = globalObject || (typeof globalThis !== 'undefined' ? globalThis : null);
    const pqca = root && root.PQCA;
    const shared = root && root.PQSharedCore;
    const legacy = pqca && pqca.LegacyBridge;
    const renderer = pqca && pqca.RendererCore;
    return {
      getState() {
        if (shared && typeof shared.getViewerState === 'function') return shared.getViewerState();
        const liveLegacy = root && root.PQCA && root.PQCA.LegacyBridge;
        if (liveLegacy && typeof liveLegacy.getState === 'function') return liveLegacy.getState();
        if (legacy && typeof legacy.getState === 'function') return legacy.getState();
        return root && root.S ? root.S : null;
      },
      requestRebuild() {
        if (shared && typeof shared.requestRebuild === 'function') return shared.requestRebuild();
        if (renderer && typeof renderer.requestRebuild === 'function') return renderer.requestRebuild();
        if (legacy && typeof legacy.rebuildScene === 'function') return legacy.rebuildScene();
        return undefined;
      },
      requestRender() {
        if (shared && typeof shared.requestRender === 'function') return shared.requestRender();
        if (legacy && typeof legacy.render === 'function') return legacy.render();
        if (renderer && typeof renderer.requestRender === 'function') return renderer.requestRender();
        if (root && typeof root.render === 'function') return root.render();
        return undefined;
      },
      requestFit() {
        if (shared && typeof shared.requestFit === 'function') return shared.requestFit();
        if (renderer && typeof renderer.requestFit === 'function') return renderer.requestFit();
        if (root && typeof root.fitCamera === 'function') return root.fitCamera();
        return undefined;
      },
      pushHistory() {
        if (root && typeof root.snapshotState === 'function' && typeof root.pushHistorySnapshot === 'function') {
          root.pushHistorySnapshot(root.snapshotState()); return true;
        }
        return false;
      },
      rebuildPolyhedra() {
        if (root && typeof root.pqvPolyEnsureState === 'function' && typeof root.buildPolyhedraMeshes === 'function') {
          const polyhedra = root.pqvPolyEnsureState();
          if (polyhedra && polyhedra.config && polyhedra.config.enabled) root.buildPolyhedraMeshes();
        }
      },
      worldToScreen(position) {
        if (root && typeof root.worldToScreen === 'function') return root.worldToScreen(position);
        return null;
      },
      getCanvas() { return root && root.document ? root.document.getElementById('plot') : null; },
      writeControls() {
        if (renderer && renderer.legacy && typeof renderer.legacy.writeControls === 'function') return renderer.legacy.writeControls();
        return undefined;
      }
    };
  }

  class ViewerAdapter {
    constructor(hooks = {}) {
      this.hooks = Object.assign(defaultViewerHooks(), hooks);
      this.snapshot = null;
      this.trajectory = null;
      this.currentFrame = -1;
      this.committed = false;
      this.historyPushed = false;
      this.sessionToken = null;
      this.metrics = { appliedFrames: 0, totalApplyMs: 0, maxApplyMs: 0, lastApplyMs: 0 };
    }

    requireState() {
      const state = this.hooks.getState && this.hooks.getState();
      if (!state || !Array.isArray(state.atoms)) throw new Error('PQCrystalAnalyzer viewer state is not available.');
      return state;
    }

    captureScene() {
      const state = this.requireState();
      if (typeof this.hooks.captureScene === 'function') return this.hooks.captureScene(state);
      return {
        atoms: cloneValue(state.atoms), cell: cloneValue(state.cell), origin: cloneValue(state.origin),
        manualBonds: cloneValue(state.manualBonds), deletedBonds: cloneValue(state.deletedBonds),
        atomGroups: cloneValue(state.atomGroups), nextGroupId: state.nextGroupId,
        selectedAtoms: cloneValue(state.selectedAtoms), primarySelection: cloneValue(state.primarySelection)
      };
    }

    restoreScene(snapshot = this.snapshot) {
      if (!snapshot) return false;
      const state = this.requireState();
      if (typeof this.hooks.restoreScene === 'function') this.hooks.restoreScene(snapshot, state);
      else Object.keys(snapshot).forEach((key) => {
        if (snapshot[key] !== undefined) state[key] = cloneValue(snapshot[key]);
      });
      this.currentFrame = -1;
      this.trajectory = null;
      this.committed = false;
      if (typeof this.hooks.writeControls === 'function') this.hooks.writeControls();
      if (typeof this.hooks.requestRebuild === 'function') this.hooks.requestRebuild();
      if (typeof this.hooks.requestRender === 'function') this.hooks.requestRender();
      return true;
    }

    applyFrame(frame, options = {}) {
      if(typeof document!=='undefined'){
        const owner=globalThis.pqcaValidatedOwner;
        if(!owner||!this.sessionToken||!this.trajectory)throw Error('No owned MD frame session');
        const started=performance.now(),old=physicalVisualization.frame;
        physicalVisualization.frame=frame;physicalVisualization.dirty=true;
        try{owner.applyStructureFrame(this.sessionToken,frame,frameChargeColors(frame),!this.committed&&options.fit!==false);}
        catch(e){physicalVisualization.frame=old;physicalVisualization.dirty=true;throw e;}
        this.currentFrame=frame.index;this.committed=true;
        const elapsed=performance.now()-started;this.metrics.appliedFrames++;this.metrics.totalApplyMs+=elapsed;this.metrics.lastApplyMs=elapsed;this.metrics.maxApplyMs=Math.max(this.metrics.maxApplyMs,elapsed);
        return frame;
      }
      const startedAt = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      if (!this.trajectory) throw new Error('No OpenMX MD trajectory is loaded.');
      const state = this.requireState();
      const firstCommit = !this.committed;
      if (firstCommit) {
        const oldAtoms = state.atoms;
        state.atoms = frame.atoms.map((atom, index) => {
          const previous = oldAtoms[index];
          const output = previous && previous.symbol === atom.symbol ? cloneValue(previous) : { symbol: atom.symbol };
          output.symbol = atom.symbol;
          output.position = copyVector3(atom.position);
          return output;
        });
        const compatible = oldAtoms.length === frame.atoms.length && oldAtoms.every((atom, index) => atom.symbol === frame.atoms[index].symbol);
        if (!compatible) {
          if (Array.isArray(state.manualBonds)) state.manualBonds = [];
          if (Array.isArray(state.deletedBonds)) state.deletedBonds = [];
          if (Array.isArray(state.selectedAtoms)) state.selectedAtoms = [];
          if ('primarySelection' in state) state.primarySelection = null;
        }
      } else {
        if (state.atoms.length !== this.trajectory.atomCount) throw new Error('Viewer atom count changed while the trajectory was active.');
        frame.atoms.forEach((atom, index) => {
          if (state.atoms[index].symbol !== atom.symbol) throw new Error(`Viewer element order changed at atom ${index + 1}.`);
          state.atoms[index].position = copyVector3(atom.position);
        });
      }
      state.cell = frame.cell.map((vector) => copyVector3(vector));
      if (!Array.isArray(state.origin)) state.origin = [0, 0, 0];
      this.currentFrame = frame.index;
      this.committed = true;
      if (typeof this.hooks.writeControls === 'function') this.hooks.writeControls();
      if (typeof this.hooks.requestRebuild === 'function') this.hooks.requestRebuild();
      if (typeof this.hooks.rebuildPolyhedra === 'function') this.hooks.rebuildPolyhedra();
      if (typeof this.hooks.requestRender === 'function') this.hooks.requestRender();
      if (firstCommit && options.fit !== false && typeof this.hooks.requestFit === 'function') this.hooks.requestFit();
      const endedAt = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      const elapsed = Math.max(0, endedAt - startedAt);
      this.metrics.appliedFrames += 1; this.metrics.totalApplyMs += elapsed;
      this.metrics.lastApplyMs = elapsed; this.metrics.maxApplyMs = Math.max(this.metrics.maxApplyMs, elapsed);
      return frame;
    }

    load(trajectory, options = {}) {
      const validation = validateTrajectory(trajectory);
      if (!validation.ok) {
        const error = new Error('Invalid OpenMX MD trajectory.');
        error.code = 'INVALID_TRAJECTORY';
        error.issues = validation.issues;
        throw error;
      }
      if(typeof document!=='undefined'){
        const owner=globalThis.pqcaValidatedOwner;
        if(!owner||trajectory.atomCount>2000||trajectory.frameCount>500||trajectory.atomCount*trajectory.frameCount>100000)throw Error('MD preview capacity exceeded or owner unavailable');
        if(this.sessionToken)this.stop({restore:true});
        this.sessionToken=owner.beginFrameSession(owner.readRevision());
        this.trajectory=trajectory;this.currentFrame=-1;this.committed=false;
        try{return this.applyFrame(trajectory.frames[0],{fit:options.fitOnLoad!==false});}
        catch(e){try{owner.endFrameSession(this.sessionToken,false);}catch(_){}this.sessionToken=null;this.trajectory=null;this.currentFrame=-1;releasePhysical();throw e;}
      }
      if (this.snapshot) {
        const oldSnapshot = this.snapshot;
        this.restoreScene(oldSnapshot);
        this.snapshot = null;
      }
      this.snapshot = this.captureScene();
      if (options.pushUndo !== false && !this.historyPushed && typeof this.hooks.pushHistory === 'function') this.historyPushed = !!this.hooks.pushHistory();
      this.trajectory = trajectory;
      this.currentFrame = -1;
      this.committed = false;
      try {
        return this.applyFrame(trajectory.frames[0], { fit: options.fitOnLoad !== false });
      } catch (error) {
        try { this.restoreScene(this.snapshot); } catch (_) {}
        this.snapshot = null;
        throw error;
      }
    }

    setFrame(index) {
      if (!this.trajectory) throw new Error('No OpenMX MD trajectory is loaded.');
      if (!Number.isInteger(index) || index < 0 || index >= this.trajectory.frameCount) {
        throw new RangeError(`Frame index ${index} is outside 0..${this.trajectory.frameCount - 1}.`);
      }
      return this.applyFrame(this.trajectory.frames[index], { fit: false });
    }

    stop(options = {}) {
      if(typeof document!=='undefined'){
        if(this.sessionToken){
          const owner=globalThis.pqcaValidatedOwner,token=this.sessionToken;
          releasePhysical();
          try{owner.endFrameSession(token,options.restore===false);}
          finally{this.sessionToken=null;this.trajectory=null;this.currentFrame=-1;this.committed=false;}
        }
        return;
      }
      const restore = options.restore !== false;
      if (restore && this.snapshot) this.restoreScene(this.snapshot);
      this.snapshot = null;
      this.historyPushed = false;
      if (!restore) {
        this.trajectory = null;
        this.currentFrame = -1;
        this.committed = false;
      }
    }

    getPlaybackState() {
      return Object.freeze({
        loaded: !!this.trajectory, sourceName: this.trajectory ? this.trajectory.sourceName : null,
        currentFrame: this.currentFrame, frameCount: this.trajectory ? this.trajectory.frameCount : 0,
        hasSnapshot: !!this.snapshot||!!this.sessionToken,
        performance: Object.freeze({ appliedFrames: this.metrics.appliedFrames, lastApplyMs: this.metrics.lastApplyMs,
          averageApplyMs: this.metrics.appliedFrames ? this.metrics.totalApplyMs / this.metrics.appliedFrames : 0, maxApplyMs: this.metrics.maxApplyMs })
      });
    }
  }

  let activeAdapter = null;
  function attachViewer(hooks = {}) { activeAdapter = new ViewerAdapter(hooks); return activeAdapter; }
  function getAdapter() { if (!activeAdapter) activeAdapter = new ViewerAdapter(); return activeAdapter; }
  let loadGeneration=0;
  function prepareLoad(){
    if(typeof document==='undefined')return null;
    if(!pluginActive)throw Error('MD unavailable: enable MD in Plugins first');
    const owner=globalThis.pqcaValidatedOwner;
    if(!owner||owner.isBlocked()&&!getAdapter().sessionToken)throw Error('Viewer busy');
    return {revision:owner.readRevision(),generation:++loadGeneration};
  }
  async function loadPreparedText(input,sourceName,options,expected){
    if(typeof document!=='undefined'&&new TextEncoder().encode(String(input)).byteLength>2*1024*1024)throw Error('MD preview file capacity exceeded');
    const parseOptions=Object.assign({},options,{sourceName});
    const trajectory=options.asyncParse===false?parseOpenMXMD(input,parseOptions):await parseOpenMXMDAsync(input,parseOptions);
    if(expected&&(expected.generation!==loadGeneration||JSON.stringify(expected.revision)!==JSON.stringify(globalThis.pqcaValidatedOwner.readRevision())))throw Error('Stale MD load');
    if(options.alive&&!options.alive())throw Error('MD request cancelled');
    if(typeof document!=='undefined')ensurePlaybackController().pause();
    getAdapter().load(trajectory,options);
    if(typeof document!=='undefined'){const c=ensurePlaybackController();c.setTrajectory(trajectory);c.configure(readPlaybackOptions());}
    return trajectory;
  }
  async function loadText(input, sourceName = 'loaded.md', options = {}) {return loadPreparedText(input,sourceName,options,prepareLoad());}
  async function loadFile(file, options = {}) {
    if (!file) throw new TypeError('A File object is required.');
    const expected=prepareLoad();
    if(typeof document!=='undefined'&&file.size>2*1024*1024)throw Error('MD preview file capacity exceeded');
    let text;
    if(typeof file.text==='function')text=await file.text();
    else if(typeof options.readFileText==='function')text=await options.readFileText(file);
    else throw new TypeError('The supplied file cannot be read as text.');
    return loadPreparedText(text,file.name||'loaded.md',options,expected);
  }
  function setFrame(index) { return typeof document==='undefined'?getAdapter().setFrame(index):ensurePlaybackController().seek(index); }
  function stop(options = {}) { loadGeneration++;return typeof document==='undefined'?getAdapter().stop(options):ensurePlaybackController().stop(options); }
  function getViewerAdapterState() { if(typeof document!=='undefined'&&!pluginActive)return Object.freeze({loaded:false,sourceName:null,currentFrame:-1,frameCount:0,hasSnapshot:false});return getAdapter().getPlaybackState(); }


  class PlaybackController {
    constructor(adapter, options = {}) {
      this.adapter = adapter;
      this.status = 'empty';
      this.direction = options.direction === -1 ? -1 : 1;
      this.fps = this.normalizeFps(options.fps == null ? 10 : options.fps);
      this.loop = options.loop !== false;
      this.skipUnconverged = !!options.skipUnconverged;
      this.requestId = null;
      this.lastTimestamp = null;
      this.accumulatorMs = 0;
      this.maxStepsPerTick = Math.max(1, Math.floor(options.maxStepsPerTick || 5));
      this.raf = options.requestAnimationFrame || ((callback) => globalThis.requestAnimationFrame(callback));
      this.caf = options.cancelAnimationFrame || ((id) => globalThis.cancelAnimationFrame(id));
      this.onChange = typeof options.onChange === 'function' ? options.onChange : null;
      this.boundTick = (timestamp) => this.tick(timestamp);
    }

    normalizeFps(value) {
      const fps = Number(value);
      if (!Number.isFinite(fps) || fps <= 0) throw new RangeError('Playback FPS must be a positive finite number.');
      return Math.min(240, fps);
    }

    setTrajectory(trajectory) {
      this.cancelLoop();
      this.status = trajectory ? 'ready' : 'empty';
      this.lastTimestamp = null;
      this.accumulatorMs = 0;
      this.emit();
    }

    cancelLoop() {
      if (this.requestId != null) this.caf(this.requestId);
      this.requestId = null;
    }

    configure(options = {}) {
      if (options.fps != null) this.fps = this.normalizeFps(options.fps);
      if (options.direction != null) this.direction = options.direction === -1 ? -1 : 1;
      if (options.loop != null) this.loop = !!options.loop;
      if (options.skipUnconverged != null) this.skipUnconverged = !!options.skipUnconverged;
      this.emit();
    }

    play(options = {}) {
      this.configure(options);
      const state = this.adapter.getPlaybackState();
      if (!state.loaded) throw new Error('No OpenMX MD trajectory is loaded.');
      if (this.status === 'playing') return;
      if (this.status === 'ended') {
        const boundary = this.direction > 0 ? 0 : state.frameCount - 1;
        this.adapter.setFrame(boundary);
      }
      this.status = 'playing';
      this.lastTimestamp = null;
      this.accumulatorMs = 0;
      this.emit();
      if(!xrClock||this!==playbackController)this.requestId = this.raf(this.boundTick);
    }

    pause() {
      if (this.status !== 'playing') return;
      this.cancelLoop();
      this.status = 'paused';
      this.lastTimestamp = null;
      this.accumulatorMs = 0;
      this.emit();
    }

    seek(index) {
      this.pause();
      const frame = this.adapter.setFrame(index);
      this.status = 'paused';
      this.emit(frame);
      return frame;
    }

    nextIndex(from) {
      const trajectory = this.adapter.trajectory;
      const count = trajectory.frameCount;
      let index = from;
      for (let attempts = 0; attempts < count; attempts += 1) {
        index += this.direction;
        if (index < 0 || index >= count) {
          if (!this.loop) return null;
          index = this.direction > 0 ? 0 : count - 1;
        }
        if (!this.skipUnconverged || trajectory.frames[index].scfConverged !== false) return index;
      }
      return null;
    }

    advance() {
      const state = this.adapter.getPlaybackState();
      const next = this.nextIndex(state.currentFrame);
      if (next == null) {
        this.cancelLoop();
        this.status = 'ended';
        this.emit();
        return false;
      }
      const frame = this.adapter.setFrame(next);
      this.emit(frame);
      return true;
    }

    tick(timestamp) {
      this.requestId = null;
      if (this.status !== 'playing') return;
      if (this.lastTimestamp == null) this.lastTimestamp = timestamp;
      const elapsed = Math.min(1000, Math.max(0, timestamp - this.lastTimestamp));
      this.lastTimestamp = timestamp;
      this.accumulatorMs += elapsed;
      const interval = 1000 / this.fps;
      let steps = 0;
      while (this.accumulatorMs >= interval && steps < this.maxStepsPerTick && this.status === 'playing') {
        this.accumulatorMs -= interval;
        steps += 1;
        try{if(!this.advance())break;}catch(error){this.cancelLoop();this.status='paused';this.emit();showUiError(error);break;}
      }
      if (steps === this.maxStepsPerTick) this.accumulatorMs = Math.min(this.accumulatorMs, interval);
      if (this.status === 'playing'&&(!xrClock||this!==playbackController)) this.requestId = this.raf(this.boundTick);
    }

    stop(options = {}) {
      this.cancelLoop();
      this.adapter.stop(options);
      this.status = 'empty';
      this.lastTimestamp = null;
      this.accumulatorMs = 0;
      this.emit();
    }

    dispose() {
      this.cancelLoop();
      this.status = 'empty';
      this.onChange = null;
    }

    emit(frame) {
      if (this.onChange) this.onChange(this.getState(), frame || null);
    }

    getState() {
      const adapterState = this.adapter.getPlaybackState();
      return Object.freeze(Object.assign({}, adapterState, {
        status: this.status, direction: this.direction, fps: this.fps,
        loop: this.loop, skipUnconverged: this.skipUnconverged
      }));
    }
  }

  let playbackController = null;
  let uiInstalled = false;
  let uiDisposers = [];
  let pluginActive=false,savedPluginSettings={};
  function mountPlugin(){
    if(pluginActive)return;pluginActive=true;
    if(!installUi()){pluginActive=false;throw Error('MD panel unavailable');}
    for(const [id,value] of Object.entries(savedPluginSettings)){const el=uiElement(id);if(el){if(el.type==='checkbox')el.checked=value;else el.value=value;}}
    ensurePlaybackController().configure(readPlaybackOptions());configurePhysicalVisualization(readPhysicalOptions());
  }
  function stopPlugin(){
    if(!pluginActive)return;if(activeAdapter?.trajectory)throw Error('Stop the active MD trajectory first');
    const tab=uiElement('pqcaOpenmxMdTab');
    savedPluginSettings=Object.fromEntries([...(tab?.querySelectorAll('input[id],select[id]')||[])].filter(el=>el.type!=='file'&&el.id!=='pqcaMdFrame').map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]));
    pluginActive=false;loadGeneration++;initialRows=null;dispose();document.getElementById('pqcaMdSelectionPhysical')?.remove();
  }

  function dispatchEventSafe(name, detail) {
    if (typeof globalThis.CustomEvent === 'function' && typeof globalThis.dispatchEvent === 'function') {
      globalThis.dispatchEvent(new CustomEvent(name, { detail }));
    }
  }



  const physicalVisualization = {
    enabled: { force: false, velocity: false, spin: false, charge: false, chargeLabels: false, spinLabels: false },
    scales: { force: 1, velocity: 0.001, spin: 1 },
    coneScales: { force: 1, velocity: 1, spin: 1 },
    origins: { force: 'tail', velocity: 'tail', spin: 'tail' },
    chargeRange: 1,
    frame: null,
    originalColors: null,
    gl: null,
    program: null,
    buffer: null,
    vao: null,
    instanceCount: 0,
    dirty: true,
    labelLayer: null
  };

  function scalarColor(value, range) {
    const t = Math.max(-1, Math.min(1, value / Math.max(1e-15, range)));
    const q = Math.round(255 * (1 - Math.abs(t)));
    return t >= 0 ? `rgb(255,${q},${q})` : `rgb(${q},${q},255)`;
  }

  function frameChargeColors(frame){
    if(!physicalVisualization.enabled.charge)return null;
    return frame.atoms.map(a=>{
      if(!Number.isFinite(a.netCharge))return null;
      const rgb=scalarColor(a.netCharge,physicalVisualization.chargeRange).match(/\d+/g).map(Number);
      return '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
    });
  }
  function applyChargeColors(frame) {
    if(typeof document!=='undefined'){
      const a=getAdapter();if(a.sessionToken)globalThis.pqcaValidatedOwner.setFrameColors(a.sessionToken,frameChargeColors(frame));return;
    }
    const state = getAdapter().hooks.getState && getAdapter().hooks.getState();
    if (!state || !Array.isArray(state.atoms) || !frame) return;
    if (!physicalVisualization.originalColors || physicalVisualization.originalColors.length !== state.atoms.length) {
      physicalVisualization.originalColors = state.atoms.map((a) => a.customColor == null ? null : cloneValue(a.customColor));
    }
    state.atoms.forEach((atom, i) => {
      const item = frame.atoms[i];
      if (physicalVisualization.enabled.charge && item && Number.isFinite(item.netCharge)) atom.customColor = scalarColor(item.netCharge, physicalVisualization.chargeRange);
      else {
        const original = physicalVisualization.originalColors[i];
        if (original == null) delete atom.customColor; else atom.customColor = cloneValue(original);
      }
    });
  }

  function spinVector(atom) {
    if(Array.isArray(atom?.openmxInitialSpin)&&atom.openmxInitialSpin.length===3&&atom.openmxInitialSpin.every(Number.isFinite))return atom.openmxInitialSpin;
    if (!atom || !atom.spinAnglesDeg) return null;
    const theta = atom.spinAnglesDeg[0] * Math.PI / 180;
    const phi = atom.spinAnglesDeg[1] * Math.PI / 180;
    const m = Number.isFinite(atom.magneticMoment) ? Math.abs(atom.magneticMoment) : 1;
    return [m * Math.sin(theta) * Math.cos(phi), m * Math.sin(theta) * Math.sin(phi), m * Math.cos(theta)];
  }

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'MD arrow shader compile failed.');
    return shader;
  }

  function ensureArrowProgram(gl) {
    if (physicalVisualization.program && physicalVisualization.gl === gl) return physicalVisualization.program;
    const vs = `#version 300 es
precision highp float;layout(location=0)in vec3 aA;layout(location=1)in vec3 aB;layout(location=2)in vec2 aRadii;layout(location=3)in vec4 aColor;uniform mat4 uView;uniform mat4 uProj;uniform vec2 uViewport;uniform float uPointFactor;uniform float uOrthoScale;uniform bool uIsOrtho;out vec4 vColor;out vec3 vAView;out vec3 vBView;out vec2 vRadii;vec2 corner(int id){if(id==0)return vec2(-1.,-1.);if(id==1)return vec2(1.,-1.);if(id==2)return vec2(-1.,1.);if(id==3)return vec2(-1.,1.);if(id==4)return vec2(1.,-1.);return vec2(1.,1.);}void main(){vec2 q=corner(gl_VertexID);vec4 va=uView*vec4(aA,1.),vb=uView*vec4(aB,1.);vec4 ca=uProj*va,cb=uProj*vb;vec2 d=cb.xy/cb.w-ca.xy/ca.w;vec2 t=length(d)>1e-6?normalize(d):vec2(1.,0.),n=vec2(-t.y,t.x);bool atB=q.y>0.;vec4 c=atB?cb:ca;vec3 vm=atB?vb.xyz:va.xyz;float denom=uIsOrtho?max(.001,uOrthoScale):max(.001,-vm.z);float rp=max(1.,max(abs(aRadii.x),abs(aRadii.y))*uPointFactor/denom);vec2 px=2.*(rp+2.5)/uViewport;gl_Position=c+vec4((n*q.x+t*q.y)*px*c.w,0.,0.);vColor=aColor;vAView=va.xyz;vBView=vb.xyz;vRadii=aRadii;}`;
    const fs = `#version 300 es
precision highp float;in vec4 vColor;in vec3 vAView;in vec3 vBView;in vec2 vRadii;uniform mat4 uProj;uniform mat4 uInvProj;uniform vec2 uViewport;uniform vec2 uViewportOrigin;uniform bool uIsOrtho;out vec4 outColor;float depthOf(vec3 p){vec4 c=uProj*vec4(p,1.);return c.z/c.w*.5+.5;}vec3 unproject(vec3 n){vec4 q=uInvProj*vec4(n,1.);return q.xyz/q.w;}bool cap(float y,float r,vec3 ro,vec3 rd,vec3 ax,float y0,float yd,out float t,out vec3 n){t=1e30;n=vec3(0);if(r<=1e-7||abs(yd)<1e-10)return false;t=(y-y0)/yd;if(t<=0.)return false;vec3 p=ro+rd*t,c=vAView+ax*y,q=p-c;q-=ax*dot(q,ax);if(dot(q,q)>r*r)return false;n=y<.5*length(vBView-vAView)?-ax:ax;return true;}bool hit(vec3 ro,vec3 rd,out vec3 p,out vec3 n){vec3 ba=vBView-vAView;float L=length(ba);if(L<1e-7)return false;vec3 ax=ba/L,oc=ro-vAView;float y0=dot(oc,ax),yd=dot(rd,ax);vec3 op=oc-ax*y0,dp=rd-ax*yd;float r0=abs(vRadii.x),r1=abs(vRadii.y),k=(r1-r0)/L,A=dot(dp,dp)-k*k*yd*yd,B=2.*(dot(op,dp)-(r0+k*y0)*k*yd),C=dot(op,op)-(r0+k*y0)*(r0+k*y0),disc=B*B-4.*A*C,best=1e30;vec3 bn=vec3(0);if(disc>=0.&&abs(A)>1e-12){float ss=sqrt(disc);for(int i=0;i<2;i++){float t=(-B+(i==0?-ss:ss))/(2.*A),h=y0+t*yd;if(t>0.&&h>=0.&&h<=L&&t<best){best=t;vec3 ps=ro+rd*t,cs=vAView+ax*h;float rr=max(1e-8,r0+k*h);bn=normalize((ps-cs)-ax*k*rr);}}}float tc;vec3 nc;if(cap(0.,r0,ro,rd,ax,y0,yd,tc,nc)&&tc<best){best=tc;bn=nc;}if(cap(L,r1,ro,rd,ax,y0,yd,tc,nc)&&tc<best){best=tc;bn=nc;}if(best>1e20)return false;p=ro+rd*best;n=normalize(bn);return true;}void main(){vec2 ndc=(gl_FragCoord.xy-uViewportOrigin)/uViewport*2.-1.;vec3 ro,rd;if(uIsOrtho){vec3 p0=unproject(vec3(ndc,0.));ro=vec3(p0.xy,0.);rd=vec3(0.,0.,-1.);}else{ro=vec3(0.);rd=normalize(unproject(vec3(ndc,1.)));}vec3 p,n;if(!hit(ro,rd,p,n))discard;gl_FragDepth=clamp(depthOf(p),0.,1.);vec3 l=normalize(vec3(.25,.45,.86)),v=normalize(-p);float d=max(dot(n,l),0.),sp=pow(max(dot(reflect(-l,n),v),0.),28.)*.16,rim=pow(1.-max(dot(n,v),0.),2.)*.1;outColor=vec4(vColor.rgb*(.34+.58*d)+vec3(sp+rim),vColor.a);}`;
    const program = gl.createProgram(); gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'MD arrow program link failed.');
    physicalVisualization.gl = gl; physicalVisualization.program = program; physicalVisualization.buffer = gl.createBuffer(); physicalVisualization.vao=gl.createVertexArray(); physicalVisualization.dirty = true;
    return program;
  }

  function pushArrow(out, a, b, color, coneScale = 1) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const length = Math.hypot(dx, dy, dz); if (length < 1e-9) return;
    const unit = [dx / length, dy / length, dz / length];
    const safeConeScale = Math.max(0.05, Math.min(20, Number(coneScale) || 1));
    const shaftLength = length * 0.60;
    const base = a.map((value, i) => value + unit[i] * shaftLength);
    const shaftRadius = Math.max(1e-5, length * 0.055);
    const headRadius = Math.max(shaftRadius * 1.05, length * 0.18) * safeConeScale;
    out.push(...a, ...base, shaftRadius, -shaftRadius, ...color);
    out.push(...base, ...b, headRadius, -1e-9, ...color);
  }

  function arrowEndpoints(position, direction, length, origin) {
    const unit = direction.map((value) => value / Math.hypot(...direction));
    const offset = origin === 'head' ? -1 : origin === 'center' ? -0.5 : 0;
    const a = position.map((value, i) => value + unit[i] * length * offset);
    const b = a.map((value, i) => value + unit[i] * length);
    return [a, b];
  }

  let initialRows=null;
  function syncInitialSpin(state,mdActive){
    if(typeof document!=='undefined'&&!pluginActive)return;
    if(mdActive){initialRows=null;return;}
    const rows=state.displayAtoms||state.atoms;
    if(rows===initialRows&&physicalVisualization.frame?.source==="initial")return;
    if(rows===initialRows&&!physicalVisualization.frame)return;
    initialRows=rows;
    const atoms=rows.filter(a=>Array.isArray(a.openmxInitialSpin));
    if(!atoms.length){if(physicalVisualization.frame?.source==="initial")releasePhysical();return;}
    physicalVisualization.frame={source:"initial",atoms};
    physicalVisualization.dirty=true;
  }

  function rebuildArrowBuffer(gl) {
    const frame = physicalVisualization.frame, out=[]; if (!frame) return;
    const specs=[['force','force',[0.898,0.224,0.208,0.95]],['velocity','velocity',[0.118,0.533,0.898,0.95]],['spin','spin',[0.263,0.627,0.278,0.95]]];
    frame.atoms.forEach(atom => specs.forEach(([key,field,color]) => { if(!physicalVisualization.enabled[key])return; const v=field==='spin'?spinVector(atom):atom[field]; if(!v||!v.every(Number.isFinite))return; const rawLen=Math.hypot(v[0],v[1],v[2]); if(rawLen<1e-30)return; const requested=rawLen*Math.abs(physicalVisualization.scales[key]); const displayLen=Math.max(0.18,requested); const sign=physicalVisualization.scales[key]<0?-1:1; const direction=v.map(value=>sign*value); const [a,b]=arrowEndpoints(atom.position,direction,displayLen,physicalVisualization.origins[key]); pushArrow(out,a,b,color,physicalVisualization.coneScales[key]); }));
    gl.bindBuffer(gl.ARRAY_BUFFER,physicalVisualization.buffer); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(out),gl.DYNAMIC_DRAW); physicalVisualization.instanceCount=out.length/12; physicalVisualization.dirty=false;
  }

  function drawLegacyWebGL(gl, view, proj, canvas, state, context={}) {
    if (!physicalVisualization.frame || !state.config.showStructure || !Object.values(physicalVisualization.enabled).some(Boolean)) return;
    // Keep MD instance attributes out of the Core's VAO, including after Stop.
    const priorVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING),priorBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    try {
    const program=ensureArrowProgram(gl); if(physicalVisualization.dirty)rebuildArrowBuffer(gl); if(!physicalVisualization.instanceCount)return;
    gl.bindVertexArray(physicalVisualization.vao);
    gl.useProgram(program); gl.uniformMatrix4fv(gl.getUniformLocation(program,'uView'),false,new Float32Array(view)); gl.uniformMatrix4fv(gl.getUniformLocation(program,'uProj'),false,new Float32Array(proj));
    const inv=(globalThis.PQSharedCore&&globalThis.PQSharedCore.m4invert)?globalThis.PQSharedCore.m4invert(proj):null; if(!inv)return;
    gl.uniformMatrix4fv(gl.getUniformLocation(program,'uInvProj'),false,new Float32Array(inv)); gl.uniform2f(gl.getUniformLocation(program,'uViewport'),canvas.width,canvas.height); gl.uniform2f(gl.getUniformLocation(program,'uViewportOrigin'),...(context.origin||[0,0])); gl.uniform1f(gl.getUniformLocation(program,'uPointFactor'),context.xr?canvas.height*Math.abs(proj[5]/proj[11])*.5:canvas.height*1.25); gl.uniform1f(gl.getUniformLocation(program,'uOrthoScale'),state.config.orthoScale||10); gl.uniform1i(gl.getUniformLocation(program,'uIsOrtho'),!context.xr&&state.config.projectionMode==='orthographic'?1:0);
    gl.bindBuffer(gl.ARRAY_BUFFER,physicalVisualization.buffer); const stride=48; for(let i=0;i<4;i++)gl.enableVertexAttribArray(i); gl.vertexAttribPointer(0,3,gl.FLOAT,false,stride,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,stride,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,stride,24);gl.vertexAttribPointer(3,4,gl.FLOAT,false,stride,32);for(let i=0;i<4;i++)gl.vertexAttribDivisor(i,1);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLES,0,6,physicalVisualization.instanceCount);
    } finally {gl.bindVertexArray(priorVAO);gl.bindBuffer(gl.ARRAY_BUFFER,priorBuffer);}
  }

  function installRenderHook(root = globalThis) {
    if (!root || typeof root.render !== 'function') return false;
    if (root.render._pqcaOpenMXMDHook) return true;

    const originalRender = root.render;
    function renderWithOpenMXMD(...args) {
      const result = originalRender.apply(this, args);
      try {
        const state = getAdapter().hooks.getState && getAdapter().hooks.getState();
        const canvas = getAdapter().hooks.getCanvas && getAdapter().hooks.getCanvas();
        const gl = canvas && canvas.getContext ? canvas.getContext('webgl2') : null;
        if (!state || !canvas || !gl || !state.camera || !state.config) return result;

        const eye = typeof root.cameraEye === 'function' ? root.cameraEye() : null;
        const up = typeof root.camUp === 'function' ? root.camUp() : null;
        if (!eye || !up || typeof root.m4lookAt !== 'function') return result;
        const view = root.m4lookAt(eye, state.camera.target, up);
        const width = Math.max(1, canvas.width || 1);
        const height = Math.max(1, canvas.height || 1);
        const aspect = width / height;
        let proj;
        if (state.config.projectionMode === 'orthographic') {
          if (typeof root.m4ortho !== 'function') return result;
          const h = Math.max(0.1, Number(state.config.orthoScale) || 10);
          const w = h * aspect;
          proj = root.m4ortho(-w / 2, w / 2, -h / 2, h / 2,
            Number(state.config.cameraNear) || 0.01,
            Number(state.config.cameraFar) || 1000);
        } else {
          if (typeof root.m4perspective !== 'function') return result;
          const fov = (Number(state.config.cameraFov) || 45) * Math.PI / 180;
          proj = root.m4perspective(fov, aspect,
            Number(state.config.cameraNear) || 0.01,
            Number(state.config.cameraFar) || 1000);
        }
        drawLegacyWebGL(gl, view, proj, canvas, state, { eye });
        updateAtomValueLabels();
      } catch (error) {
        console.warn('OpenMX MD physical-vector draw failed:', error);
      }
      return result;
    }
    renderWithOpenMXMD._pqcaOpenMXMDHook = true;
    renderWithOpenMXMD._pqcaOpenMXMDOriginal = originalRender;
    root.render = renderWithOpenMXMD;

    const pqca = root.PQCA;
    if (pqca && pqca.RendererCore && pqca.RendererCore.legacy &&
        pqca.RendererCore.legacy.render === originalRender) {
      pqca.RendererCore.legacy.render = renderWithOpenMXMD;
    }
    if (pqca && pqca.LegacyBridge && pqca.LegacyBridge.render === originalRender) {
      pqca.LegacyBridge.render = renderWithOpenMXMD;
    }
    return true;
  }

  function sig3(value) { return Number.isFinite(value) ? Number(value).toPrecision(3) : 'n/a'; }
  function vectorText(v) { return v && v.every(Number.isFinite) ? `(${v.map(sig3).join(', ')})` : 'n/a'; }
  function ensureLabelLayer() { let layer=document.getElementById('pqcaMdValueLabels'); if(!layer){layer=document.createElement('div');layer.id='pqcaMdValueLabels';layer.className='labelOverlay';layer.style.zIndex='16';(document.querySelector('.plotBox')||document.body).appendChild(layer);} physicalVisualization.labelLayer=layer; return layer; }
  function readAtomValueLabels(){
    const frame=physicalVisualization.frame,state=getAdapter().hooks.getState?.();
    if(!frame||state?.config?.showStructure===false||(!physicalVisualization.enabled.chargeLabels&&!physicalVisualization.enabled.spinLabels))return [];
    return frame.atoms.flatMap((atom,i)=>{
      const parts=[];
      if(physicalVisualization.enabled.chargeLabels&&Number.isFinite(atom.netCharge))parts.push(sig3(atom.netCharge));
      if(physicalVisualization.enabled.spinLabels){const sv=spinVector(atom);if(sv)parts.push(sig3(Math.hypot(...sv)));}
      return parts.length?[{index:i,position:atom.position.slice(),text:parts.join(' ')}]:[];
    });
  }
  function updateAtomValueLabels() { if(typeof document==='undefined')return;const labels=readAtomValueLabels();if(!labels.length){if(physicalVisualization.labelLayer)physicalVisualization.labelLayer.textContent='';return;}const layer=ensureLabelLayer();layer.textContent='';const project=getAdapter().hooks.worldToScreen;if(typeof project!=='function')return;labels.forEach(atom=>{const sp=project(atom.position);if(!sp||sp.depth<=0)return;const d=document.createElement('div');d.className='atomLabel';d.style.fontSize='13px';d.style.left=`${sp.x-(document.querySelector('.plotBox')?.getBoundingClientRect().left||0)}px`;d.style.top=`${sp.y-(document.querySelector('.plotBox')?.getBoundingClientRect().top||0)-18}px`;d.textContent=atom.text;layer.appendChild(d);}); }
  function augmentSelectionPanel() { const box=document.getElementById('selectionCoordBox'),state=getAdapter().hooks.getState&&getAdapter().hooks.getState(),frame=physicalVisualization.frame;if(!box||!state)return;let old=document.getElementById('pqcaMdSelectionPhysical');if(old)old.remove();if(!frame)return;const ids=Array.from(new Set((state.selectedAtoms||[]).map(x=>x.baseIndex).filter(Number.isInteger)));if(!ids.length)return;const div=document.createElement('div');div.id='pqcaMdSelectionPhysical';div.className='measureBlock';let html='<b>'+ (frame.source==='initial'?'OpenMX initial spin':'OpenMX MD physical quantities')+'</b><table class="selectionTable"><thead><tr><th>atom</th><th>Q</th><th>m</th><th>theta</th><th>phi</th><th>spin (x,y,z)</th></tr></thead><tbody>';ids.forEach(i=>{const a=frame.source==='initial'?state.atoms[i]:frame.atoms[i];if(!a)return;html+=`<tr><td>${i+1} ${a.symbol}</td><td>${sig3(a.netCharge)}</td><td>${sig3(frame.source==='initial'&&spinVector(a)?Math.hypot(...spinVector(a)):a.magneticMoment)}</td><td>${a.spinAnglesDeg?sig3(a.spinAnglesDeg[0]):'n/a'}</td><td>${a.spinAnglesDeg?sig3(a.spinAnglesDeg[1]):'n/a'}</td><td>${vectorText(spinVector(a))}</td></tr>`;});div.innerHTML=html+'</tbody></table>';box.appendChild(div); }

  function getPhysicalVisualizationDiagnostics() { const frame=physicalVisualization.frame; return {version:VERSION,hasFrame:!!frame,atomCount:frame&&frame.atoms?frame.atoms.length:0,enabled:Object.assign({},physicalVisualization.enabled),instanceCount:physicalVisualization.instanceCount,dirty:physicalVisualization.dirty,hasGL:!!physicalVisualization.gl,hasProgram:!!physicalVisualization.program,forceFinite:!!(frame&&frame.atoms&&frame.atoms.some(a=>a.force&&a.force.every(Number.isFinite))),velocityFinite:!!(frame&&frame.atoms&&frame.atoms.some(a=>a.velocity&&a.velocity.every(Number.isFinite))),spinFinite:!!(frame&&frame.atoms&&frame.atoms.some(a=>spinVector(a))) }; }

  function configurePhysicalVisualization(options = {}) { ['force','velocity','spin','charge','chargeLabels','spinLabels'].forEach(key=>{if(key in options)physicalVisualization.enabled[key]=!!options[key];}); ['forceScale','velocityScale','spinScale'].forEach(key=>{if(Number.isFinite(Number(options[key])))physicalVisualization.scales[key.replace('Scale','')]=Number(options[key]);}); ['forceConeScale','velocityConeScale','spinConeScale'].forEach(key=>{const value=Number(options[key]);if(Number.isFinite(value)&&value>0)physicalVisualization.coneScales[key.replace('ConeScale','')]=Math.max(0.05,Math.min(20,value));}); ['forceOrigin','velocityOrigin','spinOrigin'].forEach(key=>{const value=options[key];if(['head','tail','center'].includes(value))physicalVisualization.origins[key.replace('Origin','')]=value;});if(Number.isFinite(Number(options.chargeRange))&&Number(options.chargeRange)>0)physicalVisualization.chargeRange=Number(options.chargeRange);const a=getAdapter(),f=a.trajectory&&a.currentFrame>=0?a.trajectory.frames[a.currentFrame]:null;if(f){physicalVisualization.frame=f;physicalVisualization.dirty=true;applyChargeColors(f);if(typeof document==='undefined'){if(a.hooks.requestRebuild)a.hooks.requestRebuild();if(a.hooks.requestRender)a.hooks.requestRender();}}else if(physicalVisualization.frame?.source==='initial'){physicalVisualization.dirty=true;a.hooks.requestRender?.();}augmentSelectionPanel();updateAtomValueLabels();return getPhysicalVisualizationState(); }
  function getPhysicalVisualizationState(){return Object.freeze({enabled:Object.freeze(Object.assign({},physicalVisualization.enabled)),scales:Object.freeze(Object.assign({},physicalVisualization.scales)),coneScales:Object.freeze(Object.assign({},physicalVisualization.coneScales)),origins:Object.freeze(Object.assign({},physicalVisualization.origins)),chargeRange:physicalVisualization.chargeRange});}
  function clearPhysicalVisualization(){const f=physicalVisualization.frame;physicalVisualization.enabled={force:false,velocity:false,spin:false,charge:false,chargeLabels:false,spinLabels:false};if(f)applyChargeColors(f);releasePhysical();}
  function releasePhysical(){if(physicalVisualization.gl){if(physicalVisualization.vao)physicalVisualization.gl.deleteVertexArray(physicalVisualization.vao);if(physicalVisualization.buffer)physicalVisualization.gl.deleteBuffer(physicalVisualization.buffer);if(physicalVisualization.program)physicalVisualization.gl.deleteProgram(physicalVisualization.program);}if(physicalVisualization.labelLayer)physicalVisualization.labelLayer.remove();Object.assign(physicalVisualization,{frame:null,originalColors:null,gl:null,program:null,buffer:null,vao:null,instanceCount:0,dirty:true,labelLayer:null});}

  function ensurePlaybackController(options = {}) {
    if (!playbackController || playbackController.adapter !== getAdapter()) {
      playbackController = new PlaybackController(getAdapter(), Object.assign({}, options, {
        onChange(state, frame) {
          updateUi(state, frame);
          dispatchEventSafe('pqca:openmxmd-playstatechange', state);
          if (frame) dispatchEventSafe('pqca:openmxmd-framechange', frameDetail(frame));
        }
      }));
    }
    return playbackController;
  }

  // Transfer the clock, not trajectory ownership, to the immersive session.
  let xrClock=false;
  function setXRPlaybackClock(enabled){
    if(xrClock===!!enabled)return;
    xrClock=!!enabled;
    const c=playbackController;
    if(!c)return;
    c.cancelLoop();c.lastTimestamp=null;c.accumulatorMs=0;
    if(c.status==='playing'&&!xrClock)c.requestId=c.raf(c.boundTick);
  }
  function advanceXRPlayback(timestamp){
    const c=playbackController;
    if(xrClock&&c?.status==='playing')c.tick(timestamp);
  }

  function frameDetail(frame) {
    const state = getAdapter().getPlaybackState();
    return { sourceName: state.sourceName, frame: frame.index, frameCount: state.frameCount, metadata: frame.metadata };
  }

  function uiElement(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function formatMetadata(value, digits = 6) {
    return Number.isFinite(value) ? Number(value).toPrecision(digits) : 'n/a';
  }

  function updateUi(state, frame) {
    if (typeof document === 'undefined') return;
    const adapter = getAdapter();
    const current = frame || (adapter.trajectory && state.currentFrame >= 0 ? adapter.trajectory.frames[state.currentFrame] : null);
    const slider = uiElement('pqcaMdFrame');
    if (slider) {
      slider.max = String(Math.max(0, state.frameCount - 1));
      slider.value = String(Math.max(0, state.currentFrame));
      slider.disabled = !state.loaded;
    }
    const counter = uiElement('pqcaMdFrameCount');
    if (counter) counter.textContent = state.loaded ? `${state.currentFrame + 1} / ${state.frameCount}` : '0 / 0';
    const playButton = uiElement('pqcaMdPlayPause');
    if (playButton) playButton.textContent = state.status === 'playing' ? 'Pause' : 'Play';
    const fileName = uiElement('pqcaMdFileName');
    if (fileName) fileName.textContent = state.sourceName || 'No MD file loaded.';
    const metadata = uiElement('pqcaMdMetadata');
    if (metadata) metadata.textContent = current
      ? `time ${formatMetadata(current.metadata.timeFs)} fs | energy ${formatMetadata(current.metadata.energyHartree)} Hartree | temperature ${formatMetadata(current.metadata.temperatureK)} K | SCF ${current.scfConverged == null ? 'unknown' : current.scfConverged ? 'converged' : 'not converged'}`
      : 'No frame metadata.';
    if(current)augmentSelectionPanel();else document.getElementById('pqcaMdSelectionPhysical')?.remove();
    const status = uiElement('pqcaMdStatus');
    if (status) status.textContent = state.status;
  }

  function installUi(options = {}) {
    if (typeof document === 'undefined') return false;
    if (uiInstalled || uiElement('pqcaOpenmxMdTab')) return true;
    const controlPanel = document.getElementById('controlPanel');
    if (!controlPanel) return false;
    const builderPanel = Array.from(controlPanel.children).find((element) => {
      const heading = element.querySelector && element.querySelector(':scope > h4');
      return heading && /Builder/i.test(heading.textContent || '');
    });
    const tab = document.createElement('div');
    tab.className = 'grp tone5 grpCollapsed';
    tab.id = 'pqcaOpenmxMdTab';
    tab.innerHTML = `<h4><button class="grpToggle" type="button" aria-label="Toggle OpenMX MD animation panel">+</button>OpenMX MD animation</h4><div class="grid">
      <input id="pqcaMdFileInput" type="file" accept=".md,text/plain" class="hidden">
      <button id="pqcaMdOpen" type="button">Open MD</button><span class="small" id="pqcaMdFileName">No MD file loaded.</span>
      <div class="subgrp"><span class="subTitle">&lt;Playback&gt;</span>
      <button id="pqcaMdFirst" type="button">|&lt;</button><button id="pqcaMdPrev" type="button">&lt;</button>
      <button id="pqcaMdPlayPause" type="button">Play</button><button id="pqcaMdNext" type="button">&gt;</button><button id="pqcaMdLast" type="button">&gt;|</button>
      <button id="pqcaMdStop" type="button">Stop</button>
      <input id="pqcaMdFrame" type="range" min="0" max="0" step="1" value="0" disabled><span id="pqcaMdFrameCount">0 / 0</span></div>
      <div class="subgrp"><span class="subTitle">&lt;Options&gt;</span>
      <label>FPS <select id="pqcaMdFps"><option>1</option><option>2</option><option>5</option><option selected>10</option><option>20</option><option>30</option><option>60</option></select></label>
      <label><input id="pqcaMdLoop" type="checkbox" checked> Loop</label><label><input id="pqcaMdReverse" type="checkbox"> Reverse</label>
      <label><input id="pqcaMdFitOnLoad" type="checkbox" checked> Fit on load</label><label><input id="pqcaMdSkipScf" type="checkbox"> Skip unconverged SCF frames</label>
      <label><input id="pqcaMdRestore" type="checkbox" checked> Restore previous structure on Stop</label></div>
      <div class="subgrp"><span class="subTitle">&lt;Physical quantities&gt;</span>
      <label><input id="pqcaMdShowForce" type="checkbox"> Force arrows</label><label>scale <input class="miniNum" id="pqcaMdForceScale" type="number" step="0.1" value="1"></label><label>cone <input class="miniNum" id="pqcaMdForceConeScale" type="number" min="0.05" max="20" step="0.1" value="1"></label><label>origin <select id="pqcaMdForceOrigin"><option value="tail" selected>tail</option><option value="center">center</option><option value="head">head</option></select></label>
      <label><input id="pqcaMdShowVelocity" type="checkbox"> Velocity arrows</label><label>scale <input class="miniNum" id="pqcaMdVelocityScale" type="number" step="0.0001" value="0.001"></label><label>cone <input class="miniNum" id="pqcaMdVelocityConeScale" type="number" min="0.05" max="20" step="0.1" value="1"></label><label>origin <select id="pqcaMdVelocityOrigin"><option value="tail" selected>tail</option><option value="center">center</option><option value="head">head</option></select></label>
      <label><input id="pqcaMdShowSpin" type="checkbox"> Spin arrows</label><label>scale <input class="miniNum" id="pqcaMdSpinScale" type="number" step="0.1" value="1"></label><label>cone <input class="miniNum" id="pqcaMdSpinConeScale" type="number" min="0.05" max="20" step="0.1" value="1"></label><label>origin <select id="pqcaMdSpinOrigin"><option value="tail" selected>tail</option><option value="center">center</option><option value="head">head</option></select></label>
      <label><input id="pqcaMdShowCharge" type="checkbox"> Net charge colors</label><label>|Q| range <input class="miniNum" id="pqcaMdChargeRange" type="number" min="0.000001" step="0.1" value="1"></label><label><input id="pqcaMdChargeLabels" type="checkbox"> Charge labels</label><label><input id="pqcaMdSpinLabels" type="checkbox"> Spin labels</label></div>
      <span class="status" id="pqcaMdMetadata">No frame metadata.</span><span class="status" id="pqcaMdStatus">empty</span>
    </div>`;
    const heading = tab.querySelector(':scope > h4');
    const toggleButton = tab.querySelector('.grpToggle');
    const setCollapsed = (collapsed) => {
      tab.classList.toggle('grpCollapsed', collapsed);
      if (toggleButton) toggleButton.textContent = collapsed ? '+' : '−';
      if (toggleButton) toggleButton.setAttribute('aria-expanded', String(!collapsed));
    };
    const togglePanel = () => setCollapsed(!tab.classList.contains('grpCollapsed'));
    if (heading) heading.addEventListener('click', togglePanel);
    uiDisposers.push(() => { if (heading) heading.removeEventListener('click', togglePanel); });
    setCollapsed(true);
    if (builderPanel) controlPanel.insertBefore(tab, builderPanel.nextSibling);
    else controlPanel.appendChild(tab);
    const controller = ensurePlaybackController(options);
    const listen = (element, event, handler, capture) => {
      const safeHandler=element===document?handler:(e)=>{try{Promise.resolve(handler(e)).catch(showUiError);}catch(error){showUiError(error);}};
      element.addEventListener(event, safeHandler, capture);
      uiDisposers.push(() => element.removeEventListener(event, safeHandler, capture));
    };
    const fileInput = uiElement('pqcaMdFileInput');
    listen(uiElement('pqcaMdOpen'), 'click', () => fileInput.click());
    listen(fileInput, 'change', async () => {
      const file = fileInput.files && fileInput.files[0];
      try{if(file)await loadFileWithUi(file);}finally{fileInput.value='';}
    });
    listen(uiElement('pqcaMdPlayPause'), 'click', () => {
      if (controller.status === 'playing') controller.pause();
      else controller.play(readPlaybackOptions());
    });
    listen(uiElement('pqcaMdFirst'), 'click', () => controller.seek(0));
    listen(uiElement('pqcaMdLast'), 'click', () => controller.seek(Math.max(0, getAdapter().trajectory.frameCount - 1)));
    listen(uiElement('pqcaMdPrev'), 'click', () => { controller.pause();controller.configure({direction:-1}); controller.advance(); controller.status = 'paused'; updateUi(controller.getState()); });
    listen(uiElement('pqcaMdNext'), 'click', () => { controller.pause();controller.configure({direction:1}); controller.advance(); controller.status = 'paused'; updateUi(controller.getState()); });
    listen(uiElement('pqcaMdStop'), 'click', () => stop({restore: uiElement('pqcaMdRestore').checked}));
    listen(uiElement('pqcaMdFrame'), 'input', (event) => controller.seek(Number(event.target.value)));
    ['pqcaMdShowForce','pqcaMdShowVelocity','pqcaMdShowSpin','pqcaMdShowCharge','pqcaMdChargeLabels','pqcaMdSpinLabels','pqcaMdForceScale','pqcaMdVelocityScale','pqcaMdSpinScale','pqcaMdForceConeScale','pqcaMdVelocityConeScale','pqcaMdSpinConeScale','pqcaMdForceOrigin','pqcaMdVelocityOrigin','pqcaMdSpinOrigin','pqcaMdChargeRange'].forEach((id) => listen(uiElement(id), 'change', () => configurePhysicalVisualization(readPhysicalOptions())));
    ['pqcaMdFps','pqcaMdLoop','pqcaMdReverse','pqcaMdSkipScf'].forEach((id) => listen(uiElement(id), 'change', () => controller.configure(readPlaybackOptions())));
    const dropHandler = async (event) => {
      const files = Array.from(event.dataTransfer && event.dataTransfer.files || []);
      const mdFiles = files.filter((file) => /\.md$/i.test(file.name || ''));
      if (!mdFiles.length) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (mdFiles.length !== files.length || mdFiles.length !== 1) {
        showUiError(new Error('Drop exactly one .md file, separately from other file types.'));
        return;
      }
      try{await loadFileWithUi(mdFiles[0]);}catch(error){showUiError(error);}
    };
    listen(document, 'drop', dropHandler, true);
    document.querySelectorAll('input[type=file]').forEach((input) => {
      if (input.id !== 'pqcaMdFileInput' && /\.xyz|\.cif|\.json/i.test(input.accept || '')) {
        if (!/\.md/i.test(input.accept)) input.accept += ',.md';
      }
    });
    uiInstalled = true;
    updateUi(controller.getState());
    uiElement('pqcaMdStatus').textContent='empty';
    return true;
  }

  function readPhysicalOptions() { return { force:uiElement('pqcaMdShowForce')?.checked, velocity:uiElement('pqcaMdShowVelocity')?.checked, spin:uiElement('pqcaMdShowSpin')?.checked, charge:uiElement('pqcaMdShowCharge')?.checked, chargeLabels:uiElement('pqcaMdChargeLabels')?.checked, spinLabels:uiElement('pqcaMdSpinLabels')?.checked, forceScale:Number(uiElement('pqcaMdForceScale')?.value), velocityScale:Number(uiElement('pqcaMdVelocityScale')?.value), spinScale:Number(uiElement('pqcaMdSpinScale')?.value), forceConeScale:Number(uiElement('pqcaMdForceConeScale')?.value), velocityConeScale:Number(uiElement('pqcaMdVelocityConeScale')?.value), spinConeScale:Number(uiElement('pqcaMdSpinConeScale')?.value), forceOrigin:uiElement('pqcaMdForceOrigin')?.value, velocityOrigin:uiElement('pqcaMdVelocityOrigin')?.value, spinOrigin:uiElement('pqcaMdSpinOrigin')?.value, chargeRange:Number(uiElement('pqcaMdChargeRange')?.value) }; }

  // The legacy panel and its detached copy share the same playback semantics.
  function applyPanelControl(id,value){
    const c=ensurePlaybackController();
    if(id==='pqcaMdStop'){stop({restore:uiElement('pqcaMdRestore').checked});return;}
    if(id==='pqcaMdPlayPause'){if(c.status==='playing')c.pause();else c.play(readPlaybackOptions());return;}
    if(id==='pqcaMdFirst'||id==='pqcaMdLast'){c.seek(id==='pqcaMdFirst'?0:getAdapter().trajectory.frameCount-1);return;}
    if(id==='pqcaMdPrev'||id==='pqcaMdNext'){c.pause();c.configure({direction:id==='pqcaMdPrev'?-1:1});c.advance();c.status='paused';updateUi(c.getState());return;}
    if(id==='pqcaMdFrame'){c.seek(value);return;}
    const playback=['pqcaMdFps','pqcaMdLoop','pqcaMdReverse','pqcaMdSkipScf'];
    const local=['pqcaMdFitOnLoad','pqcaMdRestore'];
    const physical=['pqcaMdShowForce','pqcaMdShowVelocity','pqcaMdShowSpin','pqcaMdShowCharge','pqcaMdChargeLabels','pqcaMdSpinLabels','pqcaMdForceScale','pqcaMdVelocityScale','pqcaMdSpinScale','pqcaMdForceConeScale','pqcaMdVelocityConeScale','pqcaMdSpinConeScale','pqcaMdForceOrigin','pqcaMdVelocityOrigin','pqcaMdSpinOrigin','pqcaMdChargeRange'];
    if(![...playback,...local,...physical].includes(id))throw Error('Unknown MD control');
    const e=uiElement(id);if(!e)throw Error('MD control unavailable');
    if(e.type==='checkbox'){if(typeof value!=='boolean')throw Error('Invalid MD checkbox');e.checked=value;}
    else if(e.tagName==='SELECT'){if(typeof value!=='string'||![...e.options].some(o=>o.value===value))throw Error('Invalid MD choice');e.value=value;}
    else {if(!Number.isFinite(value)||e.min!==''&&value<Number(e.min)||e.max!==''&&value>Number(e.max))throw Error('Invalid MD numeric setting');e.value=String(value);}
    if(playback.includes(id))c.configure(readPlaybackOptions());
    else if(physical.includes(id))configurePhysicalVisualization(readPhysicalOptions());
  }
  function readPlaybackOptions() {
    return {
      fps: Number(uiElement('pqcaMdFps') ? uiElement('pqcaMdFps').value : 10),
      loop: uiElement('pqcaMdLoop') ? uiElement('pqcaMdLoop').checked : true,
      direction: uiElement('pqcaMdReverse') && uiElement('pqcaMdReverse').checked ? -1 : 1,
      skipUnconverged: !!(uiElement('pqcaMdSkipScf') && uiElement('pqcaMdSkipScf').checked)
    };
  }

  function showUiError(error) {
    const element = uiElement('pqcaMdStatus');
    const location = [error.sourceName, Number.isInteger(error.frameIndex) ? `frame ${error.frameIndex + 1}` : null, Number.isInteger(error.lineNumber) ? `line ${error.lineNumber}` : null].filter(Boolean).join(', ');
    if (element) element.textContent = `${error.code || 'OPENMX_MD_ERROR'}${location ? ` (${location})` : ''}: ${error.message || error}`;
    dispatchEventSafe('pqca:openmxmd-error', { message: String(error.message || error), code: error.code || 'OPENMX_MD_ERROR', sourceName: error.sourceName || null, frameIndex: error.frameIndex, lineNumber: error.lineNumber });
  }

  async function loadFileWithUi(file) {
    try {
      const trajectory = await loadFile(file, { fitOnLoad: !uiElement('pqcaMdFitOnLoad') || uiElement('pqcaMdFitOnLoad').checked });
      const controller = ensurePlaybackController();
      controller.setTrajectory(trajectory);
      controller.configure(readPlaybackOptions());
      updateUi(controller.getState(), trajectory.frames[0]);
      const panel = uiElement('pqcaOpenmxMdTab');
      if (panel) {
        panel.classList.remove('grpCollapsed');
        const toggle = panel.querySelector('.grpToggle');
        if (toggle) { toggle.textContent = '−'; toggle.setAttribute('aria-expanded', 'true'); }
      }
      dispatchEventSafe('pqca:openmxmd-loaded', { sourceName: trajectory.sourceName, frame: 0, frameCount: trajectory.frameCount, metadata: trajectory.frames[0].metadata });
      return trajectory;
    } catch (error) {
      showUiError(error);
      throw error;
    }
  }

  function play(options = {}) { return ensurePlaybackController().play(options); }
  function pause() { return ensurePlaybackController().pause(); }
  function dispose(options = {}) {
    if (playbackController) playbackController.dispose();
    if (activeAdapter && activeAdapter.trajectory) activeAdapter.stop({ restore: options.restore !== false });
    playbackController = null;
    activeAdapter = null;
    uiDisposers.splice(0).forEach((disposeListener) => disposeListener());
    const tab = uiElement('pqcaOpenmxMdTab');
    if (tab) tab.remove();
    clearPhysicalVisualization();
    uiInstalled = false;
  }


  function validateTrajectory(trajectory) {
    const issues = [];
    if (!(trajectory instanceof OpenMXMDTrajectory)) {
      issues.push({ code: 'NOT_TRAJECTORY_MODEL', message: 'Input is not an OpenMXMDTrajectory.' });
      return { ok: false, issues };
    }
    if (trajectory.frameCount !== trajectory.frames.length) {
      issues.push({ code: 'FRAME_COUNT_MISMATCH', message: 'frameCount does not match frames.length.' });
    }
    if (trajectory.atomCount !== trajectory.symbols.length) {
      issues.push({ code: 'SYMBOL_COUNT_MISMATCH', message: 'atomCount does not match symbols.length.' });
    }
    trajectory.frames.forEach((frame, frameIndex) => {
      if (frame.atoms.length !== trajectory.atomCount) {
        issues.push({
          code: 'FRAME_ATOM_COUNT_MISMATCH',
          message: `Frame ${frameIndex + 1} has ${frame.atoms.length} atoms.`
        });
      }
      if (!Array.isArray(frame.cell) || frame.cell.length !== 3) {
        issues.push({ code: 'INVALID_CELL', message: `Frame ${frameIndex + 1} has an invalid cell.` });
      }
    });
    return { ok: issues.length === 0, issues };
  }

  return Object.freeze({
    version: VERSION,
    phase: 5,
    OpenMXMDParseError,
    OpenMXMDTrajectory,
    parse: parseOpenMXMD,
    parseAsync: parseOpenMXMDAsync,
    validateTrajectory,
    normalizeText,
    ViewerAdapter,
    attachViewer,
    loadText,
    loadFile,
    setFrame,
    stop,
    getState: getViewerAdapterState,
    PlaybackController,
    installUi,
    mountPlugin,stopPlugin,
    play,
    pause,
    dispose,
    configurePhysicalVisualization,
    applyPanelControl,
    getPhysicalVisualizationState,
    clearPhysicalVisualization,
    installRenderHook,
    drawLegacyWebGL,
    syncInitialSpin,
    updateAtomValueLabels,
    readAtomValueLabels,
    setXRPlaybackClock,
    advanceXRPlayback,
    augmentSelectionPanel,
    getPhysicalVisualizationDiagnostics
  });
});
