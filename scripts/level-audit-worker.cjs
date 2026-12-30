'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const { createRuntime, initialState, stateHash, hash, plain, auditToolHash } = require('./level-audit-runtime.cjs');
const model = require('./level-audit-model.cjs');

(async () => {
  const { snapshot, n, options = {} } = workerData, started = performance.now();
  if (snapshot.auditToolHash && snapshot.auditToolHash !== auditToolHash()) throw Error('El auditor cambió durante la corrida; repetir con herramientas estables.');
  const runtime = createRuntime(snapshot, { generationTimeoutMs: options.timeoutMs || 15000,
    onRequest: (_query, generationRequests) => parentPort.postMessage({ type: 'partial', result: { n, sourceHash: snapshot.sourceHash,
      status: 'generating', generationRequests } }) });
  try {
    const level = plain(await runtime.make(n)), generationMs = performance.now() - started;
    const metrics = model.levelMetrics(level, runtime.E);
    metrics.starLimits = plain(runtime.starLimits(level.baseSeconds || level.seconds));
    const partial = { n, sourceHash: snapshot.sourceHash, level, metrics, campaignMeta: plain(runtime.campaignMeta(n)), generationMs, status: 'generated',
      generationRequests: plain(runtime.requests) };
    parentPort.postMessage({ type: 'partial', result: partial });
    const visible = model.visibleRun(level, snapshot, { seed: n });
    parentPort.postMessage({ type: 'partial', result: { ...partial, visible } });
    const initial = initialState(level, runtime.E), witnesses = [];
    const curated = runtime.curatedSolution(n);
    if (curated) witnesses.push({ origin: 'campaign-witness', path: plain(curated) });
    const generated = runtime.solutions.get(stateHash(initial));
    if (generated) witnesses.push({ origin: 'generator-search', path: generated });
    if (!witnesses.length) {
      for (const [pruned, width] of [[true, 120], [false, 60]]) {
        runtime.E.prune = pruned;
        const path = runtime.E.solve(initial, width);
        runtime.E.prune = false;
        if (path) { witnesses.push({ origin: pruned ? 'beam-pruned-120' : 'beam-full-60', path: plain(path) }); break; }
      }
    }
    const verified = witnesses.map(witness => ({ ...witness, replay: model.replay(level, witness.path, runtime.E) }))
      .filter(witness => witness.replay.valid && witness.replay.solved).sort((a, b) => a.replay.used - b.replay.used)[0];
    let oracle = { status: 'no-witness-within-search-budget', minimumProven: false };
    if (verified) {
      const hooked = model.engine(snapshot, true), mask = model.maskFor(level); model.attachMask(hooked, mask);
      const hookedReplay = model.replay(level, verified.path, hooked);
      if (hash(hookedReplay.state) !== hash(verified.replay.state)) throw Error('La instrumentación cambió la resolución del motor.');
      const { rotationWindow, decisionSeconds } = runtime.context;
      const seconds = rotationWindow(level, verified.path, decisionSeconds(level.shelves.length)).slowest;
      metrics.margin = level.seconds - seconds;
      oracle = { status: seconds < level.seconds ? 'verified-in-time' : 'witness-exceeds-time', minimumProven: false,
        origin: verified.origin, foundMoves: verified.replay.used, estimatedSeconds: seconds, remainingSeconds: metrics.margin,
        solution: verified.path.map(move => move.slice(0, 4)), finalItems: runtime.E.itemsLeft(verified.replay.state),
        hookReplayEquivalent: true, finalStateHash: hash(verified.replay.state),
        beltWaitEstimate: model.beltWait(level, verified.path, snapshot),
        information: 'Ruta verificada por el motor. Tiempo estimado según el tamaño y la fase más lenta de la rotativa.' };
    }
    parentPort.postMessage({ type: 'result', result: { ...partial, status: 'complete', oracle, visible,
      elapsedMs: performance.now() - started, estimatedSolverMargin: metrics.margin } });
  } finally { runtime.close(); }
})().catch(error => parentPort.postMessage({ type: 'error', error: { message: error.message, stack: error.stack } }));
