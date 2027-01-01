'use strict';
// AOT for numerical entries and headless applications. Zig supplies
// Clang, the platform C library and linker. No shell, tool installs or JIT.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

function tool(file, args, cwd) {
  try {
    return execFileSync(file, args, {cwd, encoding:'utf8', windowsHide:true, stdio:['ignore','pipe','pipe']}).trim();
  } catch (e) {
    throw Error(path.basename(file) + ' failed: ' + (e.stderr || e.message).trim());
  }
}

// Emit only numeric literals, compiler-generated identifiers, and encoded
// bytes. Source filenames and diagnostics must never be treated as C syntax.
function kernelEntry(c, generated) {
  const name = generated.match(/^(?:u32|f64|void) (w2c_eid_\w+)\(w2c_eid\*/m)?.[1];
  if (!name) throw Error('Unrecognized wasm2c header. Use WABT 1.0.39.');
  const {params,result} = c.entries[0];
  const call = name + '(&module' + params.map((t,i) => ', read_' + t + '(argv[' + (i+1) + '])').join('') + ')';
  const values = {
    int:'printf("%d\\n", (int32_t)' + call + ')',
    bool:'printf("%u\\n", ' + call + ')',
    num:'printf("%.17g\\n", ' + call + ')',
    void:call
  };
  return '#define PARAMS ' + params.length + '\n#define RUN ' + values[result];
}

const supported = new Set(('arg_count argument read_stdin char_count substring trim ' +
  'line_count line_at part_count part_at is_number parse_number').split(' '));
function appEntry(c) {
  const {str_heap:heap, str_tab:tab} = c.arrays;
  return [
    '#define NATIVE_APP 1',
    '#define HEAP ' + heap.a,
    '#define HEAP_CAP ' + heap.n,
    '#define HEAP_P ' + c.globals.heap_p.a,
    '#define TABLE ' + tab.a,
    '#define FULL ' + c.globals.full_said.a
  ].join('\n');
}

// The real function of the operating system or C library, typed as the
// program declares it.
function outside(e) {
  const C={num:'f64',int:'u32'},R={num:'double',int:'int'},back=e.result?C[e.result]:'void';
  const names=e.parameters.map((t,i)=>'a'+i);
  return back+' w2c_env_external_'+e.name+'(struct w2c_env *ctx'+e.parameters.map((t,i)=>', '+C[t]+' a'+i).join('')+') { '+
    'extern '+(e.result?R[e.result]:'void')+' '+e.symbol+'('+(e.parameters.map(t=>R[t]).join(', ')||'void')+'); '+
    (e.result?'return ('+back+')':'')+e.symbol+'('+names.join(', ')+'); }';
}
function header(E, c, main) {
  const source = c.standard ? 'app' : 'kernel';
  const literal = s => '"' + Array.from(Buffer.from(s), b => '\\' + b.toString(8).padStart(3,'0')).join('') + '"';
  return [
    '#define INSTANTIATE wasm2c_eid_instantiate(&module' + (c.imports.length ? ', &env' : '') + ')',
    require('./native-loops')(c, E.wasm.O),
    main,
    ...(c.externals||[]).map(outside),
    'static const char *contracts[] = {',
    ...c.contracts.map(d => literal((d.file || source) + ':' + d.line + ': ' + d.message) + ','),
    'NULL };',
    'static const char *files[] = {',
    ...c.files.map(f => literal(f.name || source) + ','),
    'NULL };'
  ].join('\n');
}

exports.build = function(E, src, options, args) {
  const began = performance.now();
  const [output, entry, ...flags] = args;
  const windows = process.platform === 'win32';
  if (!output || !entry || windows && !/\.exe$/i.test(output))
    throw Error('Use native INPUT.eid OUTPUT.exe FUNCTION|--app [--O0|--O1|--O2|--O3|--Os|--Oz] [--libm]');
  const profiles = flags.filter(f => /^--O[0123sz]$/.test(f));
  if (profiles.length > 1 || flags.some(f => !profiles.includes(f) && f !== '--libm'))
    throw Error('Invalid or conflicting native options');
  const profile = (profiles[0] || '--O2').slice(2);
  const app = entry === '--app';
  const opt = {...options, shared:false, simd:false, nativeLoops:true, optimize:profile !== 'O0'};
  const c = app ? E.compile(src,E.LIBS,opt) : E.compileKernel(src,[entry],opt);
  if (app) {
    const unsupported = [...c.standard.filter(n=>!supported.has(n)),
      ...c.hostServices.filter(n=>n==='storage' || n==='assets'), ...c.blood, ...c.externals.map(e=>e.name)];
    if (unsupported.length) throw Error('Native apps do not support ' + unsupported.join(', '));
    c.imports = WebAssembly.Module.imports(new WebAssembly.Module(c.wasm)).map(i=>i.name);
  }
  const libm = c.imports.filter(n => ['exp','log','pow','atan2'].includes(n));
  if (!app && libm.length && !flags.includes('--libm'))
    throw Error('Add --libm to allow platform rounding for ' + libm.join(', '));
  const result = exports.link(E,c,output,profile,app ? appEntry : kernelEntry);
  return {entry,libm,standard:c.standard,...result,memory:c.memory,ms:performance.now()-began};
};

// Shared by the command line and the in-process native benchmark.
exports.link = function(E,c,output,profile,entry,game=false) {
  const windows = process.platform === 'win32';
  new WebAssembly.Module(c.wasm);
  if (!process.env.WABT_ROOT) throw Error('Set WABT_ROOT to an unpacked WABT 1.0.39 distribution.');
  const wabt = path.resolve(process.env.WABT_ROOT);
  const wasm2c = path.join(wabt,'bin',windows?'wasm2c.exe':'wasm2c');
  const runtime = path.join(wabt,'share','wabt','wasm2c');
  const dest = path.resolve(output), parent = path.dirname(dest);
  const zig = process.env.ZIG || 'zig';
  const wabtVersion = tool(wasm2c,['--version'],parent), zigVersion = tool(zig,['version'],parent);
  const dir = fs.mkdtempSync(path.join(parent,'.eid-native-'));
  const bin = game ? 'game.dll' : windows ? 'kernel.exe' : 'kernel';
  try {
    fs.writeFileSync(path.join(dir,'module.wasm'),c.wasm);
    tool(wasm2c,['module.wasm','--module-name=eid','-o','module.c'],dir);
    const generated = fs.readFileSync(path.join(dir,'module.h'),'utf8');
    const glue = entry(c,generated);
    fs.writeFileSync(path.join(dir,'entry.h'),game ? glue : header(E,c,glue));
    const cc = ['cc','-std=gnu11','-'+profile,'-fno-fast-math','-ffp-contract=off','-fno-strict-aliasing',
      '-fno-math-errno','-DWASM_RT_USE_MMAP=0','-I.', '-I'+path.join(wabt,'include'), '-I'+runtime,
      'module.c',path.join(__dirname,game?'native-game.c':'kernel-main.c'),path.join(runtime,'wasm-rt-impl.c'),
      path.join(runtime,'wasm-rt-mem-impl.c'),path.join(runtime,'wasm-rt-exceptions-impl.c'),'-o',bin];
    if (game) {
      if (!windows || process.arch!=='x64') throw Error('Native games currently target Windows x64.');
      cc.push('-shared');
    } else if (windows && c.standard) cc.push('-lshell32','-lnormaliz');
    if (windows && c.externals?.some(e=>e.provider==='windows')) cc.push('-luser32','-lkernel32');
    tool(zig,cc,dir);
    // Only publish once the compiler and linker have succeeded.
    fs.renameSync(path.join(dir,bin),dest);
    return {profile,wabtVersion,zigVersion,bytes:fs.statSync(dest).size,nativeLoops:c.nativeLoops?.length || 0,
      repeatedLoops:c.nativeLoops?.filter(b=>b.repeated).length || 0,
      wasmBytes:c.wasm.length,platform:process.platform,arch:process.arch,warnings:c.warnings};
  } finally {
    for (const f of fs.readdirSync(dir,{withFileTypes:true})) {
      if (f.isFile()) fs.unlinkSync(path.join(dir,f.name));
    }
    fs.rmdirSync(dir);
  }
};
