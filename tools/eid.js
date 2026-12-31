#!/usr/bin/env node
// EIDOLON command line.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const E = require('../src/node.js');
const root = path.join(__dirname, '..');
const [cmd, ...args] = process.argv.slice(2);
const help = `EIDOLON
  new [light|eclipse|tide|desk|planet|bike|wall|cut|math] [FILE.eid]
  learn KIND INPUT.png --metres WIDTH [--roughness MAP.png] [--turn] --out NAME.eidmat
  make FILE.eid [--out FILE.mp4]  Render a 3D film or an edit
  still FILE.eid [FRAME]           Render one frame
  board FILE.eid                  Render a contact sheet
  help film|edit|NAME              List short calls or look up a function
  lsp                             Run the language server over standard input and output
  brief studio|code TOPIC          Find matching functions and sample projects
  check FILE.eid                  Check code and list inferred effects and bounds checks
  build FILE.eid OUTPUT.cjs        Package an app and its runtime for Node
  build FILE.eid OUTPUT.wasm       Write a WebAssembly module for the EIDOLON host
  run FILE.eid [--steps N] [--seed N]
  --wasm name=FILE.wasm           Bind an extern module for run or test (repeatable)
    [--read name=file] [--write name=new-file] [--stdin] [-- ARG...]
  schema [studio|film|all]        Print typed library signatures as JSON
  film [--help]                   Edit, check, inspect and render a timeline
  studio [--help]                 Bake, inspect and render 3D films
  gauntlet [--help]               Score the 3D renderer against known physics
  bench                           Time the three EIDOLON calculation workloads
  test                            Run compiler and verification regressions
  test FILE.eid [--filter TEXT] [--seed N] [--trials N]
  fuzz [SEED] [VALID] [BROKEN]    Generate and reduce failing programs
  replay FILE.json [INDEX]        Run a recorded failure`;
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
  if (cmd === 'brief') return console.log(require('./brief')(E,...args));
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
  if ((cmd === 'test' && !args.length) || cmd === 'fuzz' || cmd === 'replay' || cmd === 'bench') {
    const script = { test: 'test/improvements.js', bench: 'benchmarks/run.js',
      fuzz: 'test/fuzz.js', replay: 'test/fuzz.js' }[cmd];
    if (cmd === 'replay') args.unshift('--replay');
    return launch(process.execPath, [path.join(root, script), ...args]);
  }
  if (!['check','build','run','test'].includes(cmd) || !args[0]) throw new Error(help);
  const file = path.resolve(args.shift()), folder = path.dirname(file);
  const src = fs.readFileSync(file, 'utf8');
  const opt = { folder, read(name) {
    const p = path.join(folder, name);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  } };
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
  console.log(JSON.stringify({ file, tests: c.tests, operations: c.standard, effects: c.effects, warnings: c.warnings, externals: c.externals, stats: c.stats }, null, 2));
}
try { main(); } catch (e) {
  console.error(e.line !== undefined ? E.show(e, e.text || '') : e.message);
  process.exitCode = 1;
}
