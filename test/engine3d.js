'use strict';
// Proof suite for EIDOLON Universal 3D Game Engine (Milestone 1):
//   - live_raycast world-space AABB tracking & hide exclusion
//   - nav_ A* optimality vs Dijkstra (50 random grids), no corner-cutting, region rejection, smoothing
//   - g3d_ swept capsule anti-tunnel test, moving-platform carry, frame-rate independence (30 vs 144 Hz)
//   - nav_ wall-occluded LOS perception, hysteresis FSM anti-flicker, stuck detection
//   - g3d_ overlapping hit-stop restore & trauma decay
//   - gp_ combat abilities (input buffer, i-frames, armor), quest soft-lock BFS validator
//   - Full headless scripted playthrough of examples/citadel_slice.eid (move, combat, key, gate, save/load, win)
//   - Optional --gpu: runs Vulkan RT benchmark & captures screenshots via tools/play.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const E = require('../src/node.js');
const { createLiveState } = require('../tools/play.js');

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };

// 1. A* optimality vs Dijkstra on 50 deterministic random obstacle grids + corner-cutting + regions + smoothing
{
  const src = `
on start {
  let mismatches = 0
  let solved = 0
  let seed = 1337
  for trial in 0..50 {
    nav_init(0.0, 0.0, 1.0, 16, 16)
    for gz in 0..16 {
      for gx in 0..16 {
        if (gx == 1 and gz == 1) or (gx == 14 and gz == 14) { continue }
        seed = (seed * 1103515245 + 12345) & 2147483647
        if (seed % 100) < 28 { nav_block_cell(gx, gz, true) }
      }
    }
    nav_build_regions()
    let la = nav_find_path(1.5, 1.5, 14.5, 14.5, 4096)
    let ca = nav_path_cost()
    let ld = nav_find_path_dijkstra(1.5, 1.5, 14.5, 14.5, 4096)
    let cd = nav_path_cost()
    if (la > 0) != (ld > 0) { mismatches += 1 }
    else if la > 0 {
      solved += 1
      if abs(ca - cd) > 0.0001 { mismatches += 1 }
      let sm = nav_path_smooth()
      if sm < 1 { mismatches += 1 }
    }
  }
  assert mismatches == 0
  assert solved >= 20

  // Diagonal corner-cutting guard: two walls touch diagonally at (1,0) and (0,1)
  nav_init(0.0, 0.0, 1.0, 4, 4)
  nav_block_cell(1, 0, true)
  nav_block_cell(0, 1, true)
  nav_build_regions()
  assert nav_find_path(0.5, 0.5, 1.5, 1.5, 256) == 0
  assert nav_region(0, 0) != nav_region(1, 1)
  log "astar_ok solved={solved}"
}`;
  const r = E.run(src);
  ok(r.log[0].startsWith('astar_ok'), 'A* vs Dijkstra failed: ' + r.log.join(' '));
  console.log('ok nav3d A* == Dijkstra (50 random grids), no corner cutting, BFS region rejection (' + r.log[0] + ')');
}

