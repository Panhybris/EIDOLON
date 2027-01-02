// EIDOLON compiler: syntax tree -> typed code -> WebAssembly.
//  * every number is a 64-bit float, vectors and colors live in registers (never allocated)
//  * every object property is a flat column in linear memory (struct of arrays)
//  * code that waits is compiled to a resumable state machine whose frame is in memory too,
//    so the entire state of a game is one block of bytes: rewind, save and replay are memory copies
(function (E) {
'use strict';
const { I32, F64, O, Module } = E.wasm, Err = E.EidError;
const NP = { num: 1, int: 1, bool: 1, text: 1, entity: 1, raw: 1, vec: 2, vec3: 3, color: 4 };
const FLT = new Set(['num', 'vec', 'vec3', 'color']);
const nominal=E.nominal || Object.create(null), storage=t=>nominal[t]||t;
for(const [name,base] of Object.entries(nominal))NP[name]=NP[base];
const wt = t => FLT.has(storage(t)) ? F64 : I32;
const FRAME = 256, SLOTS = 32;
const TYPE_NAMES = { num: 'a number', int: 'a whole number', bool: 'true/false', text: 'text', entity: 'an object', raw: 'an object', vec: 'a position (x, y)', vec3: 'three numbers', color: 'a color', void: 'nothing' };
const KEYS = 'left right up down space enter shift ctrl alt escape tab backspace a b c d e f g h i j k l m n o p q r s t u v w x y z 0 1 2 3 4 5 6 7 8 9 minus equals comma period slash semicolon quote'.split(' ');
E.KEYS = KEYS;
const EASE = { linear: 0, smooth: 1, in: 2, out: 3, inout: 1, bounce: 4, elastic: 5, back: 6, snap: 7 };
const SWZ = { x: 0, y: 1, z: 2, r: 0, g: 1, b: 2, a: 3 };

function near(name, list) {
  let best = null, bd = Math.max(1, Math.floor(name.length / 3)) + 1;
  for (const c of list) { if (c.startsWith('_')) continue; const d = lev(name.toLowerCase(), c.toLowerCase()); if (d < bd) { bd = d; best = c; } }
  return best;
}
function lev(a, b) { const r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) { const q = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = q; } } return r[b.length]; }
E.near = near;

