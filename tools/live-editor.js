// Live hot-reload Three.js 3D Scene, Character & Animation Editor (`eid edit FILE.eid`).
// Note: keeps tools/editor.js (LSP server) untouched.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { makePreset } = require('./live-shared.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wav': 'audio/wav'
};

function snapshotScene(file, E) {
  const folder = path.dirname(file);
  const src = fs.readFileSync(file, 'utf8');
  const live = {
    cmds: [], pads: new Map(), keys: new Set(), pressed: new Set(),
    mouse: { dx: 0, dy: 0, x: 0, y: 0, down: new Set(), pressed: new Set() },
    dt: 1 / 60, fps: 60, buses: new Map()
  };
  const game = E.run(src, { folder, live, seed: 1 });
  try { game.step(1); } finally { game.game?.team?.stop(); }
  const scene = {
    title: path.basename(file),
    file,
    sky: { sx: 0.65, sy: 0.24, sz: 0.72, intensity: 1.0, clouds: 0.45, exposure: 1.0 },
    ocean: null,
    camera: { px: -24, py: 7, pz: -38, lx: 0, ly: 4, lz: 0, fov: 56 },
    meshes: {},
    mats: {},
    instances: {},
    anims: {}
  };
  for (const c of live.cmds) {
    const op = c[0];
    if (op === 'sky') scene.sky = { sx: c[1], sy: c[2], sz: c[3], intensity: c[4], clouds: c[5], exposure: c[6] };
    else if (op === 'ocean') scene.ocean = { y: c[1], waveH: c[2], wind: c[3], angle: c[4], foam: c[5], chop: c[6] };
    else if (op === 'cam') scene.camera = { px: c[1], py: c[2], pz: c[3], lx: c[4], ly: c[5], lz: c[6], fov: c[7] };
    else if (op === 'glb') scene.meshes[c[1]] = { type: 'glb', url: '/file/' + c[2].replace(/\\/g, '/'), tall: c[3] };
    else if (op === 'mesh_preset') scene.meshes[c[1]] = { type: 'preset', kind: c[2], a: c[3], b: c[4], c: c[5] };
    else if (op === 'mat') scene.mats[c[1]] = { hex: c[2], rough: c[3], metal: c[4], coat: c[5], emit: c[6], preset: c[7] };
    else if (op === 'inst') scene.instances[c[1]] = { id: c[1], meshId: c[2], matId: c[3], p: [c[4], c[5], c[6]], r: [c[7], c[8], c[9]], s: [c[10], c[11], c[12]], hidden: false };
    else if (op === 'move' && scene.instances[c[1]]) {
      const it = scene.instances[c[1]];
      it.p = [c[2], c[3], c[4]]; it.r = [c[5], c[6], c[7]]; it.s = [c[8], c[9], c[10]];
    } else if (op === 'hide' && scene.instances[c[1]]) scene.instances[c[1]].hidden = !!c[2];
    else if (op === 'anim') scene.anims[c[1]] = { clip: c[2], time: c[3], loop: !!c[4] };
  }
  return scene;
}

