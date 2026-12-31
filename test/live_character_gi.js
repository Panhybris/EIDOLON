// End-to-end verification for EIDOLON Live 3D Vulkan:
// glTF 2.0 skeletal skinning + animation clips, 1-ray combined GI, Skin SSS, GPU VFX particles.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const engineExe = path.join(root, 'film/build/bin', process.platform === 'win32' ? 'eidolon-film.exe' : 'eidolon-film');

// Verify standard.js exposes the new live game ops
const E = require('../src/node.js');
const live = {
  cmds: [], pads: new Map(), keys: new Set(), pressed: new Set(),
  mouse: { dx: 0, dy: 0, x: 0, y: 0, down: new Set(), pressed: new Set() },
  dt: 1 / 60, fps: 60, buses: new Map(),
  boxes: [{ minX: -1, maxX: 1, minY: 0, maxY: 2, minZ: 4, maxZ: 6, hidden: false }]
};
const src = `
on start {
  live_anim(1, "walk", 0.4, true)
  live_particle(1, 0.0, 1.0, 2.0, 0.1, 0.5, 0.0, 0.3, 1.0)
  live_hud_anchor(1.0, 0.0, -220.0, 20.0, 200.0, 50.0, "08111a", 0.8, 8.0)
  let hit = live_raycast(0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 20.0)
  assert abs(hit - 4.0) < 0.001
  let miss = live_raycast(0.0, 10.0, 0.0, 0.0, 0.0, 1.0, 20.0)
  assert miss == -1.0
}
`;
E.run(src, { live });
assert.ok(live.cmds.some(c => c[0] === 'anim' && c[1] === 1 && c[2] === 'walk'));
assert.ok(live.cmds.some(c => c[0] === 'particle' && c[1] === 1));
assert.ok(live.cmds.some(c => c[0] === 'hud_anchor' && c[1] === 1));
console.log('ok live_anim, live_particle, live_hud_anchor, live_raycast ops');

// Verify Three.js Live Editor snapshotter (does not start a server)
const le = require('../tools/live-editor.js');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eid_live_'));
const tmpEid = path.join(tmpDir, 'mini.eid');
fs.writeFileSync(tmpEid, `
on start {
  live_begin(640, 360, "Mini", 1)
  live_mesh_preset(1, "human", 1.8, 1.0, 0.0)
  live_material(1, "334455", 0.6, 0.1, 0.0, 0.0, "", "", "")
  live_instance(10, 1, 1, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0)
  live_anim(10, "idle", 0.2, true)
  live_frame()
}
`);
const snap = le.snapshotScene(tmpEid, E);
assert.equal(snap.instances[10].meshId, 1);
assert.equal(snap.anims[10].clip, 'idle');
console.log('ok live-editor snapshotScene');

// Optional --gpu check against the real Vulkan engine
if (process.argv.includes('--gpu')) {
  assert.ok(fs.existsSync(engineExe), 'Missing ' + engineExe);
  const outPng = path.join(tmpDir, 'mini.png');
  const r = spawnSync(process.execPath, [
    path.join(root, 'tools/eid.js'), 'play', tmpEid,
    '--headless', '--size', '640x360', '--spp', '1', '--bench', '12', '--capture', '8:' + outPng
  ], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.ok(fs.existsSync(outPng) && fs.statSync(outPng).size > 2000, 'Expected valid PNG capture');
  assert.ok((r.stderr + r.stdout).includes('LIVE_STATS'), 'Expected LIVE_STATS output');
  console.log('ok Vulkan live preset + GI + VFX headless render');
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('live_character_gi tests passed');
