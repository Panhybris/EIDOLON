// Quantitative validation suite for EIDOLON Biological Human Architecture (Phases 1 & 2).
'use strict';
const assert = require('node:assert/strict');
const E = require('../src/node.js');

const src = `
use "human"
on start {
  // 1. Correlated morphology & exact mass conservation
  let h1 = human_create(1.78, 76.0, 0.16, 0.65, 29.0, 0.0, 42)
  let h2 = human_create(1.64, 58.0, 0.24, 0.45, 34.0, 1.0, 99)
  assert abs(human_total_mass(h1) - 76.0) < 0.000001
  assert abs(human_total_mass(h2) - 58.0) < 0.000001
  assert human_asym(h1) != human_asym(h2)
  assert abs(human_asym(h1)) <= 0.013

  // 2. Du Bois (1916) BSA check: 0.007184 * 76^0.425 * 178^0.725 ~= 1.936 m^2
  let bsa_ref = 0.007184 * (76.0 ^ 0.425) * (178.0 ^ 0.725)
  assert abs(human_bsa(h1) - bsa_ref) < 0.0001
  assert human_seg_inertia(h1, 3) > 0.0

  // 3. Hill-type musculotendon force-length & force-velocity monotonicity
  let f_opt = human_hill_force(1.0, 1.0, 0.0, 1000.0)
  let f_short_len = human_hill_force(1.0, 0.65, 0.0, 1000.0)
  let f_concentric = human_hill_force(1.0, 1.0, -0.5, 1000.0)
  let f_eccentric = human_hill_force(1.0, 1.0, 0.5, 1000.0)
  assert abs(f_opt - 1000.0) < 0.01
  assert f_short_len < f_opt
  assert f_concentric < f_opt
  assert f_eccentric > f_opt

  // 4. Anatomical joint passive limit torque
  assert human_joint_torque(-0.2, 0.0, 0.0, 2.0, 100.0, 5.0) > 0.0
  assert human_joint_torque(2.3, 0.0, 0.0, 2.0, 100.0, 5.0) < 0.0
  assert abs(human_joint_torque(1.0, 0.0, 0.0, 2.0, 100.0, 5.0)) < 0.0001

  // 5. Contact-aware 2-bone analytic IK exact bone-length preservation
  let l1 = 0.43
  let l2 = 0.43
  let tx = 0.15
  let ty = -0.68
  let knee = human_ik_2bone(l1, l2, tx, ty)
  let hip = human_ik_hip(l1, l2, tx, ty, knee)
  let ex = l1 * cos(hip) + l2 * cos(hip + knee)
  let ey = l1 * sin(hip) + l2 * sin(hip + knee)
  assert abs(ex - tx) < 0.0001
  assert abs(ey - ty) < 0.0001

  // 6. Critically-damped inertialization convergence (zero overshoot / NaN)
  let ix = 0.0
  let iv = 0.0
  let dt = 1.0 / 60.0
  for step in 0..60 {
    let next_x = human_inertialize_step(ix, iv, 1.0, 0.12, dt)
    let next_v = human_inertialize_vel(ix, iv, 1.0, 0.12, dt)
    ix = next_x
    iv = next_v
    assert ix <= 1.000001 // strictly zero overshoot!
  }
  assert abs(ix - 1.0) < 0.01

  // 7. Hof (2008) XcoM capture point & margin of stability
  let xc = human_xcom(0.0, 1.0, 0.981, 9.81) // omega0 = sqrt(10) ~= 3.16228
  assert abs(xc - 0.316228) < 0.001
  assert human_stability_margin(0.05, -0.1, 0.2) > 0.0
  assert human_stability_margin(0.35, -0.1, 0.2) < 0.0

  // 8. 8-phase clinical gait cycle & Sekiya walk ratio cadence
  assert human_gait_phase(0.01) == 0
  assert human_gait_phase(0.08) == 1
  assert human_gait_phase(0.20) == 2
  assert human_gait_phase(0.40) == 3
  assert human_gait_phase(0.55) == 4
  assert human_gait_phase(0.68) == 5
  assert human_gait_phase(0.80) == 6
  assert human_gait_phase(0.95) == 7
  assert human_walk_cadence(1.4, 1.75) > 90.0

  // 9. Physiological breathing, postural sway & blinking (non-frozen over 120 frames)
  let b_min = 999.0
  let b_max = -999.0
  let s_min = 999.0
  let s_max = -999.0
  for k in 0..480 {
    human_physio_step(h1, 1.0 / 60.0, 0.25)
    let bv = human_breath(h1)
    let sv = human_sway_x(h1)
    if bv < b_min { b_min = bv }
    if bv > b_max { b_max = bv }
    if sv < s_min { s_min = sv }
    if sv > s_max { s_max = sv }
  }
  log "breath={b_min},{b_max} sway={s_min},{s_max}"
  assert (b_max - b_min) > 0.25
  assert (s_max - s_min) > 0.005

  // 10. Phase 3: Thelen (2003) activation/deactivation dynamics (tau_act < tau_deact, bounded [0,1])
  let a_up = 0.0
  let a_dn = 1.0
  for step in 0..3 {
    a_up = human_activation_step(a_up, 1.0, 0.01)
    a_dn = human_activation_step(a_dn, 0.0, 0.01)
    assert a_up >= 0.0 and a_up <= 1.0
    assert a_dn >= 0.0 and a_dn <= 1.0
  }
  // Rising activation changes significantly faster than falling deactivation
  assert a_up > (1.0 - a_dn)

  // 11. Phase 3: Tendon compliance (toe -> linear), pennation scaling, constant-volume muscle bulge
  assert human_tendon_force(-0.01, 1000.0) == 0.0
  assert human_tendon_force(0.0, 1000.0) == 0.0
  let ft_toe = human_tendon_force(0.006, 1000.0)
  let ft_mid = human_tendon_force(0.0127, 1000.0)
  let ft_lin = human_tendon_force(0.03, 1000.0)
  assert ft_toe > 0.0 and ft_toe < ft_mid and ft_mid < ft_lin
  let fmt0 = human_musculotendon_force(1.0, 1.0, 0.0, 0.0, 1000.0)
  let fmtp = human_musculotendon_force(1.0, 1.0, 0.0, 0.4, 1000.0)
  assert abs(fmtp - fmt0 * cos(0.4)) < 0.01
  assert human_muscle_bulge(1.0, 0.78) > 0.08
  assert human_muscle_bulge(0.0, 0.78) < human_muscle_bulge(1.0, 0.78)

  // 12. Phase 3: Agonist/antagonist moment-arm torque balance & co-contraction stiffness
  let t_sym = human_pair_torque(0.5, 0.5, 1.0, 1.0, 0.0, 0.0, 0.04, 0.04, 800.0, 800.0)
  assert abs(t_sym) < 0.0001
  let t_ag = human_pair_torque(0.8, 0.2, 1.0, 1.0, 0.0, 0.0, 0.04, 0.04, 800.0, 800.0)
  assert t_ag > 0.0
  let k_co0 = human_cocontraction_stiffness(0.8, 0.0, 0.04, 0.04, 800.0, 800.0)
  let k_co1 = human_cocontraction_stiffness(0.8, 0.6, 0.04, 0.04, 800.0, 800.0)
  assert k_co0 == 0.0 and k_co1 > 0.0

  // 13. Phase 3: 3-compartment muscle fatigue conservation, decay & recovery
  let h_fat = human_create(1.75, 72.0, 0.14, 0.70, 26.0, 0.0, 7)
  let cap0 = human_fatigue_capacity(h_fat)
  assert abs(cap0 - 1.0) < 0.00001
  for step in 0..100 {
    human_fatigue_step(h_fat, 0.9, 0.1)
    let msum = human_fatigue_active(h_fat) + human_fatigue_fatigued(h_fat) + human_fatigue_resting(h_fat)
    assert abs(msum - 1.0) < 0.00001
  }
  let cap_fat = human_fatigue_capacity(h_fat)
  assert cap_fat < 0.95
  for step in 0..200 {
    human_fatigue_step(h_fat, 0.0, 0.1)
    let msum = human_fatigue_active(h_fat) + human_fatigue_fatigued(h_fat) + human_fatigue_resting(h_fat)
    assert abs(msum - 1.0) < 0.00001
  }
  let cap_rec = human_fatigue_capacity(h_fat)
  assert cap_rec > cap_fat

  // 14. Phase 4: Viscoelastic soft-tissue stability, composition sensitivity & strain wrinkles
  let h_lean = human_create(1.78, 70.0, 0.08, 0.90, 25.0, 0.0, 11)
  let h_high_fat = human_create(1.78, 96.0, 0.38, 0.20, 35.0, 0.0, 12)
  let peak_lean = 0.0
  let peak_fat = 0.0
  for step in 0..120 {
    let acc = 0.0
    if step < 4 { acc = 12.0 }
    let dl = abs(human_soft_tissue_step(h_lean, acc, 1.0 / 60.0))
    let df = abs(human_soft_tissue_step(h_high_fat, acc, 1.0 / 60.0))
    assert dl <= 0.025001 and df <= 0.025001
    if dl > peak_lean { peak_lean = dl }
    if df > peak_fat { peak_fat = df }
  }
  assert peak_fat > peak_lean
  assert abs(human_soft_tissue_disp(h_lean)) < 0.002
  assert abs(human_soft_tissue_disp(h_high_fat)) < 0.002
  assert human_skin_wrinkle_strain(-0.15) > 0.4
  assert human_skin_wrinkle_strain(0.0) == 0.0
  assert human_skin_wrinkle_strain(0.10) == 0.0

  // 15. Phase 5: Hand DIP/PIP tendon coupling & grasp force closure
  assert abs(human_finger_dip(1.0) - 0.67) < 0.001
  assert human_finger_dip(0.0) == 0.0
  assert human_grasp_closure(20.0, 0.6, 1.0, 9.81) > 0.0
  assert human_grasp_closure(2.0, 0.4, 1.0, 9.81) < 0.0

  // 16. Phase 5: Ocular pupil light reflex & ballistic saccade convergence
  let p_dark = human_pupil_diameter(1.0)
  let p_bright = human_pupil_diameter(1000.0)
  assert p_dark > p_bright and p_dark <= 8.0 and p_bright >= 2.0
  for step in 0..30 {
    human_saccade_step(h1, 0.35, -0.15, 1.0 / 60.0)
  }
  assert abs(human_eye_yaw(h1) - 0.35) < 0.02
  assert abs(human_eye_pitch(h1) + 0.15) < 0.02
  assert human_facs_blend(1.0, 0.0, 1.0, 0.0) == 0.5

  // 17. Phase 5: Elastic-rod hair & textile cloth bounded dynamics under wind impulse
  let h_max = 0.0
  let c_max = 0.0
  for step in 0..120 {
    let w = 0.0
    if step < 10 { w = 15.0 }
    let hx = abs(human_hair_step(h1, w, 0.0, 1.0 / 60.0))
    let cx = abs(human_cloth_step(h1, w, 0.0, 1.0 / 60.0))
    assert hx <= 0.180001 and cx <= 0.120001
    if hx > h_max { h_max = hx }
    if cx > c_max { c_max = cx }
  }
  assert h_max > 0.01 and c_max > 0.008
  assert abs(human_hair_step(h1, 0.0, 0.0, 1.0 / 60.0)) < 0.01
  assert abs(human_cloth_step(h1, 0.0, 0.0, 1.0 / 60.0)) < 0.01

  // 18. Phase 6: Flash-Hogan minimum-jerk boundary conditions & peak at midpoint
  assert abs(human_min_jerk(0.2, 1.4, 0.0) - 0.2) < 0.00001
  assert abs(human_min_jerk(0.2, 1.4, 1.0) - 1.4) < 0.00001
  assert abs(human_min_jerk_vel(0.0, 1.0, 0.0, 1.0)) < 0.00001
  assert abs(human_min_jerk_vel(0.0, 1.0, 1.0, 1.0)) < 0.00001
  assert abs(human_min_jerk_vel(0.0, 1.0, 0.5, 1.0) - 1.875) < 0.001

  // 19. Phase 6: LQR balance recovery restores perturbed CoM inside BoS with positive MoS
  let bx = 0.08
  let bv = 0.25
  let b_dt = 1.0 / 120.0
  let b_m = 75.0
  let b_l = 0.92
  for step in 0..360 {
    let btau = human_balance_recover_torque(bx, bv, b_l, b_m, 9.81)
    let bddx = (9.81 / b_l) * bx + btau / (b_m * b_l)
    bv = bv + bddx * b_dt
    bx = bx + bv * b_dt
  }
  let b_xcom = human_xcom(bx, bv, b_l, 9.81)
  assert human_stability_margin(b_xcom, -0.12, 0.12) > 0.08

  // 20. Phase 6: Weighted least-squares inverse stature estimation (< 2 mm error)
  let true_h = 1.81
  let est_h = human_fit_stature(0.530 * true_h + 0.001, 0.818 * true_h - 0.001, true_h + 0.001)
  assert abs(est_h - true_h) < 0.002

  // 21. Phase 7: Multiresolution biological LOD (Levels A-D) with hysteresis
  assert human_lod_level(1.5, -1) == 0
  assert human_lod_level(4.0, -1) == 1
  assert human_lod_level(10.0, -1) == 2
  assert human_lod_level(25.0, -1) == 3
  assert human_lod_level(2.4, 0) == 0 // hysteresis keeps level D
  assert human_lod_level(2.0, 1) == 1 // hysteresis keeps level C
  assert human_lod_level(2.8, 0) == 1 // past hysteresis exits to level C

  log "ok human_bio all 21 invariant groups (Phases 1-7)"
}
`;

const r = E.run(src);
assert.ok(r.log.some(l => l.includes('ok human_bio all 21 invariant groups')), 'Expected success log, got: ' + r.log.join('\n'));
console.log('human_bio tests passed (21/21 groups)');