const EDITOR_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>EIDOLON Live 3D Editor</title>
<style>
  *{box-sizing:border-box} body{margin:0;background:#0c1118;color:#dce6f0;font:13px/1.4 'Segoe UI',system-ui,sans-serif;overflow:hidden;display:flex;height:100vh}
  #view{flex:1;position:relative} #side{width:300px;background:#111822;border-left:1px solid #243040;padding:14px;display:flex;flex-direction:column;gap:12px;overflow:auto}
  h1{margin:0;font-size:15px;color:#f5c96a;letter-spacing:.04em} h2{margin:8px 0 4px;font-size:11px;text-transform:uppercase;color:#8fa3b8;letter-spacing:.08em}
  button{background:#1f3247;color:#eef4fa;border:1px solid #35506d;border-radius:6px;padding:7px 10px;cursor:pointer;font-weight:600}
  button:hover{background:#2b4766} button.primary{background:#c9962b;color:#0c1118;border-color:#f5c96a}
  label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;margin:4px 0}
  input[type=range]{width:130px} select{background:#0c1118;color:#dce6f0;border:1px solid #2b3b4e;border-radius:4px;padding:3px 6px}
  #list{max-height:200px;overflow:auto;background:#0c1118;border:1px solid #243040;border-radius:6px;padding:4px}
  .row{padding:3px 6px;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .row:hover,.row.sel{background:#1f3247;color:#f5c96a}
  #stats{position:absolute;top:12px;left:12px;background:#08111acc;border:1px solid #263547;border-radius:6px;padding:6px 10px;font-size:11px;color:#9fc6e2}
  #toast{position:absolute;bottom:14px;left:14px;background:#08111ae0;border:1px solid #3ec47c;border-radius:6px;padding:6px 10px;font-size:12px;color:#72efdd;display:none}
</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
</head><body>
<div id="view"><div id="stats">Loading Three.js PBR Viewport...</div><div id="toast"></div></div>
<aside id="side">
  <h1>EIDOLON 3D EDITOR</h1>
  <div id="fname" style="color:#8fa3b8;font-size:11px"></div>
  <button class="primary" id="btnLaunch">Launch Native Vulkan</button>
  <div><h2>Lighting & Tone</h2>
    <label>Exposure <input id="rngExp" type="range" min="0.3" max="2.5" step="0.05" value="1.05"></label>
    <label>Sun Elev <input id="rngSun" type="range" min="0.08" max="1.2" step="0.02" value="0.24"></label>
    <label><input id="chkWire" type="checkbox"> Wireframe</label>
  </div>
  <div><h2>Character Animation</h2>
    <label>Clip <select id="selClip"><option>idle</option><option>walk</option><option>aim</option><option>death</option></select></label>
    <label>Speed <input id="rngSpd" type="range" min="0" max="2" step="0.1" value="1"></label>
  </div>
  <div><h2>Scene Hierarchy</h2><div id="list"></div></div>
</aside>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const view = document.getElementById('view');
const statsEl = document.getElementById('stats');
const toastEl = document.getElementById('toast');
const listEl = document.getElementById('list');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(view.clientWidth, view.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x13263d);
scene.fog = new THREE.FogExp2(0x6c7c92, 0.0022);
const camera = new THREE.PerspectiveCamera(56, view.clientWidth / view.clientHeight, 0.1, 1500);
camera.position.set(-24, 8, -40);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const sun = new THREE.DirectionalLight(0xffcb8c, 2.8);
sun.position.set(62, 24, 72); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x88b0dc, 0x1a3048, 0.85));

const ocean = new THREE.Mesh(
  new THREE.PlaneGeometry(1400, 1400, 64, 64),
  new THREE.MeshStandardMaterial({ color: 0x0b3a52, roughness: 0.14, metalness: 0.28 })
);
ocean.rotation.x = -Math.PI / 2; ocean.receiveShadow = true;
scene.add(ocean);

const rootGroup = new THREE.Group();
scene.add(rootGroup);
const loader = new GLTFLoader();
const mixers = [];
let clipOverride = 'walk', animSpeed = 1, wireMode = false;
let lastSnap = null;

function toast(msg) {
  toastEl.textContent = msg; toastEl.style.display = 'block';
  clearTimeout(toast._t); toast._t = setTimeout(() => toastEl.style.display = 'none', 2500);
}

${makePreset}

async function applySnapshot(snap) {
  lastSnap = snap;
  document.getElementById('fname').textContent = snap.title;
  while (rootGroup.children.length) rootGroup.remove(rootGroup.children[0]);
  mixers.length = 0;
  listEl.innerHTML = '';
  const glbCache = new Map();
  let tris = 0, count = 0;
  for (const [id, m] of Object.entries(snap.meshes)) {
    if (m.type === 'glb') {
      try { glbCache.set(Number(id), await loader.loadAsync(m.url)); }
      catch (e) { console.warn('GLB load failed', m.url, e); }
    }
  }
  const d2r = Math.PI / 180;
  for (const it of Object.values(snap.instances)) {
    if (it.hidden) continue;
    const m = snap.meshes[it.meshId]; if (!m) continue;
    let obj;
    if (m.type === 'glb' && glbCache.has(it.meshId)) {
      const gltf = glbCache.get(it.meshId);
      obj = gltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(obj);
      const sz = new THREE.Vector3(); box.getSize(sz);
      if (m.tall > 0 && sz.y > 1e-4) {
        const s = m.tall / sz.y; obj.scale.multiplyScalar(s);
        const mid = new THREE.Vector3(); box.getCenter(mid);
        obj.position.set(-mid.x * s, -box.min.y * s, -mid.z * s);
      }
      const wrap = new THREE.Group(); wrap.add(obj); obj = wrap;
      if (gltf.animations && gltf.animations.length) {
        const mx = new THREE.AnimationMixer(obj);
        const want = snap.anims[it.id]?.clip || clipOverride;
        const clip = gltf.animations.find(a => a.name.toLowerCase().includes(want)) || gltf.animations[0];
        if (clip) mx.clipAction(clip).play();
        mixers.push({ mx, anims: gltf.animations, obj });
      }
    } else {
      const mt = snap.mats[it.matId] || { hex: '8899aa', rough: 0.6, metal: 0.1 };
      const geom = makePreset(THREE, m.kind, m.a, m.b, m.c);
      const mat = new THREE.MeshStandardMaterial({ color: '#' + mt.hex, roughness: mt.rough, metalness: mt.metal, wireframe: wireMode });
      obj = new THREE.Mesh(geom, mat);
    }
    obj.traverse(c => {
      if (c.isMesh) {
        c.castShadow = c.receiveShadow = true;
        if (c.material) c.material.wireframe = wireMode;
        const g = c.geometry;
        tris += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
      }
    });
    obj.position.set(it.p[0], it.p[1], it.p[2]);
    obj.rotation.set(it.r[0] * d2r, it.r[1] * d2r, it.r[2] * d2r, 'YXZ');
    obj.scale.multiply(new THREE.Vector3(it.s[0], it.s[1], it.s[2]));
    rootGroup.add(obj);
    count++;
    const row = document.createElement('div');
    row.className = 'row';
    row.textContent = '#' + it.id + '  ' + (m.type === 'glb' ? m.url.split('/').pop() : m.kind);
    row.onclick = () => { controls.target.set(it.p[0], it.p[1] + 1, it.p[2]); };
    listEl.appendChild(row);
  }
  camera.fov = snap.camera.fov || 56; camera.updateProjectionMatrix();
  statsEl.textContent = 'Three.js Live PBR  •  ' + count + ' instances  •  ' + Math.round(tris).toLocaleString() + ' tris  •  ' + mixers.length + ' rigged';
  toast('Hot-reloaded scene (' + count + ' instances)');
}

document.getElementById('rngExp').oninput = e => renderer.toneMappingExposure = Number(e.target.value);
document.getElementById('rngSun').oninput = e => sun.position.y = Number(e.target.value) * 100;
document.getElementById('chkWire').onchange = e => {
  wireMode = e.target.checked;
  rootGroup.traverse(c => { if (c.isMesh && c.material) c.material.wireframe = wireMode; });
};
document.getElementById('rngSpd').oninput = e => animSpeed = Number(e.target.value);
document.getElementById('selClip').onchange = e => {
  clipOverride = e.target.value;
  for (const m of mixers) {
    m.mx.stopAllAction();
    const cl = m.anims.find(a => a.name.toLowerCase().includes(clipOverride)) || m.anims[0];
    if (cl) m.mx.clipAction(cl).play();
  }
};
document.getElementById('btnLaunch').onclick = () => fetch('/launch', { method: 'POST' }).then(() => toast('Launched native Vulkan window'));

const es = new EventSource('/events');
es.onmessage = ev => applySnapshot(JSON.parse(ev.data));
fetch('/scene').then(r => r.json()).then(applySnapshot);

addEventListener('resize', () => {
  camera.aspect = view.clientWidth / view.clientHeight; camera.updateProjectionMatrix();
  renderer.setSize(view.clientWidth, view.clientHeight);
});
const clk = new THREE.Clock();
(function loop() {
  requestAnimationFrame(loop);
  const dt = clk.getDelta();
  for (const m of mixers) m.mx.update(dt * animSpeed);
  controls.update();
  renderer.render(scene, camera);
})();
</script></body></html>`;

function start(filePath, rawArgs = [], E) {
  E = E || require('../src/node.js');
  const file = path.resolve(filePath);
  const folder = path.dirname(file);
  let port = 8130;
  for (let i = 0; i < rawArgs.length; i++) {
    if (rawArgs[i] === '--port' && rawArgs[i + 1]) port = Number(rawArgs[++i]);
  }
  const clients = new Set();
  const broadcast = () => {
    try {
      const snap = JSON.stringify(snapshotScene(file, E));
      for (const res of clients) res.write('data: ' + snap + '\n\n');
    } catch (e) { console.error('editor reload error:', e.message); }
  };

  const server = http.createServer((req, res) => {
    let u;
    try { u = decodeURIComponent((req.url || '/').split('?')[0]); }
    catch { res.writeHead(400); return res.end('Bad URL'); }
    if (u === '/' || u === '/index.html') {
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      return res.end(EDITOR_HTML);
    }
    if (/^\/three\/(build|examples\/jsm)\/[\w./-]+\.js$/.test(u) && !u.includes('..')) {
      const part = path.join(__dirname, '../film/tools/studio/node_modules', u);
      if (!fs.existsSync(part)) { res.writeHead(404); return res.end('three.js is not installed. Run: npm install --prefix film/tools/studio'); }
      res.writeHead(200, { 'Content-Type': MIME['.js'] });
      return res.end(fs.readFileSync(part));
    }
    if (u === '/scene') {
      try {
        const snap = snapshotScene(file, E);
        res.writeHead(200, { 'Content-Type': MIME['.json'] });
        return res.end(JSON.stringify(snap));
      } catch (e) {
        res.writeHead(500); return res.end(e.message);
      }
    }
    if (u === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (u === '/launch' && req.method === 'POST') {
      spawn(process.execPath, [path.join(__dirname, 'eid.js'), 'play', file], { detached: true, stdio: 'ignore' }).unref();
      res.writeHead(200); return res.end('ok');
    }
    if (u.startsWith('/file/')) {
      const rel = u.slice(6);
      const target = path.resolve(folder, rel);
      // Compare whole path segments. A plain prefix test would let ../game-private pass for ../game.
      const inside = path.relative(folder, target);
      if (!inside || inside.split(path.sep)[0] === '..' || path.isAbsolute(inside) ||
        !fs.statSync(target, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream' });
      return fs.createReadStream(target).pipe(res);
    }
    res.writeHead(404); res.end('Not found');
  });

  try {
    let t = null;
    fs.watch(folder, { recursive: true }, (_, name) => {
      if (!name || /\.(eid|glb|gltf|hdr)$/i.test(name)) {
        clearTimeout(t); t = setTimeout(broadcast, 220);
      }
    });
  } catch {}

  server.listen(port, '127.0.0.1', () => {
    console.log(`EIDOLON Live 3D Editor running at http://127.0.0.1:${port}/ (${file})`);
  });
  return server;
}

module.exports = { start, snapshotScene };
