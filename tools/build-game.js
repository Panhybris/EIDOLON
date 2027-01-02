// Package an EIDOLON 3D game as:
//   - default: native Windows desktop 3D Vulkan bundle (game.wasm + play.cjs + Play.cmd + engine/)
//   - --native: Windows x64 game.dll + Play.exe, with the Film renderer in the same process
//   - --exe:   self-contained Windows x64 engine (dotnet publish single-file)
//   - --web:   Three.js ACES Filmic PBR Web build running the exact same compiled game.wasm & .glb assets
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { mirrorKeys, makePreset } = require('./live-shared.js');
const sizes = require('./sizes');

const ASSET_EXT = new Set(['.glb', '.gltf', '.bin', '.hdr', '.png', '.jpg', '.jpeg', '.wav']);
const ENGINE_FILES = [
  'eidolon-film.exe',
  'eidolon-film.dll',
  'eidolon-film.runtimeconfig.json',
  'eidolon-film.deps.json',
  'eidolon-film.pdb',
  'people.json'
];

function copyIfExists(src, dst) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return true;
}

function copyAssets(srcRoot, dstRoot) {
  if (!fs.existsSync(srcRoot)) return 0;
  let count = 0;
  for (const ent of fs.readdirSync(srcRoot, { withFileTypes: true })) {
    if (ent.name === 'desktop-build' || ent.name === 'web-build' || ent.name === 'node_modules' || ent.name.startsWith('.')) continue;
    const sp = path.join(srcRoot, ent.name);
    const dp = path.join(dstRoot, ent.name);
    if (ent.isDirectory()) {
      if (['assets', 'models', 'audio', 'textures'].includes(ent.name)) count += copyAssets(sp, dp);
      continue;
    }
    if (ASSET_EXT.has(path.extname(ent.name).toLowerCase())) {
      copyIfExists(sp, dp);
      count++;
    }
  }
  return count;
}

// The notices of all foreign parts. Their licences ask that they go along with every copy,
// so every kind of build gets them, and a build without them is refused.
const NOTICES=['THIRD_PARTY_NOTICES.md','dependencies.json',...fs.readdirSync(path.join(__dirname,'../licenses')).sort().map(n=>'licenses/'+n)];
function notices(out){
  for(const name of NOTICES)if(!copyIfExists(path.join(__dirname,'..',name),path.join(out,name)))throw Error('Missing redistribution notice '+name);
}
// three.js from this computer. A game must not ask a foreign server for its parts: the server
// would learn who plays, and without it the game would not start.
const THREE=path.join(__dirname,'../film/tools/studio/node_modules/three');
const THREE_FILES=['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js'];
function three(out){
  for(const name of THREE_FILES)if(!copyIfExists(path.join(THREE,name),path.join(out,'three',name)))throw Error('three.js is not installed. Run: npm install --prefix film/tools/studio');
}

