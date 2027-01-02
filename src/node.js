// Loads the compiler in Node and gives a tiny headless host for tests and tools.
const fs = require('fs'), path = require('path'); const root = path.join(__dirname, '..');
for (const f of ['units', 'parser', 'verify', 'standard', 'wasm', 'chem', 'glsl', 'compiler', 'keep', 'hands', 'solid']) globalThis.require ??= require, (0, eval)(fs.readFileSync(path.join(root, 'src', f + '.js'), 'utf8') + `\n//# sourceURL=${f}.js`);
const E = globalThis.EID; E.LIBS = {}; for (const f of ['core', 'physics', 'science', 'body', 'solid', 'human', 'crowd', 'game3d', 'nav3d', 'gameplay', 'components']) { const p = path.join(root, 'lib', f + '.eid'); if (fs.existsSync(p)) E.LIBS[f] = fs.readFileSync(p, 'utf8'); }
E.show = (e, src) => { const s = e.lib ? E.LIBS[e.lib] : e.text ?? src; const l = s.split('\n')[e.line - 1]; return `${e.lib || e.file || 'game'}:${e.line}: ${e.message}${e.hint ? ' (' + e.hint + ')' : ''}${l === undefined ? '' : '\n    ' + l.trim()}`; };
E.deep = e => e instanceof RangeError ? Object.assign(new Error('A function keeps calling itself and never comes back'), { line: 0, hint: 'Give it a case where it returns without calling itself, or use a loop' }) : e;
E.where = (c, n) => { const f = c.files[Math.floor(n / 1e6)]; return `${f?.name ? f.name + ', line' : 'Line'} ${n % 1e6}`; };
// "past" with a count below 0 is not about a list: -1 means that i more bytes
// of text do not fit, -2 that too many calls inside each other hold texts.
E.noRoom = (c, line, i, n) => {
  if (n === -2) throw new RangeError('Too many calls inside each other');
  if (n === -3) throw Object.assign(new Error(`There is no room for a list of ${i.toLocaleString('en-US')} places`), { line: line % 1e6, file: c.files[Math.floor(line / 1e6)]?.name,
    hint: 'All lists together have up to 2 GB, or the memory that the program allows itself' });
  throw Object.assign(new Error(`There is no room for a text of ${i} bytes`), { line: line % 1e6, file: c.files[Math.floor(line / 1e6)]?.name,
    hint: 'All texts in use at one time share 262,144 bytes. Put away fewer or shorter ones' });
};
E.outside = (i, n) => `position ${i} is outside the list, which ${n > 1 ? 'has places 0 to ' + (n - 1) : n ? 'has only place 0' : 'is empty'}. Nothing was changed there`;
// Standalone numerical modules use only math and diagnostics. Keep state
// per instance and expose the Wasm memory directly for zero-copy array views.
// Packaged programs carry a copy of headless() without the developer tools.
// Only compiler sessions can request an instrumented image.
E.loopHooks = (c, r) => {
  if (!c.stats?.loopReport) return {};
  const rows = r.loopReport = c.stats.loopReport.map(s=>({...s,hits:0,fallbacks:0}));
  return {loopHit(site, fallback) {
    const row=rows[site];
    row.hits++;
    row.fallbacks+=fallback;
  }};
};
E.instantiateKernel = (c, mod = new WebAssembly.Module(c.wasm)) => {
  const log = [], said = new Set();
  const profile = {};
  let began = 0;
  const env = {
    ...E.loopHooks(c, profile),
    exp:Math.exp, log:Math.log, pow:Math.pow, atan2:Math.atan2,
    contract:index => E.contractError(c,index),
    busy(line) {
      if (performance.now() - began > (E.PATIENCE ?? 60)*1000)
        throw Object.assign(Error('Kernel loop exceeded its time limit'), {line:line % 1e6,file:c.files[Math.floor(line/1e6)]?.name});
    },
    past(line,i,n) {
      if (said.has(line)) return;
      said.add(line);
      log.push(E.where(c,line) + ': ' + E.outside(i,n));
    }
  };
  const api = new WebAssembly.Instance(mod,{env}).exports;
  const x = Object.assign(Object.create(null),api);
  if (c.imports.includes('busy')) {
    for (const {name} of c.entries) x[name] = (...args) => { began=performance.now(); return api[name](...args); };
  }
  return {x,mem:x.memory,log,c,...profile};
};
// ground(x,z) in a film: the height of the land that its statements have made so far.
E.groundOf = edits => { const { Lands } = require('../film/tools/studio/ground'), lands = new Lands(edits); return (x, z) => lands.ask(x, z); };
// saves are files. The new one is written whole before it takes the place of the old one, so a crash can never leave half a save
E.fileStore = dir => { const file = (t, n) => path.join(dir, (t + ' - ' + n).replace(/[^\p{L}\p{N} _.-]/gu, '_').slice(0, 120) + '.save'); return { put: (t, n, b) => { fs.mkdirSync(dir, { recursive: true }); const f = file(t, n); fs.writeFileSync(f + '.new', b); if (fs.existsSync(f)) fs.copyFileSync(f, f + '.before'); fs.renameSync(f + '.new', f); }, get: (t, n) => { const f = file(t, n); return fs.existsSync(f) ? new Uint8Array(fs.readFileSync(f)) : null; }, names: t => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.startsWith(t + ' - ') && f.endsWith('.save')).map(f => f.slice(t.length + 3, -5)) : [] }; };
// opt.folder: where the other files of the game are. opt.store: where saves go (in memory when nothing is said)
E.run = (src, opt = {}) => {
  if(opt.folder && fs.existsSync(path.join(opt.folder,'eidolon.json'))) opt={...require('../tools/project').options(opt.folder),...opt};
  const read = opt.read || (opt.folder ? q => { const p = path.join(opt.folder, q); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; } : undefined), names = () => opt.folder ? fs.readdirSync(opt.folder).filter(f => f.endsWith('.eid')) : [];
  return E.headless(room => E.compile(src, E.LIBS, { read, names, name: '', room, shared: E.canShare(), cache: opt.cache, edition: opt.edition, saveSchema:opt.saveSchema, schedule:opt.schedule, trace:opt.trace, seed: opt.seed, tests: opt.tests, optimize: opt.optimize, simd: opt.simd, grouping:opt.grouping, neighborhoods:opt.neighborhoods, loopReport:opt.loopReport, callSites:opt.callSites }), opt);
};
// A packaged program and a source run use the same host and diagnostics.
E.headless = (build, opt = {}) => {
  const log = [], tell = t => { log.push(t); opt.log?.(t); }, said = new Set();
  const trace=opt.trace ? E.createTrace(opt.trace) : null;
  let G = null, began = 0;
  const start = room => { const c = build(room), N = { c, quiet: false, migrations:opt.migrations }; const team = c.shares ? E.hands(N) : null, memory = c.hands ? new WebAssembly.Memory({ initial: c.pages, maximum: c.pages, shared: true }) : undefined; const text = p => E.textAt(N, p), say = t => { if (N.quiet) return; if (N.hold) N.hold.push(t); else tell(t); };
    const desk = opt.desk ||= E.solidDesk(f => { const p = path.resolve(opt.folder || root, f); return fs.existsSync(p) ? fs.readFileSync(p) : null; }), what_tall = at => new DataView(N.mem.buffer).getFloat64(at, true);
    const env = { ...trace?.bind(N), ...E.loopHooks?.(c,N), ...E.linkModules(c, opt.modules), ...E.standardEnv(N, opt), contract: index => E.contractError(c, index), memory, together: (s, a, z) => team.run(s, a, z), exp: Math.exp, log: Math.log, pow: Math.pow, atan2: Math.atan2, print: p => say(text(p)), numbers: (f, what, at, room) => { const a = desk(text(f), text(what), what_tall(at)); if (!a) return 0; const n = Math.min(a.length, room); new a.constructor(N.mem.buffer, at, n).set(a.subarray(0, n)); return n; }, save: p => K.ask('save', text(p)), load: p => K.ask('load', text(p)), saved: p => K.has(text(p)) ? 1 : 0, past: (line, i, n) => { if (n < 0) E.noRoom(c, line, i, n); if (!said.has(line)) { said.add(line); say(`${E.where(c, line)}: ${E.outside(i, n)}`); } }, busy: line => { if (performance.now() - began > E.PATIENCE * 1000) throw Object.assign(new Error(`This loop ran for ${E.PATIENCE} seconds without ending, so it was stopped`), { line: line % 1e6, file: c.files[Math.floor(line / 1e6)]?.name, hint: 'If it is meant to take that long, split the work over several steps' }); } };
    const inst = opt.instantiate ? opt.instantiate(env) : new WebAssembly.Instance(new WebAssembly.Module(c.wasm), {env}); N.mem = inst.exports.memory; N.x = inst.exports; N.team = team; return N; };
  const K = E.keeper({ game: () => G, make: start, swap: N => { G.team?.stop(); G = N; }, store: opt.store || E.memoryStore(), say: tell });
  const of1 = (d, a) => E.nominal[d.t] ? of1({t:E.nominal[d.t]},a) : d.t === 'num' ? new Float64Array(G.mem.buffer, a, 1)[0] : d.t === 'text' ? E.textAt(G, new Int32Array(G.mem.buffer, a, 1)[0]) : d.t === 'int' || d.t === 'bool' || d.t === 'entity' || d.t.startsWith('enum:') ? new Int32Array(G.mem.buffer, a, 1)[0] : [...new Float64Array(G.mem.buffer, a, { vec: 2, vec3: 3, color: 4 }[d.t])];
  const g = n => of1(G.c.globals[n], G.c.globals[n].a), p = (n, i) => { const d = G.c.props[n]; return of1(d, d.a + i * E.storageSize(d.t)); };
  const of = k => { const id = G.c.kinds.find(q => q.n === k).id, r = []; for (let i = 1; i < g('top_slot'); i++) if (p('alive', i) && p('kind', i) === id) r.push(i); return r; };
  const key = (n, down) => { const a = new Int32Array(G.mem.buffer, G.c.arrays.keys.a, 64), k = E.KEYS.indexOf(n); a[k] = down ? 3 : 4; };
  E.PATIENCE ??= 60; const run = f => { began = performance.now(); try { f(); } catch (e) { throw E.deep(e); } }; run(() => { G = start(); G = K.begin(G); });
  // Evaluate presentation against a snapshot. Even a draw helper that
  // writes state or consumes randomness cannot advance the simulation.
  function renderAt(seconds) {
    if(!Number.isFinite(seconds)||seconds<0)throw Error('Expected nonnegative render seconds');
    if(G.presenting)throw Error('Nested presentation is not allowed');
    const memory=new Uint8Array(G.mem.buffer), before=memory.slice();
    G.presenting=true;
    try {
      new DataView(G.mem.buffer).setFloat64(G.c.globals.time.a,seconds,true);
      run(G.x.render);
    } finally { G.presenting=false; new Uint8Array(G.mem.buffer).set(before); } // a list may have made the memory longer
  }
  // Events with the same tick are consumed in insertion order, before
  // input tasks. The last transition for a key determines its sampled state.
  const pending=new Map();
  function queueKey(tick,name,down) {
    if(!Number.isSafeInteger(tick)||tick<=g('tick')||!E.KEYS.includes(name)||typeof down!=='boolean')throw Error('Expected a future tick, key and boolean');
    if(!pending.has(tick))pending.set(tick,[]);
    pending.get(tick).push([name,down]);
  }
  return { get loopReport() { return G.loopReport; }, history:trace?.history,objectAt:trace?.objectAt,renderAt, queueKey, get c() { return G.c; }, log, get mem() { return G.mem; }, get x() { return G.x; }, get game() { return G; }, g, p, of, key, test: i => run(G.x['test_' + i]), step: (n = 1) => { for (let i = 0; i < n; i++) run(() => {
    const next=g('tick')+1;
    for(const event of pending.get(next)||[])key(...event);
    pending.delete(next);
    G = K.step(G);
  }); }, render: () => run(G.x.render) };
};
require('./debug')(E);
module.exports = E;
