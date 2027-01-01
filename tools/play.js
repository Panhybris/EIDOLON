// Native desktop 3D Vulkan game runner (`eid play FILE.eid ...`).
// Compiles EIDOLON -> Wasm, runs fixed-step simulation, and streams JSON commands
// to `eidolon-film.exe live` over stdin/stdout with keyboard, raw mouse & XInput feedback.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const { mirrorKeys } = require('./live-shared.js');

function parseArgs(args) {
  const opt = {
    size: '1280x720', spp: 1, lamps: 9, fullscreen: false, headless: false,
    bench: 0, capture: '', dumpAudio: '', seed: 1, engine: '', title: '', script: ''
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--fullscreen') opt.fullscreen = true;
    else if (a === '--headless') opt.headless = true;
    else if (a === '--size' && args[i + 1]) opt.size = args[++i];
    else if (a === '--spp' && args[i + 1]) opt.spp = Math.max(1, Math.min(4, Number(args[++i]) | 0));
    else if (a === '--lamps' && args[i + 1]) { const v = args[++i]; opt.lamps = v === 'sihtir' ? 9 : Math.max(0, Math.min(4, Number(v) | 0)); }
    else if (a === '--bench' && args[i + 1]) opt.bench = Math.max(0, Number(args[++i]) | 0);
    else if (a === '--capture' && args[i + 1]) opt.capture = args[++i];
    else if (a === '--dump-audio' && args[i + 1]) opt.dumpAudio = path.resolve(args[++i]);
    else if (a === '--seed' && args[i + 1]) opt.seed = Number(args[++i]);
    else if (a === '--engine' && args[i + 1]) opt.engine = path.resolve(args[++i]);
    else if (a === '--title' && args[i + 1]) opt.title = args[++i];
    else if (a === '--script' && args[i + 1]) opt.script = args[++i];
    else throw new Error('Unknown play option: ' + a);
  }
  const m = /^(\d+)x(\d+)$/i.exec(opt.size);
  if (!m) throw new Error('Bad --size (expected WxH, e.g. 1280x720): ' + opt.size);
  opt.width = Number(m[1]);
  opt.height = Number(m[2]);
  return opt;
}

function findEngine(explicit, folder) {
  const exe = process.platform === 'win32' ? 'eidolon-film.exe' : 'eidolon-film';
  const candidates = [
    explicit,
    process.env.EIDOLON_FILM,
    path.join(folder, 'engine', exe),
    path.resolve(__dirname, '../film/build/bin', exe),
    path.resolve(__dirname, '../publish-eidolon/film/build/bin', exe)
  ].filter(Boolean);
  const found = candidates.find(p => fs.existsSync(p));
  if (!found) throw new Error('Cannot find ' + exe + '. Run `node tools/build-studio.js` first.');
  return found;
}

function createLiveState() {
  return {
    cmds: [],
    pads: new Map(),
    keys: new Set(),
    pressed: new Set(),
    mouse: { dx: 0, dy: 0, x: 0, y: 0, down: new Set(), pressed: new Set() },
    dt: 1 / 60,
    fps: 60,
    frame: 0,
    buses: new Map(),
    boxes: [],
    meshes: new Map(),
    boxMap: new Map()
  };
}

function applyReply(live, reply) {
  live.keys = new Set(reply.keys || []);
  live.pressed = new Set(reply.pressed || []);
  live.mouse.dx = reply.mdx || 0;
  live.mouse.dy = reply.mdy || 0;
  live.mouse.x = reply.mx || 0;
  live.mouse.y = reply.my || 0;
  live.mouse.down = new Set(reply.md || []);
  live.mouse.pressed = new Set(reply.mp || []);
  live.fps = reply.fps || 60;
  live.frame = reply.frame || 0;
  live.pads.clear();
  for (const p of reply.pads || []) {
    live.pads.set(p.i, {
      connected: !!p.c,
      axes: p.a || [],
      buttons: p.b || 0,
      pressed: p.pr || 0
    });
  }
}

function parseScript(spec) {
  const events = new Map();
  if (!spec) return events;
  for (const part of spec.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const [fStr, vkStr, actStr] = t.split(':');
    const f = Number(fStr) | 0, vk = Number(vkStr) | 0, act = (actStr || 'tap').toLowerCase();
    if (!events.has(f)) events.set(f, []);
    events.get(f).push({ vk, act });
  }
  return events;
}

