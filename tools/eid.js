#!/usr/bin/env node
// Developer entry point. The Blood CLI is a separate, optional executable.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const E = require('../src/node.js');
const root = path.join(__dirname, '..');
const [cmd, ...args] = process.argv.slice(2);
// A renamed function is remembered in the change record. Say its new name.
const show = E.show;
E.show = (e, src) => show(require('./changes').hint(e), src);
const help = `EIDOLON
  new [light|eclipse|tide|desk|planet|bike|wall|cut|math] [FILE.eid]
  learn KIND INPUT.png --metres WIDTH [--roughness MAP.png] [--turn] --out NAME.eidmat
  make FILE.eid [--out FILE.mp4]  Render a 3D film or an edit
  still FILE.eid [FRAME]           Render one frame
  board FILE.eid                  Render a contact sheet
  help film|edit|NAME              List short calls or look up a function
  lsp                             Run the language server over standard input and output
  serve [WORKERS]                 Parallel JSON-lines builds, documentation and game debugging
  brief studio|code TOPIC          Find matching functions and sample projects
  check FILE.eid                  Check code and list inferred effects and bounds checks
  build FILE.eid OUTPUT.cjs        Package an app and its runtime for Node
  build FILE.eid OUTPUT.wasm       Write a WebAssembly module for the EIDOLON host
  --scalar or --O0                 For check, build or kernel, disable SIMD or all optional optimizations
  --no-grouping                    Keep the original repeated scans for grouped totals
  --no-neighborhoods               Keep the original checks for constant-offset loops
  check FILE.eid --loop-report     Show decisions for grouped sums and neighboring reads
  kernel FILE.eid OUTPUT.wasm FN... [--scalar|--O0]  Export numerical functions
  native FILE.eid OUTPUT.exe FN [--O2] [--libm]      Build a numerical executable
  native FILE.eid OUTPUT.exe --app [--O2]            Build a headless command-line app
  play FILE.eid [OPTS...]          Launch a native desktop 3D Vulkan game
  build-game FILE.eid OUT_DIR      Package a Vulkan game (--web|--exe|--native, --dev|--release)
  edit FILE.eid [--port 8130]      Open the live hot-reload Three.js 3D scene & character editor
  bake-human --style tactical|casual --out F.glb  Bake a rigged, animated human .glb via Blender
  run FILE.eid [--steps N] [--seed N]
  --wasm name=FILE.wasm           Bind an extern module for run or test (repeatable)
    [--read name=file] [--write name=new-file] [--stdin] [-- ARG...]
  schema [studio|film|all]        Print typed library signatures as JSON
  film [--help]                   Edit, check, inspect and render a timeline
  studio [--help]                 Bake, inspect and render 3D films
  changes [about|add|check|prove|fix|page|--help]
                                  Remember every change, why it was made and how it was proven
  gauntlet [--help]               Score the 3D renderer against known physics
  bench                           Time the three EIDOLON calculation workloads
  test                            Run compiler and verification regressions
  test FILE.eid [--filter TEXT] [--seed N] [--trials N]
  fuzz [SEED] [VALID] [BROKEN]    Generate and reduce failing programs
  replay FILE.json [INDEX]        Run a recorded failure
  check|build|run|test DIR         Use the installed Blood tools for a package.blood directory
  blood [ARGS...]                 Forward arguments to the installed Blood CLI (BLOOD_BIN or PATH)`;