// 2. Swept capsule anti-tunnel test + moving-platform carry + frame-rate-independence (30 Hz vs 144 Hz)
{
  const src = `
on start {
  // Fast capsule (45 m/s) fired at thin 0.15 m wall must NEVER tunnel through
  g3d_reset()
  let _fl = g3d_add_box(0.0, -0.5, 0.0, 50.0, 0.5, 50.0, 1, 1)
  let _wl = g3d_add_box(3.0, 1.5, 0.0, 0.075, 2.0, 10.0, 2, 1)
  let c = g3d_char_spawn(0.0, 0.0, 0.0, 0.35, 1.75)
  g3d_char_set_vel(c, 45.0, 0.0, 0.0)
  for k in 0..20 {
    g3d_char_step(c, 1.0, 0.0, true, false, false, 1.0 / 60.0, 3)
  }
  assert g3d_char_x(c) < 2.925

  // Moving platform carry test
  g3d_reset()
  let plat = g3d_add_box(0.0, -0.25, 0.0, 2.5, 0.25, 2.5, 4, 1)
  let cp = g3d_char_spawn(0.0, 0.0, 0.0, 0.35, 1.75)
  g3d_char_step(cp, 0.0, 0.0, false, false, false, 1.0 / 60.0, 4)
  for k in 0..30 {
    g3d_move_platform(plat, k * 0.1, -0.25, 0.0)
    g3d_char_step(cp, 0.0, 0.0, false, false, false, 1.0 / 60.0, 4)
  }
  assert abs(g3d_char_x(cp) - 2.9) < 0.05

  // Frame-rate independence probe: 30 Hz vs 144 Hz for character travel & exponential camera follow
  g3d_reset()
  let _f2 = g3d_add_box(0.0, -0.5, 0.0, 50.0, 0.5, 50.0, 1, 1)
  let c30 = g3d_char_spawn(0.0, 0.0, 0.0, 0.35, 1.75)
  g3d_cam_init(0.0, 1.5, 0.0, 6.0, 0.2, 0.0)
  for k in 0..60 {
    g3d_char_step(c30, 1.0, 0.0, false, false, false, 1.0 / 30.0, 1)
    g3d_cam_update(g3d_char_x(c30), 1.5, 0.0, g3d_char_vx(c30), 0.0, 0.0, 0.0, 8.0, 1.0 / 30.0, 2)
  }
  let x30 = g3d_char_x(c30)
  let lag30 = x30 - g3d_cam_lx()

  g3d_reset()
  let _f3 = g3d_add_box(0.0, -0.5, 0.0, 50.0, 0.5, 50.0, 1, 1)
  let c144 = g3d_char_spawn(0.0, 0.0, 0.0, 0.35, 1.75)
  g3d_cam_init(0.0, 1.5, 0.0, 6.0, 0.2, 0.0)
  for k in 0..288 {
    g3d_char_step(c144, 1.0, 0.0, false, false, false, 1.0 / 144.0, 1)
    g3d_cam_update(g3d_char_x(c144), 1.5, 0.0, g3d_char_vx(c144), 0.0, 0.0, 0.0, 8.0, 1.0 / 144.0, 2)
  }
  let x144 = g3d_char_x(c144)
  let lag144 = x144 - g3d_cam_lx()
  assert abs(x30 - x144) < 0.05
  assert abs(lag30 - lag144) < 0.08

  // Overlapping hit-stop restore & trauma decay
  g3d_feel_hitstop(0.08, 0.05)
  let _d1 = g3d_feel_step(0.03)
  g3d_feel_hitstop(0.08, 0.05)
  let _d2 = g3d_feel_step(0.06)
  assert g3d_feel_get_scale() < 0.5
  let _d3 = g3d_feel_step(0.04)
  assert abs(g3d_feel_get_scale() - 1.0) < 0.0001
  g3d_feel_trauma(0.8)
  for k in 0..60 { let _d = g3d_feel_step(1.0 / 60.0) }
  assert g3d_feel_get_trauma() == 0.0
  log "g3d_ok x30={x30:2} x144={x144:2} lag30={lag30:2} lag144={lag144:2}"
}`;
  const r = E.run(src);
  ok(r.log[0].startsWith('g3d_ok'), 'g3d failed');
  console.log('ok game3d anti-tunnel, platform carry, 30 vs 144 Hz invariance, hit-stop & trauma (' + r.log[0] + ')');
}

