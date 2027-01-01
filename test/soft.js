'use strict';
// Proof for XPBD cloth & volumetric Stable Neo-Hookean soft bodies (soft.js).
// Checks Hooke's law (self-weight + tip load), sphere drape, wind stability,
// zero-gravity momentum conservation, volume conservation & zero inversion on impact,
// step-size invariance, and (with --gpu) end-to-end MDFM packet rendering.
const assert = require('node:assert/strict');
const { createCloth, createSoftBody, G } = require('../film/tools/studio/soft');

let checks = 0;
const near = (got, want, relTol, label) => {
  checks++;
  const err = Math.abs(got - want) / Math.max(1e-9, Math.abs(want));
  assert(err <= relTol, `${label}: got=${got.toFixed(5)} want=${want.toFixed(5)} err=${(err * 100).toFixed(2)}% > ${(relTol * 100).toFixed(1)}%`);
};

// 1. Hooke's law: vertical hanging cloth strip under self-weight and added tip load
{
  const W = 0.5, H = 1.0, rho = 0.4, E = 400;
  const cloth = createCloth({ x: 0, y: 2, z: 0, width: W, height: H, nx: 2, nz: 10, density: rho, stiffness: E, bend: 0, pin: 'top', floorY: -10 });
  cloth.damping = 4.0;
  for (let i = 0; i < 180; i++) cloth.step(1 / 60, 16, 8, []);
  const bottomY = () => {
    let sy = 0, c = 0;
    for (let i = 0; i <= cloth.cols; i++) { sy += cloth.pos[3 * (cloth.rows * (cloth.cols + 1) + i) + 1]; c++; }
    return sy / c;
  };
  const dL_self = (2 - H) - bottomY();
  const exact_self = (rho * W * H * G * H) / (2 * E * W);
  near(dL_self, exact_self, 0.025, 'cloth self-weight elongation (Hooke)');

  // Add downward tip load F = 2.0 N spread across bottom edge by tributary width
  const F = 2.0;
  for (let i = 0; i <= cloth.cols; i++) {
    const wt = (i === 0 || i === cloth.cols ? 0.5 : 1.0) / cloth.cols;
    cloth.setForce(cloth.rows * (cloth.cols + 1) + i, 0, -F * wt, 0);
  }
  for (let i = 0; i < 200; i++) cloth.step(1 / 60, 16, 8, []);
  const dL_tip = (2 - H) - bottomY() - dL_self;
  const exact_tip = (F * H) / (E * W);
  near(dL_tip, exact_tip, 0.025, 'cloth tip-load elongation (Hooke)');
  console.log(`hooke cloth: self=${(dL_self * 1000).toFixed(2)}mm (exact ${(exact_self * 1000).toFixed(2)}mm), tip=${(dL_tip * 1000).toFixed(2)}mm (exact ${(exact_tip * 1000).toFixed(2)}mm)`);
}

