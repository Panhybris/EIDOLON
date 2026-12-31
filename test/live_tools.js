// The command line reaches real scripts, live games receive the keyboard,
// the web export is complete and the editor serves only the project folder.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { execFile } = require('node:child_process');
const E = require('../src/node.js');
const { createLiveState, applyReply } = require('../tools/play.js');
const { mirrorKeys } = require('../tools/live-shared.js');
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eid_tools_'));
const eid = (...args) => new Promise(done => execFile(process.execPath, [path.join(root, 'tools/eid.js'), ...args],
  { encoding: 'utf8', timeout: 60000 }, (error, stdout, stderr) => done({ code: error ? error.code ?? 1 : 0, stdout, stderr })));

async function commands() {
  const saved = path.join(dir, 'case.json');
  fs.writeFileSync(saved, JSON.stringify([{ kind: 'valid program refused', src: 'on start { }\n', want: null }]));
  const [brief, prompt, fuzz, replay, bench] = await Promise.all([
    eid('brief', 'code', 'read csv rows'), eid('prompt', 'code', 'read csv rows'),
    eid('fuzz', '7', '5', '5'), eid('replay', saved), eid('bench')]);
  assert.equal(brief.code, 0, brief.stderr);
  assert.match(brief.stdout, /csv_rows/);
  assert.equal(prompt.stdout, brief.stdout);
  assert.equal(fuzz.code, 0, fuzz.stderr);
  assert.match(fuzz.stdout, /"wrong":0/);
  assert.doesNotMatch(replay.stderr, /Cannot find module/);
  assert.equal(bench.code, 0, bench.stderr);
  assert.match(bench.stdout, /All answers match JavaScript/);
  console.log('ok brief, prompt, fuzz, replay and bench reach their scripts');
}

function keyboard() {
  const source = `let H = 0 let P = 0 let R = 0 let W = 0
on start { }
always {
  if held(ctrl) { H += 1 }
  if pressed(ctrl) { P += 1 }
  if released(ctrl) { R += 1 }
  if held(w) or held(minus) { W += 1 }
}`;
  const live = createLiveState(), game = E.run(source, { live });
  const frame = (keys, pressed) => {
    applyReply(live, { keys, pressed });
    mirrorKeys(game, live, E);
    game.step(1);
    return ['H', 'P', 'R', 'W'].map(n => game.g(n));
  };
  assert.deepEqual(frame([17], [17]), [1, 1, 0, 0]);
  assert.deepEqual(frame([17, 87], [87]), [2, 1, 0, 1]);
  assert.deepEqual(frame([189], [189]), [2, 1, 1, 2]);
  assert.deepEqual(frame([], []), [2, 1, 1, 2]);
  // A tap that starts and ends between two frames is still held once and released once.
  assert.deepEqual(frame([], [17]), [3, 2, 1, 2]);
  assert.deepEqual(frame([], []), [3, 2, 2, 2]);
  game.game?.team?.stop();
  console.log('ok held, pressed and released follow the keyboard');
}

const scene = `on start {
  live_begin(640, 360, "Test", 1)
  live_mesh_preset(1, "human", 1.8, 0.0, 0.0)
  live_instance(1, 1, 1, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0)
}`;

async function web() {
  const file = path.join(dir, 'web.eid'), out = path.join(dir, 'web');
  fs.writeFileSync(file, scene);
  const built = await eid('build-game', file, out, '--web');
  assert.equal(built.code, 0, built.stderr);
  assert.equal(JSON.parse(built.stdout).mode, 'web-threejs');
  const page = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  const script = /<script type="module">([\s\S]*?)<\/script>/.exec(page)[1];
  // Check the page parses. Imports are left out because this is not a module.
  new (Object.getPrototypeOf(async () => {}).constructor)(script.replace(/^import .*$/gm, ''));
  assert.match(script, /mirrorKeys\(game, live, E\);\s*game\.step\(1\)/);
  // The bundled runtime starts without Node's compiler.
  const vm = require('node:vm');
  const box = vm.createContext({ WebAssembly, performance, TextDecoder, TextEncoder, console });
  vm.runInContext('globalThis.globalThis = globalThis;' + fs.readFileSync(path.join(out, 'eid-runtime.js'), 'utf8'), box);
  box.meta = JSON.parse(fs.readFileSync(path.join(out, 'game.meta.json'), 'utf8'));
  box.meta.wasm = new Uint8Array(fs.readFileSync(path.join(out, 'game.wasm')));
  box.meta.sourceFiles = {};
  const ops = vm.runInContext('const live={cmds:[]};const game=EID.headless(()=>meta,{live,seed:1});game.step(1);live.cmds.map(c=>c[0]).join()', box);
  assert.equal(ops, 'begin,mesh_preset,inst');
  console.log('ok web export builds, parses and runs its bundled runtime');
}

async function editor() {
  const game = path.join(dir, 'game'), beside = path.join(dir, 'game-private');
  fs.mkdirSync(path.join(game, 'models'), { recursive: true });
  fs.mkdirSync(beside);
  fs.writeFileSync(path.join(game, 'main.eid'), scene);
  fs.writeFileSync(path.join(game, 'models/a.bin'), 'model');
  fs.writeFileSync(path.join(beside, 'secret.txt'), 'secret');
  const server = require('../tools/live-editor.js').start(path.join(game, 'main.eid'), ['--port', '0'], E);
  await new Promise(ready => server.listening ? ready() : server.once('listening', ready));
  const get = url => new Promise((done, fail) => http.get({ host: '127.0.0.1', port: server.address().port, path: url, agent: false }, res => {
    let body = '';
    res.on('data', d => body += d).on('end', () => done([res.statusCode, body]));
  }).on('error', fail));
  try {
    assert.deepEqual(await get('/file/models/a.bin'), [200, 'model']);
    for (const url of ['/file/..%2fgame-private%2fsecret.txt', '/file/..%2f..%2fnothing', '/file/models', '/file/'])
      assert.equal((await get(url))[0], 404, url);
    assert.equal((await get('/%zz'))[0], 400);
    assert.equal((await get('/scene'))[0], 200);
    console.log('ok editor stays up and serves only the project folder');
  } finally { server.close(); }
}

Promise.all([commands(), web(), editor()]).then(keyboard).then(() => console.log('live_tools tests passed')).then(
  () => process.exit(0), e => { console.error(e); process.exit(1); });
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