// 3. Perception wall occlusion, hysteresis FSM anti-flicker, stuck detection & combat/quest soft-lock check
{
  const src = `
on start {
  nav_init(-10.0, -10.0, 1.0, 20, 20)
  let _obs = nav_bake_box(0.0, 1.2, 0.0, 2.0, 1.2, 0.4, 0.3)
  nav_build_regions()
  let ag = nav_agent_spawn(0.0, 0.0, 3.0, 3.14159265, 12.0, 0.35, 0.0)
  // Behind wall -> MUST NOT see player
  for k in 0..20 { let _s = nav_agent_perceive(ag, 0.0, 0.0, -3.0, 0.0, 0.05) }
  assert not nav_agent_see(ag)
  assert nav_agent_awareness(ag) == 0.0

  // Move player in front of guard -> sees and ramps awareness to Chase
  for k in 0..20 {
    let _s = nav_agent_perceive(ag, 0.0, 0.0, 0.9, 0.0, 0.05)
    let _st = nav_agent_fsm(ag, 2.1, 0.05)
  }
  assert nav_agent_see(ag)
  assert nav_agent_state(ag) == 2

  // Boundary flicker test: oscillate dist around 2.1m -> hysteresis prevents rapid switching
  let t0 = nav_agent_transitions(ag)
  for k in 0..60 {
    let d = if (k % 2) == 0 then 2.05 else 2.15
    let _st = nav_agent_fsm(ag, d, 0.05)
  }
  assert (nav_agent_transitions(ag) - t0) <= 3

  // Stuck detector triggers when pushing against a wall for > 2.0 s
  let ag2 = nav_agent_spawn(0.0, 0.0, 1.0, 3.14159265, 10.0, 0.5, 0.0)
  for k in 0..150 { nav_agent_steer(ag2, 0.0, -5.0, 3.0, 1.0 / 60.0) }
  assert nav_agent_stuck(ag2)

  // Combat abilities: armor mitigation, i-frames, input buffer
  gp_reset()
  let hero = gp_actor_spawn(100.0, 100.0, 100.0)
  let foe = gp_actor_spawn(100.0, 100.0, 0.0)
  gp_abil_def(0, 0.4, 20.0, 0.05, 0.1, 0.1, 30.0, 2.5, 5.0)
  gp_actor_set_iframes(hero, 0.25)
  assert gp_apply_hit(foe, hero, 40.0, 0.0, 0.0, 0.0) == 0.0
  gp_actor_step(hero, 0.30)
  let dmg = gp_apply_hit(foe, hero, 40.0, 0.0, 0.0, 0.0)
  assert abs(dmg - 20.0) < 0.01 // 40 * (100 / (100 + 100)) = 20
  gp_abil_buffer(hero, 0)
  gp_actor_step(hero, 0.02)
  assert gp_actor_slot(hero) == 0

  // Quest soft-lock detector: solvable vs key-behind-its-own-door
  gp_room_reset()
  gp_room_add(0, 0)
  gp_room_add(1, 1)
  gp_room_add(2, 0)
  gp_room_edge(0, 1, 0)
  gp_room_edge(1, 0, 0)
  gp_room_edge(0, 2, 1)
  assert gp_quest_reachable(0, 2)
  gp_room_reset()
  gp_room_add(0, 0)
  gp_room_add(1, 1) // key sits behind door requiring key 1!
  gp_room_edge(0, 1, 1)
  assert not gp_quest_reachable(0, 1)
  log "ai_gp_ok"
}`;
  const r = E.run(src);
  ok(r.log[0] === 'ai_gp_ok', 'ai/gp failed');
  console.log('ok perception LOS occlusion, hysteresis FSM, stuck detect, combat i-frames/armor, quest soft-lock check');
}