// 2. Cloth sphere drape (zero penetration + finite) & wind banner (bounded strain)
{
  const cloth = createCloth({ x: 0, y: 1.45, z: 0, width: 1.8, height: 1.8, nx: 14, nz: 14, density: 0.28, stiffness: 800, bend: 12, pin: 'free', floorY: 0 });
  const sphere = [{ type: 'ball', cx: 0, cy: 0.5, cz: 0, r: 0.45 }];
  let minDist = Infinity;
  for (let i = 0; i < 110; i++) {
    cloth.step(1 / 60, 16, 6, sphere);
    for (let k = 0; k < cloth.nv; k++) {
      const px = cloth.pos[3 * k], py = cloth.pos[3 * k + 1], pz = cloth.pos[3 * k + 2];
      assert(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz), 'non-finite cloth vertex');
      const d = Math.hypot(px, py - 0.5, pz);
      if (d < minDist) minDist = d;
    }
  }
  checks++;
  assert(minDist >= 0.45 - 0.001, `cloth penetrated sphere: minDist=${minDist.toFixed(4)} < 0.449`);
  // Verify cloth actually draped below top of sphere
  let lowestY = Infinity;
  for (let k = 0; k < cloth.nv; k++) lowestY = Math.min(lowestY, cloth.pos[3 * k + 1]);
  checks++;
  assert(lowestY < 0.72, `cloth did not drape over sphere: lowestY=${lowestY.toFixed(3)}`);

  const flag = createCloth({ x: 0, y: 2, z: 0, width: 1.4, height: 0.9, nx: 10, nz: 6, density: 0.2, stiffness: 2500, bend: 6, windX: 8, windZ: 2, pin: 'left', floorY: 0 });
  for (let i = 0; i < 60; i++) flag.step(1 / 60, 16, 6, []);
  const endX = flag.pos[3 * flag.cols];
  checks++;
  assert(endX > 0.3, `wind did not push flag: endX=${endX.toFixed(3)}`);
  checks++;
  assert(flag.maxStrain() < 0.03, `flag strain too high: ${flag.maxStrain().toFixed(4)}`);
  console.log(`cloth drape minR=${minDist.toFixed(4)}m (r=0.45), lowestY=${lowestY.toFixed(3)}m, flag endX=${endX.toFixed(3)}m strain=${(flag.maxStrain() * 100).toFixed(2)}%`);
}

// 3. Soft body momentum & angular momentum conservation in zero gravity, zero damping
{
  const sb = createSoftBody({ x: 0, y: 2, z: 0, radius: 0.35, detail: 3, density: 1000, youngs: 50000, poisson: 0.4, damping: 0, gravity: 0, floorY: -100, vx: 1.2, vy: -0.4, vz: 0.3 });
  // Gently squash X by 8% and stretch Y so elastic oscillation runs
  for (let i = 0; i < sb.nv; i++) {
    sb.pos[3 * i] *= 0.92;
    sb.pos[3 * i + 1] = 2 + (sb.pos[3 * i + 1] - 2) * 1.09;
  }
  const p0 = sb.momentum(), l0 = sb.angularMomentum();
  for (let f = 0; f < 40; f++) sb.step(1 / 60, 16, 4, []);
  const p1 = sb.momentum(), l1 = sb.angularMomentum();
  const dp = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  const dl = Math.hypot(l1[0] - l0[0], l1[1] - l0[1], l1[2] - l0[2]);
  checks += 2;
  assert(dp < 1e-8, `linear momentum drift: ${dp}`);
  assert(dl < 1e-3, `angular momentum drift: ${dl}`);
  console.log(`soft zero-g conservation: |dP|=${dp.toExponential(2)} |dL|=${dl.toExponential(2)}`);
}

// 4. Soft body drop, free-fall check, bounce, volume conservation & zero tet inversion
{
  const R = 0.35, y0 = 1.2;
  const sb = createSoftBody({ x: 0, y: y0, z: 0, radius: R, detail: 3, density: 1100, youngs: 60000, poisson: 0.48, damping: 0.15, floorY: 0 });
  const V0 = sb.restVolume;
  let minJ = Infinity, maxVolErr = 0, peakAfter = 0, hit = false, freeFallChecked = false;
  for (let f = 1; f <= 85; f++) {
    sb.step(1 / 60, 16, 6, []);
    const t = f / 60;
    const [, cy] = sb.centerOfMass();
    if (!freeFallChecked && f === 12) {
      near(cy, y0 - 0.5 * G * t * t, 0.01, 'soft body free-fall');
      freeFallChecked = true;
    }
    const j = sb.minDetF();
    if (j < minJ) minJ = j;
    const ve = Math.abs(sb.volume() / V0 - 1);
    if (ve > maxVolErr) maxVolErr = ve;
    if (cy < R + 0.02) hit = true;
    if (hit && cy > peakAfter) peakAfter = cy;
  }
  checks += 3;
  assert(minJ > 0.2, `soft body inverted or crushed: minDetF=${minJ.toFixed(3)}`);
  assert(maxVolErr < 0.03, `soft body volume error too high: ${(maxVolErr * 100).toFixed(2)}%`);
  assert(peakAfter > R + 0.15 && peakAfter < y0, `soft body rebound out of range: peak=${peakAfter.toFixed(3)}m`);
  console.log(`soft drop: minDetF=${minJ.toFixed(3)}, maxVolErr=${(maxVolErr * 100).toFixed(2)}%, rebound=${peakAfter.toFixed(3)}m`);
}

