// Differential benchmarks for the EIDOLON WebAssembly back end.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const E = require('../src/node.js');
const reference = require('./jobs.js');
const source = fs.readFileSync(path.join(__dirname, './jobs.eid'), 'utf8');
const jobs = { mandel: 700, planets: 200000, primes: 2000000 };

// Time calls into EIDOLON's Wasm output. Expose the three existing functions
// for this build only, leaving their bodies and the compiler files untouched.
function compile(text) {
  const proto = E.wasm.Module.prototype;
  const build = proto.build;
  try {
    proto.build = function (opts) {
      for (const f of this.funcs) {
        if (Object.hasOwn(jobs, f.name)) this.exports.push([f.name, f]);
      }
      return build.call(this, opts);
    };
    return E.run(text);
  } finally {
    proto.build = build;
  }
}

// Rename only local variables in primes. The text of planets remains identical.
const renamed = source.replace(/fn primes\b[\s\S]*?\n\}/, s =>
  s.replace(/\bi\b/g, 'factor').replace(/\bj\b/g, 'multiple'));
assert.notEqual(renamed, source);
assert.equal(renamed.split('fn primes')[0], source.split('fn primes')[0]);
const base = compile(source);
const variant = compile(renamed);
const positions = r => new Float64Array(r.mem.buffer, r.c.arrays.p.a, 35);
const sieve = r => new Uint8Array(r.mem.buffer, r.c.arrays.no.a, 2000001);

// Optional static check. Read the actual import index from each compiled module.
function countChecks(game) {
  const { execFileSync } = require('node:child_process');
  const wasm = game.c.wasm;
  const imports = WebAssembly.Module.imports(new WebAssembly.Module(wasm));
  const index = imports.filter(m => m.kind === 'function').findIndex(m => m.name === 'past');
  assert.ok(index >= 0, 'Missing past import');
  const asm = execFileSync(process.env.LLVM_OBJDUMP, ['-d', '--disassemble-symbols=planets', '-'],
    { input: wasm, encoding: 'utf8' });
  assert.match(asm, /<planets>:/);
  const calls = [...asm.matchAll(/\bcall\s+(\d+)\b/g)];
  return calls.filter(m => Number(m[1]) === index).length;
}

console.log(process.version, 'V8', process.versions.v8);
for (const [job, n] of Object.entries(jobs)) {
  const expected = reference[job]();
  const tests = { EIDOLON: () => base.x[job](n) };
  if (job === 'planets') tests.Renamed = () => variant.x.planets(n);
  else assert.equal(variant.x[job](n), expected);
  const names = Object.keys(tests);
  const times = Object.fromEntries(names.map(name => [name, []]));
  for (let round = -3; round < 15; round++) {
    for (const name of names) {
      const run = tests[name];
      const start = performance.now();
      const got = run();
      const elapsed = performance.now() - start;
      assert.equal(got, expected, name + ' disagrees with JavaScript on ' + job);
      if (round >= 0) times[name].push(elapsed);
    }
    names.push(names.shift());
  }
  console.log(job, expected);
  for (const [name, samples] of Object.entries(times)) {
    const median = samples.slice().sort((a, b) => a - b)[7];
    console.log(' ', name, median.toFixed(2), 'ms median');
  }
  if (job === 'planets') {
    assert.deepEqual(positions(base), positions(variant));
  }
  if (job === 'primes') {
    assert.deepEqual(sieve(base), sieve(variant));
  }
}
assert.deepEqual(base.log, []);
assert.deepEqual(variant.log, []);
console.log('All answers match JavaScript. The planet and sieve buffers agree across Wasm runs.');
if (process.env.LLVM_OBJDUMP) {
  console.log('Bounds check sites in planets, original and renamed', countChecks(base), countChecks(variant));
}