function launch(program, argv, cwd = process.cwd()) {
  const r = spawnSync(program, argv, { cwd, stdio: 'inherit', windowsHide: true });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 1;
}
function main() {
  if(cmd==='new')return console.log(require('./easy').create(...args));
  if(cmd==='learn')return require('../film/tools/studio/stock').cli(args);
  if(cmd==='help'&&args.length)return console.log(require('./easy').words(E,args[0]));
  if(['make','still','board'].includes(cmd))return require('./easy').make(E,cmd,args).catch(e=>{
    console.error(e.line!==undefined?E.show(e,e.text||''):e.message);
    process.exitCode=1;
  });
  if (!cmd || cmd === '--help' || cmd === 'help') return console.log(help);
  if (cmd === 'lsp') return require('./editor').start(E);
  if (cmd === 'serve') return require('./compile-service').start(args[0]).catch(e=>{
    console.error(e.message); process.exitCode=1;
  });
  // `prompt` is the older spelling of `brief`.
  if (cmd === 'brief' || cmd === 'prompt') return console.log(require('./brief')(E,...args));
  if (cmd === 'schema') return console.log(JSON.stringify(require('./schema')(E.standard,args[0])));
  if (cmd === 'film') return require('../film/tools/timeline').main(args);
  if (cmd === 'studio') return require('../film/tools/studio').main(args).catch(e => {
    console.error('studio: ' + e.message);
    process.exitCode = 1;
  });
  if (cmd === 'gauntlet') return require('./gauntlet').main(args).catch(e => {
    console.error('gauntlet: ' + e.message);
    process.exitCode = 1;
  });
  if (cmd === 'changes') return require('./changes').main(args);
  if (cmd === 'blood') return launch(process.env.BLOOD_BIN || 'blood', args);
  if ((cmd === 'test' && !args.length) || cmd === 'fuzz' || cmd === 'replay' || cmd === 'bench') {
    const script = { test: 'test/improvements.js', bench: 'benchmarks/run.js',
      fuzz: 'test/fuzz.js', replay: 'test/fuzz.js' }[cmd];
    if (cmd === 'replay') args.unshift('--replay');
    launch(process.execPath, [path.join(root, script), ...args]);
    if (cmd === 'test') {
      for (const suite of ['loop-codegen','kernel','particles','grouping','neighborhood','workloads']) {
        if (process.exitCode) break;
        launch(process.execPath,[path.join(root,'test',suite+'.js')]);
      }
      require('./changes').remind();
    }
    return;
  }
  if (cmd === 'play') {
    if (!args[0]) throw new Error('Usage: eid play FILE.eid [--size WxH] [--spp N] [--fullscreen] [--headless] [--bench N] [--capture spec] [--dump-audio path]');
    return require('./play').play(args[0], args.slice(1), E).then(code => { process.exitCode = code; }).catch(e => {
      console.error(e.line !== undefined ? E.show(e, e.text || '') : e.message);
      process.exitCode = 1;
    });
  }
  if (cmd === 'build-game') {
    if (!args[0] || !args[1]) throw new Error('Usage: eid build-game FILE.eid OUT_DIR [--web|--native] [--exe] [--dev|--release]');
    return console.log(JSON.stringify(require('./build-game').buildGame(args[0], args[1], E, args.slice(2)), null, 2));
  }
  if (cmd === 'edit') {
    if (!args[0]) throw new Error('Usage: eid edit FILE.eid [--port 8130]');
    return require('./live-editor').start(args[0], args.slice(1), E);
  }
  if (cmd === 'bake-human') {
    const blender = process.env.BLENDER || 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe';
    return launch(blender, ['--background', '--python', path.join(root, 'tools/bake_characters.py'), '--', ...args]);
  }
  if (!['check','build','run','test','kernel','native'].includes(cmd) || !args[0]) throw new Error(help);
  const file = path.resolve(args.shift()), folder = path.dirname(file);
  if (fs.statSync(file).isDirectory() && fs.existsSync(path.join(file, 'package.blood'))) {
    return launch(process.env.BLOOD_BIN || 'blood', [cmd, ...args], file);
  }
  const src = fs.readFileSync(file, 'utf8');
  const opt = { folder, read(name) {
    const p = path.join(folder, name);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  } };
  if (cmd === 'native') {
    console.log(JSON.stringify(require('./native').build(E,src,opt,args),null,2));
    return;
  }
  if (['kernel','build','check'].includes(cmd)) {
    if(args.includes('--release') && (args.includes('--dev') || args.includes('--O0')))
      throw Error('Choose a single build profile');
    for (let i=args.length-1;i>=0;i--) {
      if (args[i] === '--scalar') opt.simd = false;
      else if (args[i] === '--no-grouping') opt.grouping = false;
      else if (args[i] === '--no-neighborhoods') opt.neighborhoods = false;
      else if (cmd === 'check' && args[i] === '--loop-report') opt.loopReport = true;
      else if (args[i] === '--O0' || args[i]==='--dev') opt.optimize = false;
      else if (args[i] === '--release') opt.optimize = true;
      else if (args[i].startsWith('--')) throw Error('Unknown option ' + args[i]);
      else continue;
      args.splice(i,1);
    }
  }
  if (cmd === 'kernel') {
    const output = args.shift();
    if (!output?.endsWith('.wasm')) throw Error('Give the kernel an output .wasm file');
    const {wasm, sourceFiles, ...manifest} = E.compileKernel(src, args, opt);
    new WebAssembly.Module(wasm);
    fs.writeFileSync(output, wasm);
    console.log(JSON.stringify(manifest,null,2));
    return;
  }
  if (cmd === 'run' || cmd === 'test') {
    const { run, trials, filter } = require('./program')(args,cmd,opt);
    if (cmd === 'test') {
      const firstSeed = opt.seed ?? 1;
      for (let trial = 0; trial < trials; trial++) {
        const seed = firstSeed + trial;
        const fresh = () => E.run(src,{ ...opt, files:new Map(opt.files), written:new Set(),
          film:{edits:[],params:new Map(),used:new Set()}, tests:true, seed });
        const first = fresh();
        if (!first.c.tests.some(n=>n.includes(filter))) {
          first.game.team?.stop();
          throw new Error('No matching tests in ' + file);
        }
        let used = false;
        for (const [i, name] of first.c.tests.entries()) {
          if (!name.includes(filter)) continue;
          const game = used ? fresh() : first;
          used = true;
          try {
            game.test(i);
            console.log('ok', name, 'seed', seed);
          } catch (e) {
            console.error('Failed', name, 'seed', seed);
            throw e;
          } finally { game.game.team?.stop(); }
        }
      }
      return;
    }
    return run(options => E.run(src, options));
  }
  const c = E.compile(src, E.LIBS, { ...opt, tests: cmd === 'check' });
  new WebAssembly.Module(c.wasm);
  if (cmd === 'build') {
    if (args.length !== 1 || !/\.(wasm|cjs)$/.test(args[0])) throw new Error('Give an output .wasm or .cjs file');
    const data = args[0].endsWith('.cjs') ? require('./package-node')(E,c) : c.wasm;
    fs.writeFileSync(args[0], data);
  }
  console.log(JSON.stringify({ file, tests: c.tests, operations: c.standard, effects: c.effects, warnings: c.warnings, blood: c.blood, externals: c.externals, stats: c.stats, memory: c.memory }, null, 2));
}
try { main(); } catch (e) {
  console.error(e.line !== undefined ? E.show(e, e.text || '') : e.message);
  process.exitCode = 1;
}
