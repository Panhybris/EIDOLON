// Compare identical EIDOLON source across independent processes. All times in ms.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');

const n = 32769, steps = 384, arrays = ['displacement', 'velocity', 'energy'];
const source = fs.readFileSync(path.join(__dirname, 'particles.eid'), 'utf8');
const entries = ['reset', 'advance', 'measure'];
const now = () => performance.now();
function median(xs) {
  const sorted = xs.slice().sort((a,b) => a-b), mid = sorted.length >> 1;
  return (sorted[mid] + sorted[(sorted.length-1) >> 1]) / 2;
}
function checksum(vec) {
  let h = 2166136261;
  const bytes = new Uint8Array(vec.buffer, vec.byteOffset, vec.byteLength);
  for (const b of bytes) h = Math.imul(h ^ b, 16777619);
  return h >>> 0;
}
function reference() {
  const [x,v,e] = arrays.map(() => new Float64Array(n));
  for (let i=0; i<n; ++i) {
    let a = i * 0.000125 - 2, b = 0.5 - i * 0.00003125;
    for (let j=0; j<steps; ++j) {
      b = b * 0.9995 - a * 0.00025;
      a += b * 0.125;
    }
    x[i] = a; v[i] = b; e[i] = Math.sqrt(a*a+b*b);
  }
  return [x,v,e];
}

function sample(root, mode) {
  const started = now();
  const E = require(path.resolve(root, 'src/node.js'));
  const load = now()-started;
  const parse = E.parse, build = E.wasm.Module.prototype.build;
  let parseTime = 0, emitTime = 0;
  E.parse = function(...args) {
    const t = now(), result = parse(...args);
    parseTime += now()-t;
    return result;
  };
  // Same export-only instrumentation as benchmarks/run.js on the game compiler.
  E.wasm.Module.prototype.build = function(...args) {
    if (mode !== 'kernel') {
      for (const f of this.funcs) if (entries.includes(f.name)) this.exports.push([f.name, f]);
    }
    const t = now(), result = build.apply(this,args);
    emitTime += now()-t;
    return result;
  };
  const options = { optimize:mode !== 'reference', simd:mode !== 'scalar' };
  const compile = text => mode === 'kernel' ? E.compileKernel(text,entries,options) : E.compile(text,E.LIBS,options);
  const c = compile(source);
  const timings = { load, cold:c.stats.ms, parse:parseTime, emit:emitTime };
  const warm = compile(source);
  assert.ok(warm.stats.cache.image);
  timings.warm = warm.stats.ms;
  const edit = compile(source.replace('velocity[i] * 0.125','velocity[i] * 0.25'));
  assert.ok(!edit.stats.cache.image);
  timings.edit = edit.stats.ms;
  const t = now(), mod = new WebAssembly.Module(c.wasm);
  timings.module = now()-t;
  const begin = now();
  const r = mode === 'kernel' ? E.instantiateKernel(c, mod) : E.headless(() => c);
  timings.start = now()-begin;
  const api = r.x;
  const actual = arrays.map(name=>new Float64Array(api.memory.buffer,c.arrays[name].a,n));
  const expected = reference();
  const samples = [];
  for (let round=-2; round<3; round++) {
    api.reset(n);
    const start = now();
    api.advance(n,steps,0.9995,0.00025);
    const middle = now();
    for (let j=0; j<steps; j++) api.measure(n);
    const end = now();
    actual.forEach((v,i)=>assert.deepEqual(v,expected[i]));
    if (round >= 0) samples.push([middle-start,end-middle]);
  }
  assert.deepEqual(r.log,[]);
  timings.advance = median(samples.map(x=>x[0]));
  timings.measure = median(samples.map(x=>x[1]));
  return { timings, samples, checksums:actual.map(checksum), bytes:c.wasm.length, pages:c.pages,
    functions:c.stats.functions, optimizations:c.stats.optimizations, maxRSSKiB:process.resourceUsage().maxRSS };
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--sample') return console.log(JSON.stringify(sample(args[1],args[2])));
  const value = flag => args.includes(flag) ? args[args.indexOf(flag)+1] : undefined;
  const runs = Number(value('--runs') || 7), base = value('--base');
  const programs = {native:value('--native'), tiledCpp:value('--tiled-cpp'),
    aot:value('--aot'), previousAot:value('--previous-aot')};
  assert.ok(Number.isInteger(runs) && runs >= 1);
  const root = path.join(__dirname,'..'), modes = [];
  if (base) modes.push('baseline');
  if (args.includes('--reference')) modes.push('reference');
  if (args.includes('--scalar')) modes.push('scalar');
  modes.push('default');
  if (args.includes('--kernel')) modes.push('kernel');
  for (const [mode,file] of Object.entries(programs)) if (file) modes.push(mode);
  const results = Object.fromEntries(modes.map(name=>[name,[]]));
  const checksums = reference().map(checksum);
  const exec = (file, argv) => execFileSync(file, argv, { encoding:'utf8', windowsHide:true }).trim();
  for (let i=0;i<runs;i++) {
    for (const mode of modes) {
      if (programs[mode]) {
        const rows = exec(path.resolve(programs[mode]),[]).split(/\r?\n/).map(s=>s.split(' ').map(Number));
        assert.equal(rows.length,3);
        for (const row of rows) assert.deepEqual(row.slice(2),checksums);
        results[mode].push({timings:{advance:median(rows.map(r=>r[0])),measure:median(rows.map(r=>r[1]))},
          samples:rows.map(r=>r.slice(0,2)),checksums});
      } else {
        const row = JSON.parse(exec(process.execPath,[__filename,'--sample',mode==='baseline'?base:root,mode]));
        assert.deepEqual(row.checksums,checksums);
        results[mode].push(row);
      }
    }
    modes.push(modes.shift());
  }
  const summary = {};
  for (const [mode,rows] of Object.entries(results)) {
    summary[mode] = {};
    for (const key of Object.keys(rows[0].timings)) {
      const ms = rows.map(r=>r.timings[key]), center = median(ms);
      summary[mode][key] = { median:center, mad:median(ms.map(x=>Math.abs(x-center))) };
    }
  }
  const machine = {cpu:os.cpus()[0].model,logicalCPUs:os.cpus().length,os:os.type(),release:os.release(),
    arch:process.arch,node:process.version,v8:process.versions.v8};
  console.log(JSON.stringify({machine,n,steps,runs,checksums,summary,results},null,2));
}
main();