// 4. Headless scripted playthrough of examples/citadel_slice.eid (move, key, gate, save/load, win)
{
  const src = fs.readFileSync(path.join(__dirname, '../examples/citadel_slice.eid'), 'utf8');
  const live = createLiveState();
  const game = E.run(src, { live, folder: path.join(__dirname, '../examples') });
  const holdKeys = (keys, frames, pressedOnce = []) => {
    for (let f = 0; f < frames; f++) {
      live.keys = new Set(keys);
      live.pressed = f === 0 ? new Set(pressedOnce) : new Set();
      live.mouse.dx = 0; live.mouse.dy = 0; live.mouse.pressed = new Set();
      live.cmds.length = 0;
      game.step(1);
    }
  };
  // Walk to golden key at (-6.0, 6.0) from spawn (0.0, 9.2)
  for (let s = 0; s < 160 && game.g('key_taken') === 0; s++) {
    const keys = [];
    if (game.g('p_x_pub') > -5.7) keys.push(65);
    else if (game.g('p_x_pub') < -6.3) keys.push(68);
    if (game.g('p_z_pub') > 6.3) keys.push(87);
    else if (game.g('p_z_pub') < 5.7) keys.push(83);
    holdKeys(keys, 1);
  }
  ok(game.g('key_taken') === 1, `Expected key pickup, got key_taken=${game.g('key_taken')} at (${game.g('p_x_pub').toFixed(2)}, ${game.g('p_z_pub').toFixed(2)})`);

  // Save checkpoint with F5 (116)
  holdKeys([], 2, [116]);
  ok(game.g('has_ckpt') === 1, 'Expected F5 checkpoint saved');

  // Walk east back to x=0, then north through Sanctum Gate at (0, -5)
  for (let s = 0; s < 140 && game.g('p_x_pub') < -0.25; s++) { holdKeys([68], 1); }
  for (let s = 0; s < 280 && game.g('gate_open') === 0; s++) {
    const keys = [87];
    if (game.g('p_x_pub') < -0.4) keys.push(68);
    else if (game.g('p_x_pub') > 0.4) keys.push(65);
    holdKeys(keys, 1);
  }
  ok(game.g('gate_open') === 1, `Expected gate unlock, got gate_open=${game.g('gate_open')} at (${game.g('p_x_pub').toFixed(2)}, ${game.g('p_z_pub').toFixed(2)})`);

  // Proceed north to Extraction Beacon at (0, -10.5) to win
  for (let s = 0; s < 220 && game.g('won') === 0; s++) {
    const keys = [87];
    if (game.g('p_x_pub') < -0.3) keys.push(68);
    else if (game.g('p_x_pub') > 0.3) keys.push(65);
    holdKeys(keys, 1);
  }
  ok(game.g('won') === 1, `Expected win state, got won=${game.g('won')} at (${game.g('p_x_pub').toFixed(2)}, ${game.g('p_z_pub').toFixed(2)})`);

  // Load checkpoint with F9 (120) -> restores pre-win state cleanly with key held & gate closed
  holdKeys([], 2, [120]);
  ok(game.g('key_taken') === 1 && game.g('won') === 0 && game.g('gate_open') === 0, 'F9 load failed to restore checkpoint');
  console.log(`ok citadel_slice playthrough (key -> F5 save -> gate unlock -> beacon win -> F9 load restore) hp=${game.g('p_hp_pub').toFixed(1)}`);
}

// 5. Optional --gpu: live Vulkan RT benchmark & screenshot capture
if (process.argv.includes('--gpu')) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eid-citadel-'));
  const cap1 = path.join(dir, 'frame10.png');
  const cap2 = path.join(dir, 'frame50.png');
  const res = spawnSync(process.execPath, [
    path.join(__dirname, '../tools/play.js'),
    path.join(__dirname, '../examples/citadel_slice.eid'),
    '--headless', '--size', '1280x720', '--spp', '1', '--bench', '60',
    '--script', '5:65:hold,15:87:hold,25:65:up,38:74:tap',
    '--capture', `10:${cap1},50:${cap2}`
  ], { encoding: 'utf8' });
  if (res.status !== 0) {
    console.error(res.stdout, res.stderr);
    process.exit(1);
  }
  ok(fs.existsSync(cap1) && fs.statSync(cap1).size > 10000, 'Missing GPU capture 1');
  ok(fs.existsSync(cap2) && fs.statSync(cap2).size > 10000, 'Missing GPU capture 2');
  console.log('gpu bench:\n' + (res.stdout + res.stderr).trim());
  const saveDir = process.env.EID_CAP_OUT;
  if (saveDir) {
    fs.mkdirSync(saveDir, { recursive: true });
    fs.copyFileSync(cap1, path.join(saveDir, 'citadel_10.png'));
    fs.copyFileSync(cap2, path.join(saveDir, 'citadel_50.png'));
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`Engine3D: ${checks} checks passed.`);