function buildLauncher(E, compiled, title) {
  const sources = ['standard', 'keep', 'hands', 'solid'].map(name =>
    fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8'));
  const api = ['linkBlood', 'linkModules', 'contractError', 'deep', 'noRoom', 'where', 'show', 'headless']
    .map(name => 'E.' + name + ' = ' + E[name].toString() + ';');
  const playSrc = fs.readFileSync(path.join(__dirname, 'play.js'), 'utf8')
    .replace("const { mirrorKeys } = require('./live-shared.js');", () => mirrorKeys.toString());
  const { wasm, sourceFiles, stats, ...metadata } = compiled;
  const encoded = Buffer.from(JSON.stringify(metadata)).toString('base64');
  return [
    '#!/usr/bin/env node',
    "'use strict';",
    "const fs = require('node:fs'), path = require('node:path');",
    "const root = __dirname;",
    "const E = globalThis.EID = {};",
    ...sources, ...api,
    'E.KEYS = ' + JSON.stringify(E.KEYS) + ';',
    "const c = JSON.parse(Buffer.from('" + encoded + "','base64').toString('utf8'));",
    "c.wasm = fs.readFileSync(path.join(root, 'game.wasm'));",
    'c.sourceFiles = {};',
    'const playMod = { exports: {} };',
    '(function(module, exports, require, __dirname, __filename) {\n' + playSrc + '\n})(playMod, playMod.exports, require, root, __filename);',
    'const { parseArgs, findEngine, createLiveState, runLoop } = playMod.exports;',
    'const larger = ' + sizes.packed(compiled) + sizes.unpack + ';',
    'function start(options={}) {',
    '  return E.headless(E.sizes(c, larger), {folder:root,live:createLiveState(),...options});',
    '}',
    'module.exports = {start};',
    'if (require.main === module) {',
    'const rawArgs = process.argv.slice(2);',
    'const opt = parseArgs(rawArgs);',
    'if (!opt.title) opt.title = ' + JSON.stringify(title) + ';',
    'const engineBin = findEngine(opt.engine, root);',
    'const live = createLiveState();',
    'const game = start({live,seed:opt.seed});',
    'runLoop(game, live, opt, engineBin, root, E).then(code => { process.exitCode = code; }).catch(e => { console.error(e.message); process.exitCode = 1; });',
    '}'
  ].join('\n');
}

function buildWebBundle(E, compiled, file, out, title) {
  const folder = path.dirname(file);
  fs.mkdirSync(out, { recursive: true });
  three(out);notices(out);
  fs.writeFileSync(path.join(out,'memory.json'),JSON.stringify(compiled.memory,null,2));
  fs.writeFileSync(path.join(out, 'game.wasm'), compiled.wasm);
  fs.writeFileSync(path.join(out, 'game.larger.gz'), sizes.bundle(compiled));
  const { wasm, sourceFiles, stats, ...metadata } = compiled;
  fs.writeFileSync(path.join(out, 'game.meta.json'), JSON.stringify(metadata));
  const assetCount = copyAssets(folder, out);
  const runtimeSrc = ['standard', 'keep', 'hands', 'solid'].map(n =>
    fs.readFileSync(path.join(__dirname, '../src', n + '.js'), 'utf8')).join('\n');
  const api = ['linkBlood', 'linkModules', 'contractError', 'deep', 'noRoom', 'where', 'show', 'headless']
    .map(n => 'E.' + n + ' = ' + E[n].toString() + ';').join('\n');
  fs.writeFileSync(path.join(out, 'eid-runtime.js'),
    `'use strict';\nconst E = globalThis.EID = {};\n${runtimeSrc}\n${api}\nE.KEYS = ${JSON.stringify(E.KEYS)};\n`);

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title} — EIDOLON Three.js PBR</title>
<style>
  html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#08111a;font-family:'Segoe UI',system-ui,sans-serif}
  #hud{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
  #badge{position:fixed;right:12px;top:12px;color:#72efdd;background:#08111acc;border:1px solid #294058;padding:4px 9px;border-radius:6px;font:11px system-ui;z-index:5}
</style>
<script type="importmap">{"imports":{"three":"./three/build/three.module.js","three/addons/":"./three/examples/jsm/"}}</script>
</head><body>
<canvas id="hud"></canvas><div id="badge">Three.js ACES PBR • Shared EIDOLON Wasm</div>
<script src="eid-runtime.js"></script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const E = globalThis.EID;
const meta = await (await fetch('game.meta.json')).json();
meta.wasm = new Uint8Array(await (await fetch('game.wasm')).arrayBuffer());
meta.sourceFiles = {};
// Larger sizes of the same game, for when it runs out of room while it is played. Some servers unpack the file on the way.
let larger = [];
try {
  const packed = await (await fetch('game.larger.gz')).blob(), zipped = new Uint8Array(await packed.slice(0, 2).arrayBuffer())[0] === 0x1f;
  larger = await new Response(zipped ? packed.stream().pipeThrough(new DecompressionStream('gzip')) : packed).json();
  for (const c of larger) c.wasm = Uint8Array.from(atob(c.wasm), q => q.charCodeAt(0));
} catch (e) { console.warn('The larger sizes of this game could not be read: ' + e.message); }

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x526b88);
scene.fog = new THREE.FogExp2(0x7c8694, 0.0018);
const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.1, 1600);
const sun = new THREE.DirectionalLight(0xffcb8c, 2.8);
sun.position.set(68, 26, 70); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x9ec0e6, 0x16324a, 0.85));

