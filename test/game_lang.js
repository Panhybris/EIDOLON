'use strict';
const assert = require('node:assert/strict');
const E = require('../src/node.js');

function run(src, opt = {}) {
  return E.run(src, opt);
}
function fails(src, pattern, label) {
  assert.throws(() => E.compile(src, E.LIBS, { optimize: true }), pattern, label);
  console.log('ok reject:', label);
}

// 1. Structs, defaults, SoA arrays of structs, enums, exhaustive match (stmt & expr)
const gameSrc = `
enum AiState { Patrol, Suspicious, Combat, Search, Dead }
struct Agent { x: num, z: num, yaw: num = 0.0, hp: num = 100.0, state: AiState = AiState.Patrol }

array agents: Agent[4]
let hero: Agent = Agent { x: 1.5, z: -3.0, hp: 80.0 }

fn state_code(s: AiState) -> int {
  return match s {
    AiState.Patrol => 10
    AiState.Suspicious => 20
    AiState.Combat => 30
    AiState.Search => 40
    AiState.Dead => 50
  }
}

fn state_label(s: AiState) -> text {
  return match s {
    AiState.Patrol => "PATROL"
    AiState.Combat => "COMBAT"
    _ => "OTHER"
  }
}

on start {
  agents[0] = Agent { x: 5.0, z: 2.0, state: AiState.Patrol }
  agents[1] = Agent { x: -4.0, z: 8.0, hp: 60.0, state: AiState.Combat }
  agents[0].hp -= 25.0
  hero.x += 2.5
  match agents[1].state {
    AiState.Patrol => { agents[1].hp = 999.0 }
    AiState.Suspicious => { agents[1].hp = 888.0 }
    AiState.Combat => { agents[1].hp -= 10.0 }
    AiState.Search => { agents[1].hp = 777.0 }
    AiState.Dead => { agents[1].hp = 0.0 }
  }
  log "hero={hero.x},{hero.hp},{state_label(hero.state)}"
  log "g0={agents[0].x},{agents[0].hp},{state_code(agents[0].state)}"
  log "g1={agents[1].hp},{state_code(agents[1].state)},{state_label(agents[1].state)}"
  assert state_code(AiState.Search) == 40
  assert agents[0].state == AiState.Patrol
  assert agents[0].state != agents[1].state
  let local_g = Agent { x: 9.0, z: 4.0, state: AiState.Dead }
  local_g.hp = 0.0
  assert local_g.x == 9.0 and state_code(local_g.state) == 50
}
`;

const r1 = run(gameSrc);
assert.deepEqual(r1.log, [
  'hero=4,80,PATROL',
  'g0=5,75,10',
  'g1=50,30,COMBAT'
]);
console.log('ok struct, SoA array, enum, exhaustive match (stmt & expr)');

