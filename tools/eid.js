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
  help film|edit|photo|NAME        List short calls or look up a function
  doctor [node]                    Check the pinned Node toolchain
  sample DIR                       Create and build a portable sample
  release FILE.eid NEW_DIR         Package Node output and a release inventory
  diff-release DIR DIR             Compare recorded inputs and actual files
  reference                        Print the generated host reference
  manifest FILE.eid               Print the release interface as JSON
  compat PREVIOUS.json FILE.eid   Compare release interfaces
  upgrade FILE.eid [--apply|--rollback]  Preview or update the project edition
  lsp                             Run the language server over standard input and output
  serve [WORKERS]                 Parallel JSON-lines builds, documentation and game debugging
  brief studio|code TOPIC          Find matching functions and sample projects
  check FILE.eid [--json]         Check code and list inferred effects and bounds checks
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
  character FOLDER|SHEET --name NAME   Turn drawings of your character into a figure for films
  bake-human --style tactical|casual --out F.glb  Bake a rigged, animated human .glb via Blender
  run FILE.eid [--steps N] [--seed N]
  --wasm name=FILE.wasm           Bind an extern module for run or test (repeatable)
    [--read name=file] [--write name=new-file] [--stdin] [-- ARG...]
  schema [studio|film|photo|all]  Print typed library signatures as JSON
  film [--help]                   Edit, check, inspect and render a timeline
  photo [--help]                  Edit, inspect and export photographs and posters
  panstudio [FOLDER|FILE.eid]      Open Panstudio: write code and see it, change it by hand
  studio [--help]                 Bake, inspect and render 3D films
  changes [about|add|check|prove|fix|page|--help]
                                  Remember every change, why it was made and how it was proven
  gauntlet [--help]               Score the 3D renderer against known physics
  bench                           Time the three EIDOLON calculation workloads
  test                            Run compiler and verification regressions
  test FILE.eid [--filter TEXT] [--seed N] [--trials N]
  fuzz [SEED] [VALID] [BROKEN]    Generate and reduce failing programs
  trace FILE.eid FIELD STEPS [ACTOR] [OBJECT]  Inspect recent numeric writes
  pose FILE.eid INDEX SECONDS     Inspect a film object, source and pose
  record FILE.eid RECIPE.json     Write a local numeric replay to stdout
  playback FILE.eid REPLAY.json   Check a pinned replay
  divergence LEFT.json RIGHT.json Find the first changed tick and field
  replay FILE.json [INDEX]        Run a recorded failure
  check|build|run|test DIR         Use the installed Blood tools for a package.blood directory
  blood [ARGS...]                 Forward arguments to the installed Blood CLI (BLOOD_BIN or PATH)`;
function launch(program, argv, cwd = process.cwd()) {
  const r = spawnSync(program, argv, { cwd, stdio: 'inherit', windowsHide: true });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 1;
}
function main() {
  if(cmd==='reference'){
    const {signature}=require('./editor');
    const functions=require('./schema')(E.standard).functions;
    return console.log('# Host operations\n\nGenerated by `node tools/eid.js reference` from the same signatures used by editor completion.\n\n'+
      functions.map(fn=>'- `'+signature(fn)+'`').join('\n'));
  }
  if(['doctor','sample','release','diff-release'].includes(cmd)){
    const release=require('./release');
    const result=cmd==='doctor'?release.doctor(...args):cmd==='diff-release'?release.diff(...args):release[cmd](E,...args);
    if(cmd==='diff-release'&&result.length)process.exitCode=1;
    return console.log(JSON.stringify(result,null,2));
  }
  if(['trace','pose','record','playback','divergence'].includes(cmd)) {
    const [file,value,count,actor,object]=args,print=v=>console.log(JSON.stringify(v,null,2));
    const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p));
    if(cmd==='divergence')return print(E.verify.firstDivergence(json(file),json(value)));
    if(cmd==='pose'){
      const studio=require('../film/tools/studio/build');
      return print(studio.inspect(studio.compile(file),+value,+count));
    }
    const options={folder:path.dirname(path.resolve(file))};
    if(cmd!=='trace')return print(E.verify[cmd](read(file),json(value),options));
    if(!Number.isInteger(+count)||+count<0||+count>10000)throw Error('Trace 0..10000 steps');
    const game=E.run(read(file),{...options,trace:{field:value,actor:actor===undefined?undefined:+actor,object:object===undefined?undefined:+object}});
    try{game.step(+count);return print({writes:game.history(),object:game.objectAt(+count)});}
    finally{game.game.team?.stop();}
  }
  if (['manifest','compat','upgrade'].includes(cmd)) {
    const project=require('./project');
    if(cmd==='upgrade')return console.log(project.upgrade(E,...args));
    const previous=cmd==='compat'?JSON.parse(fs.readFileSync(args.shift(),'utf8')):null;
    const candidate=project.manifest(E,args[0]);
    return console.log(JSON.stringify(previous?project.compare(previous,candidate):candidate,null,2));
  }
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
  if (cmd === 'photo') return require('../film/tools/photo').main(args).catch(e => {
    console.error('photo: ' + (e.line !== undefined && !e.plain ? E.show(e, e.text || '') : e.message));
    process.exitCode = 1;
  });
  if (cmd === 'film') return require('../film/tools/timeline').main(args);
  // A folder or a film on its own opens the window. Everything else is a command for films.
  if (cmd === 'panstudio' || cmd === 'studio' && args[0] && (/\.eid$/i.test(args[0]) || fs.existsSync(args[0]) && fs.statSync(args[0]).isDirectory()))
    return require('./panstudio/server').main(args).catch(e => {
      console.error('panstudio: ' + e.message);
      process.exitCode = 1;
    });
  if (cmd === 'studio') return require('../film/tools/studio').main(args).catch(e => {
    // What is wrong, and below it where, and what would be right.
    const where = e.site?.line ?? e.line, more = [Number.isInteger(where) && where > 0 && !/line \d/i.test(e.message) && !e.lib && 'line ' + where % 1e6, e.hint].filter(Boolean).join('. ');
    console.error('studio: ' + e.message + (more ? '\n  ' + more : ''));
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
    if (!args[0] || !args[1] || args[1].startsWith('--')) throw new Error('Usage: eid build-game FILE.eid OUT_DIR [--web|--native] [--exe] [--dev|--release]');
    return console.log(JSON.stringify(require('./build-game').buildGame(args[0], args[1], E, args.slice(2)), null, 2));
  }
  if (cmd === 'edit') {
    if (!args[0]) throw new Error('Usage: eid edit FILE.eid [--port 8130]');
    return require('./live-editor').start(args[0], args.slice(1), E);
  }
  if (cmd === 'character') return require('./character').main(args);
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
  const opt = require('./project').options(folder);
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
      else if (cmd === 'check' && ['--json','--libraries'].includes(args[i])) continue;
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
  const c = E.compile(src, E.LIBS, { ...opt, tests: cmd === 'check',checkLibraries:cmd==='check' && args.includes('--libraries') });
  new WebAssembly.Module(c.wasm);
  if (cmd === 'build') {
    if (args.length !== 1 || !/\.(wasm|cjs)$/.test(args[0])) throw new Error('Give an output .wasm or .cjs file');
    const data = args[0].endsWith('.cjs') ? require('./package-node')(E,c) : c.wasm;
    fs.writeFileSync(args[0], data);
  }
  console.log(JSON.stringify({ file,diagnostics:c.warnings, tests: c.tests, operations: c.standard, effects: c.effects, stateEffects:c.stateEffects, warnings: c.warnings, blood: c.blood, externals: c.externals, stats: c.stats, memory: c.memory }, null, 2));
}
try { main(); } catch (e) {
  if(cmd==='check'&&args.includes('--json'))console.log(JSON.stringify({diagnostics:[E.diagnostic(e)]}));
  else console.error(e.line !== undefined ? E.show(e, e.text || '') : e.message);
  process.exitCode = 1;
}
