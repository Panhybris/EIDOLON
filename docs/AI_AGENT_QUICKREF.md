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
- **Arrays:** `array buf: num[MAX]`.
- **Strings:** Interpolation `"FPS {live_fps():0}"`, `"{val:2}"`.
- **Opt-in libraries:** `use "human"`, `use "crowd"`, `use "physics"` (loaded only when called).

## The change record
- **Before work:** `node tools/eid.js changes`, and `changes about NAME` for the reasons behind a file or function.
- **After every change:** `node tools/eid.js changes add ...` as shown in [AGENTS.md](../AGENTS.md). The tool runs the proof.

## 2. Live 3D Desktop Vulkan API
```eid
live_begin(w, h, title, spp)                         // spp 1..4 (1280x720, 1 = real-time RT)
live_sky(sx, sy, sz, sun_int, cloud, exposure, hdr)  // hdr="" for analytic physical sky
live_ocean(levelY, waveH, wind, angle, foam, chop)   // waveH < 0 disables ocean
live_mesh_preset(meshId, kind, a, b, c)              // box, bevel_box, cyl, sphere, human
live_glb(meshId, path, targetHeight)                 // multi-material PBR + skin + morph targets
live_material(matId, hex, rough, metal, coat, emit, preset, albedo, normal)
// preset: "", "wool", "skin", "steel", "leather", "water", "wood", "plaster", "basalt", "glass", "wet_asphalt"
live_instance(id, meshId, matId, px, py, pz, rx, ry, rz, sx, sy, sz)
live_move(id, px, py, pz, rx, ry, rz, sx, sy, sz)
live_hide(id, hidden)
live_anim(id, clip, time, loop)                      // supports layered "walk+aim"
live_camera(px, py, pz, lx, ly, lz, fov, ap, focus)
live_camera_collide(px, py, pz, ex, ey, ez, margin)  // spring-arm zero-clip wall pull-in
live_camera_lens(fisheye, vignette, chroma, grain)   // bodycam optics (0 = neutral)
live_debug_wireframe(on)                             // barycentric triangle overlay
live_light(slot, px, py, pz, rad, r, g, b, dx, dy, dz, coneDeg)
live_particle(kind, x, y, z, vx, vy, vz, size, life)
live_raycast(ox, oy, oz, dx, dy, dz, maxDist) -> num
live_dt() -> num   live_fps() -> num   live_frame()
```

## 3. HUD & Input
```eid
live_hud_rect(x, y, w, h, hex, alpha, radius)
live_hud_bar(x, y, w, h, ratio, fgHex, bgHex)
live_hud_text(text, x, y, size, hex, alpha, align)
live_hud_line(x0, y0, x1, y1, w, hex, alpha)
live_hud_anchor(ax, ay, ox, oy, w, h, hex, alpha, r)
live_key_down(vk) -> bool   live_key_pressed(vk) -> bool
live_mouse_dx/dy/x/y() -> num   live_mouse_down/pressed(btn) -> bool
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

## 5. Crowd Engine (`use "crowd"`)
- `crowd_reset()`, `crowd_count() -> int`
- `crowd_spawn(x, z, radius, max_spd) -> int`, `crowd_set_goal(id, gx, gz)`
- `crowd_step(dt)` (O(N) 32x32 spatial hash separation + steering, up to 512 agents)
- `crowd_x(id) -> num`, `crowd_z(id) -> num`, `crowd_yaw(id) -> num`