E.ONCALL = { solid: 'solid_', likeness: 'likeness_', marks: 'marks_work', scene: 'scene_', drop: 'drop_', hair: 'hair_', mend: 'mend_', human: 'human_', crowd: 'crowd_', game3d: 'g3d_', nav3d: 'nav_', gameplay: 'gp_', components:'sparse_' }; // libraries that join a program only when it calls them, so nobody else pays for their memory
// every file of the game, each one once, those that others need first. A place in the text is counted on through all files, so no two places are the same
// how many points one metre has. A film is measured in metres, a game in points. This must be known before a single line is read, because "2m" becomes points while reading
const metre = src => { const m = /\bgame\b[^{}]*\{[^}]*?\bmet(?:re|er)\s+(\d+(?:\.\d+)?)/.exec(src.replace(/\/\/[^\n]*/g, '')); return m ? +m[1] : /(^|[\n;}])\s*film\b[^\n{]*\{|\bstudio_begin\s*\(/.test(src.replace(/\/\/[^\n]*/g, '')) ? 1 : 16; };
E.contractError = (c, index) => {
  const { message, line, file } = c.contracts[index];
  throw Object.assign(new Error(message), { line, file, text: c.sourceFiles[file || ''] });
};
// The host supplies the exact module. A Blood declaration cannot select a
// file, load native libraries or acquire host imports on its own.
E.linkBlood = (c, mod) => {
  const links = Object.create(null);
  if (!c.blood.length) return links;
  if (!mod) throw new Error('Provide a Blood WebAssembly module for ' + c.blood.join(', '));
  const module = mod instanceof WebAssembly.Module ? mod : new WebAssembly.Module(mod);
  const x = new WebAssembly.Instance(module, {}).exports;
  x.__wasm_call_ctors?.();
  for (const n of c.blood) {
    if (typeof x[n] !== 'function') throw new Error('The Blood module does not export "' + n + '"');
    links['blood_' + n] = x[n];
  }
  return links;
};
// Named, explicitly provided, self-contained Wasm modules. Each instance has
// separate memory and is shared by all aliases from that provider in one run.
E.linkModules = (c, modules) => {
  const links = Object.create(null), instances = new Map();
  for (const { provider, symbol, name } of c.externals || []) {
    if (!instances.has(provider)) {
      const bytes = modules?.get(provider);
      if (!bytes) throw Error('Provide --wasm ' + provider + '=FILE.wasm for ' + name);
      const mod = bytes instanceof WebAssembly.Module ? bytes : new WebAssembly.Module(bytes);
      if (WebAssembly.Module.imports(mod).length) throw Error(provider + ' must be a self-contained Wasm module');
      const api = new WebAssembly.Instance(mod, {}).exports;
      if (typeof api.__wasm_call_ctors === 'function') api.__wasm_call_ctors();
      instances.set(provider, api);
    }
    const fn = instances.get(provider)[symbol];
    if (typeof fn !== 'function') throw Error(provider + ' has no exported function ' + symbol);
    links['external_' + name] = fn;
  }
  return links;
};
// The last build and a bounded set of syntax trees survive edits. Dependencies
// are still read each time, so add/remove/rename and changes in units are visible.
E.createCompileCache = () => ({ trees: new Map(), functions:new Map(), build: null });
let defaultCache = E.createCompileCache();
E.clearCompileCache = () => { defaultCache = E.createCompileCache(); };
function parsed(s, lib, name, base, opt) {
  const cache = opt.cache;
  if (opt.legacyWarnings) return E.parse(s, lib, name, base, opt.legacyWarnings);
  if (!cache || !opt.reuse) return E.parse(s, lib, name, base);
  const key = JSON.stringify([lib, name, base, E.PPM]);
  const prev = cache.trees.get(key);
  if (prev?.s === s) {
    opt.reuse.reused++;
    cache.trees.delete(key);
    cache.trees.set(key, prev);
    return prev.share ? prev.tree : structuredClone(prev.tree);
  }
  opt.reuse.parsed++;
  const tree = E.parse(s, lib, name, base);
  // Only immutable library declarations can be shared. User nodes acquire
  // spawn sites, light positions and timer slots during code generation.
  const share = !!lib && tree.every(d => ['fn','const','baseprop','array','global','material','particles'].includes(d.k)) &&
    !/\b(spawn|place)\s+\w/.test(s.replace(/\/\/[^\n]*/g, ''));
  cache.trees.set(key, { s, share, tree: share ? tree : structuredClone(tree) });
  if (cache.trees.size > 32) cache.trees.delete(cache.trees.keys().next().value);
  return tree;
}
E.gather = function (src, opt = {}) {
  E.PPM = metre(src);
  const out = [], state = new Map(); let base = 1 << 24; const join = (from, n) => { const p = from.includes('/') ? from.slice(0, from.lastIndexOf('/')).split('/') : []; for (const q of n.replace(/\\/g, '/').split('/')) { if (q === '..') { if (!p.length) return null; p.pop(); } else if (q && q !== '.') p.push(q); } return p.join('/'); };
  const visit = (s, name, main) => { state.set(name, 1); const b = main ? 0 : base; if (!main) base += s.length + 2; const f = main ? undefined : name; let ast; try { ast = parsed(s, undefined, f, b, opt); } catch (e) { if (e instanceof Err) { e.file ??= f; e.base = b; e.text = s; } throw e; }
    for (const d of ast) if (d.k === 'use') {
      if (E.LIBS && E.LIBS[d.n.replace(/\.eid$/, '')]) {
        if (opt.kernel) throw Object.assign(new Err('Kernels cannot import a game library',d),{text:s,base:b});
        continue;
      }
      const q = /^([a-z]+:|\/|\\)/i.test(d.n) ? null : join(name, /\.eid$/.test(d.n) ? d.n : d.n + '.eid');
      if (!q) throw Object.assign(new Err(`"${d.n}" is outside this game's folder`, d, 'Write the file next to the game, like: use "enemies.eid"'), { text: s, base: b });
      if (state.has(q)) continue;
      const t = opt.read?.(q);
      if (t === undefined || t === null) {
        const near_ = near(q, opt.names?.() || []);
        throw Object.assign(new Err(`There is no file called "${q}"`, d, near_ ? `Did you mean "${near_}"?` : 'It is looked for next to the file that asks for it'), { text: s, base: b });
      }
      visit(String(t), q, false);
    }
    out.push({ name: f, src: s, base: b, ast: ast.filter(d => d.k !== 'use' && (main || opt.kernel || d.k !== 'game')) }); };
  visit(src, opt.name || '', true); return out;
};
E.compileKernel = (src, entries, options = {}) => {
  if (!Array.isArray(entries) || !entries.length || entries.some(n => typeof n !== 'string' || !n))
    throw Error('Name at least one entry function for the kernel');
  if (new Set(entries).size !== entries.length) throw Error('Duplicate kernel entry');
  if (entries.includes('memory')) throw Error('The kernel reserves the export name "memory"');
  return E.compile(src, {}, { ...options, kernel:entries.slice(), tests:false, shared:false });
};
E.CALL_SITE = 2 ** 30;
E.compile = function (src, libs = E.LIBS, options = {}) {
  const t = performance.now(), cache = options.cache ?? defaultCache;
  if (options.seed !== undefined && (!Number.isInteger(options.seed) || options.seed < -2147483648 || options.seed > 4294967295 || options.seed === 0)) throw new Error('The seed must be a nonzero 32-bit integer');
  const reuse = { parsed: 0, reused: 0, functions:0, image: false };
  const simd = options.optimize !== false && options.simd !== false && E.wasm.simd && !options.trace;
  const edition = options.edition ?? 'strict';
  if (!['legacy','strict'].includes(edition)) throw Error('Unknown language edition '+edition);
  const opt = { ...options, cache, reuse, simd, edition, legacyWarnings:edition==='legacy' ? [] : null };
  const last = cache && cache.build;
  // Recheck the entire previous import closure before copying a user AST.
  // A changed source invalidates this shortcut, including added/removed uses.
  let files;
  if (last && !opt.legacyWarnings && last.edition===edition && last.name===opt.name && last.files.at(-1).src===src &&
      last.builtins===Object.keys(E.LIBS||{}).join('|') && !!opt.kernel===last.kernel) {
    const reads=new Map();
    const read=opt.read;
    opt.read=name=>{
      if (!reads.has(name)) reads.set(name,read?.(name));
      return reads.get(name);
    };
    if (last.files.every(f=>!f.name || opt.read(f.name)===f.src)) {
      E.PPM=last.key[0];
      files=last.files;
    }
  }
  files ||= E.gather(src, opt);
  const sources = files.map(f => f.src).join('\n');
  const used = Object.entries(libs).filter(([n]) => opt.checkLibraries || !E.ONCALL[n] || sources.includes(E.ONCALL[n]));
  const key = [E.PPM, !!opt.checkLibraries, opt.trace?.field, JSON.stringify(opt.schedule), JSON.stringify(opt.saveSchema), edition, !!opt.tests, opt.optimize !== false, simd, !!opt.nativeLoops, opt.grouping !== false,
    opt.neighborhoods !== false, !!opt.loopReport, !!opt.callSites, JSON.stringify(opt.kernel), opt.seed, opt.room, !!opt.shared, Module.prototype.build,
    ...files.flatMap(f => [f.name, f.base, f.src]), null, ...used.flat()];
  if (last && last.key.length === key.length && key.every((v, i) => v === last.key[i])) {
    reuse.image = true;
    reuse.reused = files.length;
    const c = structuredClone(last.data);
    c.hands = last.hands;
    c.stats.cache = reuse;
    c.stats.ms = performance.now() - t;
    return c;
  }
  try {
    if (files===last?.files) files=E.gather(src,opt);
    const c = compile(files, used, opt);
    c.symbols = files.flatMap(file=>file.ast.filter(d=>d.k==='fn').map(d=>({
      id:JSON.stringify([file.name||'',d.n]), name:d.n, file:file.name||'',
      offset:d.nt.s-file.base,line:d.line,
      parameters:d.ps.map(p=>({name:p.n,type:p.u||p.ty,optional:!!p.defaultValue,
        defaultText:p.defaultValue && file.src.slice(p.defaultValue.s-file.base,
          (p.defaultValue.a||p.defaultValue).e-file.base)})), result:d.u||d.ret, generic:d.generic
    })));
    c.stats.cache = reuse;
    if (cache) {
      const { hands, ...data } = c;
      cache.build = { key, data: structuredClone(data), hands, name:opt.name, edition:opt.edition, kernel:!!opt.kernel,
        builtins:Object.keys(E.LIBS||{}).join('|'), files:files.map(({name,base,src})=>({name,base,src})) };
    }
    c.stats.ms = performance.now() - t;
    return c;
  } catch (e) {
    if (e instanceof Err && !e.lib) {
      const f = files.find(q => q.name === e.file);
      if (f) { e.base = f.base; e.text = f.src; }
    }
    throw e;
  }
};
// Kernel builds have no game host or implicit libraries. Check the boundary
// before allocating imports so calls keep stable Wasm function indices.
function kernelImports(M, files, opt) {
  const user = files.flatMap(f => f.ast);
  const names = new Set(user.filter(d => d.k === 'fn').map(d => d.n));
  const builtins = new Set('abs sqrt floor ceil round fract min max sq cube sign clamp mix int num exp ln pow atan2'.split(' '));
  const nodes = new Set(('fn const array let set if for while break continue return assert do ' +
    'num bool id neg bin call index cond logic not').split(' '));
  const scalar = t => ['int','num','bool'].includes(t);
  const imp = {};
  function visit(x) {
    if (!x || typeof x !== 'object') return;
    if (x.k && !nodes.has(x.k)) throw new Err('A numerical kernel cannot use "' + x.k + '"',x);
    if (x.k === 'fn' && (x.ps.some(p => !scalar(p.ty) && p.ty!==x.generic) || (x.ret && !scalar(x.ret) && x.ret!==x.generic)))
      throw new Err('Kernel functions need typed int, num or bool parameters and scalar results',x);
    if (x.k === 'array' && !scalar(x.ty) && !['byte','f32'].includes(x.ty))
      throw new Err('A kernel array needs a scalar element type',x);
    if (x.k === 'let' && x.ty && !scalar(x.ty)) throw new Err('A kernel local must be scalar',x);
    if (x.k === 'index') imp.past ??= M.import('past',[I32,I32,I32],[]);
    if (x.k === 'while') imp.busy ??= M.import('busy',[I32],[]);
    if (x.k === 'call' && !names.has(x.f)) {
      if (!builtins.has(x.f)) throw new Err('A numerical kernel cannot call "' + x.f + '"',x);
      if (x.f === 'exp' || x.f === 'ln') imp[x.f] ??= M.import(x.f === 'ln' ? 'log' : x.f,[F64],[F64]);
      if (x.f === 'atan2' || x.f === 'pow' && !(opt.optimize !== false && x.args[1]?.k === 'num' && x.args[1].v === 2))
        imp[x.f] ??= M.import(x.f,[F64,F64],[F64]);
    }
    for (const q of Object.values(x)) if (q && typeof q === 'object') visit(q);
  }
  for (const d of user) {
    if (!['fn','array','const'].includes(d.k)) throw new Err('Kernel files contain functions, arrays and constants only',d);
    visit(d);
  }
  return imp;
}
function compile(files, libs, opt) { const src = files.map(f => f.src).join('\n');
  const M = new Module(), t0 = performance.now();
  const imp = opt.kernel ? kernelImports(M, files, opt) : {
    exp: M.import('exp', [F64], [F64]), ln: M.import('log', [F64], [F64]), pow: M.import('pow', [F64, F64], [F64]), atan2: M.import('atan2', [F64, F64], [F64]),
    print: M.import('print', [I32], []), busy: M.import('busy', [I32], []), past: M.import('past', [I32, I32, I32], []),
    save: M.import('save', [I32], []), load: M.import('load', [I32], []), saved: M.import('saved', [I32], [I32]),
    together: M.import('together', [I32, I32, I32], []), numbers: M.import('numbers', [I32, I32, I32, I32], [I32])
  };
  // One private AOT dispatch slot, reserved before assigning function IDs.
  const nativeLoops = opt.nativeLoops && !opt.trace && opt.optimize !== false && /\bfor\b/.test(src) ? [] : null;
  if (nativeLoops) imp.lanes = M.import('lanes', [I32,I32,I32,I32,F64,F64,F64,F64], []);
  const loopReport = opt.loopReport ? [] : undefined;
  const sharedObservers = opt.shared && /\btogether\b/.test(src);
  if (loopReport && !sharedObservers) imp.loopHit = M.import('loopHit',[I32,I32],[]);
  const traceSites=[];
  if(opt.trace){
    imp.trace=M.import('trace_write',[I32,I32,F64,F64],[]);
    imp.context=M.import('trace_context',[I32],[]);
  }
  function context(stage,event) {
    if(opt.trace) emit(O.i32(traceSites.push({stage,event})-1),O.call(imp.context));
  }
  const foreign = new Map(), libraryFns = new Map(), tests = [];
  const fileNo = new Map(files.map((f, i) => [f.name, i])), lineOf = x => x.line + (fileNo.get(x.file) || 0) * 1e6;
  // An editor wants the exact place of a call, not only its line. Only then a call
  // hands the host the number of its place, from CALL_SITE on, in place of its line.
  const callSites = opt.callSites ? [] : undefined;
  const placeOf = x => callSites ? E.CALL_SITE + callSites.push({ name:x.f, line:lineOf(x), file:x.file || '', s:x.s - (files[fileNo.get(x.file) || 0]?.base || 0) }) - 1 : lineOf(x);
  const user = files.flatMap(f => f.ast), ast = [];
  for (const [n, s] of libs) for (const d of parsed(s, n, undefined, 0, opt)) ast.push(d);
  const libCount = ast.length; ast.push(...user);
  { const own = new Map(user.filter(d => ['kind', 'struct', 'enum'].includes(d.k) && E.units.parse(d.n)).map(d => [d.n, 1]));
    const undo = o => { if (!o || typeof o !== 'object') return; if (o.u && own.has(o.u)) { if (o.k === 'fn') o.ret = o.was; else o.ty = o.was; delete o.u; } Object.values(o).forEach(undo); };
    if (own.size) undo(user); }
  const die = (m, n, h, details) => { throw new Err(m, n, h, details); };
  function defect(message, node, hint, details) {
    if (!opt.legacyWarnings) die(message,node,hint,details);
    const base = files.find(f=>f.name===node.file)?.base || 0;
    warnings.push(E.diagnostic(new Err(message,node,hint,details),base));
  }

  // ================================================================ declarations
  const consts = new Map(), globals = new Map(), arrays = new Map(), props = new Map(), fns = new Map(), kinds = new Map(), mats = new Map(),
    parts = new Map(), sounds = new Map(), musics = new Map(), sprites = new Map(), maps = new Map(), paints = new Map(), inputs = new Map(),
    structs = new Map(), enums = new Map(), structArrays = new Map(), structGlobals = new Map(), lists = new Map();
  const top = [], huds = [], laws = [], layers = [], warnings = opt.legacyWarnings || []; let post = null, title = 'Untitled', gameOpts = {}, worldNode = null;
  const cfg = { width: 480, height: 270, pixel: false, tick: 60 };
  const kindIds = new Set(user.filter(d => d.k === 'kind').map(d => d.n));
  consts.set('PI', Math.PI); consts.set('π', Math.PI); consts.set('TAU', Math.PI * 2); consts.set('MAX', 4096); consts.set('KINDS', kindIds.size + 1);
  for (const d of user) if (d.k === 'game') { title = d.title || title; for (const o of d.o) { if (o.n === 'capacity') consts.set('MAX', Math.min(65000, Math.max(64, o.v.v)) + 7 & ~7); gameOpts[o.n] = o; } }
  if (opt.room > consts.get('MAX')) consts.set('MAX', opt.room + 7 & ~7);

  // ---- science: which parts of the simulation does this game need?
  const species = new Map(), reactions = user.filter(d => d.k === 'reaction'), spec = f => { if (!species.has(f)) species.set(f, species.size); return species.get(f); };
  for (const d of reactions) for (const q of [...d.l, ...d.r]) spec(q.f);
  for (const d of user) if (d.k === 'kind') for (const i of d.it) if (i.k === 'holds') { if (!E.chem.atoms(i.f)) die(`I don't know a substance called "${i.f}"`, i.ft, 'Formulas use the symbols of the periodic table, like H2O or "Ca(OH)2"'); spec(i.f); }
  consts.set('PPM', E.PPM); consts.set('CHEM', species.size ? 1 : 0); consts.set('SPECIES', Math.max(1, species.size)); consts.set('REACTIONS', reactions.length);
  consts.set('HEAT', /\b(temperature|skin|burning|molten|heat|heat_body|heat_air|ignite|add_heat|heat_speed|air_temperature)\b/.test(src.replace(/\/\/[^\n]*/g, '')) ? 1 : 0);

  // units: complains when both sides have a known unit and they disagree,
  // and converts when they agree but are kept in memory at different sizes
  let F = null; const Q = E.units, DIM = {}; for (const [u, l] of Object.entries({ m: 'x y w h world_none camera_x camera_y mouse_x mouse_y hit_x hit_y screen_w screen_h full_w full_h', 'm/s': 'vx vy hit_speed', s: 'age dt time', K: 'temperature skin world_air_temperature', kg: 'mass', 'kg/m³': 'density', 'm/s²': 'world_gravity' })) for (const n of l.split(' ')) DIM[n] = u;
  const softs = new Map(), soft = u => { if (!u) return null; if (!softs.has(u)) softs.set(u, { ...Q.named(u), hard: false, unit: undefined }); return softs.get(u); };
  const constDim = new Map(), fnHere = n => F?.kind?.fns.get(n) || (fns.get(n)?.d.lib ? null : fns.get(n));
  const declared = d => d?.u ? Q.named(d.u) : null;
  const LIKE = { abs: 1, floor: 1, ceil: 1, round: 1, fract: 1, int: 1, num: 1, min: 9, max: 9, clamp: 3, mix: 2 }, TURN = new Set(['sin', 'cos', 'tan', 'exp', 'ln']);
  const noSwizzle = o => (o.n === 'x' || o.n === 'y') && !isEnt(o.o);
  function dim(x) {
    switch (x?.k) {
      case 'num': return x.unit ? Q.literal(x.unit, x.text) : Q.BARE; case 'neg': return dim(x.a);
      case 'id': { const v = F && lookup(x.n); if (v) return v.dim || null; if (F?.kind && PSEUDO[x.n]) return soft(x.n === 'vel' ? 'm/s' : 'm'); if (F?.kind && hasProp(x.n)) return soft(DIM[x.n]) || Q.known(dim(F.kind.own.get(x.n)?.v)); if (constDim.has(x.n)) return constDim.get(x.n); const g = globals.get(x.n); return g ? g.lib ? soft(DIM[x.n]) : declared(g.d) || Q.known(dim(g.d?.v)) : null; }
      case 'get': { if (!F) return null; if (x.o.k === 'id' && NS.has(x.o.n) && !lookup(x.o.n)) return soft(x.n === 'pos' ? 'm' : DIM[x.o.n + '_' + x.n]); if (noSwizzle(x)) return dim(x.o); return soft(x.n === 'vel' ? 'm/s' : x.n === 'pos' || x.n === 'size' ? 'm' : DIM[x.n]); }
      case 'index': return x.o.k === 'id' ? declared(arrays.get(x.o.n) || lists.get(x.o.n)) : null;
      case 'tuple': { const d = x.a.map(dim); return d.every(q => q && !q.bare && Q.same(q, d[0]) && q.f === d[0].f) ? d[0] : null; }
      case 'cond': { const a = dim(x.a), b = dim(x.b); return Q.known(a)?.hard || Q.known(b)?.hard ? Q.plus(a, b) : null; }
      case 'bin': { const a = dim(x.a), b = dim(x.b); if (x.op === '+' || x.op === '-') return Q.plus(a, b); if (x.op === '%') return a?.hard ? a : null; if (x.op !== '*' && x.op !== '/') return null; const q = Q.times(a, b, x.op); return q && !q.bare && Q.plain(q) ? q.hard ? { ...q, f: 1 } : null : q; }
      case 'call': {
        const f = fnHere(x.f), a = x.args; if (f) return declared(f.d); if (!a.length) return null;
        if (LIKE[x.f]) { const d = a.slice(0, LIKE[x.f]).map(dim); return d.every(q => q?.bare) ? d[0] : d.some(q => q?.hard) ? d.reduce(Q.plus) : null; }
        if (x.f === 'random') { const q = dim(a[a.length - 1]); return q?.hard ? q : null; }
        if (x.f === 'length' || x.f === 'rotate') return dim(a[0]); if (x.f === 'distance') { const q = dim(a[0]); return q?.hard ? q : null; }
        if (x.f === 'sq') return Q.power(dim(a[0]), 2); if (x.f === 'cube') return Q.power(dim(a[0]), 3); if (x.f === 'sqrt') return Q.power(dim(a[0]), .5);
        if (x.f === 'pow') { const q = dim(a[0]), p = a[1]; return p?.k === 'num' && !p.unit ? Q.power(q, p.v) : q?.bare ? null : null; }
        if ((x.f === 'dot' || x.f === 'cross') && a.length === 2) return Q.times(dim(a[0]), dim(a[1]), '*');
        return TURN.has(x.f) && a.every(q => { const d = dim(q); return d && (d.bare || Q.plain(d)); }) ? Q.BARE : null;
      }
    }
    return null;
  }
  function same(a, b, x, verb) {
    if (F?.lib || !(a = Q.known(a)) || !(b = Q.known(b)) || !Q.clash(a, b)) return;
    const p = Q.name(a), q = Q.name(b), s = new Set([p, q]);
    die(`${verb} ${p} and ${q}`, x, s.has('a distance') && s.has('a speed') ? 'To move something, multiply its speed by the time step: x += vx * dt' : s.has('a speed') && s.has('an acceleration') ? 'Multiply the acceleration by dt first' : a.loose || b.loose ? 'A number here has no unit. Give it one, like 9.81m/s²' : 'These are different kinds of quantity');
  }
  // what to multiply a value by so that it is kept in memory the way `want` is
  const ratio = (have, want) => { const a = Q.known(have), b = Q.known(want); return !F?.lib && a && b && Q.same(a, b) && Math.abs(b.f / a.f - 1) > 1e-12 ? b.f / a.f : 1; };
  const resize = (e, k) => k === 1 ? e : e.lit !== undefined ? num(e.lit * k) : binE('*', e, num(k), {});
  // a value that goes into a place with a stated unit. A bare number means that unit
  function fit(e, node, want, what) {
    if (!want || F?.lib) return e; const have = dim(node);
    if (have?.bare) return want.scale === undefined ? e : resize(e, want.scale);
    if (have && Q.clash(have, want)) die(`${what} needs ${Q.name(want)}, but this is ${Q.name(have)}`, node, have.loose ? 'A number here has no unit. Give it one, like 9.81m/s²' : `The unit there is ${want.unit || 'different'}`);
    return resize(e, ratio(have, want));
  }
  function needTime(node) { const d = Q.known(dim(node)); if (!F?.lib && d?.hard && Q.name(d) !== 'a time') die(`This needs a time like 0.5s, not ${Q.name(d)}`, node); }
  // 3 beside a value declared in cm could mean 3 cm or 3 points, so ask
  function clear(a, b, x) { if (F?.lib) return; for (const [p, q, n] of [[a, b, x.b], [b, a, x.a]]) if (p?.unit && q?.bare && p.scale !== 1 && !(n.k === 'num' && n.v === 0)) die(`This number has no unit, and the other value is in ${p.unit}`, n, `Write ${n.k === 'num' ? n.v : '1'}${p.unit}`); }

  // Number.isInteger cannot tell the literal 3.0 from 3. Keep the type
  // through named constants and narrow every integer intermediate.
  const integerConstants = new Set(['MAX','KINDS','HASH','ROOM_JOINTS','ROOM_WAVES','ROOM_MORE','SPECIES','REACTIONS','CHEM','HEAT']);
  function integerTree(x) {
    if (x.k==='num') return x.isInt;
    if (x.k==='id') return integerConstants.has(x.n);
    if (x.k==='neg') return integerTree(x.a);
    return x.k==='bin' && '+-*'.includes(x.op) && integerTree(x.a) && integerTree(x.b);
  }
  function foldInt(op,a,b) {
    if (op==='*') return Math.imul(a,b);
    return (op==='+' ? a+b : a-b)|0;
  }
  function constant(d) {
    const value=d.lib && limits.has(d.n) ? limits.get(d.n) : cev(d.v);
    if (integerTree(d.v)) integerConstants.add(d.n);
    else integerConstants.delete(d.n);
    consts.set(d.n,value);
  }
  function cev(x) { // constant evaluation
    switch (x?.k) {
      case 'num': return x.isInt ? x.v|0 : x.v; case 'color': return x.v; case 'bool': return x.v ? 1 : 0; case 'str': return x.v;
      case 'neg': return integerTree(x.a) ? (-cev(x.a))|0 : -cev(x.a);
      case 'tuple': return x.a.map(cev);
      case 'id': if (consts.has(x.n)) return consts.get(x.n); return die(`"${x.n}" isn't a fixed value, and this setting needs one`, x);
      case 'bin': { const a = cev(x.a), p = dim(x.a), q = dim(x.b); let b = cev(x.b); if (integerTree(x)) return foldInt(x.op,a,b); if ('+-'.includes(x.op)) { same(p, q, x, x.op === '+' ? "You can't add" : "You can't subtract"); b *= ratio(q, p); } switch (x.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; } }
    }
    die('This setting needs a fixed value', x);
  }
  // A literal size is checked as written, before it wraps to a 32-bit integer.
  const sizeOf = x => x?.k === 'num' ? x.v : cev(x);
  const uniq = new Map();
  const claim = (n, d, what) => { if (!d.lib) { if (uniq.has(n)) die(`"${n}" is already used as ${uniq.get(n)}`, d.nt || d); uniq.set(n, what + (files.length > 1 ? ` in ${d.file || 'the main file'}` : '')); } };
  // memory
  let mem = 64;
  const alloc = (bytes, al = 8) => {
    const a = Math.ceil(mem / al) * al;
    if (!Number.isSafeInteger(bytes) || bytes < 0 || a + bytes > 0x7ffe0000)
      die('This layout exceeds the signed address space', null);
    mem = a + bytes;
    return a;
  };
  const elSize = t => isEnum(t) ? 4 : ({ num: 8, int: 4, bool: 4, text: 4, entity: 4, f32: 4, byte: 1, vec: 16, vec3: 24, color: 32 })[storage(t)];
  const isEnum = t => typeof t === 'string' && t.startsWith('enum:');
  const enumNameOf = t => t.slice(5);
  const typeLabel = t => isEnum(t) ? enumNameOf(t) : (TYPE_NAMES[t] || t);
  const npOf = t => isEnum(t) ? 1 : NP[t];
  const wtOf = t => isEnum(t) ? I32 : wt(t);
  const MAX = consts.get('MAX');
  const layoutSig = [];
  const addProp = (n, t, base, extra) => { const p = { n, t, base, addr: alloc(elSize(t) * MAX), ...extra }; props.set(n, p); layoutSig.push(n + t); return p; };

  { let h = 1024; while (h < consts.get('MAX') * 8) h *= 2; consts.set('HASH', h); }
  // Small in a world of normal size, where memory is counted. A world that has grown has plenty.
  consts.set('ROOM_JOINTS', 1024 + (MAX >> 2) + Math.max(0, MAX - 4096) * 4); consts.set('ROOM_WAVES', 8 + (MAX >> 6)); consts.set('ROOM_MORE', MAX >> 4);
  // for name in names: each place of a list in turn, as many as there are when the loop begins.
  { const grown = new Set(user.filter(d => d.k === 'list').map(d => d.n)), turn = x => {
    if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(turn); return; }
    if (x.k === 'each' && grown.has(x.kind)) {
      if (x.within) die('"within" looks for objects, and this is a list', x);
      const { line, s, e, lib, file } = x, at = k => ({ line, s, e, lib, file, ...k }), i = '_at' + x.s, name = x.kind, me = () => at({ k: 'id', n: name });
      const b = [at({ k: 'let', n: x.n, ty: null, v: at({ k: 'index', o: me(), i: at({ k: 'id', n: i }) }) }), ...(x.where ? [at({ k: 'if', c: at({ k: 'not', a: x.where }), a: [at({ k: 'continue' })], b: null })] : []), ...x.b];
      for (const k of Object.keys(x)) delete x[k];
      Object.assign(x, { k: 'for', line, s, e, lib, file, n: i, a: at({ k: 'num', v: 0, isInt: true }), z: at({ k: 'call', f: 'count', args: [me()] }), by: null, b });
    }
    for (const k of Object.keys(x)) turn(x[k]); };
    if (grown.size) turn(user); }
  const limits = new Map();
  for (const [name, id, max] of [['instances','IMAX',1000000], ['particles','PMAX',1000000],
    ['fibers','FIBERS',65535], ['component_rows','COMPONENT_ROWS',65000], ['memory','bytes',0x7fffffff]]) {
    const o = gameOpts[name];
    if (!o) continue;
    const n = sizeOf(o.v);
    if (!Number.isSafeInteger(n) || n < 1 || n > max) die(name + ' must be a whole number from 1 to ' + max, o.t);
    limits.set(id, n + (id === 'FIBERS' ? 1 : 0));
  }
  for (const d of ast) if (d.k === 'const') constant(d);
  for (const d of ast) if (d.k === 'array' && d.lib && d.n.startsWith('tmp_')) { const n = cev(d.z) | 0; arrays.set(d.n, { n: d.n, t: d.ty, len: n, addr: alloc(elSize(d.ty) * (n + 1)), lib: d.lib }); }
  // Scratch belongs to a single non-suspending leaf activation. Whole
  // arrays cannot escape, and two owners cannot be live simultaneously.
  // Materialize the largest frame once, before the saved state boundary.
  const scratchOwners=new Map();
  const scratchBase=Math.ceil(mem/8)*8;
  let scratchBytes=0, scratchTotal=0;
  const temporaries=user.filter(d=>d.k==='array' && d.scratch);
  if (temporaries.length) {
    const definitions=new Map(temporaries.map(d=>[d.n,d]));
    const simple=new Set('let for if set return num bool id index cond bin neg not logic'.split(' '));
    const owners=new Map();
    for (const d of user) {
      let leaf=d.k==='fn' && !d.generic;
      const used=new Set();
      function scan(x,parent) {
        if (!x || typeof x!=='object') return;
        if (x!==d && x.k && !simple.has(x.k)) leaf=false;
        if (x.k==='id' && definitions.has(x.n)) {
          if (parent?.k!=='index' || parent.o!==x) die('A scratch buffer cannot escape through a reference',x);
          used.add(x.n);
        }
        for (const v of Object.values(x)) scan(v,x);
      }
      scan(d);
      for (const n of used) {
        if (!leaf || sharedObservers || owners.has(n)) die('A scratch buffer needs one non-shared leaf function without calls or waits',d);
        owners.set(n,d);
      }
    }
    for (const d of temporaries) {
      const owner=owners.get(d.n), n=cev(d.z);
      if (!owner || ast.some(a=>a.lib && a.n===d.n) || !['num','f32','int','byte','bool'].includes(d.ty) ||
          !Number.isSafeInteger(n) || n<=0 || n>0x7fffffff)
        die('Use a positive numeric scratch buffer inside one leaf function',d);
      const offset=Math.ceil((scratchOwners.get(owner)||0)/8)*8;
      const bytes=elSize(d.ty)*(n+1);
      arrays.set(d.n,{n:d.n,t:d.ty,len:n,addr:scratchBase+offset,u:d.u,owner:owner.n});
      scratchOwners.set(owner,offset+bytes);
      scratchBytes=Math.max(scratchBytes,offset+bytes);
    }
    for (const bytes of scratchOwners.values()) scratchTotal+=bytes;
    alloc(scratchBytes);
  }
  let listHome = null; consts.set('LISTS_END', Math.min(limits.get('bytes') ?? 2147352576, 2147352576));
  const stateStart = mem = (mem + 4095) & ~4095;
  for (const d of ast) if (d.k === 'enum') {
    claim(d.n, d, 'an enum');
    const variants = new Map();
    d.variants.forEach((v, idx) => {
      if (variants.has(v.n)) die(`Duplicate variant "${v.n}" in enum "${d.n}"`, v.t);
      variants.set(v.n, idx);
    });
    enums.set(d.n, { n: d.n, d, variants });
  }
  for (const d of ast) if (d.k === 'struct') {
    claim(d.n, d, 'a struct');
    const seen = new Set();
    for (const f of d.fields) {
      if (seen.has(f.n)) die(`Duplicate field "${f.n}" in struct "${d.n}"`, f.t);
      seen.add(f.n);
    }
    structs.set(d.n, { n: d.n, d, fields: d.fields, map: new Map(d.fields.map(f => [f.n, f])) });
  }
  for (const d of ast) switch (d.k) {
    case 'enum': case 'struct': break;
    case 'const': constant(d); if (!d.lib) constDim.set(d.n, Q.known(dim(d.v))); break;
    case 'list': { // it keeps where its block is, how many it holds, how many fit and the size of the block. See list_fit in lib/core.eid
      claim(d.n, d, 'a list');
      if (structs.has(d.ty)) die(`A list cannot hold the struct "${d.ty}" yet`, d, `Use one list for each field, like list ${d.n}_${structs.get(d.ty).fields[0]?.n}: ${structs.get(d.ty).fields[0]?.ty}`);
      const ty = enums.has(d.ty) ? 'enum:' + d.ty : d.ty; if (!elSize(ty)) die(`I don't know the type "${d.ty}"`, d);
      const spare = alloc(32); lists.set(d.n, { n: d.n, t: ty, u: d.u, addr: alloc(16), spare: spare + 32 }); layoutSig.push('list' + d.n + ty);
      listHome ??= alloc(136); break;
    }
    case 'array': claim(d.n, d, 'an array');
    if (!d.lib && !opt.kernel) {
      const count = sizeOf(d.z);
      if (!Number.isSafeInteger(count) || count < 1 || count > 0x7fffffff) die('Invalid array size for "' + d.n + '"', d);
    }
    if (opt.kernel) {
      const count = sizeOf(d.z);
      if (!Number.isSafeInteger(count) || count < 1 || mem + 8 + elSize(d.ty)*(count+1) > 0x7fffffff)
        die('Invalid kernel array size for "' + d.n + '"',d);
    }
    if (structs.has(d.ty)) {
      const n = cev(d.z) | 0, sdef = structs.get(d.ty);
      if (n < 1) die(`Array "${d.n}" needs a positive size`, d);
      const cols = new Map();
      for (const f of sdef.fields) {
        const ft = typ(f.ty, f.t);
        if (!elSize(ft)) die(`I don't know the type "${f.ty}"`, f.t);
        const cname = d.n + '__' + f.n;
        arrays.set(cname, { n: cname, t: ft, len: n, addr: alloc(elSize(ft) * (n + 1)), lib: d.lib });
        cols.set(f.n, cname);
        layoutSig.push(cname + ft + n);
      }
      structArrays.set(d.n, { n: d.n, s: sdef, len: n, cols });
      break;
    }
    if (!arrays.has(d.n)) {
      const n = cev(d.z) | 0;
      if (!elSize(d.ty)) die(`I don't know the type "${d.ty}"`, d);
      // Separate large AOT streams in the linear address space. The
      // allocator makes no assumption about the host pointer's alignment.
      const alignment = nativeLoops && !d.lib && d.ty==='num' && n>=1024 ? 512 : 8;
      const addr=alloc(elSize(d.ty)*(n+1),alignment);
      arrays.set(d.n,{n:d.n,t:d.ty,len:n,u:d.u,addr,lib:d.lib});
      layoutSig.push(d.n+d.ty+n);
    } break;
    case 'baseprop': addProp(d.n, d.ty, true, { init: d.v }); break;
    case 'test': {
      if (opt.tests) {
        if (tests.some(t => t.n === d.n)) die('Duplicate test "' + d.n + '"', d);
        tests.push(d);
      }
      break;
    }
    case 'external':
    case 'blood': {
      claim(d.n, d, 'an external function');
      const valid = t => ['num', 'int'].includes(t);
      if (d.ps.some(p => !valid(p.ty)) || (d.ret && !valid(d.ret)))
        die('External functions use typed num or int parameters and an optional num or int result', d);
      const slot = M.import(d.k + '_' + d.n, d.ps.map(p => wt(p.ty)), d.ret ? [wt(d.ret)] : []);
      foreign.set(d.n, { d, slot });
      break;
    }
    case 'fn': {
      claim(d.n, d, 'a function');
      const fn = mkfn(d, null);
      fns.set(d.n, fn);
      // A user's function can shadow a name without redirecting the engine.
      if (d.lib) libraryFns.set(d.n, fn);
      break;
    }
    case 'kind': claim(d.n, d, 'an object'); kinds.set(d.n, { n: d.n, id: kinds.size + 1, d, fns: new Map(), own: new Map(), flags: new Set(), items: d.it.slice() }); break;
    case 'material': { const ok = 'density friction bounce stiffness strength dynamic brittle conductivity heat melts fusion ignites burns emissivity color'.split(' '); for (const o of d.o) if (!ok.includes(o.n)) die(`A material has no setting "${o.n}"`, o.t, near(o.n, ok) ? `Did you mean "${near(o.n, ok)}"?` : `Settings: ${ok.join(', ')}`); const m = Object.fromEntries(d.o.map(o => [o.n, o.n === 'burns' ? o.v.n : cev(o.v)])); m.id = mats.get(d.n)?.id || mats.size + 1; if (m.burns && !(m.burn = E.chem.burn(m.burns))) die(`I can't work out how "${m.burns}" burns`, d, 'Use a fuel made of C, H and O with a known formation energy, like C6H10O5 or C3H8'); if (m.strength && m.brittle === undefined && !d.lib) m.brittle = 1; mats.set(d.n, m); break; }
    case 'reaction': claim(d.n, { ...d, nt: d.nt }, 'a reaction'); break;
    case 'particles': claim(d.n, d, 'particles'); parts.set(d.n, { id: parts.size, o: d.o, d }); break;
    case 'sound': claim(d.n, d, 'a sound'); sounds.set(d.n, { id: sounds.size, o: d.o.map(o => ({ n: o.n, v: rng(o.v, o) })) }); break;
    case 'music': claim(d.n, d, 'music'); musics.set(d.n, { id: musics.size, m: d.m }); break;
    case 'sprite': claim(d.n, d, 'a sprite'); sprites.set(d.n, { d, ...d.sp }); break;
    case 'map': claim(d.n, d, 'a map'); maps.set(d.n, d); break;
    case 'paint': claim(d.n, d, 'a paint'); paints.set(d.n, { ...d, id: paints.size }); break;
    case 'input': inputs.set(d.n, d.keys.map(k => keyId(k, d))); break;
    case 'law': laws.push(d); break; case 'hud': huds.push(d); break; case 'layer': layers.push(d); break; case 'post': post = d; break;
    case 'world': worldNode = d; break; case 'game': break;
    case 'global': claim(d.n, d, 'a variable'); globals.set(d.n, { n: d.n, d, lib: d.lib, t: null }); break;
    default: top.push(d);
  }
  function rng(v) { if (Array.isArray(v)) return v.map(cev); if (v && v.from) return { from: cev(v.from), to: cev(v.to) }; if (v && v.a && !v.k) return { a: cev(v.a), b: cev(v.b) }; if (v === null) return true; if (v.k === 'id' && !consts.has(v.n)) return v.n; return cev(v); }
  for (const o of Object.values(gameOpts)) {
    if (o.n === 'size') { if (!Array.isArray(o.v)) die('Write the size like: size 480 x 270', o.t); [cfg.width, cfg.height] = o.v.map(cev); }
    else if (o.n === 'pixel') cfg.pixel = o.v === null || (o.v.k === 'bool' ? o.v.v : true); else if (o.n === 'smooth') cfg.pixel = false;
    else if (o.n === 'tick') cfg.tick = cev(o.v); else if (!['capacity', 'metre', 'meter', 'instances', 'particles', 'fibers', 'component_rows', 'memory'].includes(o.n)) die(`"game" has no setting "${o.n}"`, o.t, 'Settings: size, pixel, smooth, tick, capacity, metre, instances, particles, fibers, component_rows, memory');
  }
  function keyId(k, n) { const a = { return: 'enter', control: 'ctrl' }[k.toLowerCase()] || k.toLowerCase(); const i = KEYS.indexOf(a); if (i < 0) { die(`I don't know the key "${k}"`, n, near(k, KEYS) ? `Did you mean ${near(k, KEYS)}?` : undefined); } return i; }
  function mkfn(d, kind) { return { n: d.n, d, kind, f: null, ps: null, ret: undefined, timed: false, state: 0 }; }

  // laws inject behaviour into every matching object
  for (const k of kinds.values()) {
    const m = k.items.find(i => i.k === 'material'); k.mat = m?.n;
    if (m && !mats.has(m.n)) die(`There is no material called "${m.n}"`, m.nt, near(m.n, mats.keys()) ? `Did you mean ${near(m.n, mats.keys())}?` : `Materials: ${[...mats.keys()].join(', ')}`);
    for (const L of laws) if (L.target === 'everything' || L.target === k.n || L.target === k.mat) k.items.push(...L.it);
  }
  for (const L of laws) if (L.target !== 'everything' && !kinds.has(L.target) && !mats.has(L.target)) die(`This law applies to "${L.target}", which is not an object, a material or "everything"`, L);
  for (const k of kinds.values()) for (const i of k.items) { if (i.k === 'flag') k.flags.add(i.n); if (i.k === 'fn') k.fns.set(i.n, mkfn(i, k)); }

  // ================================================================ which code waits?
  const timedNames = new Set(), allFns = [...fns.values(), ...[...kinds.values()].flatMap(k => [...k.fns.values()])];
  const standard = new Map(), api = E.standard || {};
  // Imports precede every Wasm function. Discover actual calls, ignoring
  // comments, unused tests and user functions that shadow a library name.
  function discoverHost(node) {
    if (!node || typeof node !== 'object' || (node.k === 'test' && !opt.tests)) return;
    if (node.k === 'call' && Object.hasOwn(api, node.f) && !standard.has(node.f) &&
        !foreign.has(node.f) && !fns.has(node.f)) {
      const { params, result } = api[node.f];
      const slot = M.import('std_' + node.f, [I32, ...params.map(wt)], result === 'void' ? [] : [wt(result)]);
      standard.set(node.f, slot);
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') discoverHost(v);
  }
  if (!opt.kernel) discoverHost(user);
  const contracts = [];
  const constrained = f => f.d.budget != null || f.d.ps.some(p => p.bounds);
  if (allFns.some(constrained) || /\bassert\b/.test(src) || tests.length) imp.contract = M.import('contract', [I32], []);
  function violation(d, message) {
    const index = contracts.push({ message, file: d.file, line: d.line }) - 1;
    return [O.i32(index), O.call(imp.contract), 0x00];
  }
  function charge() {
    if (!F.limit) return [];
    const { counter, fail } = F.limit;
    return [O.get(counter), O.eqz, { iff: 1, a: fail }, O.get(counter), O.i32(1), O.sub, O.set(counter)];
  }
  const isTimed = x => {
    if (!x || typeof x !== 'object') return false;
    if (Array.isArray(x)) return x.some(isTimed);
    switch (x.k) {
      case 'wait': case 'until': case 'tween': case 'parallel': return true;
      case 'background': return false;
      case 'do': return (x.v.k === 'call' || x.v.k === 'method') && timedNames.has(x.v.f);
      case 'if': return isTimed(x.a) || isTimed(x.b); case 'for': case 'while': case 'each': return isTimed(x.b); case 'together': return isTimed(x.x);
    }
    return false;
  };
  for (let ch = true; ch;) { ch = false; for (const f of allFns) if (!f.timed && isTimed(f.d.b)) { f.timed = true; timedNames.add(f.n); ch = true; } }
  for (const f of allFns) if (timedNames.has(f.n)) f.timed = true;
  for (const f of allFns) if (f.d.generic && (f.kind || f.timed))
    die('Use a top-level function without waits for a generic',f.d);

  // ================================================================ static data
  const statics = [], texts = new Map(); let sdata = [];
  const text = s => { if (!texts.has(s)) texts.set(s, { ref: null, s }); const o = texts.get(s); return Object.assign(() => O.i32(o.ref), { still: true }); };

  // ================================================================ function context
  const stack = []; let shares = 0;
  // what a function reads and writes outside itself. Needed to know whether several cores may run it at the same time
  const touch = (how, n, whose) => { const f = F.fx ||= newFx(); (f[how].get(n) || f[how].set(n, new Set()).get(n)).add(whose); }, newFx = () => ({ r: new Map(), w: new Map(), calls: [], services: new Set(), bad: null });
  const hostServices = new Set();
  const service = name => { hostServices.add(name); (F.fx ||= newFx()).services.add(name); };
  // Effects are host services. Local state changes are checked separately by
  // checkShared. Walk the completed call graph so recursion works in any order.
  const stateEffects=Object.create(null);
  function checkEffects() {
    const allowed = new Set(['clock', 'random', 'input', 'storage', 'log', 'assets', 'blood', 'wasm', 'stdin', 'files', 'args', 'film', 'audio']);
    const effects = Object.create(null);
    for (const fn of allFns) {
      if (fn.d.lib || !fn.fx) continue;
      const used = new Set(), seen = new Set(), reads=new Set(), writes=new Set();
      function visit(fx) {
        if (!fx || seen.has(fx)) return;
        seen.add(fx);
        for (const s of fx.services) used.add(s);
        for (const s of fx.r.keys()) reads.add(s);
        for (const s of fx.w.keys()) writes.add(s);
        for (const { f } of fx.calls) visit(f.fx);
      }
      visit(fn.fx);
      const name = fn.kind ? fn.kind.n + '.' + fn.n : fn.n;
      effects[name] = [...used].sort();
      stateEffects[name]={reads:[...reads].sort(),writes:[...writes].sort()};
      if(fn.d.pure && (used.size || reads.size || writes.size))
        die('A pure function cannot access '+[...new Set([...used,...reads,...writes])].join(', '),fn.d.nt,null,{code:'E1301'});
      if (!fn.d.needs) continue;
      for (const n of fn.d.needs) if (!allowed.has(n))
        die('Unknown service "' + n + '"', fn.d, 'Choose from ' + [...allowed].join(', '));
      const missing = effects[name].filter(n => !fn.d.needs.includes(n));
      if (missing.length) die('"' + name + '" needs ' + missing.join(', '), fn.d,
        'Declare needs { ' + effects[name].join(', ') + ' } or remove the call');
    }
    return effects;
  }
  const notShared = why => { (F.fx ||= newFx()).bad ||= why; };
  const label = () => ({});
  function begin(name, ps, rs, o = {}) {
    stack.push(F); const f = M.func(name);
    F = { f, scopes: [new Map()], cur: f.code, kind: o.kind || null, self: o.self ?? null, timed: !!o.timed, lib: o.lib, loops: [], nl: 0, ret: o.ret, slotTop: 0, blocks: null, inDraw: o.inDraw, fnode: o.node, ...holding() };
    f.ps = ps; f.rs = rs; F.nl = ps.length; return F;
  }
  function end() { const f = F.f; seal(F); F = stack.pop(); return f; }
  const tmp = t => { F.f.locals.push(t); return F.nl++; };
  const emit = (...c) => { F.cur.push(...c); };
  const sub = fn => { const s = F.cur; const r = F.cur = []; fn(); F.cur = s; return r; };
  const scoped = fn => { F.scopes.push(new Map()); const st = F.slotTop, held = F.textAt; fn(); F.slotTop = st; F.textAt = held; F.scopes.pop(); };
  const lookup = n => { for (let i = F.scopes.length - 1; i >= 0; i--) if (F.scopes[i].has(n)) return F.scopes[i].get(n); };
  const R = (t, parts, pre = [], x) => ({ t, parts, pre, ...x });
  const flat = e => [e.pre, e.parts];
  const flush = e => { if (e.pre.length) { emit(e.pre); e.pre = []; } return e; };
  // ---- texts that a function holds
  // A text can move each time another one is made (str_sweep in lib/core.eid).
  // So a function that can make one, itself or through a call, holds its texts
  // in a frame of tmp_texts: the move finds them there, and every use reads the
  // address again. All other functions, and loops that several cores share,
  // hold them in registers. Which ones make texts is only known at the end, so
  // these pieces of code are decided when the module is written.
  const contexts = [], holding = () => ({ textAt: 0, textMax: 0, textBase: null, textParams: [], wild: false });
  let makers = null;
  const framed = c => makers !== null && makers.has(c) && !c.share && c.textMax > 0;
  const still = f => Object.assign(f, { still: true }); // delayed code that calls nothing
  const textPlace = at => arrays.get('tmp_texts').addr + at * 4;
  function textCell(l = tmp(I32)) {
    need_(libraryFns.get('text_frame'));
    const c = F, at = c.textAt++;
    c.textMax = Math.max(c.textMax, c.textAt);
    c.textBase ??= tmp(I32);
    return { l, at, get: still(() => framed(c) ? [O.get(c.textBase), O.ld(0x28, textPlace(at))] : O.get(l)),
      set: () => framed(c) ? [O.set(l), O.get(c.textBase), O.get(l), O.ld(0x36, textPlace(at))] : O.set(l) };
  }
  // places for the parts of one value, to be set from the last part to the first
  const cell = t => { if (storage(t) === 'text') return textCell(); const l = tmp(wtOf(t)); return { get: O.get(l), set: O.set(l) }; };
  const cells = t => Array.from({ length: npOf(t) }, () => cell(t));
  const gets = cs => cs.map(c => c.get), sets = cs => cs.slice().reverse().map(c => c.set);
  const closeTexts = (c = F) => () => framed(c) ? [O.i32(0), O.get(c.textBase), O.ld(0x36, globals.get('root_p').addr)] : [];
  function seal(c) {
    contexts.push(c);
    const open = () => framed(c) ? [O.i32(c.textMax * 4), O.call(libraryFns.get('text_frame').f.i), O.set(c.textBase),
      c.textParams.map(p => [O.get(c.textBase), O.get(p.l), O.ld(0x36, textPlace(p.at))])] : [];
    c.f.code = [open, c.f.code, closeTexts(c)];
  }
  function findMakers() {
    const of = new Map(contexts.map(c => [c.f, c])), callers = new Map(), list = [];
    for (const c of contexts) {
      if (c.wild || c.fx?.w.has('heap_p')) list.push(c);
      for (const { f } of c.fx?.calls || []) {
        const to = of.get(f.fib || (f.d ? f.f : f));
        if (to) (callers.get(to) || callers.set(to, []).get(to)).push(c);
      }
    }
    makers = new Set(list);
    for (const c of list) for (const q of callers.get(c) || []) if (!makers.has(q)) { makers.add(q); list.push(q); }
  }
  // Arguments in front of a call. No address of a text may wait on the operand
  // stack while a later argument is worked out, because that can move the text.
  const quiet = c => typeof c === 'function' ? !!c.still : Array.isArray(c) ? !(c[0] === 0x10 && c.length > 1) && c.every(quiet) :
    !c || typeof c !== 'object' || [c.a, c.b, c.body].every(quiet);
  function ready(as) {
    if (!as.some(a => storage(a.t) === 'text')) return as.map(flat);
    let later = false;
    const r = as.slice();
    for (let i = r.length - 1; i >= 0; i--) {
      if ((later && !r[i].stable) || !quiet(r[i].parts)) r[i] = reg({ ...r[i], stable: false });
      if (r[i].pre.length) later = true;
    }
    return [r.map(a => a.pre), r.map(a => a.parts)];
  }

  // make an expression reusable: store in registers
  function reg(e) {
    if (e.stable) return e;
    const pre = [e.pre], ls = e.parts.map(p => { const c = cell(e.t); pre.push(p, c.set); return c; });
    return R(e.t, gets(ls), pre, { kind: e.kind, stable: true });
  }
  function hold(e) { const r = reg(e); flush(r); return r; }
  const num = v => R('num', [O.f64(v)], [], { lit: v, stable: true }), int = v => R('int', [O.i32(v)], [], { lit: v|0, stable: true });
  const LD = { num: 0x2b, int: 0x28, bool: 0x28, text: 0x28, entity: 0x28, vec: 0x2b, vec3: 0x2b, color: 0x2b }, ST = { num: 0x39, int: 0x36, bool: 0x36, text: 0x36, entity: 0x36, vec: 0x39, vec3: 0x39, color: 0x39 };
  const ldOp = t => isEnum(t) ? 0x28 : LD[storage(t)], stOp = t => isEnum(t) ? 0x36 : ST[storage(t)];
  const loadAt = (t, addrCode, off) => t === 'f32' ? R('num', [[addrCode, O.ld(0x2a, off), O.f64of]]) : t === 'byte' ? R('int', [[addrCode, O.ld(0x2d, off)]]) : R(t, Array.from({ length: npOf(t) }, (_, i) => [addrCode, O.ld(ldOp(t), off + i * 8)]));
  const storeAt = (t, addrCode, off, e) => t === 'f32' ? [e.pre, addrCode, e.parts[0], O.f32of, O.ld(0x38, off)] : t === 'byte' ? [e.pre, addrCode, e.parts[0], O.ld(0x3a, off)] : [e.pre, e.parts.map((p, i) => [addrCode, p, O.ld(stOp(t), off + i * 8)])];

  // ---------------------------------------------------------------- conversions
  function deref(e) { // object handle -> live column index (0 = nothing)
    if (e.t === 'raw') return e;
    const h = tmp(I32), g = props.get('gen').addr;
    return R('raw', [[e.parts, O.tee(h), O.i32(0xffff), O.and, O.i32(0), O.get(h), O.i32(0xffff), O.and, O.i32(2), O.shl, O.ld(0x28, g), O.get(h), O.i32(16), O.shru, O.eq, O.select]], e.pre, { kind: e.kind });
  }
  function handle(e) { if (e.t === 'entity') return e; const s = e.stable ? e : reg(e); return R('entity', [[s.parts, s.parts, O.i32(2), O.shl, O.ld(0x28, props.get('gen').addr), O.i32(16), O.shl, O.or]], s.pre === e.pre && e.stable ? e.pre : s.pre, { kind: e.kind }); }
  function conv(e, t, node, why) {
    if (e.t === t) return e;
    if (t === 'num' && e.t === 'int') return e.lit !== undefined ? num(e.lit) : R('num', [[e.parts, O.toF]], e.pre);
    if (t === 'int' && isEnum(e.t)) return R('int', e.parts, e.pre, { lit: e.lit, stable: e.stable });
    if (t === 'int' && e.t === 'num') { if (Number.isInteger(e.lit)) return int(Math.min(2147483647,Math.max(-2147483648,e.lit))); return R('int', [[e.parts, O.toI]], e.pre); }
    if (t === 'num' && e.t === 'bool') return R('num', [[e.parts, O.toF]], e.pre);
    if (t === 'int' && e.t === 'bool') return R('int', e.parts, e.pre);
    if (t === 'bool') { if (e.t === 'int') return R('bool', [[e.parts, O.i32(0), O.ne]], e.pre); if (e.t === 'num') return R('bool', [[e.parts, O.f64(0), O.fne]], e.pre); if (e.t === 'entity' || e.t === 'raw') { const d = deref(e); return R('bool', [[d.parts, O.i32(0), O.ne]], d.pre); } }
    if (t === 'entity' && e.t === 'raw') return handle(e);
    if (t === 'raw' && e.t === 'entity') return deref(e);
    if (t === 'entity' && e.lit === 0) return R('entity', [O.i32(0)]);
    if (t === 'color' && e.t === 'vec3') return R('color', [...e.parts, O.f64(1)], e.pre);
    if (t === 'text' && (e.t === 'num' || e.t === 'int')) return strOf([{ e }]);
    if (e.t === 'void') die(`${why || 'This'} needs ${typeLabel(t)}, but this gives nothing back`, node);
    die(`${why || 'This'} needs ${typeLabel(t)}, but this is ${typeLabel(e.t)}`, node,null,{code:'E1201',expected:t,actual:e.t});
  }
  // Work out every part, from left to right, before the text begins. A part may
  // make a text of its own, and all texts share one start: the outer begins last.
  function strOf(ps) {
    const pre = [], ready = ps.map(p => {
      if (p.v !== undefined) return p;
      const t = p.e.t, r = reg(t === 'text' || t === 'vec' ? p.e : conv(p.e, 'num', p.node, 'Text'));
      pre.push(r.pre); return { t, d: p.d, parts: r.parts };
    });
    pre.push(callLib('str_begin', []).pre0);
    for (const p of ready) {
      if (p.v !== undefined) pre.push(text(p.v), call0('str_text'));
      else if (p.t === 'text') pre.push(p.parts, call0('str_text'));
      else if (p.t === 'bool') pre.push(p.parts, O.i32(0), call0('str_num'));
      else if (p.t === 'vec') pre.push(p.parts[0], O.i32(p.d ?? 0), call0('str_num'), text(', '), call0('str_text'), p.parts[1], O.i32(p.d ?? 0), call0('str_num'));
      else pre.push(p.parts, O.i32(p.d ?? -1), call0('str_num'));
    }
    const at = ps.find(p => p.node)?.node || F.at, c = textCell();
    pre.push(O.i32(F.lib || !at?.line ? 0 : lineOf(at)), call0('str_end'), c.set);
    return R('text', [c.get], pre, { stable: true });
  }
  const call0 = n => { const f = need(libraryFns.get(n) || fns.get(n)); return () => O.call(f.f.i); };
  // call a library function with already-built arguments
  function callLib(n, as) {
    const f = need(libraryFns.get(n) || fns.get(n) || die('internal: missing ' + n, null)); const pre = [];
    pre.push(ready(as.map((a, i) => conv(a, f.ps[i].t))));
    pre.push(O.call(f.f.i)); if (!f.ret || f.ret === 'void') return { t: 'void', pre, parts: [], pre0: pre };
    if (NP[f.ret] === 1) { const last = pre; return { t: f.ret, pre: [], parts: [last], pre0: pre }; }
    const ls = Array.from({ length: NP[f.ret] }, () => tmp(wt(f.ret))); for (const l of ls.slice().reverse()) pre.push(O.set(l));
    return R(f.ret, ls.map(l => O.get(l)), pre, { stable: true });
  }

  // Bind writes to declarations, not spellings. A read on the right, a shadow
  // in an inner block or a different function cannot invalidate this binding.
  const written = new WeakSet(), locals = new WeakSet();
  // Match arms are nested scopes, including when a match is an expression.
  // Visit initializers before the declaration shadows its previous binding.
  const hasMatch = /\bmatch\b/.test(src);
  function armWrites(node, env) {
    if (!node || typeof node !== 'object') return;
    if (node.k === 'match') {
      armWrites(node.v,env);
      for (const arm of node.arms) {
        if (arm.blk) writes(arm.blk,env);
        else armWrites(arm.expr,env);
      }
    } else for (const [k,v] of Object.entries(node)) {
      if (Array.isArray(v) && (k === 'b' || (k === 'a' && node.k === 'if'))) continue;
      armWrites(v,env);
    }
  }
  function writes(block, outer = new Map()) {
    const env = new Map(outer);
    for (const x of block) {
      if (hasMatch) armWrites(x,env);
      if (x.k === 'let') { locals.add(x); env.set(x.n, x); }
      if (x.k === 'place' && x.as) env.delete(x.as);
      if (['set', 'tween', 'spring'].includes(x.k) && x.l.k === 'id') {
        const d = env.get(x.l.n);
        if (d) written.add(d);
      }
      const q = x.k === 'together' ? x.x : x;
      if (q.k === 'for' || q.k === 'each') {
        locals.add(q);
        writes(q.b, new Map(env).set(q.n, q));
      } else {
        if (x.k === 'if') writes(x.a, env);
        if (Array.isArray(x.b)) writes(x.b, env);
      }
    }
  }
  for (const d of user) {
    for (const item of [d, ...(d.it || [])]) {
      if (Array.isArray(item.b)) writes(item.b, new Map((item.ps || []).map(p => [p.n, p])));
    }
  }
  const optimize = opt.optimize !== false && !opt.trace;
  const fixedLocal = x => optimize && locals.has(x) && !written.has(x);
  const bounds = Object.create(null), optimizations = {
    paired: 0, unrolled: 0, hoisted: 0, bulk: 0, stride: 0, squares: 0, vectorized: 0, forwarded: 0,
    tiled: 0, grouped: 0, neighborhoods: 0, fused:0, common:0, folded:0, dead:0, specialized:0, reusedSlots:0
  };
  function checkedIndex(proven) {
    const counts = bounds[F.f.name] ||= { proved: 0, checked: 0 };
    counts[proven ? 'proved' : 'checked']++;
  }
  // the smallest and largest whole number something can be, when that is certain
  function range(x) {
    if (x.k === 'num') return x.isInt && Math.abs(x.v) < 1e9 ? [x.v, x.v] : null; if (x.k === 'id') return lookup(x.n)?.range || null; if (x.k !== 'bin') return null;
    const a = range(x.a), b = a && range(x.b); if (!b) return null; const v = x.op === '+' ? [a[0] + b[0], a[1] + b[1]] : x.op === '-' ? [a[0] - b[1], a[1] - b[0]] : x.op === '*' ? [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]] : null;
    if (!v) return null; const r = [Math.min(...v), Math.max(...v)]; return Math.abs(r[0]) < 1e9 && Math.abs(r[1]) < 1e9 ? r : null;
  }
  function ends(x) { // while k < 100 { ... k += 1 ... }: short, and certain to end
    const c = x.c, lt = c.k === 'bin' && (c.op === '<' || c.op === '<=') && c.a.k === 'id' && c.b.k === 'num' ? c : null; if (!lt || lookup(lt.a.n)?.t !== 'int') return false; const n = lt.a.n; let ok = true, step = 0;
    const walk = o => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walk); return; } if (o.k === 'continue' || o.k === 'call' || o.k === 'let' && o.n === n || o.k === 'for' && o.n === n) ok = false; if (o.k === 'set' && o.l?.k === 'id' && o.l.n === n && !(o.op === '+=' && o.v.k === 'num' && o.v.isInt && o.v.v > 0)) ok = false; for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v); }; walk(x.b);
    for (const q of Array.isArray(x.b) ? x.b : x.b?.b || []) if (q.k === 'set' && q.l?.k === 'id' && q.l.n === n) step = q.v.v || 0; return ok && step > 0 && lt.b.v / step < 1e6;
  }
  // Keep integer indices in registers. Limit arithmetic here to avoid wraparound.
  function whole(x, deep) {
    if (F.lib) return null; if (x.k === 'num') return x.isInt && Math.abs(x.v) < 1e9 ? int(x.v) : null;
    if (x.k === 'id') { const v = lookup(x.n); return v?.whole || null; }
    if (deep && x.k === 'bin' && (x.op === '+' || x.op === '-')) { const a = whole(x.a, 0), b = whole(x.b, 0); if (a && b) return R('int', [[a.parts, b.parts, x.op === '+' ? O.add : O.sub]]); }
    return null;
  }

  // ================================================================ names
  function propRef(raw, p) { // raw: stable index expr
    const bytes = elSize(p.t), shift = Math.log2(bytes), whose = raw.whose || 'other';
    const a = Number.isInteger(shift) ? [raw.parts, O.i32(shift), O.shl] : [raw.parts, O.i32(bytes), O.mul];
    return { field:p.n, actor:raw.parts, t: p.t, pre: raw.pre, load: () => { touch('r', '.' + p.n, whose); return loadAt(p.t, a, p.addr); }, store: e => { touch('w', '.' + p.n, whose); return storeAt(p.t, a, p.addr, e); } };
  }
  const PSEUDO = { pos: ['x', 'y'], vel: ['vx', 'vy'], size: ['w', 'h'] };
  function pairRef(raw, ns) { const a = ns.map(n => propRef(raw, props.get(n))); return { t: 'vec', pre: raw.pre, load: () => R('vec', a.map(r => r.load().parts[0])), store: e => [e.pre, e.parts.map((p, i) => a[i].store(R('num', [p])))] }; }
  const selfRaw = () => R('raw', [O.get(F.self)], [], { kind: F.kind, stable: true, whose: F.selfOwn ? 'own' : 'self' });
  function globalRef(g) { gtype(g); if (g.addr === undefined) return die(`"${g.n}" is used before it has a value`, g.d); return { t: g.t, kind: g.kind, pre: [], g, load: () => { if (g.lib && ['dt','time','base_dt'].includes(g.n)) service('clock');
      if (g.lib && g.n.startsWith('mouse_')) service('input');
      if (g.lib && /^seed($|_)/.test(g.n)) service('random');
      touch('r', g.n, 'other'); return loadAt(g.t, O.i32(0), g.addr); }, store: e => { touch('w', g.n, 'other'); return storeAt(g.t, O.i32(0), g.addr, e); } }; }
  function gtype(g) {
    if (g.t) return; if (g.busy) die(`"${g.n}" depends on itself`, g.d); g.busy = true;
    if (g.d.ty && structs.has(g.d.ty)) {
      const sdef = structs.get(g.d.ty);
      g.t = 'struct:' + sdef.n; g.struct = sdef;
      const fields = new Map();
      for (const f of sdef.fields) {
        const ft = typ(f.ty, f.t), gn = g.n + '__' + f.n;
        const fg = { n: gn, d: { n: gn, ty: f.ty, v: null }, lib: g.lib, t: ft, addr: alloc(elSize(ft)) };
        globals.set(gn, fg); fields.set(f.n, fg); layoutSig.push(gn + ft);
      }
      structGlobals.set(g.n, { s: sdef, fields });
      return;
    }
    if (g.d.ty) { g.t = typ(g.d.ty, g.d); g.kind = kinds.get(g.d.ty); }
    else if (!g.d.v) die(`"${g.n}" needs a value`, g.d, `Like: let ${g.n} = 0`); else { begin('_t', [], [], { lib: g.lib }); M.funcs.pop(); const e = ex(g.d.v); end(); g.t = e.t === 'int' && !g.lib ? 'num' : e.t === 'raw' ? 'entity' : e.t; g.kind = e.kind; if (g.t === 'void') die(`"${g.n}" needs a value`, g.d); }
    if (g.d.v && g.d.v.k === 'num' && g.lib && g.d.v.isInt && !g.d.ty) g.t = 'int';
    g.addr = alloc(elSize(g.t)); layoutSig.push(g.n + g.t);
  }
  function typ(n, node) { if (enums.has(n)) return 'enum:' + n; if (structs.has(n)) return 'struct:' + n; if (kinds.has(n)) return 'entity'; if (n === 'position') return 'vec'; if (n === 'object') return 'entity'; if (NP[n]) return n; die(`I don't know the type "${n}"`, node, 'Types: num, int, bool, text, vec, color, entity, or the name of one of your objects, structs or enums'); }
  const hasProp = n => props.has(n) && (props.get(n).base ? !props.get(n).hidden : F.kind?.own.has(n) );
  const NS = new Set(['camera', 'world', 'mouse', 'hit']);

  function names() { const r = new Set(); for (const s of F.scopes) for (const k of s.keys()) r.add(k); if (F.kind) for (const p of props.values()) if (p.base || F.kind.own.has(p.n)) r.add(p.n); for (const g of globals.values()) if (!g.lib || !g.n.includes('_')) r.add(g.n); for (const k of consts.keys()) r.add(k); for (const k of kinds.keys()) r.add(k); return r; }

  // reference = something readable and writable
  function ref(x) {
    if (x.k === 'id') {
      const v = lookup(x.n); if (v) return v.ref();
      if (F.kind) { if (PSEUDO[x.n]) return pairRef(selfRaw(), PSEUDO[x.n]); if (hasProp(x.n)) return propRef(selfRaw(), props.get(x.n)); }
      if (globals.has(x.n)) return globalRef(globals.get(x.n));
      if (lists.has(x.n)) die(`"${x.n}" is a whole list. Here one value is needed`, x, `Take a place, like ${x.n}[0], or go through it: for one in ${x.n} { ... }`);
      const nn = near(x.n, names()); die(`I don't know "${x.n}"`, x, ['key', 'keys', 'input', 'Input', 'keyboard'].includes(x.n) ? 'To ask for a key: held(left), pressed(space) or released(space)' : nn ? `Did you mean "${nn}"?` : x.n === 'self' ? '"self" only exists inside an object' : undefined);
    }
    if (x.k === 'get') {
      // Enum variant access: AiState.Patrol
      if (x.o.k === 'id' && enums.has(x.o.n) && !lookup(x.o.n)) return null;
      // Struct array element field access: guards[i].hp
      if (x.o.k === 'index' && x.o.o.k === 'id' && structArrays.has(x.o.o.n)) {
        const sa = structArrays.get(x.o.o.n);
        if (!sa.cols.has(x.n)) die(`Struct "${sa.s.n}" has no field "${x.n}"`, x, `It has: ${sa.s.fields.map(f => f.n).join(', ')}`);
        return ref({ k: 'index', o: { k: 'id', n: sa.cols.get(x.n), line: x.line, file: x.file }, i: x.o.i, line: x.line, file: x.file });
      }
      // Local/global struct variable field access: g.hp
      if (x.o.k === 'id' && !lookup(x.o.n)?.kind && !NS.has(x.o.n)) {
        const sg = structGlobals.get(x.o.n);
        if (sg) {
          if (!sg.fields.has(x.n)) die(`Struct "${sg.s.n}" has no field "${x.n}"`, x, `It has: ${sg.s.fields.map(f => f.n).join(', ')}`);
          return globalRef(sg.fields.get(x.n));
        }
        const sv = lookup(x.o.n);
        if (sv?.struct) {
          if (!sv.fields.has(x.n)) die(`Struct "${sv.struct.n}" has no field "${x.n}"`, x, `It has: ${sv.struct.fields.map(f => f.n).join(', ')}`);
          return sv.fields.get(x.n).ref();
        }
      }
      if (x.o.k === 'id' && NS.has(x.o.n) && !lookup(x.o.n)) {
        const pre = x.o.n + '_'; if (x.n === 'pos') { const a = globalRef(globals.get(pre + 'x')), b = globalRef(globals.get(pre + 'y')); return { t: 'vec', pre: [], load: () => R('vec', [a.load().parts[0], b.load().parts[0]]), store: e => [e.pre, a.store(R('num', [e.parts[0]])), b.store(R('num', [e.parts[1]]))] }; }
        const g = globals.get(pre + x.n); if (!g) { const l = [...globals.keys()].filter(k => k.startsWith(pre)).map(k => k.slice(pre.length)); const nn = near(x.n, l); die(`"${x.o.n}" has no setting "${x.n}"`, x, nn ? `Did you mean ${x.o.n}.${nn}?` : `It has: ${l.join(', ')}`); }
        return globalRef(g);
      }
      if (x.n in SWZ && !isEnt(x.o)) { // component of a vector variable
        const r = refMaybe(x.o); if (r && NP[r.t] > SWZ[x.n] && FLT.has(r.t) && r.t !== 'num') { const i = SWZ[x.n]; return { t: 'num', pre: r.pre, load: () => R('num', [r.load().parts[i]]), store: e => { const cur = r.load(); const ps = cur.parts.slice(); ps[i] = e.parts[0]; return [e.pre, r.store(R(r.t, ps))]; } }; }
      }
      const o = ex(x.o); if (o.t !== 'entity' && o.t !== 'raw') return null;
      const raw = reg(deref(o));
      if (PSEUDO[x.n]) return pairRef(raw, PSEUDO[x.n]);
      const p = props.get(x.n); if (!p || p.hidden) { const l = [...props.values()].filter(p => !p.hidden).map(p => p.n), nn = near(x.n, l); die(`No object has a property called "${x.n}"`, x, nn ? `Did you mean "${nn}"?` : undefined); }
      if (o.kind && !p.base && !o.kind.own.has(x.n)) die(`${o.kind.n} has no property called "${x.n}"`, x, near(x.n, o.kind.own.keys()) ? `Did you mean "${near(x.n, o.kind.own.keys())}"?` : undefined);
      return propRef(raw, p);
    }
    if (x.k === 'index' && x.o.k === 'id' && lists.has(x.o.n) && !lookup(x.o.n)) {
      const a = lists.get(x.o.n), i = whole(x.i, 1) || conv(ex(x.i), 'int', x.i, 'A list position');
      return listRef(a, listPlace(a, i, x), ownPlace(x.i));
    }
    if (x.k === 'index') {
      const a = x.o.k === 'id' && arrays.get(x.o.n); if (!a) die('Only arrays can use [ ]', x);
      let fold = 0, ix = x.i; if (F.lib && ix.k === 'bin' && ix.op === '+' && ix.b.k === 'num' && ix.b.isInt) { fold = ix.b.v; ix = ix.a; } // constant part goes into the address
      let i = whole(ix, 1) || conv(ex(ix), 'int', x.i, 'An array position');
      const sure = !F.lib && range(ix), proved = optimize && sure && sure[0] >= 0 && sure[1] < a.len;
      if (!F.lib) {
        checkedIndex(proved);
        if (sure && (sure[1] < 0 || sure[0] >= a.len)) {
          warnings.push(E.diagnostic(new Err('Index outside "'+a.n+'" (0..'+a.len+')',x.i,null,{code:'W1001'}),files.find(f=>f.name===x.file)?.base||0));
        }
      }
      if (!F.lib && !proved) {
        const r = tmp(I32);
        const guard = [O.get(r), O.i32(a.len), O.geu, { iff: 1, a: [
          O.i32(lineOf(x)), O.get(r), O.i32(a.len), O.call(imp.past), O.i32(a.len), O.set(r)
        ] }];
        const proof = ix.k === 'id' && lookup(ix.n)?.proof;
        if (proof) {
          proof.checks.add(guard);
          proof.length = Math.min(proof.length, a.len);
        }
        i = R('int', [O.get(r)], [i.pre, i.parts, O.set(r), guard]);
      }
      const es = elSize(a.t); let ad; if (i.lit !== undefined && F.lib) ad = O.i32(i.lit * es);
      else { const l = tmp(I32), sh = Math.log2(es); i.pre = [i.pre, i.parts, Number.isInteger(sh) ? [O.i32(sh), O.shl] : [O.i32(es), O.mul], O.set(l)]; ad = O.get(l); }
      const base = a.addr + fold * es, whose = ownPlace(x.i);
      // An immutable induction variable identifies disjoint lanes. Keep the
      // scalar address and its guards for the remainder and fallback.
      const shift = ix.k === 'bin' && (ix.op === '+' || ix.op === '-') && ix.a.k === 'id' &&
        ix.b.k === 'num' && ix.b.isInt && !ix.b.unit && ix.b.v > 0;
      const lanes = (ix.k === 'id' ? lookup(ix.n) : shift && lookup(ix.a.n))?.lanes;
      if (lanes && a.t === 'num' && !a.lib && a.len > 0 && a.addr >= 0 &&
          a.addr + a.len * 8 <= 0x7fffffff) {
        const delta = shift ? (ix.op === '-' ? -ix.b.v : ix.b.v) : 0;
        if (delta) lanes.shifted = true;
        // The shifted address is relative to the byte cursor. Bound both
        // endpoints here in JS integers, never by adding to an i32 limit.
        if (!delta || (lanes.neighbors && lanes.low + delta >= 0 && delta < a.len &&
            a.addr + delta * 8 >= 0 && Math.abs(delta) < 0x10000000)) {
          let stream = a;
          if (delta) {
            const key = a.addr + '/' + delta;
            if (!lanes.streams.has(key)) lanes.streams.set(key, { base:a, addr:a.addr + delta * 8 });
            stream = lanes.streams.get(key);
          }
          lanes.setup.add(i.pre);
          lanes.addresses.set(ad, stream);
          lanes.length = Math.min(lanes.length, a.len, a.len - delta);
        }
      }
      return { field:a.n, actor:opt.trace && [4,8].includes(es) ? [ad,O.i32(Math.log2(es)),O.shru,O.i32(fold),O.add] : null, t: a.t === 'f32' ? 'num' : a.t === 'byte' ? 'int' : a.t, pre: i.lit !== undefined && F.lib ? [] : i.pre, load: () => { touch('r', a.n, whose); return loadAt(a.t, ad, base); }, store: e => { touch('w', a.n, whose); return storeAt(a.t, ad, base, e); } };
    }
    return null;
  }
  // ---- lists that grow. Place -1 is the spare place before every block: what is written there is lost, and it reads as nothing.
  // The address is worked out at the moment of use, because a list can move while a value for it is made.
  const listAt = a => [O.i32(0), O.ld(0x28, a.addr)], listN = a => [O.i32(0), O.ld(0x28, a.addr + 4)], listKeep = (a, code) => [O.i32(0), code, O.ld(0x36, a.addr + 4)];
  const listAddr = (a, r) => [listAt(a), O.get(r), O.i32(elSize(a.t)), O.mul, O.add], listType = a => a.t === 'f32' ? 'num' : a.t === 'byte' ? 'int' : a.t;
  function listPlace(a, i, x, last) { // a place that exists, or the spare one and a message
    const r = tmp(I32), es = elSize(a.t);
    return { r, pre: [i.pre, i.parts, O.set(r), O.get(r), listN(a), O.geu, { iff: 1, a: [O.i32(lineOf(x)), last ? O.i32(0) : O.get(r), listN(a), O.call(imp.past),
      listAt(a), O.i32(es), O.sub, O.i32(0), O.i32(es), 0xfc, 11, 0, O.i32(-1), O.set(r)] }] };
  }
  const listRef = (a, { r, pre }, whose) => ({ field: a.n, t: listType(a), pre, load: () => { touch('r', a.n, whose); return loadAt(a.t, listAddr(a, r), 0); }, store: e => { touch('w', a.n, whose); return storeAt(a.t, listAddr(a, r), 0, e); } });
  function listCall(n, x) { // push, pop, remove, clear and count
    const form = { push: 'push(a, value)', pop: 'pop(a)', remove: 'remove(a, place)', clear: 'clear(a)', count: 'count(a)' }[n], o = x.args[0], a = o?.k === 'id' && !lookup(o.n) && lists.get(o.n);
    if (F.lib || !form) return null;
    if (!a) {
      if (n === 'count' || fnHere(n) || n !== 'push' && n !== 'pop') return null;
      die(o?.k === 'id' ? `"${o.n}" is not a list that can grow` : `Write ${form}, with the name of a list`, x, o?.k === 'id' && arrays.has(o.n) ? `"${o.n}" has a fixed size. Write list ${o.n}: ${arrays.get(o.n).t}` : 'Make one at the top of the file, like list names: text');
    }
    if (x.args.length !== (n === 'push' || n === 'remove' ? 2 : 1)) die(`Write ${form.replace('(a', '(' + a.n)}`, x, form === 'push(a, value)' ? 'push(a, value) puts a value behind all others' : undefined);
    if (n === 'count') { touch('r', a.n); return R('int', [listN(a)]); }
    touch('r', a.n, 'other'); touch('w', a.n, 'other'); const es = elSize(a.t);
    if (n === 'clear') return { t: 'void', pre: [listKeep(a, O.i32(0))], parts: [] };
    if (n === 'push') {
      const v = x.args[1], t = listType(a), want = declared(a); same(want, dim(v), x, 'This list mixes');
      let e = ex(v, t, want?.unit); if (want && !want.bare) e = want.unit && dim(v)?.bare ? resize(e, want.scale) : resize(e, ratio(dim(v), want));
      e = reg(conv(e, t, v, `The list "${a.n}"`)); const r = tmp(I32), more = callLib('list_fit', [int(lineOf(x)), int(a.addr), int(es), R('int', [[listN(a), O.i32(1), O.add]]), int(listHome)]);
      return { t: 'void', pre: [e.pre, listN(a), O.i32(0), O.ld(0x28, a.addr + 8), O.ge, { iff: 1, a: more.pre0 }, listN(a), O.set(r), storeAt(a.t, listAddr(a, r), 0, R(t, e.parts)), listKeep(a, [O.get(r), O.i32(1), O.add])], parts: [] };
    }
    const at = listPlace(a, n === 'pop' ? R('int', [[listN(a), O.i32(1), O.sub]]) : whole(x.args[1], 1) || conv(ex(x.args[1]), 'int', x.args[1], 'A list position'), x, n === 'pop'), one = listKeep(a, [listN(a), O.i32(1), O.sub]), there = [O.get(at.r), O.i32(0), O.ge];
    if (n === 'pop') { const e = reg(loadAt(a.t, listAddr(a, at.r), 0)); return R(listType(a), e.parts, [at.pre, e.pre, there, { iff: 1, a: one }], { stable: true }); }
    return { t: 'void', pre: [at.pre, there, { iff: 1, a: [one, listAddr(a, at.r), listAddr(a, at.r), O.i32(es), O.add, listN(a), O.get(at.r), O.sub, O.i32(es), O.mul, 0xfc, 10, 0, 0] }], parts: [] };
  }
  function isEnt(o) { if (o.k === 'id') { if (o.n === 'self' || kinds.has(o.n)) return true; const v = lookup(o.n); if (v) return v.t === 'entity' || v.t === 'raw'; if (F.kind && hasProp(o.n)) return props.get(o.n).t === 'entity'; const g = globals.get(o.n); if (g) { gtype(g); return g.t === 'entity'; } return false; } if (o.k === 'get') return props.get(o.n)?.t === 'entity'; if (o.k === 'index') { const a = o.o.k === 'id' && (arrays.get(o.o.n) || lists.get(o.o.n)); return !a || a.t === 'entity'; } return o.k === 'call' || o.k === 'spawn'; }
  function refMaybe(o) { return o.k === 'id' || o.k === 'get' || o.k === 'index' ? ref(o) : null; }

  // ================================================================ expressions
  const isColorish = t => t === 'color' || t === 'vec3';
  function hole(x,expected,unit) {
    const d=F?.ret?.d, allowedEffects=d?.pure?[]:d?.needs??null;
    const candidates=[],seen=new Set();
    function consider(n,t,q) {
      if(seen.has(n))return;
      seen.add(n);
      if(t!==expected || (unit && (!q || !Q.same(Q.named(unit),q))))return;
      candidates.push(n);
    }
    for(const scope of [...(F?.scopes||[])].reverse())for(const [n,v] of scope)consider(n,v.t,v.dim);
    if(!d?.pure)for(const [n,g] of globals)if(!g.lib && g.d?.v!==x)consider(n,g.t,declared(g.d));
    const permissions=allowedEffects===null?'inferred services':allowedEffects.join(', ')||'no host services';
    die('Unresolved placeholder needs '+(unit||expected||'a value')+' with '+permissions,x,
      candidates.length?'In scope: '+candidates.join(', '):'Replace ? with a value before building.',
      {code:'E1401',expected:expected||null,actual:'?',unit:unit||null,allowedEffects,candidates});
  }
  function ex(x,expected,unit) {
    switch (x.k) {
      case 'hole': return hole(x,expected,unit);
      case 'num': return x.isInt ? int(x.v) : num(x.v);
      case 'bool': return R('bool', [O.i32(x.v ? 1 : 0)], [], { stable: true });
      case 'color': return R('color', x.v.map(v => O.f64(v)), [], { stable: true });
      case 'str': return R('text', [text(x.v)], [], { stable: true });
      case 'interp': return strOf(x.parts.map(p => p.v !== undefined ? p : { e: ex(p.x), d: p.d, node: x }));
      case 'tuple': {
        if (x.a.length > 4) die('Brackets can hold 2, 3 or 4 values', x);
        const es = x.a.map(a => conv(ex(a), 'num', a, 'A position or color')); const any = es.some(e => e.pre.length);
        const rs = any ? es.map(reg) : es; return R(['', '', 'vec', 'vec3', 'color'][es.length], rs.map(r => r.parts[0]), rs.map(r => r.pre), { stable: rs.every(r => r.stable) });
      }
      case 'id': {
        if (x.n === 'self' && F.self !== null) return selfRaw();
        const v = lookup(x.n); if (v) { const r = v.ref(); const e = r.load(); e.kind = v.kind; e.pre = [r.pre, e.pre].filter(p => p.length); return e; }
        if (F.kind && (hasProp(x.n) || PSEUDO[x.n])) return ref(x).load();
        if (consts.has(x.n)) { const c = consts.get(x.n); if (typeof c === 'string') return R('text', [text(c)], [], { stable: true }); if (Array.isArray(c)) return R(['', '', 'vec', 'vec3', 'color'][c.length], c.map(v => O.f64(v)), [], { stable: true }); return (F.lib && Number.isInteger(c)) || integerConstants.has(x.n) ? int(c) : num(c); }
        if (kinds.has(x.n)) { const k = kinds.get(x.n); const e = callLib('first_of', [int(k.id)]); return R('raw', e.parts, e.pre, { kind: k }); }
        if (x.n === 'nothing' || x.n === 'none') return R('entity', [O.i32(0)]);
        if (paints.has(x.n) || parts.has(x.n) || sounds.has(x.n)) die(`"${x.n}" is ${uniq.get(x.n)}, not a value`, x);
        if (fns.has(x.n) && !fns.get(x.n).d.lib && !(F.lib && globals.get(x.n)?.lib)) die(`"${x.n}" is a function. Write ${x.n}() to run it`, x);
        const r = ref(x); const e = r.load(); e.kind = r.kind; return e;
      }
      case 'struct_lit': {
        const sdef = structs.get(x.n);
        if (!sdef) die(`There is no struct called "${x.n}"`, x);
        const vals = new Map(), pre = [];
        for (const f of x.fields) {
          if (!sdef.map.has(f.n)) die(`Struct "${sdef.n}" has no field "${f.n}"`, f.t, `It has: ${sdef.fields.map(q => q.n).join(', ')}`);
          if (vals.has(f.n)) die(`Duplicate field "${f.n}" in "${sdef.n}"`, f.t);
          const ft = typ(sdef.map.get(f.n).ty, sdef.map.get(f.n).t);
          const e = reg(conv(ex(f.v), ft, f.v, `"${sdef.n}.${f.n}"`));
          if (e.pre.length) pre.push(e.pre);
          vals.set(f.n, e);
        }
        for (const f of sdef.fields) {
          if (!vals.has(f.n)) {
            if (!f.def) die(`Missing field "${f.n}" in "${sdef.n}"`, x);
            const ft = typ(f.ty, f.t);
            const e = reg(conv(ex(f.def), ft, f.def, `"${sdef.n}.${f.n}"`));
            if (e.pre.length) pre.push(e.pre);
            vals.set(f.n, e);
          }
        }
        return { t: 'struct:' + sdef.n, struct: sdef, vals, pre, parts: [], stable: true };
      }
      case 'match': return matchExprCode(x, true);
      case 'get': {
        if (x.o.k === 'id' && enums.has(x.o.n) && !lookup(x.o.n)) {
          const ed = enums.get(x.o.n);
          if (!ed.variants.has(x.n)) die(`Enum "${ed.n}" has no variant "${x.n}"`, x, `It has: ${[...ed.variants.keys()].join(', ')}`);
          const v = ed.variants.get(x.n);
          return R('enum:' + ed.n, [O.i32(v)], [], { lit: v, stable: true });
        }
        if (/^(xy|rgb|xyz)$/.test(x.n)) { const e = reg(ex(x.o)); return R(x.n === 'xy' ? 'vec' : 'vec3', e.parts.slice(0, x.n.length), e.pre, { stable: true }); }
        if (x.o.k !== 'id' && x.o.k !== 'get' && x.o.k !== 'index' && x.n in SWZ) { const e = ex(x.o); if (NP[e.t] > 1) { const r = reg(e); if (SWZ[x.n] >= NP[e.t]) die(`${TYPE_NAMES[e.t]} has no .${x.n}`, x); return R('num', [r.parts[SWZ[x.n]]], r.pre, { stable: true }); } }
        const r = ref(x); if (!r) die(`This value has no property "${x.n}"`, x); const e = r.load(); e.pre = [r.pre, e.pre].filter(p => p.length); e.kind = r.kind; return e;
      }
      case 'index': { const r = ref(x), e = r.load(); e.pre = [r.pre, e.pre].filter(p => p.length); return e; }
      case 'not': { const a = conv(ex(x.a), 'bool', x.a, '"not"'); return R('bool', [[a.parts, O.eqz]], a.pre); }
      case 'neg': { const a = ex(x.a); if (a.t === 'int') return R('int', [[O.i32(0), a.parts, O.sub]], a.pre); if (!FLT.has(a.t)) die(`Can't make ${TYPE_NAMES[a.t]} negative`, x); return R(a.t, a.parts.map(p => [p, O.fneg]), a.pre); }
      case 'logic': {
        const a = conv(ex(x.a), 'bool', x.a, `"${x.op}"`), b = conv(ex(x.b), 'bool', x.b, `"${x.op}"`);
        return R('bool', [[{ iff: 1, ty: I32, a: x.op === 'and' ? flat(b) : O.i32(1), b: x.op === 'and' ? O.i32(0) : flat(b) }]].map(c => [a.parts, c]), a.pre);
      }
      case 'cond': {
        const c = conv(ex(x.c), 'bool', x.c, '"if"'); let a = ex(x.a), b = ex(x.b); if (!F.lib) { const p = dim(x.a), q = dim(x.b); if (Q.known(p)?.hard || Q.known(q)?.hard) { same(p, q, x, 'These two results mix'); b = resize(b, ratio(q, p)); } } if (a.t === 'raw') a = handle(a); if (b.t === 'raw') b = handle(b);
        if (a.t !== b.t) { if (a.t === 'int' && b.t === 'num') a = conv(a, 'num'); else if (b.t === 'int' && a.t === 'num') b = conv(b, 'num'); else if (isColorish(a.t) && isColorish(b.t)) { a = conv(a, 'color'); b = conv(b, 'color'); } else die(`Both results must be the same type: one is ${TYPE_NAMES[a.t]} and the other is ${TYPE_NAMES[b.t]}`, x); }
        const ls = cells(a.t), st = e => [e.pre, e.parts, sets(ls)];
        return R(a.t, gets(ls), [flat(c), { iff: 1, a: st(a), b: st(b) }], { stable: true, kind: a.kind });
      }
      case 'bin': return bin(x);
      case 'within': { const a = ex(x.a), p = toPos(a, x.a), q = x.of ? toPos(ex(x.of), x.of) : F.self !== null ? toPos(selfRaw(), x) : die('"within" needs "of" here, like: Player within 50 of (0, 0)', x); const r = reg(conv(ex(x.r), 'num', x.r, 'A distance')); const d = callLib('dist2', [p, q]); return R('bool', [[d.pre, d.parts, r.parts, r.parts, O.fmul, O.flt]], [r.pre]); }
      case 'spawn': return spawn(x);
      case 'call': return call(x);
      case 'method': return method(x);
    }
    die('internal: cannot compile ' + x.k, x);
  }
  function toPos(e, n) { if (e.t === 'vec') return e; if (e.t === 'entity' || e.t === 'raw') { const r = reg(deref(e)); const l = pairRef(r, PSEUDO.pos).load(); l.pre = [r.pre]; return l; } die(`This needs a position or an object, but this is ${TYPE_NAMES[e.t]}`, n); }
  const AR = { '+': [O.add, O.fadd], '-': [O.sub, O.fsub], '*': [O.mul, O.fmul], '/': [null, O.fdiv] }, CM = { '==': [O.eq, O.feq], '!=': [O.ne, O.fne], '<': [O.lt, O.flt], '>': [O.gt, O.fgt], '<=': [O.le, O.fle], '>=': [O.ge, O.fge] };
  function bin(x) {
    if (F.lib) return binE(x.op, ex(x.a), ex(x.b), x);
    const p = dim(x.a), q = dim(x.b), sum = '+-%'.includes(x.op) || CM[x.op];
    if (!sum) { const e = binE(x.op, ex(x.a), ex(x.b), x), t = '*/'.includes(x.op) ? Q.times(p, q, x.op) : null; return t && !t.bare && t.hard && Q.plain(t) && Math.abs(t.f - 1) > 1e-12 ? resize(e, 1 / t.f) : e; }
    if (x.op !== '%' || p?.hard || q?.hard) { same(p, q, x, x.op === '+' ? "You can't add" : x.op === '-' ? "You can't subtract" : x.op === '%' ? "You can't divide" : "You can't compare"); clear(p, q, x); }
    return binE(x.op, ex(x.a), resize(ex(x.b), ratio(q, p)), x);
  }
  const textOperators = { '==':e=>e, '!=':e=>R('bool', [[e.pre, e.parts, O.eqz]]) };
  function binE(op, a, b, x) {
    // left operand must be evaluated before the right one's setup code runs
    if (b.pre.length && !a.stable) a = reg(a);
    const pre = [a.pre, b.pre].filter(p => p.length);
    if (nominal[a.t] || nominal[b.t]) {
      if (a.t===b.t && ['==','!='].includes(op) && NP[a.t]===1)
        return R('bool',[[a.parts,b.parts,CM[op][wt(a.t)===I32?0:1]]],pre);
      die('Convert '+a.t+' and '+b.t+' explicitly before using '+op,x);
    }
    if (CM[op]) {
      if ((a.t === 'entity' || a.t === 'raw') && (b.t === 'entity' || b.t === 'raw')) { const p = handle(a), q = handle(b); return R('bool', [[p.parts, q.parts, CM[op][0]]], [p.pre, q.pre]); }
      if (a.t === 'text' || b.t === 'text') {
        if (a.t !== b.t) die('Text can only be compared with text',x,null,{code:'E1003',expected:'text',actual:a.t==='text'?b.t:a.t});
        if (!textOperators[op]) defect('Text ordering with "'+op+'" is undefined',x,
          'Use == or != for text. Legacy builds treated this as !=.',{code:'E1001',expected:'== or !=',actual:op});
        return (textOperators[op] || textOperators['!='])(callLib('str_eq', [a, b]));
      }
      if (a.t === 'bool' && b.t === 'bool' || a.t === 'int' && b.t === 'int') return R('bool', [[a.parts, b.parts, CM[op][0]]], pre);
      if (isEnum(a.t) || isEnum(b.t)) {
        if (a.t !== b.t) die(`Cannot compare ${typeLabel(a.t)} with ${typeLabel(b.t)}`, x);
        if (op !== '==' && op !== '!=') die(`Use == or != to compare ${typeLabel(a.t)} values`, x);
        return R('bool', [[a.parts, b.parts, CM[op][0]]], pre);
      }
      a = conv(a, 'num', x.a, 'A comparison'); b = conv(b, 'num', x.b, 'A comparison'); return R('bool', [[a.parts, b.parts, CM[op][1]]], pre);
    }
    if (['&', '|', '<<', '>>'].includes(op)) { a = conv(a, 'int', x.a); b = conv(b, 'int', x.b); return R('int', [[a.parts, b.parts, { '&': O.and, '|': O.or, '<<': O.shl, '>>': O.shru }[op]]], pre); }
    if (op === '+' && (a.t === 'text' || b.t === 'text')) return strOf([{ e: a, node: x }, { e: b, node: x }]);
    if (a.lit !== undefined && b.lit !== undefined && op !== '%') {
      if (a.t === 'int' && b.t === 'int' && op !== '/') return int(foldInt(op,a.lit,b.lit));
      return num({ '+': a.lit+b.lit, '-': a.lit-b.lit, '*': a.lit*b.lit, '/': a.lit/b.lit }[op]);
    }
    if (a.t === 'int' && b.t === 'int' && op !== '/') { if (op === '%') { if (!F.lib) return binE(op, conv(a, 'num'), conv(b, 'num'), x); return R('int', [[a.parts, b.parts, O.rem]], pre); } return R('int', [[a.parts, b.parts, AR[op][0]]], pre); }
    if (a.t === 'int' || a.t === 'bool') a = conv(a, 'num'); if (b.t === 'int' || b.t === 'bool') b = conv(b, 'num');
    if (!FLT.has(a.t) || !FLT.has(b.t)) die(`Can't use "${op}" between ${TYPE_NAMES[a.t]} and ${TYPE_NAMES[b.t]}`, x);
    if (op === '%') { a = reg(a); b = reg(b); return R(a.t, a.parts.map((p, i) => { const q = b.parts[i] ?? b.parts[0]; return [p, p, q, O.fdiv, O.ffloor, q, O.fmul, O.fsub]; }), [a.pre, b.pre]); }
    const f = AR[op][1];
    if (a.t === b.t) return R(a.t, a.parts.map((p, i) => [p, b.parts[i], f]), pre);
    if (a.t === 'num') { a = reg(a); return R(b.t, b.parts.map((q, i) => b.t === 'color' && i === 3 ? q : [a.parts[0], q, f]), [a.pre, b.pre]); }
    if (b.t === 'num') { b = reg(b); return R(a.t, a.parts.map((p, i) => a.t === 'color' && i === 3 ? p : [p, b.parts[0], f]), [a.pre, b.pre]); }
    if (isColorish(a.t) && isColorish(b.t)) return binE(op, conv(a, 'color'), conv(b, 'color'), x);
    die(`Can't use "${op}" between ${TYPE_NAMES[a.t]} and ${TYPE_NAMES[b.t]}`, x);
  }

  // ---------------------------------------------------------------- built-in functions
  const map1 = op => (a, x) => { if (a[0].t === 'int') a[0] = conv(a[0], 'num'); fl(a[0], x); return R(a[0].t, a[0].parts.map(p => [p, op]), a[0].pre); };
  const map2 = op => (a, x) => { let [p, q] = a; if (p.t === 'int' && q.t === 'int') { p = reg(p); q = reg(q); return R('int', [[p.parts, q.parts, p.parts, q.parts, op === O.fmin ? O.lt : O.gt, O.select]], [p.pre, q.pre]); } return lift([p, q], x, (u, v) => [u, v, op]); };
  const fl = (e, x) => { if (!FLT.has(e.t)) die(`"${x.f}" needs numbers, but this is ${TYPE_NAMES[e.t]}`, x); };
  function lift(as, x, f) { // componentwise, scalars spread
    as = as.map(a => a.t === 'int' || a.t === 'bool' ? conv(a, 'num') : a); as.forEach(a => fl(a, x)); if (as.some(a => a.t === 'color') && as.some(a => a.t === 'vec3')) as = as.map(a => a.t === 'vec3' ? conv(a, 'color') : a);
    const t = as.map(a => a.t).reduce((p, q) => NP[q] > NP[p] ? q : p), rs = as.map(reg);
    if (rs.some(r => r.t !== t && r.t !== 'num')) die(`"${x.f}" got values of different sizes`, x);
    return R(t, Array.from({ length: NP[t] }, (_, i) => f(...rs.map(r => r.parts[i] ?? r.parts[0]))), rs.map(r => r.pre));
  }
  const dotE = (a, b) => a.parts.map((p, i) => [p, b.parts[i], O.fmul, i ? O.fadd : []]);
  const cl01 = c => [c, O.f64(0), O.fmax, O.f64(1), O.fmin];
  const B = {
    sqrt: map1(O.fsqrt), abs: map1(O.fabs), floor: map1(O.ffloor), ceil: map1(O.fceil),
    round: (a, x) => lift(a, x, p => [p, O.f64(.5), O.fadd, O.ffloor]), fract: (a, x) => lift(a, x, p => [p, p, O.ffloor, O.fsub]),
    min: map2(O.fmin), max: map2(O.fmax),
    sq: (a, x) => lift(a, x, p => [p, p, O.fmul]), cube: (a, x) => lift(a, x, p => [p, p, O.fmul, p, O.fmul]),
    sign: (a, x) => lift(a, x, p => [p, O.f64(0), O.fgt, p, O.f64(0), O.flt, O.sub, O.toF]),
    clamp: (a, x) => a.length === 1 ? lift(a, x, cl01) : lift(a, x, (p, q, r) => [p, q, O.fmax, r, O.fmin]),
    mix: (a, x) => lift(a, x, (p, q, k) => [p, q, p, O.fsub, k, O.fmul, O.fadd]),
    step: (a, x) => lift(a, x, (e, v) => [v, e, O.fge, O.toF]),
    smoothstep: (a, x) => { const k = reg(lift(a, x, (p, q, v) => cl01([v, p, O.fsub, q, p, O.fsub, O.fdiv]))); return R(k.t, k.parts.map(p => [p, p, O.fmul, O.f64(3), O.f64(2), p, O.fmul, O.fsub, O.fmul]), k.pre); },
    length: (a, x) => { const v = reg(a[0]); if (NP[v.t] < 2) die('"length" needs a position or vector', x); return R('num', [[dotE(v, v), O.fsqrt]], v.pre); },
    dot: (a, x) => { const p = reg(a[0]), q = reg(a[1]); if (p.t !== q.t) die('"dot" needs two vectors of the same size', x); return R('num', [dotE(p, q)], [p.pre, q.pre]); },
    cross: (a, x) => { const p = reg(a[0]), q = reg(a[1]); if (p.t !== q.t || NP[p.t] < 2 || NP[p.t] > 3) die('"cross" needs two directions of the same kind', x); if (p.t === 'vec3') return R('vec3', [[1, 2], [2, 0], [0, 1]].map(([i, j]) => [p.parts[i], q.parts[j], O.fmul, p.parts[j], q.parts[i], O.fmul, O.fsub]), [p.pre, q.pre]); return R('num', [[p.parts[0], q.parts[1], O.fmul, p.parts[1], q.parts[0], O.fmul, O.fsub]], [p.pre, q.pre]); },
    normalize: (a, x) => { const v = reg(a[0]); if (NP[v.t] < 2) die('"normalize" needs a vector', x); const l = tmp(F64); return R(v.t, v.parts.map(p => [p, O.get(l), O.fdiv]), [v.pre, dotE(v, v), O.fsqrt, O.f64(1e-12), O.fmax, O.set(l)]); },
    distance: (a, x) => { const d = callLib('dist2', [toPos(a[0], x), toPos(a[1], x)]); return R('num', [[d.pre, d.parts, O.fsqrt]]); },
    direction: (a, x) => { const p = reg(toPos(a[0], x)), q = reg(toPos(a[1], x)); return B.normalize([R('vec', [0, 1].map(i => [q.parts[i], p.parts[i], O.fsub]), [p.pre, q.pre])], x); },
    angle_to: (a, x) => { const p = reg(toPos(a[0], x)), q = reg(toPos(a[1], x)); return R('num', [[q.parts[1], p.parts[1], O.fsub, q.parts[0], p.parts[0], O.fsub, O.call(imp.atan2)]], [p.pre, q.pre]); },
    angle_of: a => { const p = reg(a[0]); return R('num', [[p.parts[1], p.parts[0], O.call(imp.atan2)]], p.pre); },
    atan2: a => { const [p, q] = a.map(e => conv(e, 'num')); return R('num', [[p.parts, q.parts, O.call(imp.atan2)]], [p.pre, q.pre]); },
    dir: a => { const t = reg(conv(a[0], 'num')); return R('vec', [[t.parts, call0('cos')], [t.parts, call0('sin')]], t.pre); },
    rotate: a => { const v = reg(a[0]), t = reg(conv(a[1], 'num')), c = tmp(F64), s = tmp(F64); return R('vec', [[v.parts[0], O.get(c), O.fmul, v.parts[1], O.get(s), O.fmul, O.fsub], [v.parts[0], O.get(s), O.fmul, v.parts[1], O.get(c), O.fmul, O.fadd]], [v.pre, t.pre, t.parts, call0('cos'), O.set(c), t.parts, call0('sin'), O.set(s)]); },
    exp: (a, x) => lift(a, x, p => [p, O.call(imp.exp)]), ln: (a, x) => lift(a, x, p => [p, O.call(imp.ln)]),
    pow: (a, x) => {
      // Only a literal exponent can be discarded. lift evaluates the base once.
      if (optimize && x.args[1].k === 'num' && a[1].lit === 2) {
        optimizations.squares++;
        return B.sq([a[0]], x);
      }
      return lift(a, x, (p, q) => [p, q, O.call(imp.pow)]);
    },
    int: a => conv(a[0], 'int'), num: a => conv(a[0], 'num'),
    idiv: a => { const [p, q] = a.map(e => conv(e, 'int')); return R('int', [[p.parts, q.parts, O.div]], [p.pre, q.pre]); },
    xor: a => { const [p, q] = a.map(e => conv(e, 'int')); return R('int', [[p.parts, q.parts, O.xor]], [p.pre, q.pre]); },
    imul: a => { const [p, q] = a.map(e => conv(e, 'int')); return R('int', [[p.parts, q.parts, O.mul]], [p.pre, q.pre]); },
    vec: a => { const [p, q] = a.map(e => reg(conv(e, 'num'))); return R('vec', [p.parts[0], q.parts[0]], [p.pre, q.pre], { stable: true }); },
    rgb: (a, x) => ex({ ...x, k: 'tuple', a: x.args }),
    alpha_of: (a) => { const c = reg(conv(a[0], 'color')), k = conv(a[1], 'num'); return R('color', [...c.parts.slice(0, 3), k.parts[0]], [c.pre, k.pre]); },
    random: (a, x) => { const r = callLib('rng', []); if (!a.length) return r; const lo = a.length > 1 ? reg(conv(a[0], 'num', x)) : num(0), hi = reg(conv(a[a.length - 1], 'num', x)); return R('num', [[lo.parts, hi.parts, lo.parts, O.fsub, r.pre, r.parts, O.fmul, O.fadd]], [lo.pre, hi.pre]); },
    chance: (a, x) => { const r = callLib('rng', []), p = conv(a[0], 'num', x); return R('bool', [[r.pre, r.parts, p.parts, O.flt]], p.pre); },
    exists: (a, x) => conv(a[0], 'bool', x),
    saved: (a, x) => { service('storage'); notShared('reads saves'); if (a[0].t !== 'text') die('Write saved("name of the save")', x); return R('bool', [[a[0].parts, O.call(imp.saved)]], a[0].pre); },
    // library-only memory access
    load32: a => R('int', [[a[0].parts, O.ld(0x28, 0)]], a[0].pre), load8: a => R('int', [[a[0].parts, O.ld(0x2d, 0)]], a[0].pre),
    store8: a => ({ t: 'void', pre: [flat(a[0]), flat(a[1]), O.ld(0x3a, 0)], parts: [] }), store32: a => ({ t: 'void', pre: [flat(a[0]), flat(a[1]), O.ld(0x36, 0)], parts: [] }),
    copy: a => ({ t: 'void', pre: [flat(a[0]), flat(a[1]), flat(a[2]), 0xfc, 10, 0, 0], parts: [] }),
    numbers: a => { service('assets'); notShared('reads a file'); return R('int', [[a.map(q => q.parts), O.call(imp.numbers)]], a.map(q => q.pre)); }, // reads a file full of numbers into memory
    call_texts: () => { need_(libraryFns.get('str_moves')); need_(libraryFns.get('str_move')); return { t: 'void', pre: [() => O.call(textsF.i)], parts: [] }; },
    text_stop: a => ({ t: 'void', pre: [ready(a), O.call(imp.past), 0x00], parts: [] }), // no room for a text: the host says so and ends the program
    list_base: () => R('int', [still(() => O.i32(M.pages * 65536))]), // where the memory of the program itself ends
    mem_pages: () => R('int', [[0x3f, 0x00]]), mem_more: a => R('int', [[a[0].parts, 0x40, 0x00]], a[0].pre), // in pieces of 64 KB. -1: no more
    wipe: a => ({ t: 'void', pre: [flat(a[0]), O.i32(0), flat(a[1]), 0xfc, 11, 0], parts: [] }), // so many bytes set to nothing, in one go
    at_slot: a => R('raw', a[0].parts, a[0].pre), as_int: a => R('int', a[0].parts, a[0].pre), as_text: a => R('text', a[0].parts, a[0].pre), slot_of: a => { const d = deref(a[0]); return R('int', d.parts, d.pre); }, handle_int: a => { const h = handle(a[0]); return R('int', h.parts, h.pre); }, as_entity: a => R('entity', a[0].parts, a[0].pre),
  };
  const LIBONLY = new Set(['list_base', 'mem_pages', 'mem_more', 'call_texts', 'text_stop', 'load32', 'load8', 'store8', 'store32', 'copy', 'wipe', 'numbers', 'at_slot', 'slot_of', 'handle_int', 'as_entity', 'as_int', 'as_text']);
  const ARITY = { text_stop: 3, min: 2, max: 2, mix: 3, step: 2, smoothstep: 3, dot: 2, cross: 2, distance: 2, direction: 2, angle_to: 2, atan2: 2, rotate: 2, pow: 2, vec: 2, chance: 1, idiv: 2 };
  E.BUILTINS = Object.keys(B).filter(b => !LIBONLY.has(b)).concat(Object.keys(api));
  const kindArg = (x, i) => { const a = x.args[i]; if (!a || a.k !== 'id' || !kinds.has(a.n)) die(`"${x.f}" needs the name of an object type, like ${x.f}(${[...kinds.keys()][0] || 'Enemy'})`, a || x); return kinds.get(a.n); };
  function hostUnit(e, a, fn, label) {
    const want = label && Q.wants(fn, label), have = want && Q.known(dim(a)); if (!have || !have.hard) return e;
    if (want.deg) { if (!Q.same(have, want)) die(`"${fn}" needs ${label} as an angle, but this is ${Q.name(have)}`, a); return have.d[5] ? resize(e, want.deg) : e; }
    if (!Q.same(have, want)) die(`"${fn}" needs ${label} as ${Q.name(want)}, but this is ${Q.name(have)}`, a);
    return resize(e, ratio(have, want));
  }
  function turning(n, x) { if (TURN.has(n)) for (const a of x.args) { const d = Q.known(dim(a)); if (d?.hard && !d.loose && !Q.plain(d)) die(`"${n}" needs ${n.length === 3 && n !== 'exp' ? 'an angle' : 'a plain number'}, but this is ${Q.name(d)}`, a); } }
  // Evaluate named operands left to right, then assemble ABI slots.
  function argumentsFor(x,labels,build) {
    if(!x.args.some(a=>a.label))return {values:x.args.map(build),nodes:x.args,setup:[]};
    const values=[],nodes=[],setup=[];
    let named=false;
    for(const [index,a] of x.args.entries()){
      if(a.label)named=true;
      else if(named)die('Put positional arguments before named arguments',a);
      const i=a.label ? labels.indexOf(a.label.v) : index;
      if(i<0)die('Unknown argument "'+a.label.v+'" for '+x.f,a.label,'Choose from '+labels.join(', '));
      if(nodes[i])die('Repeated argument "'+labels[i]+'"',a.label||a);
      nodes[i]=a;
      const v=reg(build(a,i));
      setup.push(v.pre);
      values[i]={...v,pre:[]};
    }
    if(labels.some((_,i)=>!nodes[i])||nodes.length!==labels.length)die('Supply every argument of '+x.f,x);
    return {values,nodes,setup};
  }
  function call(x) {
    const n = x.f;
    if ((nominal[n] || n==='raw_value') && !fns.has(n)) {
      if(x.args.length!==1 || x.args[0].label)die(n+' expects one positional value',x);
      const a=ex(x.args[0]);
      if(n==='raw_value'){
        if(!nominal[a.t])die('raw_value needs a nominal value',x);
        return {...a,t:nominal[a.t]};
      }
      return {...conv(a,nominal[n],x.args[0],n),t:n};
    }
    if(x.args.some(a=>a.label) && !standard.has(n) && !fns.has(n) && !F.kind?.fns.has(n))
      die('This call has no named arguments',x);
    if (F.kind?.fns.has(n)) return invoke(F.kind.fns.get(n), x, selfRaw());
    if (!F.lib && standard.has(n)) {
      const { params, result, effect } = api[n];
      if (params.length !== x.args.length) die('"' + n + '" needs ' + params.length + ' arguments', x);
      if (effect) service(effect);
      notShared('uses ' + n + ' on the host');
      const {values:args,setup}=argumentsFor(x,api[n].labels||[],(a,i)=>{
        let value=hostUnit(ex(a,api[n].ids?.[i]||params[i]),a,n,api[n].labels?.[i]);
        const expected=api[n].ids?.[i];
        if(expected && (a.label || nominal[value.t]))value={...conv(value,expected,a,n),t:params[i]};
        return conv(value,params[i],a,n);
      });
      order(args);
      const code = [setup,O.i32(placeOf(x)), ready(args), O.call(standard.get(n))];
      if (result === 'void') return { t: 'void', pre: code, parts: [] };
      if (storage(result) === 'text') F.wild = true; // the host asks for room with text_room
      const c = cell(result);
      return R(result, [c.get], [code,c.set], { stable: true });
    }
    if (!F.lib && foreign.has(n)) {
      const { d, slot } = foreign.get(n);
      if (x.args.length !== d.ps.length) die('"' + n + '" needs ' + d.ps.length + ' arguments', x);
      service(d.k === 'blood' ? 'blood' : 'wasm'); notShared('calls an external Wasm module');
      const args = x.args.map((a, i) => conv(ex(a), d.ps[i].ty, a));
      order(args);
      const pre = [ready(args), O.call(slot)];
      if (!d.ret) return { t: 'void', pre, parts: [] };
      const l = tmp(wt(d.ret));
      return R(d.ret, [O.get(l)], [pre, O.set(l)], { stable: true });
    }
    if (F.lib && n === 'call_clone') { const as = x.args.map(a => conv(ex(a), 'int')); return { t: 'void', pre: [flat(as[1]), flat(as[2]), () => O.call(cloneF.i)], parts: [] }; }
    if (F.lib && /^call_(draw|hit|init|finish)$/.test(n)) { const as = x.args.map(a => conv(ex(a), 'int')); F.wild = true; const T = n.slice(5), ty = M.type(as.slice(1).map(() => I32), []); return { t: 'void', pre: [as.slice(1).map(flat), flat(as[0]), () => O.i32(tables[T]), O.add, 0x11, ...E.wasm.uleb(ty), 0], parts: [] }; }
    if (F.lib && n === 'call_fiber') { F.wild = true; const as = x.args.map(a => conv(ex(a), 'int')); return { t: 'void', pre: [flat(as[1]), flat(as[0]), 0x11, ...E.wasm.uleb(M.type([I32], [])), 0], parts: [] }; }
    if (F.lib && n === 'addr') return R('int', [O.i32((arrays.get(x.args[0].n) || props.get(x.args[0].n)).addr)]);
    { const l = listCall(n, x); if (l) return l; }
    if (n === 'count') { const k = kindArg(x, 0); const e = callLib('count_of', [int(k.id)]); return F.lib ? e : conv(e, 'num'); }
    if (['amount', 'add', 'add_substance'].includes(n) && !(fns.has(n) && !fns.get(n).d.lib)) { const w = n === 'amount' ? 2 : 3; if (x.args.length !== w) die(n === 'amount' ? 'Write amount(Beaker, NaCl)' : `Write ${n}(Beaker, NaCl, 0.1mol)`, x); const s = x.args[1], f = s.k === 'id' ? s.n : s.k === 'str' ? s.v : null; if (f === null || !species.has(f)) die(`No reaction or object here uses ${f ? `"${f}"` : 'that substance'}`, s, species.size ? `Known here: ${[...species.keys()].join(', ')}` : undefined); return callLib(n === 'amount' ? 'amount_of' : 'add_amount', [conv(ex(x.args[0]), 'entity', x.args[0]), int(species.get(f)), ...(w === 3 ? [ex(x.args[2])] : [])]); }
    if (n === 'ph') return callLib('ph_of', [conv(ex(x.args[0] || die('Write ph(Beaker)', x)), 'entity', x.args[0])]);
    if (n === 'nearest') { const k = kindArg(x, 0); const p = x.args[1] ? toPos(ex(x.args[1]), x.args[1]) : toPos(selfRaw(), x); const e = callLib('nearest_of', [int(k.id), p, F.self !== null ? R('int', selfRaw().parts) : int(0)]); return R('raw', e.parts, e.pre, { kind: k }); }
    if (n === 'held' || n === 'pressed' || n === 'released') { service('input'); const a = x.args[0]; if (!a || a.k !== 'id') die(`Write ${n}(space), using the name of a key or an input`, x); const ks = inputs.get(a.n) || [keyId(a.n, a)]; const bit = { held: 1, pressed: 2, released: 4 }[n], ka = arrays.get('keys').addr; return R('bool', [[ks.map((k, i) => [O.i32(0), O.ld(0x28, ka + k * 4), i ? O.or : []]), O.i32(bit), O.and, O.i32(0), O.ne]]); }
    if ((n === 'min' || n === 'max') && x.args.length > 2 && !(fns.has(n) && !fns.get(n).d.lib)) return call({ ...x, args: [{ ...x, args: x.args.slice(0, -1) }, x.args[x.args.length - 1]] });      // the largest of three or more
    if (B[n] && (F.lib || (!LIBONLY.has(n) && !(fns.has(n) && !fns.get(n).d.lib)))) { const as = x.args.map(a=>{
        const peer=x.args.find(other=>other!==a && other.k==='id');
        const v=peer && (lookup(peer.n)||globals.get(peer.n));
        const like=LIKE[n]>1 && v;
        return ex(a,like?.t||'num',like?.dim?.unit||like?.d?.u);
      }); if (!F.lib) { if (LIKE[n] > 1) { const d = x.args.slice(0, LIKE[n]).map(dim), w = d.find(q => q?.hard); if (w) d.forEach((q, i) => { same(w, q, x, `"${n}" mixes`); as[i] = resize(as[i], ratio(q, w)); }); } turning(n, x); } if (ARITY[n] && as.length !== ARITY[n] || (!as.length && !['random', 'call_texts', 'list_base', 'mem_pages'].includes(n))) die(`"${n}" needs ${ARITY[n] || 1} value${(ARITY[n] || 1) > 1 ? 's' : ''}, but got ${as.length}`, x); order(as); return B[n](as, x); }
    const f = (F.lib && libraryFns.get(n)) || fns.get(n); if (!F.lib && f?.d.lib) turning(n, x);
    if (!f || (f.d.lib && !F.lib && n.startsWith('_'))) { const l = [...fns.keys(), ...Object.keys(api)].concat(Object.keys(B), F.kind ? [...F.kind.fns.keys()] : []); const nn = (x.film && near(n, Object.keys(x.film))) || near(n, l); const hint = n === 'acos' ? 'Use atan2(sqrt(max(0.0, 1.0 - c * c)), c) instead of acos(c)' : nn ? `Did you mean ${nn}(...)?` : undefined; die(`There is no function called "${n}"`, x, hint); }
    return invoke(f, x, null);
  }
  // keep left-to-right evaluation when later arguments have setup code
  function order(as) { let later = false; for (let i = as.length - 1; i >= 0; i--) { if (later && !as[i].stable) as[i] = reg(as[i]); if (as[i].pre.length || as[i].effect) later = true; } }

  function need(f, as, x) { // compile a function the first time it is used
    if (F) (F.fx ||= newFx()).calls.push({ f, self: F.callSelf || 'other' }); return need_(f, as, x);
  }
  // Only fully typed scalar leaves without relocations, service calls,
  // captures, diagnostics or layout dependencies can reuse an encoded body.
  function leafKey(f) {
    const d=f.d;
    if (!opt.cache?.functions || f.kind || f.timed || d.lib || d.generic || d.u || constrained(f) ||
        d.b.length!==1 || d.b[0].k!=='return' || !d.b[0].v) return;
    const plain=t=>['int','num','bool'].includes(t) && !enums.has(t) && !structs.has(t) && !kinds.has(t);
    if (!plain(d.ret) || !d.ps.every(p=>plain(p.ty) && !p.u)) return;
    const parts=[d.file || '',d.n,optimize,d.ret,d.ps.map(p=>[p.n,p.ty])];
    function read(x) {
      if (x.k==='id' && d.ps.some(p=>p.n===x.n)) return parts.push('id',x.n);
      if (x.k==='num' && !x.unit && Number.isFinite(x.v)) return parts.push('num',x.v,x.isInt);
      if (x.k==='bool') return parts.push('bool',x.v);
      if (x.k==='neg' || x.k==='not') return parts.push(x.k) && read(x.a);
      if (x.k==='bin' && ['+','-','*','<','>','==','>=','<=','!='].includes(x.op))
        return parts.push(x.op) && read(x.a) && read(x.b);
      return false;
    }
    if (read(d.b[0].v)) return JSON.stringify(parts);
  }
  function need_(f, as, x) {
    if (f.state === 2) return f;
    if (f.state === 1) { if (f.ret === undefined) { if (hasRet(f.d.b)) die(`"${f.n}" calls itself, so say what it returns, like: fn ${f.n}(...) -> num`, f.d.nt || f.d); f.ret = 'void'; } return f; }
    f.state = 1; const d = f.d;
    f.ps = d.ps.map((p, i) => { let t = p.ty ? typ(p.ty, d) : as && as[i] ? { int: 'num', raw: 'entity' }[as[i].t] || as[i].t : 'num', kind = p.ty ? kinds.get(p.ty) : as?.[i]?.kind; return { n: p.n, t, u: p.u, kind: p.ty ? kind : null }; });
    f.ret = d.ret ? typ(d.ret, d) : hasRet(d.b) ? undefined : 'void';
    if (f.timed && constrained(f)) die('A function with range checks or a loop budget cannot wait', d);
    if (f.timed) { if (d.ret || hasRet(d.b)) die(`"${f.n}" waits, so it can't return a value`, d.nt || d); f.fib = fiberFn(f.n, d.b, f.kind, f.ps, d); f.fx = f.fib.fx; f.ret = 'void'; f.state = 2; return f; }
    const wp = f.kind ? [I32] : []; for (const p of f.ps) for (let i = 0; i < npOf(p.t); i++) wp.push(wtOf(p.t));
    begin(f.n, wp, f.ret && f.ret !== 'void' ? Array(npOf(f.ret)).fill(wtOf(f.ret)) : [], { kind: f.kind, self: f.kind ? 0 : null, lib: d.lib, ret: f, node: d });
    F.fx = f.fx = newFx(); f.f = F.f;
    const key=leafKey(f), reuse=key && opt.cache.functions.get(key);
    if (reuse) {
      f.f.encoded=reuse;
      opt.reuse.functions++;
      end(); f.state=2; return f;
    }
    const warningCount=warnings.length;
    if (scratchOwners.has(d)) emit(O.i32(scratchBase),O.i32(0),O.i32(scratchOwners.get(d)),0xfc,11,0);
    let li = f.kind ? 1 : 0; for (const p of f.ps) { const s = Array.from({ length: npOf(p.t) }, () => { const l = li++; if (storage(p.t) !== 'text') return { get: O.get(l), set: O.set(l) }; const c = textCell(l); F.textParams.push(c); return c; }); const v = localVar(p.t, s, p.kind); v.dim = declared(p); F.scopes[0].set(p.n, v); }
    for (const p of d.ps) {
      if (!p.bounds) continue;
      const v = lookup(p.n), [lo, hi] = p.bounds, value = v.ref().load().parts;
      emit(value, O.i32(lo), O.lt, value, O.i32(hi), O.ge, O.or, { iff: 1,
        a: violation(d, '"' + d.n + '" needs ' + p.n + ' in ' + lo + '..' + hi) });
      if (!written.has(p)) v.range = [lo, hi - 1];
    }
    if (d.budget != null) {
      const counter = tmp(I32);
      emit(O.i32(d.budget), O.set(counter));
      F.limit = { counter, fail: violation(d, '"' + d.n + '" exceeded its loop budget of ' + d.budget) };
    }
    body(d.b);
    if (f.ret === undefined) f.ret = 'void';
    if (f.ret !== 'void') {
      F.f.rs = Array(npOf(f.ret)).fill(wtOf(f.ret));
      if (missingValue(d)) emit(F.f.rs.map(t=>t===F64 ? O.f64(0) : O.i32(0)));
      else emit(0x00); // Wasm unreachable. The validator cannot infer exhaustive branches.
    }
    if (key && warnings.length===warningCount && !f.fx.calls.length && !f.fx.services.size && !f.fx.r.size && !f.fx.w.size) {
      f.f.remember=bytes=>{
        const table=opt.cache.functions;
        if (table.size>=1024) table.delete(table.keys().next().value);
        table.set(key,bytes);
      };
    }
    end(); f.state = 2; return f;
  }
  function hasRet(b) {
    return Array.isArray(b) && b.some(s => (s.k==='return' && s.v) || hasRet(s.b) ||
      (s.k==='if' && hasRet(s.a)) || (s.k==='match' && s.arms.some(a=>hasRet(a.blk))));
  }
  // Each possible exit carries one witness. A loop consumes only its own
  // break/continue exits. An empty set means return-with-value or divergence.
  function exits(block, start) {
    const out = {next:start};
    function merge(paths) {
      for (const [k,v] of Object.entries(paths)) if (v) out[k] ||= v;
    }
    for (const s of block || []) {
      if (!out.next) break;
      if (s.k==='return') {
        delete out.next;
        if (!s.v) out.empty ||= s;
      } else if (s.k==='break' || s.k==='continue') {
        delete out.next;
        out[s.k] ||= s;
      } else if (s.k==='if') {
        delete out.next;
        if (s.c.k!=='bool' || s.c.v) merge(exits(s.a,s));
        if (s.c.k!=='bool' || !s.c.v) merge(exits(s.b,s));
      } else if (s.k==='match') {
        // matchExprCode checks exhaustiveness and patterns during lowering.
        if (s.arms.length) delete out.next;
        for (const arm of s.arms) {
          merge(exits(arm.blk,arm.t));
          if (arm.pat.wild) break;
        }
      } else if (s.k==='while' || s.k==='for' || s.k==='each') {
        const forever = s.k==='while' && s.c.k==='bool' && s.c.v;
        const fixed = s.k==='for' && [s.a,s.z].every(n=>n.k==='num' && n.isInt && (n.v|0)===n.v);
        if ((s.k==='while' && s.c.k==='bool' && !s.c.v) || (fixed && s.a.v>=s.z.v)) continue;
        const inner = exits(s.b,s);
        if (inner.empty) out.empty ||= inner.empty;
        delete out.next;
        if (inner.break) out.next=inner.break;
        else if (!forever && (!fixed || inner.next || inner.continue)) out.next=s;
      } else if (s.k==='background' && !isTimed(s.b)) {
        delete out.next;
        merge(exits(s.b,s));
      }
    }
    return out;
  }
  function missingValue(d) {
    const paths = exits(d.b,d.close || d);
    const at = paths.empty || paths.next;
    if (!at) return false;
    const t=d.resultToken || d.nt || d, expected=d.u || d.ret || 'a value';
    const details={code:'E1101',expected,actual:'void',related:[{s:t.s,e:t.e,line:t.line,message:'Result of '+d.n}]};
    const report = paths.empty ? die : defect;
    report('"'+d.n+'" can return without a value',at,'Return '+expected+' on this path or add a final return.',details);
    return true; // only the explicitly selected legacy edition can fall through
  }
  const localVar = (t, s, kind) => ({ t, kind, ref: () => ({ t, kind, pre: [], load: () => R(t, gets(s), [], { kind }), store: e => [e.pre, e.parts, sets(s)] }) });
  const frameVar = (t, off, kind) => ({ t, kind, ref: () => ({ t, kind, pre: [], load: () => { const e = loadAt(t, O.get(F.fp), off); e.kind = kind; return e; }, store: e => storeAt(t, O.get(F.fp), off, e) }) });
  function declare(n, t, kind, node) { let v; if (F.timed) { const c = npOf(t); if (F.blocks && t === 'text') { F.textTop--; F.texts.push(F.textTop); if (F.slotTop > F.textTop) die('This timed code has too many variables. Move part of it into its own animation', node); v = frameVar(t, F.textTop * 8, kind); F.scopes[F.scopes.length - 1].set(n, v); return v; } if (t === 'text') F.texts.push(F.slotTop); if (F.slotTop + c > F.textTop) die('This timed code has too many variables. Move part of it into its own animation', node); v = frameVar(t, F.slotTop * 8, kind); F.slotTop += c; } else v = localVar(t, cells(t), kind); F.scopes[F.scopes.length - 1].set(n, v); return v; }

  function invoke(f, x, self) {
    const missing = f.d.ps.filter((p,i) => x.args.some(a=>a.label) ?
      i >= x.args.filter(a=>!a.label).length && !x.args.some(a=>a.label?.v===p.n) : i >= x.args.length);
    if (missing[0]?.defaultValue) x={...x,args:x.args.concat(missing.filter(p=>p.defaultValue).map(p=>
      x.args.some(a=>a.label) ? {...p.defaultValue,label:{...p.defaultValue,v:p.n}} : p.defaultValue))};
    const {values:as,nodes,setup}=argumentsFor(x,f.d.ps.map(p=>p.n),(a,i)=>fit(ex(a,f.d.ps[i]?.ty===f.d.generic?undefined:f.d.ps[i]?.ty,f.d.ps[i]?.u),a,declared(f.d.ps[i]),`"${f.d.ps[i]?.n}"`)); if (as.length !== f.d.ps.length) die(`"${f.n}" needs ${f.d.ps.length} value${f.d.ps.length === 1 ? '' : 's'}, but got ${as.length}`, x);
    if (f.d.generic) {
      const d=f.d, matches=as.filter((v,i)=>d.ps[i].ty===d.generic);
      const t=matches[0].t;
      if (!['num','int','bool','text','vec','vec3','color'].includes(t) || matches.some(v=>v.t!==t))
        die('Generic arguments must have the same type (numbers, booleans, text, vectors or colors)',x);
      const variants=f.variants ||= new Map();
      if (!variants.has(t)) {
        const name=d.n+'<'+t+'>';
        const spec=mkfn({...d,n:name,generic:undefined,ret:d.ret===d.generic?t:d.ret,
          ps:d.ps.map(p=>p.ty===d.generic?{...p,ty:t}:p)},null);
        variants.set(t,spec); allFns.push(spec); optimizations.specialized++;
      }
      f=variants.get(t);
    }
    order(as); F.callSelf = self?.whose; need(f, as, x); F.callSelf = null; const cs = as.map((a, i) => conv(a, f.ps[i].t, nodes[i], `"${f.ps[i].n}"`));
    f.d.ps.forEach((p, i) => {
      if (p.bounds && cs[i].lit !== undefined && (cs[i].lit < p.bounds[0] || cs[i].lit >= p.bounds[1]))
        die('"' + f.n + '" needs ' + p.n + ' in ' + p.bounds.join('..'), nodes[i]);
    });
    if (f.timed) {
      if(setup.length)cs[0].pre=[setup,cs[0].pre];
      return startFiber(f.fib,self,f.ps,cs,x);
    }
    const pre = [self ? flat(self) : [], setup, ready(cs), () => O.call(f.f.i)];
    if (f.ret === 'void' || !f.ret) return { t: 'void', pre, parts: [] };
    const ls = cells(f.ret); return R(f.ret, gets(ls), [pre, sets(ls)], { stable: true });
  }
  function method(x) {
    const o = ex(x.o); if (o.t !== 'entity' && o.t !== 'raw') die(`Only objects can do "${x.f}()"`, x);
    const raw = reg(deref(o)); let c = [...kinds.values()].filter(k => k.fns.has(x.f)); if (o.kind) c = c.filter(k => k === o.kind);
    if (!c.length) { const l = (o.kind ? [o.kind] : [...kinds.values()]).flatMap(k => [...k.fns.keys()]), nn = near(x.f, l); die(o.kind ? `${o.kind.n} can't "${x.f}"` : `No object has a function called "${x.f}"`, x, nn ? `Did you mean ${nn}()?` : undefined); }
    const kc = [raw.parts, O.i32(2), O.shl, O.ld(0x28, props.get('kind').addr)]; const pre = [raw.pre]; let ls = null, rt = 'void';
    for (const k of c) { const r = invoke(k.fns.get(x.f), x, raw); if (r.t !== 'void') { rt = r.t; ls ||= cells(rt); } pre.push(kc, O.i32(k.id), O.eq, { iff: 1, a: [r.pre, r.parts, r.t !== 'void' ? sets(ls) : []] }); }
    return R(rt, ls ? gets(ls) : [], pre, { stable: true });
  }
  function assignWith(raw, k, w) { for (const a of w || []) { const p = PSEUDO[a.n] ? pairRef(raw, PSEUDO[a.n]) : props.has(a.n) && (props.get(a.n).base || k.own.has(a.n)) ? propRef(raw, props.get(a.n)) : die(`${k.n} has no property called "${a.n}"`, a.t, near(a.n, [...k.own.keys()]) ? `Did you mean "${near(a.n, [...k.own.keys()])}"?` : undefined); emit(p.store(conv(ex(a.v), p.t, a.v, `"${a.n}"`))); } }
  function getKind(n, t) { return kinds.get(n) || die(`There is no object called "${n}"`, t, near(n, kinds.keys()) ? `Did you mean "${near(n, kinds.keys())}"?` : undefined); }
  function spawnCode(k, atCode, w, node) { // emits, returns stable raw
    const i = tmp(I32); const raw = R('raw', [O.get(i)], [], { stable: true, kind: k });
    F.wild = true; emit(flat(callLib('ent_new', [int(k.id)])), O.set(i), O.get(i), () => O.call(k.init.i));
    atCode?.(raw); assignWith(raw, k, w); emit(O.get(i), () => O.call(k.finish.i)); return raw;
  }
  function spawn(x) {
    const k = getKind(x.kind, x.kt); const pre = sub(() => { const at = x.at ? hold(toPos(ex(x.at), x.at)) : null; x._raw = spawnCode(k, r => { if (at) { emit(pairRef(r, PSEUDO.pos).store(at)); } else if (F.self !== null) emit(pairRef(r, PSEUDO.pos).store(pairRef(selfRaw(), PSEUDO.pos).load())); markSite(r, x); }, x.w, x); });
    return R('raw', x._raw.parts, pre, { stable: true, kind: k });
  }
  const sites = []; function markSite(r, x) { if (x.atS === undefined || x.lib || !x.atE) return; const id = sites.length + 1; const s = x.r ? { s: x.r.atS, e: x.r.atE } : { s: x.atS, e: x.atE }; sites.push(s); emit(propRef(r, props.get('site')).store(int(id))); }

  // ================================================================ fibers (code that waits)
  const waits = new Map(), shape = b => { let h = 5381; const s = JSON.stringify(b, (k, v) => k === 'line' || k === 's' || k === 'e' || k === 'nt' || k === 'kt' || k === 'lib' || k === 'file' || k === 'hid' || k[0] === '_' || k.startsWith('at') && typeof v === 'number' || typeof v === 'number' ? undefined : v); for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) + s.charCodeAt(i) | 0; return (h >>> 0).toString(36); };
  function fiberFn(name, b, kind, ps, node) {
    begin('fiber ' + name, [I32], [], { kind, timed: true, node }); const f = F.f; f.fx = F.fx = newFx(); F.slot = 0; F.textTop = SLOTS; F.texts = []; waits.set(f, { key: name.replace(/\d+/g, '') + ' ' + shape(b), texts: F.texts });
    F.fp = tmp(I32); F.pc = tmp(I32); F.L = label(); if (kind) F.self = tmp(I32);
    for (const p of ps || []) declare(p.n, p.t, p.kind, node).dim = declared(p);
    F.blocks = [[]]; F.cur = F.blocks[0]; body(b); emit(call0f('fiber_end', O.get(0)), closeTexts(), O.ret);
    const N = F.blocks.length, Ls = F.blocks.map(label); let c = [O.get(F.pc), { table: Ls }];
    for (let i = 0; i < N; i++) c = [{ blk: 'block', L: Ls[i], body: c }, F.blocks[i]];
    const A = n => arrays.get(n).addr;
    f.code = [O.get(0), O.i32(FRAME), O.mul, O.i32(A('fib_frame')), O.add, O.set(F.fp), O.get(0), O.i32(2), O.shl, O.ld(0x28, A('fib_pc')), O.set(F.pc),
      kind ? [O.get(0), O.i32(2), O.shl, O.ld(0x28, A('fib_self')), O.i32(0xffff), O.and, O.set(F.self)] : [], { blk: 'loop', L: F.L, body: c }];
    end(); return f;
  }
  const call0f = (n, ...a) => [a, call0(n)];
  const newBlock = () => { F.blocks.push([]); return F.blocks.length - 1; };
  const jump = k => [O.i32(k), O.set(F.pc), { br: F.L }];
  const open = k => { F.cur = F.blocks[k]; };
  const yieldTo = k => [O.get(0), O.i32(2), O.shl, O.i32(k), O.ld(0x36, arrays.get('fib_pc').addr), closeTexts(), O.ret];
  const wakeAt = c => [O.get(0), O.i32(3), O.shl, c, O.ld(0x39, arrays.get('fib_wake').addr)];
  function startFiber(fib, self, ps, cs, x) { // returns void expr; caller joins if it is itself timed
    const s = tmp(I32), slot = M.slot(fib), pre = []; const hs = self ? handle(self) : null; const vals = cs.map(reg); vals.forEach(v => pre.push(v.pre));
    pre.push(O.i32(slot), hs ? flat(hs) : O.i32(0), F.timed && !F.bg ? O.get(0) : O.i32(-1), call0('fiber_new'), O.set(s));
    let off = 0; const base = [O.get(s), O.i32(FRAME), O.mul]; vals.forEach((v, i) => { pre.push(storeAt(ps[i].t, base, arrays.get('fib_frame').addr + off * 8, R(v.t, v.parts))); off += NP[ps[i].t]; });
    pre.push(O.get(s), call0('fiber_run')); return { t: 'void', pre, parts: [], fiber: true };
  }
  function join() { const k = newBlock(); emit(O.get(0), call0('fiber_wait'), { iff: 1, a: yieldTo(k) }, jump(k)); open(k); }

  // ================================================================ statements
  function matchExprCode(x, needValue) {
    const val = reg(ex(x.v));
    if (!isEnum(val.t) && val.t !== 'int') die(`"match" expects an enum or int, got ${typeLabel(val.t)}`, x.v);
    const ed = isEnum(val.t) ? enums.get(enumNameOf(val.t)) : null;
    const seen = new Set(); let hasWild = false;
    const compiledArms = [];
    for (const arm of x.arms) {
      if (needValue && arm.blk) die('Each arm of a match expression must return a value',arm.t,'Use a value after =>',{code:'E1101'});
      let tag = null;
      if (arm.pat.wild) {
        if (hasWild) die('Duplicate "_" arm in match', arm.t);
        hasWild = true;
      } else if (ed) {
        if (arm.pat.enumName && arm.pat.enumName !== ed.n) die(`Expected variant of "${ed.n}", got "${arm.pat.enumName}.${arm.pat.variant}"`, arm.pat.t);
        if (!ed.variants.has(arm.pat.variant)) die(`Enum "${ed.n}" has no variant "${arm.pat.variant}"`, arm.pat.t, `It has: ${[...ed.variants.keys()].join(', ')}`);
        if (seen.has(arm.pat.variant)) die(`Duplicate arm "${ed.n}.${arm.pat.variant}" in match`, arm.pat.t);
        seen.add(arm.pat.variant);
        tag = ed.variants.get(arm.pat.variant);
      } else die('Match patterns on ints must use "_"', arm.pat.t);
      compiledArms.push({ arm, tag });
    }
    if (ed && !hasWild) {
      const missing = [...ed.variants.keys()].filter(k => !seen.has(k));
      if (missing.length) die(`Non-exhaustive match on "${ed.n}": missing ${missing.map(m => ed.n + '.' + m).join(', ')}`, x);
    }
    const buildArm = (arm, ls, rtRef) => sub(() => {
      if (arm.blk) body(arm.blk);
      else if (needValue) {
        let e = ex(arm.expr);
        if (!rtRef.t) { rtRef.t = e.t; ls.push(...cells(e.t)); }
        else e = conv(e, rtRef.t, arm.expr, 'This match arm');
        emit(e.pre, e.parts, sets(ls));
      } else st({ k: 'do', v: arm.expr, line: arm.t.line, file: arm.t.file });
    });
    const ls = [], rtRef = { t: null };
    let chain = [];
    for (let i = compiledArms.length - 1; i >= 0; i--) {
      const { arm, tag } = compiledArms[i];
      const code = buildArm(arm, ls, rtRef);
      if (tag === null) chain = code;
      else chain = [val.parts, O.i32(tag), O.eq, { iff: 1, a: code, b: chain.length ? chain : null }];
    }
    if (needValue) {
      if (!rtRef.t) die('This match does not produce a value', x);
      return R(rtRef.t, gets(ls), [val.pre, chain], { stable: true });
    }
    emit(val.pre, chain);
  }
  // Only consecutive loops over exactly the same proven interval. Every
  // load and store names the current element. No carried dependencies,
  // user calls, trapping integer division, budgets, or waiting code.
  function fusible(loop) {
    if (loop.k!=='for' || !fixedLocal(loop) || loop.by || !loop.a?.isInt || !loop.z?.isInt || loop.a.unit || loop.z.unit ||
        loop.a.v<0 || loop.a.v>=loop.z.v || loop.b.length!==1) return false;
    const indexed=x=>x?.k==='index' && x.o.k==='id' && x.i.k==='id' && x.i.n===loop.n &&
      arrays.get(x.o.n)?.t==='num' && arrays.get(x.o.n).len>=loop.z.v;
    const pure=x=>indexed(x) || x.k==='num' && !x.unit ||
      x.k==='bin' && ['+','-','*','/'].includes(x.op) &&
      (x.op!=='/' || x.b.k==='num' && !x.b.isInt && x.b.v!==0) && pure(x.a) && pure(x.b);
    const s=loop.b[0];
    return s.k==='set' && s.op==='=' && indexed(s.l) && pure(s.v);
  }
  function body(b) { scoped(()=>{
    if (!optimize || F.lib || F.timed || F.limit || F.share || sharedObservers || b.length<2) return b.forEach(st);
    for (let i=0;i<b.length;i++) {
      let x=b[i];
      if (fusible(x)) while (i+1<b.length && fusible(b[i+1])) {
        const y=b[i+1];
        if (x.n!==y.n || x.a.v!==y.a.v || x.z.v!==y.z.v) break;
        x={...x,b:x.b.concat(y.b)};
        locals.add(x);
        i++; optimizations.fused++;
      }
      st(x);
    }
  }); }
  const nested = b => sub(() => body(b));
  function st(x) { // what a statement held on the way is free again after it. A "let" stays until its block ends
    const c = F, held = c.textAt;
    c.at = x;
    statement(x);
    if (x.k !== 'let') c.textAt = held;
  }
  function statement(x) {
    if (F.timed && isTimed(x)) {
      if (['wait', 'until', 'tween'].includes(x.k)) service('clock');
      if (x.d) needTime(x.d);
      return timedStmt(x);
    }
    switch (x.k) {
      case 'let': {
        if (x.v.k === 'struct_lit' || (x.ty && structs.has(x.ty))) {
          const e = ex(x.v);
          const sdef = x.ty ? structs.get(x.ty) : e.struct;
          if (!sdef || e.t !== 'struct:' + sdef.n) die(`"${x.n}" needs ${x.ty || 'a struct'}, but got ${typeLabel(e.t)}`, x.v);
          emit(e.pre);
          const fields = new Map();
          for (const f of sdef.fields) {
            const ft = typ(f.ty, f.t);
            const fv = declare(x.n + '__' + f.n, ft, null, x);
            emit(fv.ref().store(e.vals.get(f.n)));
            fields.set(f.n, fv);
          }
          F.scopes[F.scopes.length - 1].set(x.n, { t: 'struct:' + sdef.n, struct: sdef, fields, ref: () => die(`Use a field like ${x.n}.${sdef.fields[0]?.n || 'x'}`, x) });
          return;
        }
        const u = declared(x);
        let e = fit(ex(x.v,x.ty,x.u), x.v, u, `"${x.n}"`), t = x.ty ? typ(x.ty, x) : e.t;
        if (t === 'void') die(`"${x.n}" needs a value`, x);
        if (t === 'int' && !F.lib && !x.ty) t = 'num';
        const kind = x.ty ? kinds.get(x.ty) : e.kind;
        if (t === 'raw') t = F.timed ? 'entity' : 'raw';
        const fixedInt = !F.lib && !F.timed && fixedLocal(x) && e.t === 'int';
        // Read the range before the local shadows a name in its initializer.
        const wr = fixedInt && !u && range(x.v);
        let w = null;
        if (t === 'num' && fixedInt) {
          const l = tmp(I32);
          emit(flat(e), O.set(l));
          e = w = R('int', [O.get(l)], [], { stable: true });
        }
        e = conv(e, t, x.v, `"${x.n}"`);
        const v = declare(x.n, t, kind, x);
        if (!F.lib) v.dim = u || Q.known(dim(x.v));
        if (w) v.whole = w;
        if (wr && (w || t === 'int')) v.range = wr;
        emit(v.ref().store(e)); return;
      }
      case 'match': matchExprCode(x, false); return;
      case 'set': {
        if (x.op === '=' && x.l.k === 'index' && x.l.o.k === 'id' && structArrays.has(x.l.o.n)) {
          const sa = structArrays.get(x.l.o.n), e = ex(x.v);
          if (e.t !== 'struct:' + sa.s.n) die(`Expected ${sa.s.n}, got ${typeLabel(e.t)}`, x.v);
          emit(e.pre);
          const idx = reg(conv(ex(x.l.i), 'int', x.l.i, 'An array position'));
          emit(idx.pre);
          for (const f of sa.s.fields) {
            const cname = sa.cols.get(f.n);
            const r = ref({ k: 'index', o: { k: 'id', n: cname, line: x.line, file: x.file }, i: { k: 'num', v: 0, isInt: true, line: x.line, file: x.file }, line: x.line, file: x.file });
            const arr = arrays.get(cname), es = elSize(arr.t), sh = Math.log2(es);
            const ad = tmp(I32);
            const guard = [idx.parts, O.i32(arr.len), O.geu, { iff: 1, a: [O.i32(lineOf(x)), idx.parts, O.i32(arr.len), O.call(imp.past)] }];
            emit(guard, idx.parts, Number.isInteger(sh) ? [O.i32(sh), O.shl] : [O.i32(es), O.mul], O.set(ad), storeAt(arr.t, O.get(ad), arr.addr, e.vals.get(f.n)));
          }
          return;
        }
        if (x.op === '=' && x.l.k === 'id' && (structGlobals.has(x.l.n) || lookup(x.l.n)?.struct)) {
          const target = structGlobals.get(x.l.n) || lookup(x.l.n);
          const sdef = target.s || target.struct, e = ex(x.v);
          if (e.t !== 'struct:' + sdef.n) die(`Expected ${sdef.n}, got ${typeLabel(e.t)}`, x.v);
          emit(e.pre);
          for (const f of sdef.fields) {
            const fr = structGlobals.has(x.l.n) ? globalRef(target.fields.get(f.n)) : target.fields.get(f.n).ref();
            emit(fr.store(e.vals.get(f.n)));
          }
          return;
        }
        return assign(x);
      }
      case 'if': { const c = conv(ex(x.c), 'bool', x.c, '"if"'); emit(flat(c), { iff: 1, a: nested(x.a), b: x.b ? nested(x.b) : null }); return; }
      case 'while': {
        const L = label(), B0 = label();
        F.loops.push({ brk: () => ({ br: B0 }), cont: () => ({ br: L }) });
        const loop = sub(() => {
          const c = conv(ex(x.c), 'bool', x.c, '"while"');
          if (!(x.c.k === 'bool' && x.c.v)) emit(flat(c), O.eqz, { br: B0, cond: true });
          emit(charge(), !F.lib && ends(x) ? [] : guard(x));
          body(x.b);
          emit({ br: L });
        });
        F.loops.pop();
        const slow = { blk: 'block', L: B0, body: [{ blk: 'loop', L, body: loop }] };
        emit(optimize ? stridedStores(x, slow) : slow);
        return;
      }
      case 'for': if (optimize && pairSearch(x)) return; return scoped(() => {
        let a = ex(x.a), z = ex(x.z), by = x.by ? ex(x.by) : null; const T = [a, z, by].every(e => !e || e.t === 'int' || (e.lit !== undefined && Number.isInteger(e.lit))) || (a.t === 'int' && !by && !F.lib) ? 'int' : F.lib || a.t !== 'int' || by ? 'num' : 'int';
        z = z.t === 'num' && T === 'int' && z.lit === undefined ? R('int', [[z.parts, O.fceil, O.toI]], z.pre) : z;
        const known = T === 'int' && !F.lib && !by && fixedLocal(x);
        const first = known && range(x.a), last = known && range(x.z);
        const parent = F.repeat;
        // Check the binding before the induction variable can shadow it.
        const invariant = parent?.child === x && z.t === 'int' && !z.pre.length &&
          (x.z.k === 'num' || (x.z.k === 'id' && x.z.n !== parent.counter && lookup(x.z.n)?.t === 'int'));
        const v = declare(x.n, T, null, x), vr = v.ref();
        if (first && last) v.range = [first[0], Math.max(first[0], last[1] - 1)];
        const initial = [vr.store(conv(a, T, x.a, 'A range'))];
        emit(initial);
        const zr = hold(conv(z, T, x.z, 'A range')), br = by ? hold(conv(by, T, x.by, 'A range')) : T === 'int' ? int(1) : num(1);
        const Lo = label(), Br = label(), Co = label(); F.loops.push({ brk: () => ({ br: Br }), cont: () => ({ br: Co }) });
        // Specialize a small, fixed outer loop before compiling any dependent
        // inner bounds. Only expand two levels of straight-line arithmetic.
        if (first && last && first[0] >= last[1] && !F.timed && simpleBlock(x.b, 40)) {
          // Still type-check an empty loop and diagnose bad calls.
          const prev = bounds[F.f.name];
          bounds[F.f.name] = { proved: 0, checked: 0 };
          nested(x.b);
          if (prev) bounds[F.f.name] = prev; else delete bounds[F.f.name];
          F.loops.pop();
          return;
        }
        const count = first && last && first[0] === first[1] && last[0] === last[1] ? last[0] - first[0] : 0;
        const expand = !F.timed && !F.share && count > 0 && count <= 8;
        if (expand && !F.limit && x.b.length === 1 && x.b[0].k === 'for' && simpleBlock(x.b[0].b, 24)) {
          optimizations.unrolled++;
          for (let i = first[0]; i < last[0]; i++) {
            v.range = [i, i];
            emit(vr.store(int(i)), nested(x.b));
          }
          F.loops.pop();
          return;
        }
        // Prefer the innermost useful range test. A dynamic outer count
        // should not prevent hoisting checks from the loop doing the work.
        const outer = F.versioning;
        if (first && first[0] >= 0 && !last && !F.share && !F.timed &&
            !(x.b.length === 1 && byteWrite(x.b[0], x.n))) {
          F.versioning = v.proof = { length: Infinity, checks: new Set(), nested: false };
        }
        const neighbors = opt.neighborhoods !== false && !sharedObservers;
        if ((opt.simd || nativeLoops || neighbors) && first && first[0] >= 0 && !expand && !F.share && !F.timed &&
            !F.limit && simpleBlock(x.b, 24)) {
          v.lanes = { first:F.nl, setup:new Set(), addresses:new Map(), length:Infinity,
            neighbors, native:!!nativeLoops, low:first[0], streams:new Map() };
        }
        const zeroStart = first && x.a.k === 'num' && x.a.v === 0;
        const repeat = (opt.simd || nativeLoops) && zeroStart && !expand && !F.share && !F.timed && !F.limit &&
          x.b.length === 1 && x.b[0].k === 'for' && { child:x.b[0], counter:x.n, turns:zr.parts, vr };
        F.repeat = repeat;
        const step = { blk: 'block', L: Co, body: [charge(), nested(x.b)] };
        F.repeat = parent;
        F.versioning = outer;
        if (v.proof?.nested && outer) outer.nested = true;
        const loop = { blk: 'block', L: Br, body: [{ blk: 'loop', L: Lo, body: [
          vr.load().parts, zr.parts, T === 'int' ? O.ge : O.fge, { br: Br, cond: true }, step,
          vr.store(R(T, [[vr.load().parts, br.parts, T === 'int' ? O.add : O.fadd]])), { br: Lo }
        ] }] };
        if (expand && simpleBlock(x.b, 40)) {
          optimizations.unrolled++;
          emit({ blk: 'block', L: Br, body: Array.from({ length: count }, (_, n) => [vr.store(int(first[0] + n)), step]) });
        } else {
          const shifted = v.lanes?.shifted;
          const block = v.lanes && (shifted ? neighbors : opt.simd || nativeLoops) &&
            E.wasm.doubleBlock(step.body, F.f, v.lanes, optimizations);
          if (shifted && !block) decision(x,'neighborhood','original',
            neighbors ? 'dependency, effect or unproven offset' : 'disabled or shared target');
          const canTile = !shifted && invariant && zeroStart && block && block.values.length <= 24 && block.offsets.length <= 4;
          const packed = block && (nativeLoops ? nativePrefix(v,zr,block,canTile && parent,z) :
            shifted ? neighborhood(x,v,zr,block) : vectorPrefix(v,zr,block));
          if (repeat?.prefix) emit(repeat.prefix);
          if (packed) {
            if (canTile && !nativeLoops) {
              const cursor = tmp(I32);
              parent.prefix = tilePrefix(block, cursor, z.parts, parent.turns);
              initial[0] = vr.store(R('int', [O.get(cursor)]));
            }
            if (outer) outer.nested = true;
            emit(packed, loop);
          } else if (v.proof?.checks.size && !v.proof.nested) {
            if (outer) outer.nested = true;
            optimizations.hoisted += v.proof.checks.size;
            emit(zr.parts, O.i32(v.proof.length), O.leu, { iff: 1,
              a: [withoutChecks(loop, v.proof.checks)], b: [loop] });
          } else emit(optimize ? orderedGroups(x, loop) || bulkStores(x, v, zr, loop) : loop);
        }
        F.loops.pop();
      });
      case 'each': return each(x);
      case 'together': return together(x.x, x);
      case 'break': case 'continue': { const l = F.loops[F.loops.length - 1]; if (!l) die(`"${x.k}" only works inside a loop`, x); emit(x.k === 'break' ? l.brk() : l.cont()); return; }
      case 'return': {
        if (F.timed) { if (x.v) die('Code that waits cannot return a value', x); emit(call0f('fiber_end', O.get(0)), closeTexts(), O.ret); return; }
        if (!x.v && F.ret && F.ret.ret !== 'void') { emit(0x00); return; }
        if (x.v) { if (!F.ret || typeof F.ret !== 'object') die('Nothing is waiting for this value here. Use "return" on its own', x); let e = fit(ex(x.v,F.ret.ret,F.ret.d.u), x.v, declared(F.ret.d), 'This return'); if (F.ret.ret === undefined) F.ret.ret = { int: F.lib ? 'int' : 'num', raw: 'entity' }[e.t] || e.t; e = conv(e, F.ret.ret, x.v, 'This return'); F.f.rs = Array(npOf(F.ret.ret)).fill(wtOf(F.ret.ret)); emit(flat(e)); } emit(closeTexts(), O.ret); return;
      }
      case 'do': { const e = ex(x.v); emit(e.pre); if (e.t !== 'void' && e.parts.length && !e.stable) emit(e.parts, e.parts.map(() => O.drop)); return; }
      case 'spring': {
        const r = ref(x.l); if (!r || r.t !== 'num') die('"spring" needs a number to move', x.l); emit(r.pre); let vr; const vn = '_spr' + (x.s + (x.lib ? 1e6 : 0));
        if (F.kind) { if (!props.has(vn)) die('internal: spring', x); vr = propRef(selfRaw(), props.get(vn)); } else { let g = globals.get(vn); if (!g) { g = { n: vn, lib: 'x', t: 'num', addr: alloc(8), d: { v: null } }; globals.set(vn, g); layoutSig.push(vn); } vr = globalRef(g); }
        const to = conv(ex(x.to), 'num', x.to), k = x.st ? conv(ex(x.st), 'num', x.st) : num(200), d = x.da ? conv(ex(x.da), 'num', x.da) : num(18);
        const v = hold(callLib('spring_step', [r.load(), vr.load(), to, k, d])); emit(vr.store(v)); emit(r.store(R('num', [[r.load().parts, v.parts, loadAt('num', O.i32(0), globals.get('dt').addr).parts, O.fmul, O.fadd]]))); return;
      }
      case 'destroy': { const e = ex(x.a); if (e.t !== 'entity' && e.t !== 'raw') die('Only objects can be destroyed', x.a); emit(callLib('kill', [conv(e, 'entity')]).pre0); return; }
      case 'emit': {
        const p = parts.get(x.n) || die(`There are no particles called "${x.n}"`, x.nt, near(x.n, parts.keys()) ? `Did you mean "${near(x.n, parts.keys())}"?` : undefined), o = x.o;
        const at = o.at ? toPos(ex(o.at), o.at) : F.self !== null ? pairRef(selfRaw(), PSEUDO.pos).load() : die('Say where: emit ' + x.n + ' at (x, y)', x);
        const f = (k, d) => o[k] ? conv(ex(o[k]), 'num', o[k], `"${k}"`) : num(d), c = o.color ? conv(ex(o.color), 'color', o.color, 'A color') : R('color', [O.f64(0), O.f64(0), O.f64(0), O.f64(0)]), tg = o.toward ? conv(ex(o.toward), 'entity', o.toward, '"toward"') : R('entity', [O.i32(0)]);
        emit(callLib('emit_particles', [int(p.id), f('count', 1), at, f('spread', 0), f('speed', 1), f('angle', 0), c, tg]).pre0); return;
      }
      case 'play': {
        if (sounds.has(x.n)) { emit(callLib('sound_play', [int(sounds.get(x.n).id), x.o.volume ? ex(x.o.volume) : num(1), x.o.pitch ? ex(x.o.pitch) : num(1)]).pre0); return; }
        if (musics.has(x.n)) { emit(globalRef(globals.get('music_now')).store(int(musics.get(x.n).id))); return; }
        if (F.kind?.sprite) { const c = F.kind.sprite.clipIds?.get(x.n); if (c !== undefined) { emit(callLib('clip_play', [R('int', selfRaw().parts), int(c)]).pre0); return; } die(`${F.kind.n}'s sprite has no clip called "${x.n}"`, x.nt, `It has: ${[...F.kind.sprite.clipIds.keys()].join(', ')}`); }
        die(`There is no sound, music or animation called "${x.n}"`, x.nt, near(x.n, [...sounds.keys(), ...musics.keys()]) ? `Did you mean "${near(x.n, [...sounds.keys(), ...musics.keys()])}"?` : undefined);
      }
      case 'stopmusic': emit(globalRef(globals.get('music_now')).store(int(-1))); return;
      case 'shake': emit(callLib('camera_shake', [conv(ex(x.a), 'num', x.a)]).pre0); return;
      case 'restart': emit(globalRef(globals.get('want_restart')).store(int(1))); return;
      case 'load': if (x.a.k === 'id' && maps.has(x.a.n)) return loadMap(maps.get(x.a.n)); if (x.a.k === 'id' && !lookup(x.a.n) && !globals.has(x.a.n) && !consts.has(x.a.n) && !hasProp(x.a.n)) die(`There is no map called "${x.a.n}"`, x.a, 'A save is written with quotes: load "slot 1"'); // falls through
      case 'save': { service('storage'); notShared('saves or loads'); let e = ex(x.a); if (e.t !== 'text') e = strOf([{ e, node: x }]); emit(flat(e), O.call(imp[x.k])); return; }
      case 'assert': {
        const c = conv(ex(x.a), 'bool', x.a, 'An assertion');
        emit(flat(c), O.eqz, { iff: 1, a: violation(x, 'Assertion failed') });
        return;
      }
      case 'log': { service('log'); notShared('writes to the log'); let e = ex(x.a); if (e.t !== 'text') e = strOf([{ e, node: x }]); emit(flat(e), O.call(imp.print)); return; }
      case 'background': { if (F.timed) { const k = newBlock(), after = newBlock(); emit(call0f('fiber_fork', O.get(0), O.i32(k), O.i32(-1)), jump(after)); open(k); body(x.b); emit(call0f('fiber_end', O.get(0)), closeTexts(), O.ret); open(after); return; } if (isTimed(x.b)) { emitFiber('background', x.b, x); return; } return body(x.b); }
      case 'joint': { const a = conv(ex(x.a), 'entity', x.a), b = conv(ex(x.b), 'entity', x.b); const at = x.at ? toPos(ex(x.at), x.at) : toPos(ex(x.a), x.a); emit(callLib(x.type === 'pin' ? 'joint_pin' : 'joint_rope', x.type === 'pin' ? [a, b, at] : [a, b, x.len ? ex(x.len) : num(-1)]).pre0); return; }
      case 'place': return place(x);
      case 'build': return build(x);
      case 'scatter': {
        const k = getKind(x.kind, x.kt), n = hold(conv(ex(x.n), 'num', x.n)), a = hold(conv(ex(x.r.a), 'num')), b = hold(conv(ex(x.r.b), 'num')), sp = hold(x.o.spacing ? conv(ex(x.o.spacing), 'num') : num(0));
        const ya = hold(x.o.y ? conv(ex(x.o.y.a), 'num') : num(0)), yb = hold(x.o.y?.b ? conv(ex(x.o.y.b), 'num') : ya), i = tmp(F64), L = label(), Q = label();
        emit(O.f64(0), O.set(i), { blk: 'block', L: Q, body: [{ blk: 'loop', L, body: sub(() => { emit(O.get(i), n.parts, O.fge, { br: Q, cond: true }); const px = hold(callLib('scatter_x', [R('num', [O.get(i)]), n, a, b, sp])); const made = spawnCode(k, r => { const y = callLib('rng', []); emit(propRef(r, props.get('x')).store(px)); emit(propRef(r, props.get('y')).store(x.o.ground ? callLib('on_ground', [R('int', r.parts), px]) : R('num', [[ya.parts, yb.parts, ya.parts, O.fsub, y.parts, O.fmul, O.fadd]]))); }, x.w, x); if (x.o.ground && !(x.w || []).some(q => q.n === 'y')) emit(propRef(made, props.get('y')).store(callLib('on_ground', [R('int', made.parts), px]))); emit(O.get(i), O.f64(1), O.fadd, O.set(i), { br: L }); }) }] }); return;
      }
      case 'draw': return draw(x);
      case 'wait': case 'until': case 'tween': case 'parallel': die(`This code runs every frame, so it can't wait`, x, 'Move it into an animation or fn and start it with: when, every, or on');
    }
    die('internal: statement ' + x.k, x);
  }
  // Developer instrumentation is absent from ordinary modules. Byte deltas
  // cover instructions, excluding local declarations and the counters.
  function decision(x, pass, variant, reason, guards = 0, extraBytes = 0) {
    if (!loopReport) return;
    let end = x.e;
    function span(q) {
      if (!q || typeof q !== 'object') return;
      if (q.e > end) end = q.e;
      Object.values(q).forEach(span);
    }
    span(x);
    const site = loopReport.push({ file:x.file || '', line:x.line, start:x.s, end,
      pass, variant, reason, guards, extraBytes })-1;
    return fallback => [O.i32(site), O.i32(+fallback), O.call(imp.loopHit)];
  }
  // Match a whole, already type-checked reduction. The original loop has no
  // observable intermediate values. The one-pass version still adds each
  // group's terms in increasing source index order, skipping invalid keys.
  function orderedGroups(x, slow) {
    if (F.lib || x.b.length !== 3) return;
    const [sum,scan,put] = x.b;
    if (sum.k !== 'let' || scan.k !== 'for' || put.k !== 'set' || scan.b[0]?.k !== 'if') return;
    const reject = why => { decision(x,'grouping','original',why); };
    if (opt.grouping === false) return reject('disabled');
    if (F.timed || F.limit || F.share || sharedObservers) return reject('timing, budget or sharing');
    const count = q => !q.by && q.a.k === 'num' && q.a.isInt && !q.a.unit && q.a.v === 0 &&
      q.z.k === 'num' && q.z.isInt && !q.z.unit && fixedLocal(q) ? q.z.v : 0;
    const groups = count(x), n = count(scan);
    if (groups < 8 || groups > 4096 || n < 32) return reject('requires 8..4096 fixed groups and at least 32 items');
    const id = (q,name) => q.k === 'id' && q.n === name;
    if (new Set([x.n,scan.n,sum.n]).size !== 3 || sum.u || sum.ty && sum.ty !== 'num' ||
        sum.v.k !== 'num' || !Object.is(sum.v.v,0) || sum.v.unit || put.op !== '=' || !id(put.v,sum.n))
      return reject('requires a distinct binary64 accumulator starting at positive zero');
    const test = scan.b[0], add = test.a[0], cmp = test.c;
    if (scan.b.length !== 1 || test.b || test.a.length !== 1 || cmp.k !== 'bin' || cmp.op !== '==' ||
        add.k !== 'set' || add.op !== '+=' || !id(add.l,sum.n))
      return reject('requires one conditional addition');
    const key = id(cmp.a,x.n) ? cmp.b : id(cmp.b,x.n) ? cmp.a : null;
    function column(node,index,type,len) {
      if (node?.k !== 'index' || node.o.k !== 'id' || !id(node.i,index)) return;
      const a = arrays.get(node.o.n);
      if (a && !a.lib && !a.u && a.t === type && a.len >= len && a.addr >= 0 &&
          a.addr + len * elSize(type) <= 0x7fffffff) return a;
    }
    const keys = column(key,scan.n,'int',n), values = column(add.v,scan.n,'num',n);
    const totals = column(put.l,x.n,'num',groups);
    if (!keys || !values || !totals) return reject('unproven bounds, type or indexing');
    const spans = [keys,values,totals].sort((a,b)=>a.addr-b.addr);
    if (spans.some((a,i)=>i && spans[i-1].addr + spans[i-1].len * elSize(spans[i-1].t) > a.addr))
      return reject('overlapping columns');
    if (nativeLoops && nativeLoops.length<128 && !loopReport) {
      // Reuse the checked numeric host ABI. The exact column spans and
      // order are fixed at compile time. No dynamic pointer arguments.
      const id=nativeLoops.push({kind:'group',keys:keys.addr,values:values.addr,totals:totals.addr,groups,n})-1;
      optimizations.grouped++;
      return [O.i32(id),O.i32(0),O.i32(n),O.i32(1),O.f64(0),O.f64(0),O.f64(0),O.f64(0),O.call(imp.lanes)];
    }
    const j = tmp(I32), k = tmp(I32), L = label();
    const fast = [
      O.i32(totals.addr), O.i32(0), O.i32(groups*8), 0xfc, 11, 0,
      O.i32(0), O.set(j), { blk:'loop', L, body:[
        O.get(j), O.i32(2), O.shl, O.ld(0x28,keys.addr), O.tee(k), O.i32(groups), O.ltu,
        { iff:1, a:[
          O.get(k), O.i32(3), O.shl, O.tee(k), O.get(k), O.ld(0x2b,totals.addr),
          O.get(j), O.i32(3), O.shl, O.ld(0x2b,values.addr), O.fadd, O.ld(0x39,totals.addr)
        ] },
        O.get(j), O.i32(1), O.add, O.tee(j), O.i32(n), O.lt, { br:L, cond:true }
      ] }
    ];
    optimizations.grouped++;
    if (!loopReport) return fast;
    const hit = decision(x,'grouping','ordered','fixed disjoint i32 keys and f64 values and totals',0,
      E.wasm.codeSize(fast)-E.wasm.codeSize(slow));
    return [hit(false),fast];
  }
  // Pair independent searches with an early exit. Interleave two recurrence
  // chains until one stops, then finish the other scalar. Numeric operations
  // within each chain and the final additions keep their original order.
  function pairSearch(x) {
    if (F.lib || F.timed || F.share || F.limit || x.by || x.a.k !== 'num' || !x.a.isInt || x.a.v !== 0 ||
        x.z.k !== 'id' || lookup(x.z.n)?.t !== 'int' || x.b.length < 3 || x.b.length > 20) return false;
    const search = x.b.at(-2), reduce = x.b.at(-1), init = x.b.slice(0, -2);
    if (search.k !== 'while' || search.b.length > 30 || reduce.k !== 'set' || reduce.op !== '+=' ||
        reduce.l.k !== 'id' || !['num','int'].includes(lookup(reduce.l.n)?.t) ||
        reduce.l.n === x.z.n || x.n === x.z.n) return false;
    const stop = search.b.findIndex(s => s.k === 'if');
    if (stop < 0) return false;
    const branch = search.b[stop], temps = search.b.slice(0, stop), update = search.b.slice(stop + 1);
    if (branch.b || branch.a.length !== 1 || branch.a[0].k !== 'break') return false;
    const own = new Set([x.n]), acc = reduce.l.n;
    if (own.has(acc)) return false;
    const pure = q => {
      if (q.k === 'num') return true;
      if (q.k === 'id') return q.n !== acc && (own.has(q.n) || ['num','int'].includes(lookup(q.n)?.t));
      if (q.k === 'neg') return pure(q.a);
      return q.k === 'bin' && ['+','-','*','/','<','>','<=','>=','==','!='].includes(q.op) && pure(q.a) && pure(q.b);
    };
    const declarePure = q => {
      if (q.k !== 'let' || own.has(q.n) || q.n === acc || q.n === x.z.n || lookup(q.n) ||
          (q.ty && !['int','num'].includes(q.ty)) || !pure(q.v)) return false;
      own.add(q.n);
      return true;
    };
    if (!init.every(declarePure) || !pure(search.c) || !pure(reduce.v)) return false;
    const state = new Set(own);
    if (!temps.every(declarePure) || !pure(branch.c) || !update.every(q =>
      q.k === 'set' && q.l.k === 'id' && q.l.n !== x.n && state.has(q.l.n) && pure(q.v))) return false;
    // The counters stay equal until the first break. Require a fixed, finite
    // trip limit and exactly one unit step. No speculative traps or host calls.
    const c = search.c;
    if (c.k !== 'bin' || c.op !== '<' || c.a.k !== 'id' || c.b.k !== 'num' ||
        !c.b.isInt || c.b.v < 2 || c.b.v > 1000000) return false;
    const start = init.find(q => q.n === c.a.n), increments = update.filter(q => q.l.n === c.a.n);
    if (start?.ty !== 'int' || start.v.k !== 'num' || start.v.v !== 0 || increments.length !== 1 ||
        increments[0].op !== '+=' || increments[0].v.k !== 'num' || increments[0].v.v !== 1) return false;

    const make = (k, data) => ({ k, line: x.line, file: x.file, ...data });
    const lit = v => make('num', { v, isInt: true }), id = n => make('id', { n });
    const op = (a, sign, b) => make('bin', { op: sign, a, b });
    const lane = suffix => {
      const copy = q => {
        if (Array.isArray(q)) return q.map(copy);
        if (!q || typeof q !== 'object') return q;
        const out = { ...q };
        if ((q.k === 'id' || q.k === 'let') && own.has(q.n)) out.n += suffix;
        for (const k of ['l','v','a','b','c']) if (q[k] && typeof q[k] === 'object') out[k] = copy(q[k]);
        return out;
      };
      return copy;
    };
    const a = lane('$0'), b = lane('$1'), j = id('$pair'), twice = op(j, '+', j);
    const bind = (suffix, v) => make('let', { n: x.n + suffix, ty: 'int', v });
    const both = make('while', { c: a(c), b: [
      ...a(temps), ...b(temps), a(branch), b(branch), ...a(update), ...b(update)
    ] });
    const loop = make('for', { n: j.n, a: lit(0), z: op(x.z, '>>', lit(1)), b: [
      bind('$0', twice), ...a(init), bind('$1', op(twice, '+', lit(1))), ...b(init),
      both, a(search), a(reduce), b(search), b(reduce)
    ] });
    const tail = make('if', { c: op(op(x.z, '&', lit(1)), '!=', lit(0)),
      a: [bind('', op(x.z, '-', lit(1))), ...x.b] });
    const program = [make('if', { c: op(x.z, '>', lit(0)), a: [loop, tail] })];
    writes(program);
    optimizations.paired++;
    body(program);
    return true;
  }
  // AOT fallback is the ordinary checked loop. Only the guard proves that
  // the generated C helper may access every array directly for [i, end).
  function nativePrefix(v, z, block, parent, bound) {
    if (block.parameters.length > 4 || block.offsets.some(n=>n%8) || nativeLoops.length >= 128) return null;
    if (block.extents && v.lanes.low>=block.length) return null;
    if (block.extents) {
      optimizations.neighborhoods++;
      optimizations.forwarded+=block.forwarded;
    }
    const r = v.ref(), i = r.load().parts, id = nativeLoops.push(block)-1;
    const params = Array.from({length:4},(_,j)=>j < block.parameters.length ? O.get(block.parameters[j]) : O.f64(0));
    if (parent) {
      block.repeated = true;
      parent.prefix = [bound.parts, O.i32(block.length), O.leu, parent.turns, O.i32(0), O.gt, O.and,
        { iff:1, a:[O.i32(id), O.i32(0), bound.parts, parent.turns, params, O.call(imp.lanes),
          parent.vr.store(R('int', parent.turns))] }];
      return [];
    }
    return [z.parts, O.i32(block.length), O.leu, i, z.parts, O.lt, O.and, { iff:1, a:[
      O.i32(id), i, z.parts, O.i32(1), params, O.call(imp.lanes), r.store(z)
    ] }];
  }
  // Only for a perfect nest with invariant bounds and a fully independent
  // double block. Run all time steps for each tile in registers. The old
  // loop starts at cursor for the remainder, or zero if either guard fails.
  function tilePrefix(block, cursor, end, turns) {
    const pairs = block.offsets.length <= 2 ? 5 : 3, width = pairs * 2, t = tmp(I32);
    const p = E.wasm.packDoubles(block, O.get(cursor), tmp, {pairs});
    optimizations.reusedSlots+=p.reused;
    const L = label(), done = label(), T = label(), last = label();
    optimizations.tiled++;
    return [O.i32(0), O.set(cursor),
      end, O.i32(block.length), O.leu, turns, O.i32(1), O.gt, O.and, { iff:1, a:[
        p.invariant, { blk:'block', L:done, body:[{ blk:'loop', L, body:[
          O.get(cursor), end, O.i32(width), O.sub, O.gt, { br:done, cond:true },
          p.load, turns, O.set(t),
          { blk:'block', L:last, body:[{ blk:'loop', L:T, body:[
            p.step, O.get(t), O.i32(1), O.sub, O.tee(t), O.eqz, { br:last, cond:true },
            p.carry, { br:T }
          ] }] },
          p.store, O.get(cursor), O.i32(width), O.add, O.set(cursor), { br:L }
        ] }] }
      ] }];
  }
  function neighborhood(x, v, z, block) {
    const r = v.ref(), start = r.load().parts, at = tmp(I32), stop = tmp(I32);
    const L = label(), done = label(), width = opt.simd ? 16 : 8;
    const p = E.wasm.packDoubles(block, O.get(at), tmp, {cursor:true, scalar:!opt.simd});
    optimizations.reusedSlots+=p.reused;
    const fast = [
      p.invariant,
      start, O.i32(3), O.shl, O.set(at),
      z.parts, O.i32(3), O.shl, O.i32(width), O.sub, O.set(stop),
      { blk:'block', L:done, body:[{ blk:'loop', L, body:[
        O.get(at), O.get(stop), O.gt, { br:done, cond:true },
        p.load, p.step, p.store, O.get(at), O.i32(width), O.add, O.set(at), { br:L }
      ] }] },
      r.store(R('int',[[O.get(at), O.i32(3), O.shru]]))
    ];
    const branch = { iff:1, a:fast };
    const code = [z.parts, O.i32(block.length), O.leu, start, z.parts, O.lt, O.and, branch];
    if (loopReport) {
      const hit = decision(x,'neighborhood',opt.simd ? 'f64x2' : 'scalar',
        'independent fixed offsets, nonempty range ending at or below '+block.length,1,E.wasm.codeSize(code));
      branch.a = [hit(false),fast];
      branch.b = [hit(true)];
    }
    optimizations.neighborhoods++;
    if (opt.simd) optimizations.vectorized++;
    optimizations.forwarded += block.forwarded;
    return code;
  }
  function vectorPrefix(v, z, block) {
    const r = v.ref(), i = r.load().parts;
    const packed = E.wasm.packDoubles(block, i, tmp);
    optimizations.reusedSlots+=packed.reused;
    optimizations.vectorized++;
    optimizations.forwarded += block.forwarded;
    // Unsigned comparison rejects negative limits. The start is nonnegative,
    // so i < z-1 proves i and i+1 in range, with a representable next i.
    // The original loop runs from the first unprocessed element.
    const L = label(), done = label();
    return [z.parts, O.i32(block.length), O.leu, { iff: 1, a: [
      packed.invariant,
      { blk:'block', L:done, body:[{ blk:'loop', L, body:[
        i, z.parts, O.i32(1), O.sub, O.ge, { br:done, cond:true },
        packed.load, packed.step, packed.store, r.store(R('int', [[i, O.i32(2), O.add]])), { br:L }
      ] }] }
    ] }];
  }
  // Match by node identity. Other accesses, including offsets, mutable
  // indices and references shadowed by a nested binding, retain their guards.
  function withoutChecks(code, checks) {
    if (checks.has(code)) return [];
    if (Array.isArray(code)) return code.map(c => withoutChecks(c, checks));
    if (code?.blk) return { ...code, body: withoutChecks(code.body, checks) };
    if (code?.iff) return { ...code, a: withoutChecks(code.a, checks), b: withoutChecks(code.b, checks) };
    return code;
  }
  function simpleBlock(block, limit) {
    // Limit expansion. Only unroll small straight-line arithmetic.
    return block.length <= limit && block.every(s => s.k === 'let' || s.k === 'set');
  }
  function byteWrite(s, n) {
    const l = s?.l;
    if (s?.k !== 'set' || s.op !== '=' || s.v.k !== 'num' || !s.v.isInt ||
        l.k !== 'index' || l.i.k !== 'id' || l.i.n !== n) return null;
    const a = arrays.get(l.o.n);
    return a?.t === 'byte' ? a : null;
  }
  // Check endpoints once. Fall back to the original instructions on any
  // uncertain range so out-of-bounds diagnostics and partial writes survive.
  function bulkStores(x, v, z, slow) {
    if (F.lib || F.timed || F.limit || v.t !== 'int' || x.by || x.b.length !== 1) return slow;
    const a = byteWrite(x.b[0], x.n);
    if (!a) return slow;
    optimizations.bulk++;
    const i = v.ref().load().parts;
    return [i, z.parts, O.le, z.parts, O.i32(a.len), O.leu, O.and, i, O.i32(0), O.ge, O.and,
      { iff: 1, a: [O.i32(a.addr), i, O.add, O.i32(x.b[0].v.v), z.parts, i, O.sub, 0xfc, 11, 0], b: [slow] }];
  }
  function stridedStores(x, slow) {
    const c = x.c, [put, add] = x.b;
    if (F.lib || F.timed || F.share || F.limit || x.b.length !== 2 || c.k !== 'bin' || c.op !== '<=' ||
        c.a.k !== 'id' || c.b.k !== 'id' || add.k !== 'set' || add.l.k !== 'id' ||
        add.l.n !== c.a.n || add.op !== '+=' || add.v.k !== 'id') return slow;
    const list = byteWrite(put, c.a.n);
    const [index, last, step] = [c.a, c.b, add.v].map(id => lookup(id.n));
    if (!list || [index, last, step].some(v => v?.t !== 'int') || index === last || index === step) return slow;
    optimizations.stride++;
    const r = index.ref(), i = r.load().parts, z = last.ref().load().parts, d = step.ref().load().parts;
    const L = label(), lastFour = tmp(I32), d2 = tmp(I32), d3 = tmp(I32), d4 = tmp(I32), tail = label(), done = label();
    const putAt = offset => [i, offset, O.i32(put.v.v), O.ld(0x3a, list.addr)];
    // The highest index in each group is i + 3*d. Guard the subtraction
    // and the increment after the final write against signed overflow.
    return [i, O.i32(0), O.ge, d, O.i32(0), O.gt, O.and, z, O.i32(list.len), O.ltu, O.and,
      z, O.i32(2147483647), d, O.sub, O.le, O.and, d, O.i32(0x1fffffff), O.le, O.and,
      { iff: 1, a: [
        d, O.i32(1), O.shl, O.tee(d2), d, O.add, O.set(d3),
        d, O.i32(2), O.shl, O.set(d4),
        z, O.get(d3), O.sub, O.set(lastFour),
        { blk: 'block', L: done, body: [{ blk: 'loop', L, body: [
          i, O.get(lastFour), O.gt, { br: done, cond: true },
          putAt([]), putAt([d, O.add]), putAt([O.get(d2), O.add]),
          putAt([O.get(d3), O.add]),
          r.store(R('int', [[i, O.get(d4), O.add]])), { br: L }
        ] }] },
        { blk: 'loop', L: tail, body: [i, z, O.le, { iff: 1, a: [
          putAt([]), r.store(R('int', [[i, d, O.add]])), { br: tail }
        ] }] }
      ], b: [slow] }];
  }
  // Ask the host for the time once every 2^20 iterations, even on continue.
  function guard(x) { if (F.lib) return []; const g = tmp(I32); return [O.get(g), O.i32(1), O.add, O.tee(g), O.i32(1048575), O.and, O.eqz, { iff: 1, a: [O.i32(lineOf(x)), O.call(imp.busy)] }]; }
  function assign(x) {
    const r = ref(x.l); if (!r) die("This can't be changed", x.l); if (x.l.k === 'id' && consts.has(x.l.n) && !lookup(x.l.n)) die(`"${x.l.n}" is a constant`, x.l);
    if (r.g?.lib && !F.lib && ['dt', 'time'].includes(r.g.n)) die(`"${r.g.n}" is controlled by the engine`, x.l);
    if (['=', '+=', '-='].includes(x.op)) same(dim(x.l), dim(x.v), x, x.op === '=' ? "This mixes" : "You can't add"); else if (!F.lib) { const p = dim(x.l), q = Q.known(dim(x.v)); if (p?.hard && q?.hard && !q.loose && !Q.plain(q)) die(`This would turn ${Q.name(p)} into something else`, x, 'Put the result in a new variable'); }
    const into_ = !F.lib && ['=', '+=', '-='].includes(x.op) ? dim(x.l) : null; emit(r.pre); let e = ex(x.v,r.t,into_?.unit); if (into_ && !into_.bare) e = into_.unit && dim(x.v)?.bare ? resize(e, into_.scale) : resize(e, ratio(dim(x.v), into_)); if (x.op !== '=') { const c = r.load(); e = binE(x.op[0], e.pre.length ? hold(c) : c, e, x); }
    e = conv(e, r.t, x.v, x.l.k === 'id' ? `"${x.l.n}"` : 'This'); if (NP[r.t] > 1) { e = reg(e); }
    if (opt.trace && (r.g?.n||r.field)===opt.trace.field && ['num','int','bool'].includes(r.t)) {
      if(F.share)die('Tracing a shared write needs a serial loop',x);
      const base=files.find(f=>f.name===x.file)?.base||0;
      const site=traceSites.push({file:x.lib?'lib/'+x.lib+'.eid':x.file||'',line:x.line,
        s:(x.l.o?.s??x.l.s)-base,e:(x.end??x.e)-base})-1;
      // Evaluate a potentially writing RHS once, then observe the slot
      // immediately before this store, using the already evaluated index.
      const value=tmp(wt(r.t)), cast=r.t==='num'?[]:O.toF;
      emit(flat(e),O.set(value),O.i32(site),r.actor||O.i32(0),flat(r.load()),cast,O.get(value),cast,O.call(imp.trace));
      e=R(r.t,[O.get(value)]);
    }
    emit(r.store(e));
  }
  // which place of a list a line in a shared loop uses: place i, or places i * 8 to i * 8 + 7, belong to one turn of the loop and to no other
  function ownPlace(ix) {
    const S = F.share; if (!S || !S.n) return 'other'; const mine = q => q.k === 'id' && q.n === S.n && lookup(q.n) === S.v, val = q => { try { return cev(q); } catch { return null; } }, times = q => { if (q.k !== 'bin' || q.op !== '*') return 0; const k = mine(q.a) ? val(q.b) : mine(q.b) ? val(q.a) : null; return Number.isInteger(k) && k > 0 ? k : 0; };
    if (mine(ix)) return 'own1'; const k0 = times(ix); if (k0) return 'own' + k0; if (ix.k === 'bin' && ix.op === '+') for (const [p, q] of [[ix.a, ix.b], [ix.b, ix.a]]) { const k = times(p), r = k && (range(q) || (val(q) !== null ? [val(q), val(q)] : null)); if (r && r[0] >= 0 && r[1] < k) return 'own' + k; } return 'other';
  }
  // together for ...: the turns of the loop are handed out to all cores. It is only allowed when no turn can touch what another turn uses, so the result is the same as with one core, to the last bit
  function together(x, node) {
    if (F.limit) die('A loop budget requires a serial loop', node);
    if (F.share) die('"together" cannot stand inside another "together"', node, 'Leave out the inner one. The outer one already uses every core'); if (x.k !== 'for' && x.k !== 'each') die('Write: together for ...', node);
    const outer = F, k = x.k === 'each' ? getKind(x.kind, x.kt) : null, f = mkv(`together ${x.line}`, [I32, I32]), used = new Map(), slotFor = { at: 0 }; shares++;
    let from, to; if (k) { from = [O.i32(0)]; to = [O.i32(k.id * 4), O.ld(0x28, arrays.get('klist_n').addr)]; } else { if (x.by) die('A "together" loop goes one by one, so it has no "by"', x); const a = ex(x.a), z = ex(x.z); if (a.t !== 'int' && !(a.lit !== undefined && Number.isInteger(a.lit))) die('A "together" loop starts at a whole number, like 0', x.a); emit(a.pre); from = conv(R(a.t, a.parts, [], a), 'int').parts; const h = hold(z.t === 'num' && z.lit === undefined ? R('int', [[z.parts, O.fceil, O.toI]], z.pre) : conv(z, 'int', x.z)); to = h.parts; }
    const seen = new Map(); for (const s of outer.scopes) for (const [n, v] of s) seen.set(n, v);
    const inside = new Map(); for (const [n, v] of seen) inside.set(n, { t: v.t, kind: v.kind, dim: v.dim, range: v.range, ref: () => { let c = used.get(n); if (!c) { const regs = Array.from({ length: NP[v.t] }, () => tmp(wt(v.t))); c = { v, regs, at: slotFor.at }; slotFor.at += regs.length; if (slotFor.at > 64) die('This loop uses too many values from outside it', node); used.set(n, c); } return { t: v.t, kind: v.kind, pre: [], load: () => R(v.t, c.regs.map(l => O.get(l)), [], { kind: v.kind, stable: true }), store: () => die(`"${n}" is made outside this loop, and all turns of a "together" loop run at the same time, so none of them can change it`, x, 'Let each turn write its answer into a list, and add the list up in a plain loop after it') }; } });
    const code = [], me = outer.self !== null ? { at: slotFor.at++ } : null; let fx;
    into(f, { kind: outer.kind, lib: outer.lib, scopes: [inside, new Map()], cur: code, fx: newFx() }, () => {
      if (me) F.self = tmp(I32); F.share = { n: null, v: null };
      if (k) each(x, { from: 0, to: 1 }); else scoped(() => { const l = tmp(I32), v = { t: 'int', ref: () => ({ t: 'int', pre: [], load: () => R('int', [O.get(l)], [], { stable: true }), store: () => die(`"${x.n}" counts the turns and cannot be changed`, x) }) }; const p = range(x.a), q = range(x.z); if (p && q) v.range = [p[0], Math.max(p[0], q[1] - 1)]; F.scopes[F.scopes.length - 1].set(x.n, v); F.share = { n: x.n, v }; const Lo = label(), Br = label(), Co = label(); F.loops.push({ brk: () => die('A "together" loop cannot be left early: the other turns are already running', x), cont: () => ({ br: Co }) });
        emit(O.get(0), O.set(l), { blk: 'block', L: Br, body: [{ blk: 'loop', L: Lo, body: sub(() => { emit(O.get(l), O.get(1), O.ge, { br: Br, cond: true }, { blk: 'block', L: Co, body: nested(x.b) }, O.get(l), O.i32(1), O.add, O.set(l), { br: Lo }); }) }] }); });
      fx = F.fx; f.locals = F.f.locals;
    });
    const FR = arrays.get('hand_frame').addr, reads = [], writes = []; for (const c of used.values()) { const e = c.v.ref().load(); writes.push(e.pre); e.parts.forEach((p, i) => { writes.push(O.i32(0), p, O.ld(wt(c.v.t) === F64 ? 0x39 : 0x36, FR + (c.at + i) * 8)); reads.push(O.i32(0), O.ld(wt(c.v.t) === F64 ? 0x2b : 0x28, FR + (c.at + i) * 8), O.set(c.regs[i])); }); } if (me) { writes.push(O.i32(0), O.get(outer.self), O.ld(0x36, FR + me.at * 8)); reads.push(O.i32(0), O.ld(0x28, FR + me.at * 8), O.set(2)); }
    f.fx = fx;
    (outer.fx ||= newFx()).calls.push({ f });
    f.code = [reads, code]; emit(writes, O.i32(M.slot(f)), from, to, O.call(imp.together)); (outer.fx ||= newFx()).bad ||= 'uses "together" itself'; if (!outer.lib) checks.push({ fx, x, node });
  }
  const checks = [], WHY = [[/^(seed)$/, 'random numbers come one after the other from one row'], [/^(heap_p|str_heap|tmp_str|str_n|str_to|tmp_seen|tmp_texts|root_p)$/, 'texts are made one at a time'], [/^(free_n|top_slot|klist|klist_n|ent_n|dead_q|dead_n|\.alive|\.gen|free_list)$/, 'objects are made and removed one at a time'], [/^(p_n|p_\w+)$/, 'particles are made one at a time'], [/^(snd_n|music_now)$/, 'sounds are started one at a time'], [/^fib_/, 'waiting code is started one at a time']];
  function checkShared() { // after everything is compiled: what does each shared loop touch, together with every function it calls?
    for (const { fx, x, node } of checks) {
      const w = new Map(), r = new Map(), add = (m, n, s) => (m.get(n) || m.set(n, new Set()).get(n)).add(s), seen = new Set(); let bad = null;
      const walk = (q, self) => { bad ||= q.bad; for (const [m, src] of [[w, q.w], [r, q.r]]) for (const [n, s] of src) for (const v of s) add(m, n, v === 'self' ? self : v); for (const c of q.calls) { const s = c.self === 'self' ? self : c.self === 'own' ? 'own' : 'other', key = c.f.n + '|' + s; if (seen.has(key)) continue; seen.add(key); if (c.f.fx) walk(c.f.fx, s); } }; walk(fx, 'other');
      const no = (m, h) => die(m, node, h), nice = n => n[0] === '.' ? `the property "${n.slice(1)}"` : `"${n}"`; for (const n of w.keys()) { const why = WHY.find(q => q[0].test(n)); if (why && !(bad && /^(heap_p|str_heap|tmp_str|str_n|str_to|tmp_seen|tmp_texts|root_p)$/.test(n))) no(`This loop cannot run on several cores: ${why[1]}`, 'Do that part in a plain loop, before or after this one'); }
      if (bad) no(`This loop cannot run on several cores: it ${bad}`, 'Do that part in a plain loop after this one');
      for (const [n, s] of w) { if (s.has('other')) no(`This loop cannot run on several cores: more than one turn may change ${nice(n)}`, n[0] === '.' ? `Each turn may only change its own ${x.k === 'each' ? x.n : 'place'}` : arrays.has(n) ? `Each turn may only change its own place, like ${n}[${x.n}]` : 'Let each turn write into a list, and add the list up in a plain loop after it'); if (s.size > 1) no(`This loop cannot run on several cores: it cuts ${nice(n)} into pieces of different sizes`, 'Use the same number everywhere, like list[i * 4 + 1]'); const q = r.get(n), own = [...s][0]; if (q && [...q].some(v => v !== own)) no(`This loop cannot run on several cores: one turn reads ${nice(n)} of another while that one changes it`, `Write the new value into a second ${n[0] === '.' ? 'property' : 'list'}, and take it over in another loop`); }
    }
  }
  function each(x, part) {
    const k = getKind(x.kind, x.kt);
    scoped(() => {
      const within = x.within ? hold(conv(ex(x.within), 'num', x.within)) : null, of = within ? hold(x.of ? toPos(ex(x.of), x.of) : F.self !== null ? toPos(selfRaw(), x) : die('"within" needs "of" here, like: within 50 of Player', x)) : null;
      const j = tmp(I32), n = tmp(I32), i = tmp(I32); const raw = R('raw', [O.get(i)], [], { stable: true, kind: k, whose: part ? 'own' : undefined });
      F.scopes[F.scopes.length - 1].set(x.n, { t: 'raw', kind: k, ref: () => ({ t: 'raw', kind: k, pre: [], load: () => raw, store: () => die(`"${x.n}" can't be changed`, x) }) });
      if (part) emit(O.get(part.to), O.set(n), O.get(part.from), O.set(j)); else emit(O.i32(k.id * 4), O.ld(0x28, arrays.get('klist_n').addr), O.set(n), O.i32(0), O.set(j)); const Lo = label(), Br = label(), Co = label(); F.loops.push({ brk: () => part ? die('A "together" loop cannot be left early: the other turns are already running', x) : ({ br: Br }), cont: () => ({ br: Co }) });
      emit({ blk: 'block', L: Br, body: [{ blk: 'loop', L: Lo, body: [O.get(j), O.get(n), O.ge, { br: Br, cond: true }, { blk: 'block', L: Co, body: sub(() => {
        emit(O.get(j), O.i32(2), O.shl, O.ld(0x28, arrays.get('klist').addr + k.id * MAX * 4), O.tee(i), O.i32(2), O.shl, O.ld(0x28, props.get('alive').addr), O.eqz, { br: Co, cond: true });
        if (within) { if (!x.of && F.self !== null) emit(O.get(i), O.get(F.self), O.eq, { br: Co, cond: true }); const d = callLib('dist2', [toPos(raw, x), of]); emit(d.pre, d.parts, within.parts, within.parts, O.fmul, O.fge, { br: Co, cond: true }); }
        if (x.where) emit(flat(conv(ex(x.where), 'bool', x.where)), O.eqz, { br: Co, cond: true });
        emit(charge()); body(x.b);
      }) }, O.get(j), O.i32(1), O.add, O.set(j), { br: Lo }] }] }); F.loops.pop();
    });
  }
  function build(x) {
    const k = getKind(x.kind, x.kt), o = x.o, f = (n, d) => o[n] ? conv(ex(o[n]), 'num', o[n], `"${n}"`) : num(d), id = int(k.id);
    if (x.what === 'mortar') { emit(callLib('mortar_kind', [id, f('mortar', 0)]).pre0, O.drop); return; }
    const at = toPos(ex(o.at), o.at);
    if (x.what === 'wall') { if (!o.size) die('A wall needs a size, like: size 4m x 2m', x); emit(callLib('wall_build', [id, at, conv(ex(o.size[0]), 'num'), conv(ex(o.size[1]), 'num'), f('mortar', 0)]).pre0); return; }
    if (!k.items.some(i => i.k === 'shape')) die(`${k.n} needs a shape to be used as a stone`, x.kt, `Add: shape box 16 x 16`);
    emit(callLib('arch_build', [id, at, f('span', 100), f('thick', 16), o.stones ? conv(ex(o.stones), 'int') : int(15), int(o.pointed ? 1 : 0), f('mortar', 0)]).pre0);
  }
  function place(x) {
    const k = getKind(x.kind, x.kt), r = x.r; const at = r.at ? hold(toPos(ex(r.at), r.at)) : null, of = r.of ? hold(deref(needEnt(ex(r.of), r.of))) : null, gap = hold(r.gap ? conv(ex(r.gap), 'num') : num(0)), sh = hold(r.shift ? conv(ex(r.shift), 'num') : num(0));
    const raw = spawnCode(k, q => { if (at) { emit(pairRef(q, PSEUDO.pos).store(at)); x.atS = r.atS; x.atE = r.atE; markSite(q, x); } }, x.w, x);
    if (of) emit(callLib('place_rel', [R('int', raw.parts), R('int', of.parts), int(['on', 'under', 'above', 'left', 'right', 'inside'].indexOf(r.rel)), gap, sh, int(r.keep ? 1 : 0)]).pre0);
    if (x.as) { const v = declare(x.as, F.timed ? 'entity' : 'raw', k, x); emit(v.ref().store(F.timed ? handle(raw) : raw)); }
  }
  const needEnt = (e, n) => e.t === 'entity' || e.t === 'raw' ? e : die('This needs an object', n);
  function loadMap(m) {
    const rows = m.rows.replace(/^\r?\n/, '').replace(/\r?\n[ \t]*$/, '').split(/\r?\n/); const ind = Math.min(...rows.filter(r => r.trim()).map(r => r.match(/^ */)[0].length)); const g = rows.map(r => r.slice(ind)); const T = m.tile, H = g.length, W = Math.max(...g.map(r => r.length));
    const seen = g.map(r => new Uint8Array(W)); const put = (k, x, y, w, h) => { const raw = spawnCode(k, r => emit(pairRef(r, PSEUDO.pos).store(R('vec', [O.f64(x), O.f64(y)]))), null, m); if (w) emit([['w', w], ['h', h]].map(([n, v]) => propRef(raw, props.get(n)).store(num(v))), O.get(+0 || raw.parts[0][1]), () => O.call(k.finish.i)); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = g[y][x]; if (!c || c === '.' || c === ' ' || seen[y][x]) continue; const l = m.legend[c]; if (!l) die(`The map uses "${c}", but the legend doesn't say what it is`, m.rt, `Add a line like: "${c}" Stone`);
      const k = getKind(l.kind, l.kt);
      if (k.flags.has('fixed') || k.flags.has('water')) { let w = 1; while (g[y][x + w] === c && !seen[y][x + w]) w++; let h = 1; const ok = r => { for (let i = 0; i < w; i++) if (g[r]?.[x + i] !== c || seen[r][x + i]) return false; return true; }; while (y + h < H && ok(y + h)) h++; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) seen[y + j][x + i] = 1; put(k, (x + w / 2) * T, (y + h / 2) * T, w * T, h * T); }
      else { const s = k.items.find(i => i.k === 'shape'); const hh = s?.size ? safeC(s.size[1]) : s?.r ? safeC(s.r) * 2 : T; put(k, (x + .5) * T, (y + 1) * T - hh / 2, 0); }
    }
    emit(callLib('map_size', [num(W * T), num(H * T)]).pre0);
  }
  const safeC = x => { try { return cev(x); } catch { return 16; } };

  // ---------------------------------------------------------------- timed statements
  function timedStmt(x) {
    switch (x.k) {
      case 'wait': { const k = newBlock(); emit(wakeAt([loadAt('num', O.i32(0), globals.get('time').addr).parts, flat(conv(ex(x.d), 'num', x.d, '"wait"')), O.fadd]), yieldTo(k)); open(k); return; }
      case 'until': { const k = newBlock(), z = newBlock(); emit(jump(k)); open(k); emit(flat(conv(ex(x.c), 'bool', x.c, '"wait until"')), { iff: 1, a: jump(z) }, wakeAt(O.f64(0)), yieldTo(k)); open(z); return; }
      case 'if': { const c = conv(ex(x.c), 'bool', x.c, '"if"'), a = newBlock(), b = x.b ? newBlock() : 0, z = newBlock(); emit(flat(c), { iff: 1, a: jump(a) }, jump(x.b ? b : z)); open(a); body(x.a); emit(jump(z)); if (x.b) { open(b); body(x.b); emit(jump(z)); } open(z); return; }
      case 'while': { const s = newBlock(), z = newBlock(); emit(jump(s)); open(s); const c = conv(ex(x.c), 'bool', x.c, '"while"'); emit(flat(c), O.eqz, { iff: 1, a: jump(z) }); F.loops.push({ brk: () => jump(z), cont: () => jump(s) }); body(x.b); F.loops.pop(); if (x.c.k === 'bool') emit(callLib('fiber_spin', [R('int', [O.get(0)])]).pre0, O.get(0), O.i32(2), O.shl, O.ld(0x28, arrays.get('fib_spin').addr), O.i32(100000), O.gt, { iff: 1, a: yieldTo(s) }); emit(jump(s)); open(z); return; }
      case 'for': return scoped(() => {
        const v = declare(x.n, 'num', null, x).ref(), z = declare('_z' + x.s, 'num', null, x).ref(), b = declare('_b' + x.s, 'num', null, x).ref(); emit(v.store(conv(ex(x.a), 'num', x.a)), z.store(conv(ex(x.z), 'num', x.z)), b.store(x.by ? conv(ex(x.by), 'num', x.by) : num(1)));
        const s = newBlock(), c = newBlock(), e = newBlock(); emit(jump(s)); open(s); emit(v.load().parts, z.load().parts, O.fge, { iff: 1, a: jump(e) }); F.loops.push({ brk: () => jump(e), cont: () => jump(c) }); body(x.b); F.loops.pop(); emit(jump(c)); open(c); emit(v.store(R('num', [[v.load().parts, b.load().parts, O.fadd]])), jump(s)); open(e);
      });
      case 'each': return scoped(() => {
        const k = getKind(x.kind, x.kt), j = declare('_j' + x.s, 'int', null, x).ref(), v = declare(x.n, 'entity', k, x).ref(); emit(j.store(int(0)));
        const s = newBlock(), c = newBlock(), e = newBlock(), b = newBlock(); emit(jump(s)); open(s); emit(j.load().parts, O.i32(k.id * 4), O.ld(0x28, arrays.get('klist_n').addr), O.ge, { iff: 1, a: jump(e) });
        emit(v.store(handle(R('raw', [[j.load().parts, O.i32(2), O.shl, O.ld(0x28, arrays.get('klist').addr + k.id * MAX * 4)]])))); emit(flat(conv(v.load(), 'bool')), O.eqz, { iff: 1, a: jump(c) });
        if (x.within) { const d = callLib('dist2', [toPos(v.load(), x), x.of ? toPos(ex(x.of), x.of) : toPos(selfRaw(), x)]); const w = reg(conv(ex(x.within), 'num', x.within)); emit(w.pre, d.pre, d.parts, w.parts, w.parts, O.fmul, O.fge, { iff: 1, a: jump(c) }); }
        if (x.where) emit(flat(conv(ex(x.where), 'bool', x.where)), O.eqz, { iff: 1, a: jump(c) }); emit(jump(b)); open(b);
        F.loops.push({ brk: () => jump(e), cont: () => jump(c) }); body(x.b); F.loops.pop(); emit(jump(c)); open(c); emit(j.store(R('int', [[j.load().parts, O.i32(1), O.add]])), jump(s)); open(e);
      });
      case 'parallel': {
        const ks = x.b.map(() => newBlock()), after = newBlock(); for (const k of ks) emit(call0f('fiber_fork', O.get(0), O.i32(k), O.get(0))); emit(jump(after));
        x.b.forEach((s, i) => { open(ks[i]); scoped(() => st(s)); emit(call0f('fiber_end', O.get(0)), closeTexts(), O.ret); }); open(after); join(); return;
      }
      case 'do': { const e = ex(x.v); emit(e.pre); join(); return; }
      case 'tween': return scoped(() => {
        let r = ref(x.l); if (!r) die("This can't be animated", x.l); if (!FLT.has(r.t)) die(`Only numbers, positions and colors can be animated, and this is ${TYPE_NAMES[r.t]}`, x.l);
        const a = declare('_a' + x.s, r.t, null, x).ref(), z = declare('_z' + x.s, r.t, null, x).ref(), t = declare('_t' + x.s, 'num', null, x).ref(), d = declare('_d' + x.s, 'num', null, x).ref();
        emit(r.pre); const cv = e => conv(e, r.t, x.to, 'This animation'); emit(a.store(reg(x.from ? cv(ex(x.from)) : r.load())), z.store(reg(cv(ex(x.to)))), d.store(conv(ex(x.d), 'num', x.d)), t.store(num(0)));
        const s = newBlock(), e = newBlock(); emit(jump(s)); open(s); emit(t.store(R('num', [[t.load().parts, loadAt('num', O.i32(0), globals.get('dt').addr).parts, O.fadd]])));
        const kk = hold(callLib('ease', [int(EASE[x.ease] ?? 1), t.load(), d.load()])); r = ref(x.l); emit(r.pre); const A = a.load(), Z = z.load(); emit(r.store(reg(R(r.t, A.parts.map((p, i) => [p, Z.parts[i], p, O.fsub, kk.parts, O.fmul, O.fadd])))));
        emit(t.load().parts, d.load().parts, O.fge, { iff: 1, a: jump(e) }, wakeAt(O.f64(0)), yieldTo(s)); open(e);
      });
    }
    if (x.k === 'together') die('A "together" loop cannot wait: all its turns run at the same moment', x, 'Put the wait before or after the loop');
    die('internal: timed ' + x.k, x);
  }
  // run a block: directly if it never waits, otherwise as a new fiber that sees nothing local except named captures
  function emitFiber(name, b, node, caps = []) { const ps = caps.map(c => ({ n: c.n, t: 'entity', kind: c.kind })); const fib = fiberFn(name, b, F.kind, ps, node); (F.fx ||= newFx()).calls.push({ f: fib }); const bg = F.bg; F.bg = true; emit(startFiber(fib, F.self !== null ? selfRaw() : null, ps, caps.map(c => handle(c.e)), node).pre); F.bg = bg; }
  function run(b, name, node, caps = []) { if (isTimed(b)) emitFiber(name, b, node, caps); else scoped(() => { for (const c of caps) F.scopes[F.scopes.length - 1].set(c.n, { t: c.e.t, kind: c.kind, ref: () => ({ t: c.e.t, kind: c.kind, pre: [], load: () => ({ ...c.e, kind: c.kind }), store: () => die(`"${c.n}" can't be changed`, node) }) }); b.forEach(st); }); }

  // ---------------------------------------------------------------- drawing
  function draw(x) {
    const o = x.o, f = (k, d) => o[k] ? conv(ex(o[k]), 'num', o[k], `"${k}"`) : num(d), self = F.self !== null;
    const col = o.color ? hold(conv(ex(o.color), 'color', o.color, '"color"')) : R('color', [1, 1, 1, 1].map(v => O.f64(v)), [], { stable: true });
    const alpha = o.alpha ? R('color', [...col.parts.slice(0, 3), [col.parts[3], flat(f('alpha', 1)), O.fmul]]) : col;
    const at = () => o.at ? toPos(ex(o.at), o.at) : self ? pairRef(selfRaw(), PSEUDO.pos).load() : die(`Say where: ${x.cmd} at (x, y)`, x);
    const L = (n, ...a) => emit(callLib(n, a).pre0); const fill = o.fill ? int(1 + paintId(o.fill, o.fillTok)) : int(0);
    switch (x.cmd) {
      case 'circle': { let rx, ry; if (o.size) { rx = binE('*', conv(ex(o.size[0]), 'num'), num(.5), x); ry = binE('*', conv(ex(o.size[1]), 'num'), num(.5), x); } else { rx = hold(f('radius', 4)); ry = rx; } return L('d_shape', int(1), at(), rx, ry, f('angle', 0), num(0), num(0), fill, alpha, f('glow', 0)); }
      case 'box': { if (!o.size) die('A box needs a size, like: size 10 x 20', x); return L('d_shape', int(0), at(), binE('*', conv(ex(o.size[0]), 'num'), num(.5), x), binE('*', conv(ex(o.size[1]), 'num'), num(.5), x), f('angle', 0), f('round', 0), f('outline', 0), fill, alpha, f('glow', 0)); }
      case 'ngon': { const r = hold(f('radius', 8)); return L('d_shape', int(8), at(), r, r, f('angle', 0), f('sides', 6), f('round', 0), int(0), alpha, f('glow', 0)); }
      case 'ring': { const r = hold(f('radius', 8)); return L('d_shape', int(5), at(), r, r, f('angle', 0), f('width', 1), f('arc', Math.PI * 2), int(0), alpha, f('glow', 0)); }
      case 'glow': { const r = hold(f('radius', 20)); return L('d_shape', int(7), at(), r, r, num(0), num(0), num(0), int(0), alpha, f('strength', 1)); }
      case 'line': { const w = hold(f('width', 1)); return L('d_line', toPos(ex(o.from), o.from), toPos(ex(o.to), o.to), w, o.end ? f('end', 1) : w, alpha, f('glow', 0)); }
      case 'limb': { const w = hold(f('width', 2)); return L('d_limb', toPos(ex(o.from), o.from), toPos(ex(o.to), o.to), f('upper', 10), f('lower', 10), w, o.end ? f('end', 1) : w, f('bend', 1), alpha, f('glow', 0)); }
      case 'text': { let e = ex(x.a); if (e.t !== 'text') e = strOf([{ e, node: x }]); const al = { left: 0, center: 1, right: 2 }[o.align || 'left'] ?? die('align is left, center or right', x), fo = { pixel: 0, serif: 1, sans: 2 }[o.font || (cfg.pixel ? 'pixel' : 'serif')] ?? die('font is pixel, serif or sans', x); emit(e.pre); return L('d_text', R('text', e.parts), at(), f('size', cfg.pixel ? 8 : 24), int(al), int(fo), alpha, f('glow', 0)); }
      case 'image': { const s = sprites.get(x.a) || die(`There is no sprite called "${x.a}"`, x); return L('d_sprite', binE('+', int(s.first), o.frame ? conv(ex(o.frame), 'int') : int(0), x), at(), f('scale', 1), f('scale', 1), f('angle', 0), alpha, f('glow', 0), num(0)); }
      case 'light': return L('d_light', at(), f('radius', 60), o.color ? conv(col, 'color') : R('color', [1, .85, .6, 1].map(v => O.f64(v))), binE('*', f('power', 1), o.flicker ? callLib('flicker', [f('flicker', .15)]) : num(1), x), f('angle', 0), f('cone', 7));
    }
  }
  const usedFills = []; function paintId(n, t) { const p = paints.get(n) || die(`There is no paint called "${n}"`, t, near(n, paints.keys()) ? `Did you mean "${near(n, paints.keys())}"?` : undefined); let i = usedFills.indexOf(n); if (i < 0) i = usedFills.push(n) - 1; return i; }

  // ================================================================ sprites, particles, materials -> tables
  let frameN = 0, clipN = 0; const frames = [], clips = [];
  for (const s of sprites.values()) {
    s.first = frameN; s.frameIds = new Map(); s.clipIds = new Map();
    if (!s.frames.length) die('This sprite has no frames', s.d);
    for (const fr of s.frames) { const rows = fr.rows.replace(/^\r?\n/, '').replace(/\r?\n[ \t]*$/, '').split(/\r?\n/), ind = Math.min(...rows.filter(r => r.trim()).map(r => r.match(/^ */)[0].length)), g = rows.map(r => r.slice(ind)), w = Math.max(...g.map(r => r.length)), px = [];
      g.forEach((r, y) => { for (let x = 0; x < w; x++) { const c = r[x]; if (c && c !== '.' && c !== ' ') { const p = s.palette[c]; if (!p) die(`The drawing uses "${c}", which isn't in the palette`, fr.t); px.push([x, y, p]); } } }); s.frameIds.set(fr.n, frameN++); frames.push({ w, h: g.length, px }); }
    for (const c of s.clips) { s.clipIds.set(c.n, clipN++); clips.push({ fps: c.fps, once: c.once, f: c.f.map(n => s.frameIds.get(n) ?? die(`There is no frame called "${n}"`, c.t)) }); }
  }

  // ================================================================ object types
  for (const k of kinds.values()) {
    const sp = k.items.find(i => i.k === 'sprite'); if (sp) k.sprite = sprites.get(sp.n) || die(`There is no sprite called "${sp.n}"`, sp.nt, near(sp.n, sprites.keys()) ? `Did you mean "${near(sp.n, sprites.keys())}"?` : undefined);
    // properties first so any object can refer to any other
    let ci = 0; for (const it of k.items) {
      if (it.k === 'prop') { const b = props.get(it.n); if (b?.base) continue; let t; if (it.ty) t = typ(it.ty, it); else { begin('_t', [I32], [], { kind: k, self: 0 }); M.funcs.pop(); const e = ex(it.v); end(); t = e.t === 'int' ? 'num' : e.t === 'raw' ? 'entity' : e.t; if (t === 'void') die(`"${it.n}" needs a value`, it); } if (b && b.t !== t) die(`"${it.n}" is ${TYPE_NAMES[b.t]} in another object, but ${TYPE_NAMES[t]} here`, it, 'A property name must hold the same type everywhere'); if (!b) addProp(it.n, t, false); k.own.set(it.n, it); }
      if (['when', 'every'].includes(it.k)) { it.hid ??= `_${it.k}_${k.n}_${k.rules = (k.rules || 0) + 1}`; if (!props.has(it.hid)) addProp(it.hid, it.k === 'when' ? 'int' : 'num', true, { hidden: true }); }
      if (it.k === 'chain') { it.hid = '_chain' + ci++; if (!props.has(it.hid)) addProp(it.hid, 'int', true, { hidden: true }); if (it.o.at === undefined) it.o.at = null; if (it.cn && !props.has(it.cn)) { addProp(it.cn, 'int', false); k.own.set(it.cn, it); } }
    }
    const springs = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(springs); if (x.k === 'spring') { const n = '_spr' + (x.s + (x.lib ? 1e6 : 0)); if (!props.has(n)) addProp(n, 'num', true, { hidden: true }); } for (const v of Object.values(x)) if (v && typeof v === 'object') springs(v); };
    springs(k.items);
  }
  for (const g of globals.values()) gtype(g);
  const ref2 = (n, i, p) => [O.i32(0), p, O.ld(0x39, arrays.get(n).addr + i * 8)];
  const tables = {}; const tabFns = { draw: [], hit: [] };
  const mkv = (n, ps) => { const f = M.func(n); f.ps = ps; return f; };
  if (opt.kernel) {
    // Same typed function lowering, analysis, guards and optimizations. Stop
    // before allocating any world data, callbacks or engine entry points.
    const entries = [];
    for (const name of opt.kernel) {
      const fn = fns.get(name) || die('No kernel function named "' + name + '"',user[0]);
      if (fn.d.generic) die('Export a concrete wrapper for a generic kernel',fn.d);
      need(fn);
      if (!['int','num','bool','void'].includes(fn.ret)) die('A kernel result must be scalar',fn.d);
      M.exports.push([name, fn.f]);
      entries.push({name, params:fn.ps.map(p => p.t), result:fn.ret});
    }
    for (const f of allFns) if (!f.state && !f.d.generic) need(f);
    const effects = checkEffects();
    M.pages = Math.ceil(mem / 65536);
    const wasm = M.build();
    return {
      wasm, entries, effects, contracts, warnings, pages:M.pages, names:M.funcs.map(f=>f.name), memory:memoryPlan(mem),
      ...(nativeLoops && { nativeLoops }),
      imports:M.imports.map(i=>i.name), files:files.map(f=>({name:f.name || '',base:f.base})),
      sourceFiles:contracts.length ? Object.fromEntries(files.map(f=>[f.name || '',f.src])) : {},
      arrays:Object.fromEntries([...arrays].map(([n,a])=>[n,{t:a.t,a:a.addr,n:a.len}])),
      stats:{bounds,optimizations,loopReport,bytes:wasm.length,functions:M.funcs.length,lines:src.split('\n').length}
    };
  }
  for (const k of kinds.values()) { k.init = mkv('init ' + k.n, [I32]); k.finish = mkv('finish ' + k.n, [I32]); k.tick = mkv('tick ' + k.n, []); k.drawF = mkv('draw ' + k.n, [I32]); k.hitF = mkv('hit ' + k.n, [I32, I32]); k.dieF = mkv('die ' + k.n, [I32]); k.keepF = mkv('keep ' + k.n, []); }
  const cloneF = mkv('clone', [I32, I32]), textsF = mkv('texts', []);
  const into = (f, o, fn) => { stack.push(F); F = { f, scopes: [new Map()], cur: f.code, kind: null, self: null, timed: false, loops: [], nl: f.ps.length, slotTop: 0, ...holding(), ...o }; fn(); seal(F); F = stack.pop(); };
  const setp = (n, e) => emit(propRef(selfRaw(), props.get(n)).store(conv(e, props.get(n).t)));
  const getp = n => propRef(selfRaw(), props.get(n)).load();
  const loopKind = (k, fn) => { const j = tmp(I32), n = tmp(I32), i = tmp(I32); F.self = i; F.kind = k; const Lo = label(), Br = label(), Co = label(); emit(O.i32(k.id * 4), O.ld(0x28, arrays.get('klist_n').addr), O.set(n), { blk: 'block', L: Br, body: [{ blk: 'loop', L: Lo, body: [O.get(j), O.get(n), O.ge, { br: Br, cond: true }, { blk: 'block', L: Co, body: sub(() => { emit(O.get(j), O.i32(2), O.shl, O.ld(0x28, arrays.get('klist').addr + k.id * MAX * 4), O.tee(i), O.i32(2), O.shl, O.ld(0x28, props.get('alive').addr), O.eqz, { br: Co, cond: true }); fn(); }) }, O.get(j), O.i32(1), O.add, O.set(j), { br: Lo }] }] }); };
  function ticker(it, name) { // when / every / at / always, for objects and top level
    const H = it.hid; const cell = () => F.self !== null ? propRef(selfRaw(), props.get(H)) : globalRef(globals.get(H));
    if (it.k === 'always') { if (isTimed(it.b)) { const bad = it.b.find(isTimed); if (bad.k !== 'do') die(`This code runs every frame, so it can't wait`, bad, 'Put it in an animation and start it with "when" or "every"'); } const go = () => { F.bg = true; body(it.b); F.bg = false; }; if (it.c) emit(flat(conv(ex(it.c), 'bool', it.c, '"while"')), { iff: 1, a: sub(go) }); else emit({ blk: 'block', L: label(), body: sub(go) }); }
    else if (it.k === 'when') { const c = hold(conv(ex(it.c), 'bool', it.c, '"when"')), r = cell(); emit(c.parts, r.load().parts, O.eqz, O.and, { iff: 1, a: sub(() => { emit(r.store(R('int', c.parts))); run(it.b, name + ' when', it); }), b: [r.store(R('int', c.parts))] }); }
    else if (it.k === 'every') { const r = cell(), d = hold(conv(ex(it.d), 'num', it.d)); emit(r.store(R('num', [[r.load().parts, loadAt('num', O.i32(0), globals.get('dt').addr).parts, O.fadd]])), r.load().parts, d.parts, O.fge, { iff: 1, a: sub(() => { emit(r.store(R('num', [[r.load().parts, d.parts, O.fsub]]))); run(it.b, name + ' every', it); }) }); }
    else if (it.k === 'at') { const d = hold(conv(ex(it.d), 'num', it.d)), t = F.self !== null ? hold(getp('age')) : hold(globalRef(globals.get('time')).load()); emit(t.parts, d.parts, O.fge, t.parts, loadAt('num', O.i32(0), globals.get('dt').addr).parts, O.fsub, d.parts, O.flt, O.and, { iff: 1, a: sub(() => run(it.b, name + ' at', it)) }); }
    else if (it.k === 'on' && (it.ev === 'press' || it.ev === 'release')) { const ks = it.keys.flatMap(n => inputs.get(n) || [keyId(n, it)]), ka = arrays.get('keys').addr; emit(ks.map((k, i) => [O.i32(0), O.ld(0x28, ka + k * 4), i ? O.or : []]), O.i32(it.ev === 'press' ? 2 : 4), O.and, { iff: 1, a: sub(() => run(it.b, name + ' key', it)) }); }
    else if (it.k === 'on' && it.ev === 'click') { emit(globalRef(globals.get('mouse_pressed')).load().parts, { iff: 1, a: sub(() => run(it.b, name + ' click', it)) }); }
  }
  // functions in a "return" inside always blocks must not skip other handlers: wrap each in its own function
  function isolated(k, it, i) { const f = mkv(`${k ? k.n + ' ' : ''}${it.k} ${it.ev || ''}#${i}`, k ? [I32] : []); into(f, { kind: k, self: k ? 0 : null }, () => {
      context('simulation',[it.ev||it.k,...(it.keys||[])].join(' '));
      ticker(it,k?k.n:'game');
    }); return f; }
  const hasReturn = b => JSON.stringify(b, (kk, v) => kk === 'c' ? undefined : v).includes('"k":"return"');

  for (const k of kinds.values()) {
    const m = k.mat ? mats.get(k.mat) : null, fl = k.flags, shape = k.items.find(i => i.k === 'shape');
    into(k.init, { kind: k, self: 0 }, () => {
      for (const p of props.values()) if (!p.base && p.n[0] !== '_') emit(propRef(selfRaw(), p).store(R(p.t, Array(NP[p.t]).fill(wt(p.t) === F64 ? O.f64(0) : O.i32(0)))));
        else if (p.hidden) emit(propRef(selfRaw(), p).store(R(p.t, [wt(p.t) === F64 ? O.f64(0) : O.i32(0)])));
      if (m) { setp('mat', int(m.id)); for (const n of ['density', 'friction', 'bounce']) if (m[n] !== undefined) setp(n, num(m[n])); if (m.color) setp('color', R('color', m.color.map(v => O.f64(v)))); }
      if (k.sprite) { const f = frames[k.sprite.first]; setp('frame', int(k.sprite.first)); setp('w', num(f.w)); setp('h', num(f.h)); setp('clip', int(-1)); if (k.sprite.clips.length) emit(callLib('clip_play', [R('int', selfRaw().parts), int([...k.sprite.clipIds.values()][0])]).pre0); }
      if (shape) { const sz = i => conv(ex(shape.size[i]), 'num', shape); setp('shape', int({ none: 0, box: 1, circle: 2, capsule: 3, ngon: 4, poly: 5 }[shape.s])); if (shape.pts) { shape.pts.forEach((q, i) => { const v = hold(conv(ex(q), 'vec', q, 'A corner')); emit(ref2('tmp_cx', i, v.parts[0]), ref2('tmp_cy', i, v.parts[1])); }); emit(callLib('poly_set', [R('int', selfRaw().parts), int(0), int(shape.pts.length)]).pre0); setp('tex_x', num(0)); setp('tex_y', num(0)); } if (shape.size) { setp('w', sz(0)); setp('h', sz(1)); } if (shape.r) { const r = hold(conv(ex(shape.r), 'num', shape)); setp('w', binE('*', r, num(2), shape)); setp('h', binE('*', r, num(2), shape)); } if (shape.n) setp('sides', ex(shape.n)); }
      const fillIt = k.items.find(i => i.k === 'fill'); if (fillIt) setp('fill', int(1 + paintId(fillIt.n, fillIt.nt)));
      for (const n of ['fixed', 'upright', 'sensor', 'floating', 'ghost', 'water', 'oneway', 'bullet']) if (fl.has(n)) setp({ floating: 'weight', ghost: 'solid' }[n] || n, int(n === 'floating' || n === 'ghost' ? 0 : 1));
      if ((fl.has('fixed') || fl.has('shadow')) && !fl.has('shadowless') && !fl.has('sensor') && !fl.has('water')) setp('shadow', int(1)); if (fl.has('unlit')) setp('lit', int(0)); if (fl.has('water')) { setp('color', R('color', [45, 111, 143, 255].map(v => O.f64(v / 255)), [], { stable: true })); setp('alpha', num(.65)); setp('layer', int(2)); }
      const seen = new Map(); for (const it of k.items) if (it.k === 'prop') { if (seen.has(it.n) && !it.lib && seen.get(it.n) === k.d) die(`"${it.n}" is set twice in ${k.n}`, it); const p = props.get(it.n); emit(propRef(selfRaw(), p).store(conv(it.v.k === 'num' || true ? ex(it.v) : 0, p.t, it.v, `"${it.n}"`))); }
    });
    into(k.finish, { kind: k, self: 0 }, () => {
      for (const it of k.items) if (it.k === 'holds') emit(callLib('add_amount', [handle(selfRaw()), int(species.get(it.f)), conv(ex(it.v), 'num', it.v, 'An amount')]).pre0);
      emit(callLib('body_setup', [R('int', selfRaw().parts)]).pre0, callLib('resize', [R('int', selfRaw().parts)]).pre0);
      for (const it of k.items) if (it.k === 'chain') { const o = it.o, f = (n, d) => o[n] ? conv(ex(o[n]), 'num', o[n], `"${n}"`) : num(d), at = o.at ? hold(conv(ex(o.at), 'vec', o.at)) : R('vec', [O.f64(0), O.f64(0)], [], { stable: true }); const c = hold(callLib('chain_new', [R('int', selfRaw().parts), f('links', 8), f('length', 5), at, f('weight', 1), f('drag', .04), f('wave', 0), f('stiff', 0), getp(it.hid)])); setp(it.hid, c); if (it.cn) setp(it.cn, c); }
      for (const it of k.items) if (it.k === 'on' && it.ev === 'start') emit(O.get(0), call0(null_(k, it)));
    });
    const T = k.items.filter(it => ['when', 'every', 'at', 'always'].includes(it.k) || (it.k === 'on' && ['press', 'release', 'click'].includes(it.ev)));
    into(k.tick, {}, () => { loopKind(k, () => {
      setp('age', binE('+', getp('age'), globalRef(globals.get('dt')).load(), k.d));
      for (const it of k.items) if (it.k === 'control') { const o = it.o, f = (n, d) => o[n] ? conv(ex(o[n]), 'num', o[n], `"${n}"`) : num(d); emit(callLib(it.m === 'platformer' ? 'platformer_control' : it.m === 'topdown' ? 'topdown_control' : die('control is platformer or topdown', it), it.m === 'platformer' ? [R('int', selfRaw().parts), f('speed', 110), f('jump', 40)] : [R('int', selfRaw().parts), f('speed', 100)]).pre0); }
      T.forEach((it, i) => { if (opt.trace || hasReturn(it.b)) { const f = isolated(k, it, i); F.wild = true; emit(O.get(F.self), O.call(f.i)); } else ticker(it, k.n); });
    }); });
    into(k.drawF, { kind: k, self: 0, inDraw: true }, () => {
      for (const it of k.items) if (it.k === 'chain' && it.o.behind) drawChain(it);
      if (fl.has('water') && !k.sprite && !k.items.some(it => it.k === 'drawblock')) emit(callLib('draw_water_ent', [R('int', selfRaw().parts)]).pre0);
      if (!fl.has('water') && (k.sprite || shape && shape.s !== 'none')) emit(callLib(k.sprite ? 'draw_sprite_ent' : 'draw_shape_ent', [R('int', selfRaw().parts)]).pre0);
      for (const it of k.items) if (it.k === 'chain' && !it.o.behind) drawChain(it);
      for (const it of k.items) if (it.k === 'kindlight') { const d = it.d; if (d.o.at) { d.o = { ...d.o, at: { k: 'bin', op: '+', a: { k: 'get', o: { k: 'id', n: 'self' }, n: 'pos', line: it.line }, b: d.o.at, line: it.line, s: it.s, e: it.e } }; } draw(d); }
      for (const it of k.items) if (it.k === 'drawblock') { if (isTimed(it.b)) die("Drawing code can't wait", it.b.find(isTimed)); body(it.b); }
    });
    into(k.hitF, { kind: k, self: 0 }, () => {
      const other = R('raw', [O.get(1)], [], { stable: true });
      for (const it of k.items) if (it.k === 'on' && it.ev === 'hit') { const hk = it.kind ? getKind(it.kind, it.kt) : null, go = () => run(it.b, k.n + ' hit', it, [{ n: it.as, e: other, kind: hk }]); if (hk) emit(O.get(1), O.i32(2), O.shl, O.ld(0x28, props.get('kind').addr), O.i32(hk.id), O.eq, { iff: 1, a: sub(go) }); else emit({ iff: 1 } && sub(go)); }
      if (m?.brittle && !fl.has('fixed') && !fl.has('upright')) emit(getp('alive').parts, { iff: 1, a: sub(() => { const r = callLib('breaks_from', [R('int', [O.get(0)]), R('int', [O.get(1)])]); emit(r.pre, r.parts, { iff: 1, a: sub(brk) }); }) });
      function brk() { emit(callLib('shatter', [R('int', selfRaw().parts)]).pre0); for (const it of k.items) if (it.k === 'on' && it.ev === 'break') run(it.b, k.n + ' break', it); }
    });
    into(k.dieF, { kind: k, self: 0 }, () => { for (const it of k.items) if (it.k === 'on' && it.ev === 'destroy') { F.self = 0; const kd = F.kind; run(it.b, k.n + ' destroy', it); F.kind = kd; } });
    into(k.keepF, {}, () => { const ks = k.items.filter(i => i.k === 'keep'); if (ks.length) loopKind(k, () => ks.forEach(it => assign({ k: 'set', op: '=', l: it.l, v: it.v, line: it.line, s: it.s, e: it.e }))); });
  }
  into(cloneF, {}, () => { const skip = new Set(['gen', 'alive', 'kind', 'site']); for (const p of props.values()) { if (skip.has(p.n) || p.n.startsWith('_chain')) continue; emit(propRef(R('raw', [O.get(0)], [], { stable: true }), p).store(propRef(R('raw', [O.get(1)], [], { stable: true }), p).load())); } });
  function null_(k, it) { const n = `_start${k.id}_${it.s}`; if (!fns.has(n)) { const f = mkv(n, [I32]); fns.set(n, { n, f, state: 2, ps: [], ret: 'void', d: {} }); into(f, { kind: k, self: 0 }, () => run(it.b, k.n + ' start', it)); } return n; }
  function drawChain(it) { const o = it.o, w = hold(o.width ? conv(ex(o.width), 'num', o.width) : num(3)), c = hold(o.color ? conv(ex(o.color), 'color', o.color) : getp('color')); emit(callLib('chain_draw', [getp(it.hid), w, o.end ? conv(ex(o.end), 'num', o.end) : num(1), c, o.tip ? conv(ex(o.tip), 'color', o.tip) : c, o.glow ? conv(ex(o.glow), 'num', o.glow) : num(0)]).pre0); }

  // ================================================================ whole-program functions
  const exp = (n, ps, fn, rs = []) => { const f = mkv(n, ps); f.rs = rs; M.exports.push([n, f]); into(f, { wild: true }, fn);
    if (n !== 'part') f.code = [() => makers?.size ? [O.i32(0), O.i32(4), O.ld(0x36, globals.get('root_p').addr)] : [], f.code]; // an error can have left a frame open
    return f; };
  top.forEach((it, i) => { if (['when', 'every'].includes(it.k)) { it.hid = `_top${it.k}${i}`; globals.set(it.hid, { n: it.hid, lib: 'x', t: it.k === 'when' ? 'int' : 'num', addr: alloc(8), d: {} }); layoutSig.push(it.hid); } });
  // Fixed stream tags are part of the save and replay contract.
  const streams={seed:0,seed_world:0x619ba215,seed_idle:0x6a52057b,seed_camera:0x492c7949,seed_particles:0x799dd683};
  exp('init', [], () => {
    for (const g of globals.values()) if (g.lib && g.d?.v && g.n !== 'root_p') { // root_p is set before this function opens its own frame
      const tag=streams[g.n], e=Object.hasOwn(streams,g.n) ?
        int(((opt.seed??77003)^tag) || (tag^1)) : ex(g.d.v);
      emit(globalRef(g).store(conv(e,g.t,g.d.v)));
    }
    emit(callLib('core_init', []).pre0); F.lib = undefined;
    emit(globalRef(globals.get('dt')).store(num(1 / cfg.tick)), globalRef(globals.get('screen_w')).store(num(cfg.width)), globalRef(globals.get('screen_h')).store(num(cfg.height)), globalRef(globals.get('pixel_mode')).store(int(cfg.pixel ? 1 : 0)));
    if (worldNode) for (const o of worldNode.o) { const g = globals.get('world_' + o.n); if (!g) { const l = [...globals.keys()].filter(k => k.startsWith('world_')).map(k => k.slice(6)); die(`"world" has no setting "${o.n}"`, o.t, near(o.n, l) ? `Did you mean "${near(o.n, l)}"?` : `Settings: ${l.join(', ')}`); } if (o.v === null) die(`"${o.n}" needs a value`, o.t); emit(globalRef(g).store(conv(ex(o.v), g.t, o.v, `"${o.n}"`))); }
    for (const g of globals.values()) {
      if (g.lib || !g.d?.v) continue;
      if (g.struct) {
        const sg = structGlobals.get(g.n), e = ex(g.d.v);
        if (e.t !== 'struct:' + g.struct.n) die(`"${g.n}" needs ${g.struct.n}, but got ${typeLabel(e.t)}`, g.d.v);
        emit(e.pre);
        for (const f of g.struct.fields) emit(globalRef(sg.fields.get(f.n)).store(e.vals.get(f.n)));
        continue;
      }
      if (g.addr === undefined) continue;
      let e = conv(fit(ex(g.d.v,g.t,g.d.u), g.d.v, declared(g.d), `"${g.n}"`), g.t, g.d.v);
      emit(globalRef(g).store(e));
    }
    const starts = top.filter(t => t.k === 'on' && t.ev === 'start'); for (const it of starts) run(it.b, 'start', it);
    if (!starts.length) { const sc = [...fns.values()].find(f => f.d.scene); if (sc) emit(invoke(sc, { args: [], f: sc.n, line: sc.d.line, s: sc.d.s, e: sc.d.e }, null).pre); }
  });
  const stages=['input','simulation','animation','physics','presentation'];
  for(const name of Object.keys(opt.schedule||{}))if(!stages.includes(name))die('Unknown stage '+name,null);
  function stage(name) {
    context(name,name);
    const plan=opt.schedule?.[name];
    if(!plan)return;
    if(!Array.isArray(plan.tasks)||new Set(plan.tasks).size!==plan.tasks.length)die('Expected distinct tasks for '+name,null);
    for(const n of plan.tasks){
      const f=fns.get(n);
      if(!f || f.d.lib || f.timed || f.d.ps.length)die('Expected a non-waiting zero-argument task '+n,f?.d);
      const task=need(f);
      if(task.ret!=='void')die('A scheduled task must return no value',f.d);
      context(name,n);
      emit(O.call(task.f.i));
    }
  }
  function checkStages() {
    for(const [stage,plan] of Object.entries(opt.schedule||{})){
      const writers=new Map();
      for(const task of plan.tasks){
        for(const field of stateEffects[task].writes){
          const first=writers.get(field);
          if(first && plan.ordered!==true){
            const sum=n=>fns.get(n).d.b.every(s=>s.k==='set'&&s.l.k==='id'&&s.l.n===field&&s.op==='+=');
            if(plan.reductions?.[field]!=='sum'||!sum(first)||!sum(task))
              die(stage+' has multiple writers for '+field+': '+first+' and '+task,fns.get(task).d,
                'Declare ordered execution or use a sum reduction for additive tasks.',{code:'E1302'});
          }
          writers.set(field,task);
        }
      }
    }
  }
  exp('step', [], () => {
    emit(callLib('step_begin', []).pre0);
    stage('input');
    stage('simulation');
    top.forEach((it, i) => { if (['when', 'every', 'at', 'always'].includes(it.k) || (it.k === 'on' && ['press', 'release', 'click'].includes(it.ev))) emit(O.call(isolated(null, it, i).i)); });
    for (const k of kinds.values()) emit(O.call(k.tick.i));
    emit(callLib('fibers_tick', []).pre0);
    stage('animation');
    stage('physics');
    emit(callLib('physics_step', []).pre0); if (fns.has('solid_tick')) emit(callLib('solid_tick', []).pre0); if (fns.has('scene_tick')) emit(callLib('scene_tick', []).pre0);
    for (const k of kinds.values()) emit(O.call(k.keepF.i));
    const ks = top.filter(t => t.k === 'keep'); ks.forEach(it => assign({ k: 'set', op: '=', l: it.l, v: it.v, line: it.line, s: it.s, e: it.e }));
    emit(callLib('step_end', []).pre0);
    const i = tmp(I32); emit({ blk: 'block', L: F.x = label(), body: [{ blk: 'loop', L: F.y = label(), body: sub(() => { emit(callLib('next_dead', []).parts, O.tee(i), O.eqz, { br: F.x, cond: true }); for (const k of kinds.values()) if (k.items.some(t => t.k === 'on' && t.ev === 'destroy')) emit(O.get(i), O.i32(2), O.shl, O.ld(0x28, props.get('kind').addr), O.i32(k.id), O.eq, { iff: 1, a: [O.get(i), O.call(k.dieF.i)] }); emit({ br: F.y }); }) }] });
    emit(callLib('sweep_dead', []).pre0);
    for (const p of props.values()) for (let i = 0; i < NP[p.t]; i++) emit(O.i32(0), wt(p.t) === F64 ? O.f64(0) : O.i32(0), O.ld(stOp(p.t), p.addr + i * 8)); // slot 0 is "nothing" and stays empty
  });
  exp('render', [], () => {
    stage('presentation');
    emit(callLib('render_world', []).pre0);
    for (const t of top) if (t.k === 'drawblock') { if (isTimed(t.b)) die("Drawing code can't wait", t.b.find(isTimed)); body(t.b); }
    emit(callLib('render_front', []).pre0); for (const h of huds) { if (isTimed(h.b)) die("The hud is drawn every frame, so it can't wait", h.b.find(isTimed)); body(h.b); } emit(callLib('render_end', []).pre0);
  });
  exp('part', [I32, I32, I32], () => emit(O.get(1), O.get(2), O.get(0), 0x11, ...E.wasm.uleb(M.type([I32, I32], [])), 0));
  exp('fresh', [I32], () => { const i = tmp(I32); emit(flat(callLib('ent_new', [R('int', [O.get(0)])])), O.set(i)); for (const k of kinds.values()) emit(O.get(0), O.i32(k.id), O.eq, { iff: 1, a: [O.get(i), () => O.call(k.init.i)] }); emit(O.get(i)); }, [I32]);
  exp('edit_setup', [I32], () => { emit(callLib('body_setup', [R('int', [O.get(0)])]).pre0); });
  tests.forEach((test, i) => {
    if (isTimed(test.b)) die('A test runs immediately and cannot wait', test);
    exp('test_' + i, [], () => body(test.b));
  });
  if ([...standard.keys()].some(n => api[n].result === 'text')) M.exports.push(['text_room', need(libraryFns.get('text_room')).f]);
  if (lists.size) M.exports.push(['list_fit', need(libraryFns.get('list_fit')).f]);
  for (const n of ['pick_at', 'play_input']) if (fns.has(n)) { const f = need(fns.get(n)); M.exports.push([n, f.f]); }
  if(opt.checkLibraries)for(const f of libraryFns.values())if(!f.state)need(f);
  // compile everything the program never calls too, so mistakes are still reported
  for (const f of allFns) if (!f.d.lib && !f.d.generic && f.state === 0 && (f.d.pure || f.d.needs || constrained(f) || f.d.ps.every(p => p.ty))) need(f);
  for (const f of allFns) if (!f.d.lib && !f.state && (f.d.ret || hasRet(f.d.b))) missingValue(f.d);
  // Even an unused untyped function must not hide a hole in a release.
  if(src.includes('?')){
    function checkHoles(o) {
      if(!o || typeof o!=='object')return;
      if(o.k==='hole')hole(o);
      for(const v of Object.values(o))checkHoles(v);
    }
    checkHoles(user);
  }
  const known = new Set(['when', 'every', 'at', 'always', 'on', 'drawblock', 'keep']); for (const t of top) if (t.k === 'on' && ['hit', 'destroy', 'break'].includes(t.ev)) die(`"on ${t.ev}" belongs inside an object`, t);

  // ================================================================ paints (GPU code)
  const uniforms = new Map(); const gl = E.glsl({ paints, fns, consts, globals, gtype: g => gtype(g), die, near, uniforms, cev });
  const wanted = new Set([...usedFills, ...layers.map(l => l.n), ...(post ? [post.n] : []), ...paints.keys()]);
  for (const l of [...layers, ...(post ? [post] : [])]) if (!paints.has(l.n)) die(`There is no paint called "${l.n}"`, l.nt, near(l.n, paints.keys()) ? `Did you mean "${near(l.n, paints.keys())}"?` : undefined);
  const paintSrc = {}; for (const n of wanted) paintSrc[n] = gl.paint(n);

  // For a move: str_move for every place outside this moment that can hold a
  // text. The same places that E.pack in src/keep.js writes into a save.
  function everyText() {
    const one = O.call(libraryFns.get('str_move').f.i), many = O.call(libraryFns.get('str_moves').f.i), A = n => arrays.get(n).addr, G = n => globals.get(n).addr, text = d => d.addr !== undefined && storage(d.t) === 'text';
    const code = [O.i32(A('tmp_texts')), O.i32(0), O.ld(0x28, G('root_p')), O.i32(2), O.shr, O.i32(4), many];
    for (const g of globals.values()) if (text(g)) code.push(O.i32(g.addr), one);
    for (const a of arrays.values()) if (text(a)) code.push(O.i32(a.addr), O.i32(a.len + 1), O.i32(4), many);
    for (const a of lists.values()) if (text(a)) code.push(O.i32(0), O.ld(0x28, a.addr), O.i32(0), O.ld(0x28, a.addr + 4), O.i32(4), many);
    for (const p of props.values()) if (text(p)) code.push(O.i32(p.addr), O.i32(MAX), O.i32(4), many);
    const held = M.table.map((f, i) => [i, waits.get(f)?.texts || []]).filter(([, q]) => q.length), Lo = label(), Br = label();
    if (held.length) { // code that waits: the frames of all fibers that are still running
      textsF.locals.push(I32, I32);
      const at = n => [O.get(0), O.i32(2), O.shl, O.ld(0x28, A(n))];
      code.push({ blk: 'block', L: Br, body: [{ blk: 'loop', L: Lo, body: [O.get(0), O.i32(0), O.ld(0x28, G('fib_hi')), O.ge, { br: Br, cond: true },
        at('fib_act'), { iff: 1, a: [at('fib_fn'), O.set(1), held.map(([i, q]) => [O.get(1), O.i32(i), O.eq, { iff: 1, a: q.map(k => [O.get(0), O.i32(FRAME), O.mul, O.i32(A('fib_frame') + k * 8), O.add, one]) }])] },
        O.get(0), O.i32(1), O.add, O.set(0), { br: Lo }] }] });
    }
    return code;
  }
  // ================================================================ finish memory image
  tables.draw = M.table.length; M.table.push(mkv('nop', [I32])); for (const k of kinds.values()) M.table.push(k.drawF);
  const nop2 = mkv('nop2', [I32, I32]); for (const T of ['init', 'finish']) { tables[T] = M.table.length; M.table.push(mkv('nop_' + T, [I32])); for (const k of kinds.values()) M.table.push(k[T]); } tables.hit = M.table.length; M.table.push(nop2); for (const k of kinds.values()) M.table.push(k.hitF);
  const stateEnd = mem = (mem + 4095) & ~4095; const mark = [];
  // Layout 2 uses an i32 byte count followed by NFC UTF-8. Only the
  // optional bitmap HUD has a fixed number of non-ASCII glyph slots.
  const encoder=new TextEncoder(),glyphs=new Set();
  for (const t of texts.values()) {
    const s=t.s.normalize('NFC'), b=encoder.encode(s);
    for(const c of s){
      if(glyphs.size===128)break;
      if(c.codePointAt(0)>=128)glyphs.add(c);
    }
    t.ref=alloc(4+b.length,4);
    mark.push([t.ref,[b.length&255,b.length>>>8&255,b.length>>>16&255,b.length>>>24,...b]]);
  }
  const letters=[...glyphs];
  for (const a of lists.values()) mark.push([a.addr, [...new Uint8Array(new Int32Array([a.spare]).buffer)]]);
  const bytes = new ArrayBuffer(8), bv = new DataView(bytes); const poke = (n, i, v) => { const a = arrays.get(n), z = elSize(a.t); if (i >= a.len) die(`Too many entries for ${n}`, null); if (a.t === 'num') bv.setFloat64(0, v, true); else if (a.t === 'f32') bv.setFloat32(0, v, true); else bv.setInt32(0, v, true); mark.push([a.addr + i * z, [...new Uint8Array(bytes, 0, z)]]); };
  if(arrays.has('tmp_unicode'))letters.forEach((s,i)=>poke('tmp_unicode',i,s.codePointAt(0)));
  for (const p of parts.values()) {
    const o = Object.fromEntries(p.o.map(q => [q.n, { v: rng(q.v), t: q.t }])); const okk = ['color', 'size', 'life', 'speed', 'angle', 'gravity', 'drag', 'glow', 'shape', 'spin', 'swirl', 'layer', 'fade', 'pull', 'stretch', 'light', 'area']; for (const n in o) if (!okk.includes(n)) die(`Particles have no setting "${n}"`, o[n].t, near(n, okk) ? `Did you mean "${near(n, okk)}"?` : `Settings: ${okk.join(', ')}`);
    const two = (n, a, b) => { const v = o[n]?.v; if (v === undefined) return [a, b ?? a]; if (typeof v === 'number') return [v, v]; if (v.from !== undefined) return [v.from, v.to]; if (v.a !== undefined) return [v.a, v.b]; return [v, v]; };
    const c = two('color', [1, 1, 1, 1]).map(x => x.length === 3 ? [...x, 1] : x), S = [...c[0], ...c[1], ...two('size', 2, 0), ...two('life', .8), ...two('speed', 40), ...two('angle', 0, Math.PI * 2), two('gravity', 0)[0], two('drag', 1)[0], two('glow', 0)[0], { square: 0, circle: 1, glow: 2, spark: 3 }[o.shape?.v ?? 'square'] ?? die('Particle shapes: square, circle, glow, spark', o.shape.t), two('spin', 0)[1], two('swirl', 0)[0], two('layer', 1)[0], two('pull', 6)[0], two('light', 0)[0], two('area', 0)[0]];
    S.forEach((v, i) => poke('ps_def', p.id * 32 + i, v));
  }
  for (const m of mats.values()) [m.density ?? 1000, m.stiffness ?? 0, m.strength ?? 0, m.dynamic ?? 1, m.brittle ?? 0, m.conductivity ?? 0.5, m.heat ?? 1000, m.melts ?? 0, m.fusion ?? 3e5, m.ignites ?? 0, m.emissivity ?? 0.9, m.burn?.joules ?? 0, m.burn?.oxygen ?? 0].forEach((v, i) => v && poke('mat_def', m.id * 16 + i, v));
  const energies = {}; reactions.forEach((d, r) => { const h = E.chem.check(d, die), g = n => d.set.find(s => s.n === n), u = (n, un) => { const s = g(n); if (!s) return undefined; if (s.v.unit && s.v.unit !== un) die(`"${n}" needs ${un === 'molar' ? 'an energy per mole, like 50kJ/mol' : 'a plain number'}`, s.t); return cev(s.v); }; const all = [...d.l.map(q => [q.f, -q.c]), ...d.r.map(q => [q.f, q.c])]; if (all.length > 8) die('A reaction can have up to 8 substances', d.eqt);
    const H = h ?? -u('releases', 'molar'); energies[d.n] = H; [H, Math.log(u('rate') ?? 1e3), u('barrier', 'molar') ?? 0, d.l.length, d.r.length].forEach((v, i) => poke('rx_def', r * 8 + i, v)); all.forEach(([f, c], i) => { poke('rx_sub', r * 16 + i * 2, species.get(f)); poke('rx_sub', r * 16 + i * 2 + 1, c); }); });
  for (const [f, i] of species) if (E.chem.ACID[f]) poke('sp_def', i, E.chem.ACID[f]);
  clips.forEach((c, i) => { poke('clip_def', i * 4, c.fps); poke('clip_def', i * 4 + 1, c.f.length); poke('clip_def', i * 4 + 2, c.once ? 1 : 0); c.f.forEach((f, j) => poke('clip_frames', i * 16 + j, f)); if (c.f.length > 16) die('A clip can have up to 16 frames', null); });
  const idNames = m => { const r = []; for (const [n, v] of m) r[v.id] = n; return Array.from(r, v => v ?? ''); };
  function memoryPlan(end) {
    const reservedBytes = M.pages * 65536, budgetBytes = limits.get('bytes') ?? null;
    if (budgetBytes !== null && reservedBytes > budgetBytes)
      die('Linear memory budget exceeded. Need ' + reservedBytes + ' bytes, allowed ' + budgetBytes, gameOpts.memory.t);
    const regions = [];
    for (const [kind, items] of [['array', arrays], ['property', props], ['global', globals]]) {
      for (const [name, v] of items) {
        if (v.addr === undefined) continue;
        const elements = kind === 'array' ? v.len : kind === 'property' ? MAX : 1;
        regions.push({ name, kind, type:v.t, offset:v.addr, elements,
          bytes:elSize(v.t) * (elements + (kind === 'array' ? 1 : 0)),
          lifetime:v.owner ? 'call' : v.addr < stateStart ? 'temporary' : 'persistent', owner:v.owner });
      }
    }
    regions.sort((a,b)=>a.offset-b.offset);
    return { scope:'linear memory', reservedBytes, budgetBytes, committedBytes:null, peakBytes:null,
      temporaryBytes:stateStart, persistentBytes:end-stateStart, staticBytes:mem-end, slackBytes:reservedBytes-mem,
      scratch:{bytes:scratchBytes,reusedBytes:scratchTotal-scratchBytes}, regions };
  }
  const total = mem; M.pages = Math.ceil((total + 65536) / 65536); M.data = mark;
  const memory = memoryPlan(stateEnd);
  checkShared();
  const effects = checkEffects();
  checkStages();
  if (libraryFns.get('str_moves').state === 2) textsF.code = everyText();
  findMakers();
  // External instances have their own memory and cannot be cloned into workers.
  const shared = !!(!opt.trace && shares && opt.shared && !foreign.size && !lists.size), image = M.build({ shared }), hands = shared ? () => M.build({ shared, data: false }) : null; const G = {}; for (const g of globals.values()) if (g.addr !== undefined) G[g.n] = { t: g.t, a: g.addr, lib: !!g.lib }; const A = {}; for (const a of arrays.values()) A[a.n] = { t: a.t, a: a.addr, n: a.len }; const PP = {}; for (const p of props.values()) PP[p.n] = { t: p.t, a: p.addr, base: p.base, hidden: p.hidden };
  if (opt.saveSchema) E.validateSchema(opt.saveSchema,{g:G,p:PP,a:A});
  return {
    saveSchema: opt.saveSchema && structuredClone(opt.saveSchema),
    ...(nativeLoops && { nativeLoops }),
    hostServices:[...hostServices], memory,
    callSites, traceSites:opt.trace?traceSites:undefined,streams:Object.keys(streams), stages, edition: opt.edition, standard: [...standard.keys()], tests: tests.map(t => t.n), contracts, warnings, sourceFiles: contracts.length || standard.size ? Object.fromEntries(files.map(f => [f.name || '', f.src])) : {},
    effects, stateEffects, blood: [...foreign.values()].filter(({d}) => d.k === 'blood').map(({d}) => d.n),
    externals: [...foreign.values()].filter(({d}) => d.k === 'external').map(({d}) =>
      ({ provider:d.provider, symbol:d.symbol, name:d.n, parameters:d.ps.map(p=>p.ty), result:d.ret || null })),
    wasm: image, hands, shares, pages: M.pages, title, letters, textLayout:2, cfg, globals: G, arrays: A, props: PP, ...(lists.size && { lists: Object.fromEntries([...lists.values()].map(l => [l.n, { t: l.t, a: l.addr }])), listHome }), max: MAX, stateStart, stateEnd, frames, sites, sig: (opt.saveSchema ? JSON.stringify(opt.saveSchema)+'|' : '') + layoutSig.join('|') + '|' + [...kinds.keys()].join(), kinds: [...kinds.values()].map(k => ({ n: k.n, id: k.id, own: [...k.own.keys()] })),
    energies, species: [...species.keys()], ppm: E.PPM, fills: usedFills, paints: paintSrc, uniforms: [...uniforms.values()], glslLib: gl.lib, layers: layers.map(l => ({ n: l.n, ...l.o })), post: post?.n, sounds: [...sounds].map(([n, s]) => ({ n, o: s.o })), musics: [...musics].map(([n, m]) => ({ n, ...m.m })),
    files: files.map(f => ({ name: f.name || '', base: f.base })), waits: Object.fromEntries(M.table.map((f, i) => [i, waits.get(f)]).filter(q => q[1])), names2: { mat: idNames(mats, 'id'), fill: usedFills.slice(), frame: [...sprites.values()].flatMap(s => s.frames.map((_, i) => s.n + ':' + i)), clip: clips.map((_, i) => 'clip' + i) },
    fiberSig: M.table.map(f => f.name).join('|'), names: M.funcs.map(f => f.name), stats: { libraryFunctions:[...libraryFns.values()].filter(f=>f.state===2).length, bounds, optimizations, loopReport, ms: performance.now() - t0, bytes: image.length, functions: M.funcs.length, lines: src.split('\n').length },
  };
};
})(globalThis.EID ??= {});