// 5. Step-size invariance (16 vs 32 substeps)
{
  const runSag = sub => {
    const c = createCloth({ x: 0, y: 2, z: 0, width: 1, height: 1, nx: 4, nz: 8, density: 0.3, stiffness: 300, bend: 0, pin: 'top', floorY: -10 });
    c.damping = 4.0;
    for (let i = 0; i < 120; i++) c.step(1 / 60, sub, 6, []);
    return 1 - c.pos[3 * (c.rows * (c.cols + 1) + 2) + 1];
  };
  const s16 = runSag(16), s32 = runSag(32);
  near(s16, s32, 0.015, 'cloth substep invariance (16 vs 32)');
  console.log(`substep invariance: 16=${(s16 * 1000).toFixed(2)}mm vs 32=${(s32 * 1000).toFixed(2)}mm`);
}

// 6. End-to-end GPU render of cloth + soft body via MDFM packet trailer
async function gpu() {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { render } = require('../tools/gauntlet');
  const bin = path.join(__dirname, '../film/build/bin', process.platform === 'win32' ? 'eidolon-film.exe' : 'eidolon-film');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eid-soft-'));
  const src = `game "SoftGPU" { size 128 x 72 }
on start {
  studio_begin(128, 72, 24, 16)
  studio_sky("1c2636", 2.2, 0.05, 8, 3)
  studio_area(2, 4, 3, 0, 0.5, 0, 3, 3, 72, 68, 62)
  studio_paint("6e7480", 0.72, 0, 0, 0)
  studio_box(0, -0.05, 0, 12, 0.1, 12, 0)
  studio_paint("d8dce2", 0.12, 1, 0, 0)
  studio_ball(-0.55, 0.45, 0, 0.45)
  studio_paint("8a2432", 0.88, 0, 0, 0)
  studio_surface("wool")
  studio_cloth(-0.55, 1.35, 0, 1.5, 1.5, 12, 12, 0.25, 800, 12, 0, 0, "free")
  studio_paint("1d8a8e", 0.35, 0, 0.25, 0)
  studio_soft(0.75, 1.15, 0, 0.34, 3, 1100, 60000, 0.45, 0.15)
  studio_camera(0, 0, 1.3, 3.2, 0.05, 0.55, 0, 42, 3.2, 0)
}`;
  const { images } = await render(bin, src, 'soft', dir, { picture: true, denoise: true });
  const a = images[0].data, b = images[15].data;
  let diff = 0, n = images[0].w * images[0].h;
  for (let i = 0; i < n; i++) {
    diff += Math.abs(a[4 * i] - b[4 * i]) + Math.abs(a[4 * i + 1] - b[4 * i + 1]) + Math.abs(a[4 * i + 2] - b[4 * i + 2]);
  }
  const meanDiff = diff / (3 * n);
  checks++;
  assert(Number.isFinite(meanDiff) && meanDiff > 0.02, `expected dynamic motion between frame 0 and 15, got meanDiff=${meanDiff.toFixed(4)}`);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`gpu MDFM render: 16 frames ok, frame0-vs-15 meanDiff=${meanDiff.toFixed(4)}`);
}

(process.argv.includes('--gpu') ? gpu() : Promise.resolve())
  .then(() => console.log(`Soft: ${checks} answers passed.`))
  .catch(e => { console.error(e); process.exitCode = 1; });
