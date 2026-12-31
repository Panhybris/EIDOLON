// Deterministic property tests. A checker returns null on success, or a record
// with a stable id for a failure. Replay files contain data, never callbacks.
(function (E) {
'use strict';
function random(seed) {
  let s = seed * 7919 + 17;
  return () => {
    s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const exhausted = Symbol('end of recorded choices');
function replay(check, draws, strict = true) {
  let used = 0;
  try {
    const failure = check(() => {
      if (used === draws.length) throw exhausted;
      const n = draws[used++];
      if (!(typeof n === 'number' && n >= 0 && n < 1)) throw new Error('Invalid recorded draw');
      return n;
    });
    if (strict && used !== draws.length) return { status: 'drift', used };
    return { status: failure ? 'failed' : 'passed', used, failure };
  } catch (e) {
    if (e === exhausted) return { status: 'drift', used };
    throw e;
  }
}
function trial(check, next, budget = 64) {
  let draws = [];
  const original = check(() => { const n = next(); draws.push(n); return n; });
  if (!original) return null;
  if (!original.id) throw new Error('A failed check needs a stable id');
  let failure = original, tried = 0;
  const before = draws.length;
  function accept(candidate) {
    tried++;
    const result = replay(check, candidate, false);
    if (result.failure?.id !== original.id) return false;
    draws = candidate.slice(0, result.used);
    failure = result.failure;
    return true;
  }
  // Delete chunks, then simplify individual choices. Never spend the stream
  // used by the next trial. The result is a witness, not a minimality proof.
  for (let size = Math.ceil(draws.length / 2); size && tried < budget; size = Math.floor(size / 2)) {
    for (let i = 0; i + size <= draws.length && tried < budget;) {
      if (!accept(draws.slice(0, i).concat(draws.slice(i + size)))) i += size;
    }
  }
  for (let i = 0; i < draws.length && tried < budget; i++) {
    if (draws[i] === 0) continue;
    const candidate = draws.slice(); candidate[i] = 0;
    accept(candidate);
  }
  return { ...failure, original, draws, before, tried };
}
function property(check, { seed = 1, trials = 100, budget = 64 } = {}) {
  if (!Number.isSafeInteger(trials) || trials < 1) throw new Error('Run at least one trial');
  const next = random(seed);
  for (let index = 0; index < trials; index++) {
    const failure = trial(check, next, budget);
    if (failure) return { status: 'failed', seed, index, failure };
  }
  return { status: 'sampled', seed, trials };
}
// Breadth-first exploration of a finite model. Supply a canonical key and
// pure transitions. A limit is reported separately from a completed search.
function explore({ initial, key, actions, step, check, limit = 10000 }) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid state limit');
  const queue = [{ state: initial, parent: -1 }], seen = new Set([key(initial)]);
  let bounded = false;
  for (let i = 0; i < queue.length; i++) {
    const { state } = queue[i], failure = check(state);
    if (failure) {
      const trace = [];
      for (let j = i; j > 0; j = queue[j].parent) trace.push(queue[j].action);
      return { status: 'failed', failure, state, trace: trace.reverse(), states: seen.size };
    }
    for (const action of actions(state)) {
      const next = step(state, action), id = key(next);
      if (seen.has(id)) continue;
      if (seen.size >= limit) { bounded = true; continue; }
      seen.add(id);
      queue.push({ state: next, parent: i, action });
    }
  }
  return { status: bounded ? 'bounded' : 'complete', states: seen.size };
}
E.verify = { random, trial, replay, property, explore };
})(globalThis.EID ??= {});
