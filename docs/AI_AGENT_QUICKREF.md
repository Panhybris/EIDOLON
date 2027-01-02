# EIDOLON AI Agent Quick Reference

Concise single-page syntax & API map so AI agents hit zero-retry compiles.

## 1. Critical Syntax Rules (Common Mistakes)
- **Logical operators:** `and`, `or`, `not` (never `&&`, `||`, `!`).
- **Frame loop:** `always { ... }` (never `on update { ... }`).
- **Init block:** `on start { ... }`.
- **Inverse cosine:** No `acos()`; use `atan2(sqrt(max(0.0, 1.0 - c * c)), c)`.
- **Power:** `x ^ y` (or `pow(x, y)`).
- **Loops:** `for i in 0..n { ... }` (exclusive upper bound).
- **Types:** `int`, `num`, `bool`, `text`. Declare globals with `let x: num = 0.0`.
- **Arrays:** `array buf: num[MAX]`, a fixed size.
- **Lists:** `list names: text` grows by itself. `add(names, "Mara")`, `count(names)`, `names[0]`, `remove(names, 0)`, `clear(names)`, `for n in names { }`. Also of a `struct` or an `enum`. Lists stand at the top level, like arrays, and are not handed to functions.
- **Strings:** Interpolation `"FPS {live_fps():0}"`, `"{val:2}"`. Line break `\n`, tab `\t`, brackets `\{` `\}`. Other backslashes and whole Windows paths stay.
- **Opt-in libraries:** `use "human"`, `use "crowd"`, `use "physics"` (loaded only when called).

## The change record
- **Before work:** `node tools/eid.js changes`, and `changes about NAME` for the reasons behind a file or function.
- **After every change:** `node tools/eid.js changes add ...` as shown in [AGENTS.md](../AGENTS.md). The tool runs the proof.

## 2. Live 3D Desktop Vulkan API
[Full signatures](REFERENCE.md)

```eid
on start {
  live_begin(1280,720,"Sample",1)
  live_sky(0.6,0.3,0.7,0.25,0.4,1.0,"")
  live_ocean(-20,-1,0,0,0,0)
  live_mesh_preset(MeshId(1),"box",1,1,1)
  live_material(MaterialId(2),"a06845",0.4,0.0,0.1,0.0,"wood","","")
  live_instance(1,MeshId(1),MaterialId(2),0,1,0,0,0,0,1,1,1)
  live_camera(0,1,-5,0,1,0,60,0,5)
  live_light(0,1,4,0,0.2,12,10,8,0,-1,0,45)
  live_frame()
}
```

## 3. HUD & Input
[Full signatures](REFERENCE.md)

```eid
on start {
  if live_key_down(87) { live_hud_rect(8,8,240,40,"223344",1,4) }
  live_hud_text("Move",18,16,16,"ffffff",1,0)
  live_hud_bar(18,34,120,6,0.7,"72efdd","0d1620")
  live_frame()
}
```

## 4. Biological Humans (`use "human"`)
- `human_create(stature, mass_kg, body_fat, muscularity, age, sex, seed) -> int`
- `human_bsa(id)`, `human_total_mass(id)`, `human_seg_mass/len/inertia(id, seg)`
- `human_hill_force(act, norm_len, norm_vel, f_max)`, `human_activation_step(act, exc, dt)`
- `human_tendon_force(strain, f_max)`, `human_musculotendon_force(act, len, vel, penn_rad, f_max)`
- `human_muscle_bulge(act, norm_len)`, `human_fatigue_step(id, load, dt)`
- `human_ik_2bone(l1, l2, tx, ty)`, `human_ik_hip(l1, l2, tx, ty, bend)`
- `human_inertialize_step(x, v, target, halflife, dt)`, `human_inertialize_vel(...)`
- `human_xcom(com_x, com_vx, leg_len, g)`, `human_stability_margin(xcom, bos_min, bos_max)`
- `human_gait_phase(cycle_u)`, `human_walk_cadence(speed, stature)`
- `human_physio_step(id, dt, exertion)`, `human_breath/sway_x/sway_z/blink(id)`
- `human_soft_tissue_step(id, accel, dt)`, `human_skin_wrinkle_strain(strain)`
- `human_finger_dip(pip_rad)`, `human_grasp_closure(grip_n, mu, mass, g)`
- `human_pupil_diameter(lux)`, `human_saccade_step(id, yaw, pitch, dt)`
- `human_hair_step(id, wind_x, head_ax, dt)`, `human_cloth_step(id, wind_x, body_ax, dt)`
- `human_min_jerk(x0, x1, u)`, `human_balance_recover_torque(x, vx, leg_len, mass, g)`
- `human_fit_stature(hip_h, sh_h, head_h)`, `human_lod_level(dist_m, prev_lod)`

- **In films**, use the real people instead: `actor`, `act`, `look`, `skin`, `eyes`, `groom`, `breeze`. [How, with an example](PEOPLE.md#use-a-person-in-a-film). Keep their movement calm.
- **In games**, `live_mesh_preset(id,"human",...)` still draws a simpler body. The real people are being brought there: [state and design](PEOPLE.md#where-the-game-version-stands).

## 5. Crowd Engine (`use "crowd"`)
- `crowd_reset()`, `crowd_count() -> int`
- `crowd_spawn(x, z, radius, max_spd) -> int`, `crowd_set_goal(id, gx, gz)`
- `crowd_step(dt)` (O(N) 32x32 spatial hash separation + steering. Room for 512 agents and more; the game grows when they do not fit)
- `crowd_x(id) -> num`, `crowd_z(id) -> num`, `crowd_yaw(id) -> num`

## 6. Photographs and posters
One picture, one statement for each edit, originals never touched. [All words](PHOTO.md), or `node tools/eid.js help photo`.

```eid
photo "Quick" {
  open("portrait.jpg")
  mask_ellipse("face", 740,540, 480,640, feather: 90)
  exposure(0.4, mask: "face")
  export("screen.jpg", width: 1080)
}
```

Run `node tools/eid.js photo render FILE.eid`. Places are points of the opened picture, also after a crop. Every edit takes `mask`, `opacity`, `blend`, `on` and `name`.