// 2. Gamepad, Audio Bus Mixer, and Live 3D engine ops
const live = {
  cmds: [],
  pads: new Map([[0, { connected: true, axes: [0.5, -0.25, 0, 0, 0, 1], buttons: 1 << 0, pressed: 1 << 2 }]]),
  keys: new Set([87]),
  pressed: new Set([32]),
  mouse: { dx: 12.5, dy: -4.0, x: 640, y: 360, down: new Set([0]), pressed: new Set([0]) },
  dt: 1 / 60,
  fps: 60,
  buses: new Map()
};
const liveSrc = `
on start {
  live_begin(1280, 720, "TestGame", 1)
  live_sky(0.6, 0.3, 0.7, 0.25, 0.4, 1.0, "")
  live_ocean(0.0, 0.8, 6.0, 0.4, 0.5, 0.7)
  live_wake(0, 0.0, -40.0, 0.0, 12.0, 2.4)
  live_material(1, "334455", 0.4, 0.6, 0.2, 0.0, "steel", "", "")
  live_mesh_preset(1, "box", 2.0, 1.0, 4.0)
  live_instance(1, 1, 1, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0)
  live_move(1, 1.0, 1.0, 2.0, 0.0, 45.0, 0.0, 1.0, 1.0, 1.0)
  live_camera(0.0, 4.0, -10.0, 0.0, 1.0, 0.0, 60.0, 0.0, 10.0)
  live_light(0, 0.0, 8.0, 0.0, 40.0, 1.0, 0.8, 0.5, 0.0, -1.0, 0.2, 35.0)
  live_hud_rect(16.0, 16.0, 200.0, 60.0, "0d1620", 0.82, 8.0)
  live_hud_bar(24.0, 40.0, 180.0, 10.0, 0.75, "ef4444", "1e293b")
  live_hud_text("HP", 24.0, 20.0, 14.0, "f8fafc", 1.0, 0)
  live_hud_line(632.0, 360.0, 648.0, 360.0, 2.0, "ffffff", 0.9)
  live_anim(1, "walk", 0.5, true)
  live_particle(0, 1.0, 2.0, 3.0, 0.0, 1.0, 0.0, 0.4, 0.8)
  live_hud_anchor(1.0, 0.0, -240.0, 20.0, 220.0, 50.0, "08111a", 0.8, 8.0)
  let rhit = live_raycast(0.0, 1.0, -5.0, 0.0, 0.0, 1.0, 50.0)
  assert abs(rhit - 4.87868) < 0.01
  assert live_raycast(0.0, 1.0, -5.0, 0.0, 0.0, -1.0, 50.0) == -1.0
  live_hide(1, true)
  assert live_raycast(0.0, 1.0, -5.0, 0.0, 0.0, 1.0, 50.0) == -1.0
  live_hide(1, false)
  audio_bus_volume("music", 0.5)
  audio_bus_volume("sfx", 0.0)
  audio_duck("music", -12.0, 0.35)
  audio_listener(0.0, 4.0, -10.0, 0.0, 0.0, 1.0)
  audio_play_3d(1, 3.0, 1.0, 5.0, 0.8, 0.06)
  audio_music(0, 0.4)
  assert pad_connected(0)
  assert abs(pad_axis(0, 0) - 0.5) < 0.001
  assert pad_down(0, 0) and pad_pressed(0, 2)
  assert live_key_down(87) and live_key_pressed(32)
  assert live_mouse_dx() == 12.5 and live_mouse_pressed(0)
  pad_rumble(0, 0.4, 0.8, 0.2)
  live_frame()
  log "cmds=" + live_fps()
}
`;
const r2 = run(liveSrc, { live });
assert.equal(r2.log[0], 'cmds=60');
assert.ok(live.cmds.some(c => c[0] === 'begin' && c[1] === 1280 && c[2] === 720));
assert.ok(live.cmds.some(c => c[0] === 'audio_bus' && c[1] === 'music'));
assert.ok(live.buses.get('music').db < -11 && live.buses.get('music').db > -13);
assert.equal(live.buses.get('sfx').db, -120);
assert.ok(live.cmds.some(c => c[0] === 'rumble'));
assert.ok(live.cmds.some(c => c[0] === 'frame'));
console.log('ok gamepad, audio bus mixer (dB + mute + duck), and live 3D Vulkan ops');

// 3. Compile-time safety rejections
fails(`enum S { A, B, C }\non start { let x: S = S.A\n match x { S.A => {}\n S.B => {} } }`, /Non-exhaustive/, 'non-exhaustive match');
fails(`enum S { A, B }\nenum T { X, Y }\non start { let a: S = S.A\n let b: T = T.X\n if a == b {} }`, /Cannot compare/, 'cross-enum comparison');
fails(`struct P { x: num }\non start { let p: P = P { x: 1.0 }\n let y = p.nope }`, /no field "nope"/, 'unknown struct field');
fails(`struct P { x: num, y: num }\non start { let p: P = P { x: 1.0 } }`, /Missing field "y"/, 'missing struct field');
fails(`enum S { A, B }\non start { let s: S = S.Z }`, /no variant "Z"/, 'unknown enum variant');
fails(`enum S { A, B }\non start { let x: S = S.A\n match x { S.A => {}\n S.A => {}\n S.B => {} } }`, /Duplicate arm/, 'duplicate match arm');

console.log('game_lang tests passed');
