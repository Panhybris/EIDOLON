'use strict';
// AOT for scalar-entry kernels. wasm2c owns Wasm lowering and Zig supplies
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
function header(c, generated) {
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
  const literal = s => '"' + Array.from(Buffer.from(s), b => '\\' + b.toString(8).padStart(3,'0')).join('') + '"';
  return [
    '#define PARAMS ' + params.length,
    '#define INSTANTIATE wasm2c_eid_instantiate(&module' + (c.imports.length ? ', &env' : '') + ')',
    '#define RUN ' + values[result],
    'static const char *contracts[] = {',
    ...c.contracts.map(d => literal((d.file || 'kernel') + ':' + d.line + ': ' + d.message) + ','),
    'NULL };',
    'static const char *files[] = {',
    ...c.files.map(f => literal(f.name || 'kernel') + ','),
    'NULL };'
  ].join('\n');
}

exports.build = function(E, src, options, args) {
  const began = performance.now();
  const [output, entry, ...flags] = args;
  const windows = process.platform === 'win32';
  if (!output || !entry || windows && !/\.exe$/i.test(output))
    throw Error('Use native INPUT.eid OUTPUT.exe FUNCTION [--O0|--O1|--O2|--O3|--Os|--Oz] [--libm]');
  const profiles = flags.filter(f => /^--O[0123sz]$/.test(f));
  if (profiles.length > 1 || flags.some(f => !profiles.includes(f) && f !== '--libm'))
    throw Error('Invalid or conflicting native options');
  const profile = (profiles[0] || '--O2').slice(2);
  const c = E.compileKernel(src, [entry], {...options, simd:false, optimize:profile !== 'O0'});
  new WebAssembly.Module(c.wasm);
  const libm = c.imports.filter(n => ['exp','log','pow','atan2'].includes(n));
  if (libm.length && !flags.includes('--libm'))
    throw Error('Add --libm to allow platform rounding for ' + libm.join(', '));
  if (!process.env.WABT_ROOT) throw Error('Set WABT_ROOT to an unpacked WABT 1.0.39 distribution.');
  const wabt = path.resolve(process.env.WABT_ROOT);
  const wasm2c = path.join(wabt,'bin',windows?'wasm2c.exe':'wasm2c');
  const runtime = path.join(wabt,'share','wabt','wasm2c');
  const dest = path.resolve(output), parent = path.dirname(dest);
  const zig = process.env.ZIG || 'zig';
  const wabtVersion = tool(wasm2c,['--version'],parent), zigVersion = tool(zig,['version'],parent);
  const dir = fs.mkdtempSync(path.join(parent,'.eid-native-'));
  const bin = windows ? 'kernel.exe' : 'kernel';
  try {
    fs.writeFileSync(path.join(dir,'module.wasm'),c.wasm);
    tool(wasm2c,['module.wasm','--module-name=eid','-o','module.c'],dir);
    const generated = fs.readFileSync(path.join(dir,'module.h'),'utf8');
    fs.writeFileSync(path.join(dir,'entry.h'),header(c,generated));
    const cc = ['cc','-std=gnu11','-'+profile,'-fno-fast-math','-ffp-contract=off','-fno-strict-aliasing',
      '-fno-math-errno','-DWASM_RT_USE_MMAP=0','-I.', '-I'+path.join(wabt,'include'), '-I'+runtime,
      'module.c',path.join(__dirname,'kernel-main.c'),path.join(runtime,'wasm-rt-impl.c'),
      path.join(runtime,'wasm-rt-mem-impl.c'),path.join(runtime,'wasm-rt-exceptions-impl.c'),'-o',bin];
    tool(zig,cc,dir);
    // Only publish once the compiler and linker have succeeded.
    fs.renameSync(path.join(dir,bin),dest);
    return {entry,profile,libm,wabtVersion,zigVersion,bytes:fs.statSync(dest).size,ms:performance.now()-began,
      wasmBytes:c.wasm.length,platform:process.platform,arch:process.arch,warnings:c.warnings};
  } finally {
    for (const f of fs.readdirSync(dir,{withFileTypes:true})) {
      if (f.isFile()) fs.unlinkSync(path.join(dir,f.name));
    }
    fs.rmdirSync(dir);
  }
};