async function runLoop(game, live, opt, engineBin, folder, E) {
  const argv = [
    'live',
    '--width', String(opt.width),
    '--height', String(opt.height),
    '--spp', String(opt.spp),
    '--lamps', String(opt.lamps),
    '--title', opt.title || 'EIDOLON 3D'
  ];
  if (opt.fullscreen) argv.push('--fullscreen');
  if (opt.headless) argv.push('--headless');
  if (opt.bench > 0) argv.push('--bench', String(opt.bench));
  if (opt.capture) argv.push('--capture', opt.capture);
  if (opt.dumpAudio) {
    fs.mkdirSync(path.dirname(opt.dumpAudio), { recursive: true });
    argv.push('--dump-audio', opt.dumpAudio);
  }

  const child = spawn(engineBin, argv, {
    cwd: folder,
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: false
  });
  let exited = false;
  let exitCode = 0;
  const exitPromise = new Promise(resolve => {
    child.on('exit', code => { exited = true; exitCode = code ?? 0; resolve(exitCode); });
    child.on('error', err => { exited = true; exitCode = 1; console.error('engine error:', err.message); resolve(1); });
  });

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  const lineQueue = [];
  let lineWaiter = null;
  rl.on('line', line => {
    if (lineWaiter) { const w = lineWaiter; lineWaiter = null; w(line); }
    else lineQueue.push(line);
  });
  rl.on('close', () => {
    if (lineWaiter) { const w = lineWaiter; lineWaiter = null; w(null); }
  });
  const nextLine = () => lineQueue.length
    ? Promise.resolve(lineQueue.shift())
    : exited ? Promise.resolve(null) : new Promise(r => { lineWaiter = r; });

  const hasRender = typeof game.x?.render === 'function';
  const scriptEvents = parseScript(opt.script);
  const heldScriptKeys = new Set();
  let loopFrame = 0;
  try {
    while (!exited) {
      const evs = scriptEvents.get(loopFrame);
      if (evs) {
        for (const e of evs) {
          if (e.act === 'down' || e.act === 'hold') {
            heldScriptKeys.add(e.vk);
            live.keys.add(e.vk);
            live.pressed.add(e.vk);
          } else if (e.act === 'up') {
            heldScriptKeys.delete(e.vk);
            live.keys.delete(e.vk);
          } else {
            live.keys.add(e.vk);
            live.pressed.add(e.vk);
          }
        }
      }
      for (const vk of heldScriptKeys) live.keys.add(vk);
      mirrorKeys(game, live, E);
      game.step(1);
      if (hasRender) game.render();
      let hasFrame = false;
      for (let i = 0; i < live.cmds.length; i++) {
        if (live.cmds[i][0] === 'frame') { hasFrame = true; break; }
      }
      if (!hasFrame) live.cmds.push(['frame']);
      const payload = JSON.stringify(live.cmds) + '\n';
      live.cmds.length = 0;
      if (!child.stdin.destroyed && child.stdin.writable) {
        child.stdin.write(payload);
      } else break;
      const line = await nextLine();
      if (!line) break;
      let reply;
      try { reply = JSON.parse(line); } catch { continue; }
      if (reply.closed) break;
      applyReply(live, reply);
      loopFrame++;
    }
  } finally {
    game.game?.team?.stop();
    if (!child.stdin.destroyed) child.stdin.end();
    rl.close();
    await exitPromise;
  }
  return exitCode;
}

async function play(filePath, rawArgs = [], E) {
  E = E || require('../src/node.js');
  const file = path.resolve(filePath);
  const folder = path.dirname(file);
  const opt = parseArgs(rawArgs);
  if (!opt.title) opt.title = path.basename(file, path.extname(file));
  const engineBin = findEngine(opt.engine, folder);
  const src = fs.readFileSync(file, 'utf8');
  const live = createLiveState();
  const game = E.run(src, { folder, live, seed: opt.seed });
  return runLoop(game, live, opt, engineBin, folder, E);
}

module.exports = { play, parseArgs, findEngine, createLiveState, applyReply, runLoop };

if (require.main === module) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) {
    console.error('Usage: node tools/play.js FILE.eid [--size WxH] [--spp N] [--lamps sihtir|0-4] [--fullscreen] [--headless] [--bench N] [--capture spec] [--dump-audio path]');
    process.exit(1);
  }
  play(file, rest).then(code => { process.exitCode = code; }).catch(e => {
    console.error(e.line !== undefined ? require('../src/node.js').show(e, e.text || '') : e.message);
    process.exitCode = 1;
  });
}