// Procedural animated ocean plane
const oceanGeo = new THREE.PlaneGeometry(1600, 1600, 96, 96);
const oceanMat = new THREE.MeshStandardMaterial({ color: 0x0a3c54, roughness: 0.16, metalness: 0.34 });
const ocean = new THREE.Mesh(oceanGeo, oceanMat);
ocean.rotation.x = -Math.PI / 2; ocean.receiveShadow = true;
scene.add(ocean);

const hudCanvas = document.getElementById('hud');
const ctx = hudCanvas.getContext('2d');
const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  hudCanvas.width = innerWidth; hudCanvas.height = innerHeight;
};
resize(); addEventListener('resize', resize);

const loader = new GLTFLoader();
const meshes = new Map(), mats = new Map(), insts = new Map(), mixers = new Map();
const live = { cmds: [], pads: new Map(), keys: new Set(), pressed: new Set(), mouse: { dx: 0, dy: 0, x: 0, y: 0, down: new Set(), pressed: new Set() }, dt: 1/60, fps: 60, buses: new Map() };
const downQ = new Set(), pressQ = new Set();
addEventListener('keydown', e => { const k = e.keyCode; if (!downQ.has(k)) pressQ.add(k); downQ.add(k); });
addEventListener('keyup', e => downQ.delete(e.keyCode));
addEventListener('mousemove', e => { live.mouse.dx += e.movementX || 0; live.mouse.dy += e.movementY || 0; live.mouse.x = e.clientX; live.mouse.y = e.clientY; });
addEventListener('mousedown', e => { live.mouse.down.add(e.button); live.mouse.pressed.add(e.button); });
addEventListener('mouseup', e => live.mouse.down.delete(e.button));

const game = E.headless(E.sizes(meta, larger), { live, seed: 1 });
const d2r = Math.PI / 180;
${makePreset}
${mirrorKeys}

function flushCmds() {
  ctx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
  const sx = hudCanvas.width / 1280, sy = hudCanvas.height / 720;
  for (const c of live.cmds) {
    const op = c[0];
    if (op === 'sky') { sun.position.set(c[1]*100, Math.max(8, c[2]*100), c[3]*100); renderer.toneMappingExposure = c[6]; }
    else if (op === 'glb') {
      const id = c[1], url = c[2], tall = c[3];
      meshes.set(id, { loading: true });
      loader.loadAsync(url).then(gltf => meshes.set(id, { gltf, tall })).catch(err => console.warn('glb failed', url, err));
    } else if (op === 'mesh_preset') meshes.set(c[1], { preset: makePreset(THREE, c[2], c[3], c[4], c[5]) });
    else if (op === 'mat') mats.set(c[1], new THREE.MeshStandardMaterial({ color: '#' + c[2], roughness: c[3], metalness: c[4], emissive: c[6] > 0 ? '#' + c[2] : 0, emissiveIntensity: c[6] }));
    else if (op === 'inst') {
      const id = c[1], mid = c[2], matId = c[3];
      const g = new THREE.Group(); g.position.set(c[4], c[5], c[6]); g.rotation.set(c[7]*d2r, c[8]*d2r, c[9]*d2r, 'YXZ'); g.scale.set(c[10], c[11], c[12]);
      scene.add(g); insts.set(id, { g, mid, matId, attached: false });
    } else if (op === 'move' && insts.has(c[1])) {
      const o = insts.get(c[1]).g;
      o.position.set(c[2], c[3], c[4]); o.rotation.set(c[5]*d2r, c[6]*d2r, c[7]*d2r, 'YXZ'); o.scale.set(c[8], c[9], c[10]);
    } else if (op === 'hide' && insts.has(c[1])) insts.get(c[1]).g.visible = !c[2];
    else if (op === 'anim' && mixers.has(c[1])) {
      const m = mixers.get(c[1]);
      const cl = m.anims.find(a => a.name.toLowerCase().includes(String(c[2]).toLowerCase())) || m.anims[0];
      if (cl && m.active !== cl.name) { m.mx.stopAllAction(); m.mx.clipAction(cl).play(); m.active = cl.name; }
      if (cl) m.mx.setTime(c[3]);
    } else if (op === 'cam') {
      camera.position.set(c[1], c[2], c[3]); camera.lookAt(c[4], c[5], c[6]);
      if (Math.abs(camera.fov - c[7]) > 0.2) { camera.fov = c[7]; camera.updateProjectionMatrix(); }
    } else if (op === 'hud_rect') {
      ctx.globalAlpha = c[6]; ctx.fillStyle = '#' + c[5];
      ctx.beginPath(); ctx.roundRect(c[1]*sx, c[2]*sy, c[3]*sx, c[4]*sy, c[7]*sx); ctx.fill(); ctx.globalAlpha = 1;
    } else if (op === 'hud_bar') {
      ctx.fillStyle = '#' + c[7]; ctx.fillRect(c[1]*sx, c[2]*sy, c[3]*sx, c[4]*sy);
      ctx.fillStyle = '#' + c[6]; ctx.fillRect(c[1]*sx, c[2]*sy, c[3]*Math.max(0,Math.min(1,c[5]))*sx, c[4]*sy);
    } else if (op === 'hud_text') {
      ctx.globalAlpha = c[6]; ctx.fillStyle = '#' + c[5];
      ctx.font = '600 ' + Math.round(c[4]*sy) + 'px Segoe UI,system-ui';
      ctx.textAlign = c[7] === 1 ? 'center' : c[7] === 2 ? 'right' : 'left';
      ctx.fillText(c[1], c[2]*sx, (c[3]+c[4])*sy); ctx.globalAlpha = 1;
    }
  }
  // Attach late-loaded GLBs seamlessly
  for (const [id, it] of insts) {
    if (it.attached) continue;
    const m = meshes.get(it.mid);
    if (!m || m.loading) continue;
    if (m.gltf) {
      const obj = m.gltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(obj); const sz = new THREE.Vector3(); box.getSize(sz);
      if (m.tall > 0 && sz.y > 1e-4) {
        const s = m.tall / sz.y; obj.scale.multiplyScalar(s);
        const mid = new THREE.Vector3(); box.getCenter(mid); obj.position.set(-mid.x*s, -box.min.y*s, -mid.z*s);
      }
      obj.traverse(ch => { if (ch.isMesh) { ch.castShadow = ch.receiveShadow = true; } });
      it.g.add(obj);
      if (m.gltf.animations?.length) mixers.set(id, { mx: new THREE.AnimationMixer(obj), anims: m.gltf.animations, active: '' });
      it.attached = true;
    } else if (m.preset) {
      const mesh = new THREE.Mesh(m.preset, mats.get(it.matId) || new THREE.MeshStandardMaterial({ color: 0x8899aa }));
      mesh.castShadow = mesh.receiveShadow = true;
      it.g.add(mesh); it.attached = true;
    }
  }
  live.cmds.length = 0;
}

const clk = new THREE.Clock();
(function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clk.getDelta());
  live.dt = dt; live.fps = 1 / Math.max(0.001, dt);
  live.keys = new Set(downQ); live.pressed = new Set(pressQ); pressQ.clear();
  mirrorKeys(game, live, E);
  game.step(1);
  flushCmds();
  live.mouse.dx = 0; live.mouse.dy = 0; live.mouse.pressed.clear();
  // Subtle ocean wave undulation
  const t = clk.elapsedTime;
  ocean.position.y = Math.sin(t * 0.8) * 0.08;
  renderer.render(scene, camera);
})();
</script></body></html>`;
  fs.writeFileSync(path.join(out, 'index.html'), html);
  return { file, outDir: out, mode: 'web-threejs', wasmBytes: compiled.wasm.length, assetsCopied: assetCount };
}

function buildGame(filePath, outDir, E, extraArgs = []) {
  E = E || require('../src/node.js');
  const isWeb = extraArgs.includes('--web');
  const isExe = extraArgs.includes('--exe');
  const native = extraArgs.includes('--native'), dev = extraArgs.includes('--dev');
  if (native && isWeb) throw Error('Native games require the desktop launcher.');
  if (native && (process.platform!=='win32' || process.arch!=='x64')) throw Error('Native games currently target Windows x64.');
  if (dev && extraArgs.includes('--release')) throw Error('Choose one build profile.');
  const file = path.resolve(filePath);
  const folder = path.dirname(file);
  const out = path.resolve(outDir);
  const src = fs.readFileSync(file, 'utf8');
  const compiled = E.compile(src, E.LIBS, {
    ...require('./project').options(folder),
    shared:false, simd: !native, nativeLoops:native && !dev, optimize: !dev,
    read(name) { const p = path.join(folder, name); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; }
  });
  new WebAssembly.Module(compiled.wasm);
  if (native && (compiled.blood.length || compiled.externals.length))
    throw Error('Native games cannot package external modules.');
  const title = path.basename(file, path.extname(file));
  if (isWeb) return buildWebBundle(E, compiled, file, out, title);

  const rootDir = path.resolve(__dirname, '..');
  const engineSrc = path.join(rootDir, 'film/build/bin');
  const pubCache = path.join(rootDir, 'film/build/publish-win-x64');
  let engineDir = engineSrc;
  if (isExe && process.platform === 'win32') {
    const pubExe = path.join(pubCache, 'eidolon-film.exe');
    if (native || !fs.existsSync(pubExe)) {
      const r = spawnSync('dotnet', [
        'publish', path.join(rootDir, 'film/film.csproj'),
        '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true',
        '-p:PublishSingleFile=true', '-p:IncludeNativeLibrariesForSelfExtract=true',
        '-o', pubCache, '--nologo'
      ], { cwd: rootDir, stdio: 'inherit' });
      if (r.status !== 0) throw new Error('dotnet publish failed');
    }
    engineDir = pubCache;
  }

  const engineExe = path.join(engineDir, process.platform === 'win32' ? 'eidolon-film.exe' : 'eidolon-film');
  if (!fs.existsSync(engineExe)) throw new Error('Missing ' + engineExe + '. Run `node tools/build-studio.js` first.');

  fs.mkdirSync(out, { recursive: true });
  let aot;
  if (native) {
    if (['game.wasm','game.node','play.cjs','node.exe'].some(f=>fs.existsSync(path.join(out,f))))
      throw Error('Choose a fresh output directory for the native game.');
    const probe=spawnSync(engineExe,['--game-abi'],{encoding:'utf8',windowsHide:true});
    if (probe.status!==0 || probe.stdout.trim()!=='1')
      throw Error('Rebuild Film with dotnet build film/film.csproj -c Release for native games.');
    const entry=(c,header)=>require('./native-game')(E,c,header,title);
    aot = require('./native').link(E,compiled,path.join(out,'game.dll'),dev?'O0':'O3',entry,true);
  } else {
    fs.writeFileSync(path.join(out, 'game.wasm'), compiled.wasm);
    fs.writeFileSync(path.join(out, 'play.cjs'), buildLauncher(E, compiled, title));
  }
  fs.writeFileSync(path.join(out,'memory.json'),JSON.stringify(compiled.memory,null,2));
  const launcher=native ? '"%~dp0Play.exe"' : 'node "%~dp0play.cjs"';
  fs.writeFileSync(path.join(out, 'Play.cmd'), '@echo off\r\ncd /d "%~dp0"\r\n'+launcher+' %*\r\n');

  const engineDst = native ? out : path.join(out, 'engine');
  let engineCount = 0;
  for (const name of ENGINE_FILES) {
    const target = native && name==='eidolon-film.exe' ? 'Play.exe' : name;
    if (copyIfExists(path.join(engineDir, name), path.join(engineDst, target))) engineCount++;
  }
  const shSrc = path.join(engineDir, 'shaders');
  const shFallback = path.join(rootDir, 'film/shaders');
  for (const spv of ['live.spv', 'post.spv']) {
    const s = fs.existsSync(path.join(shSrc, spv)) ? path.join(shSrc, spv) : path.join(shFallback, spv);
    if (copyIfExists(s, path.join(engineDst, 'shaders', spv))) engineCount++;
    else if (native) throw Error('Missing Film shader '+spv);
  }

  const assetCount = copyAssets(folder, out);
  notices(out);
  return {
    file, outDir: out, mode: native ? 'native-vulkan' : isExe ? 'desktop-vulkan-self-contained' : 'desktop-vulkan', aot,
    wasmBytes: compiled.wasm.length, engineFiles: engineCount, assetsCopied: assetCount,
    effects: compiled.effects, stats: compiled.stats
  };
}

module.exports = { buildGame, buildLauncher };

if (require.main === module) {
  const [file, out, ...rest] = process.argv.slice(2);
  if (!file || !out) {
    console.error('Usage: node tools/build-game.js FILE.eid OUT_DIR [--web] [--exe]');
    process.exit(1);
  }
  console.log(JSON.stringify(buildGame(file, out, null, rest), null, 2));
}
