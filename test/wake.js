'use strict';
// Proof for two-way shallow-water displacement, wake radiation & body wetness (wake.js).
const assert = require('node:assert/strict');
const R = require('../film/tools/studio/node_modules/@dimforge/rapier3d-compat');
const T = require('../film/tools/studio/node_modules/three');
const forces = require('../film/tools/studio/forces');
const { floater, EVERY, RHO } = require('../film/tools/studio/floating');
const { createWake, trackWetness, G } = require('../film/tools/studio/wake');

let checks = 0;
const near = (got, want, relTol, label) => {
  checks++;
  const err = Math.abs(got - want) / Math.max(1e-9, Math.abs(want));
  assert(err <= relTol, `${label}: got=${got.toFixed(5)} want=${want.toFixed(5)} err=${(err * 100).toFixed(2)}% > ${(relTol * 100).toFixed(1)}%`);
};

// 1. Exact shallow-water wave speed c = sqrt(g * H)
{
  const H = 0.4, span = 16, N = 128;
  const wk = createWake({ cx: 0, cz: 0, span, n: N, depth: H, damping: 0 });
  const cExact = Math.sqrt(G * H);
  // Seed localized Gaussian bump at origin
  for (let j = 0; j < N; j++) {
    const z = -span * 0.5 + (j + 0.5) * wk.dx;
    for (let i = 0; i < N; i++) {
      const x = -span * 0.5 + (i + 0.5) * wk.dx;
      wk.eta[j * N + i] = 0.04 * Math.exp(-(x * x + z * z) / (2 * 0.35 * 0.35));
    }
  }
  const peakRadius = () => {
    let bestR = 0, bestE = -1;
    for (let r = 0.4; r < span * 0.42; r += 0.04) {
      const e = wk.elevation(r, 0);
      if (e > bestE) { bestE = e; bestR = r; }
    }
    return bestR;
  };
  const dt = 1 / 120;
  for (let s = 0; s < 96; s++) wk.step(dt); // t = 0.8 s
  const r08 = peakRadius();
  for (let s = 0; s < 72; s++) wk.step(dt); // t = 1.4 s
  const r14 = peakRadius();
  // Group/ring peak advances at c = sqrt(g * H); compare incremental travel Δr / Δt directly!
  near((r14 - r08) / 0.6, cExact, 0.03, 'shallow-water wave speed c = sqrt(g*H)');
  // Radial isotropy: ring peak along 45 deg diagonal matches X axis within 3%
  let axisPeak = -1, diagPeak = -1;
  const invSqrt2 = Math.SQRT1_2;
  for (let r = r14 - 0.6; r <= r14 + 0.6; r += 0.02) {
    axisPeak = Math.max(axisPeak, wk.elevation(r, 0));
    diagPeak = Math.max(diagPeak, wk.elevation(r * invSqrt2, r * invSqrt2));
  }
  near(diagPeak, axisPeak, 0.03, 'radial isotropy diagonal vs axis peak');
  console.log(`wave speed: dr/dt=${((r14 - r08) / 0.6).toFixed(3)} m/s vs exact c=${cExact.toFixed(3)} m/s (r08=${r08.toFixed(2)}, r14=${r14.toFixed(2)}), isotropy diag/axis=${(diagPeak / axisPeak).toFixed(4)}`);
}

// 2. Exact displaced volume conservation when plunging a sphere into calm water
{
  const wk = createWake({ cx: 0, cz: 0, span: 12, n: 96, depth: 0.5, damping: 0 });
  const r = 0.35;
  wk.clearDraft();
  wk.stampBody({ type: 'ball', cx: 0, cy: 0.0, cz: 0, r }, 0.0); // half submerged
  const vExact = (2 / 3) * Math.PI * r * r * r;
  let vDraft = 0;
  for (let k = 0; k < wk.draft.length; k++) vDraft += wk.draft[k];
  vDraft *= wk.dx * wk.dx;
  for (let s = 0; s < 30; s++) wk.step(1 / 120); // 0.25 s, well before sponge rim
  const vGrid = wk.totalVolume();
  near(vGrid, vDraft, 1e-9, 'discrete displaced volume conservation');
  near(vGrid, vExact, 0.015, 'continuous displaced volume conservation');
  console.log(`displaced volume: grid=${vGrid.toFixed(5)} m3, draft=${vDraft.toFixed(5)} m3, exact=${vExact.toFixed(5)} m3`);
}

// 3. Symmetric wake behind a towed half-submerged sphere
{
  const wk = createWake({ cx: 0, cz: 0, span: 14, n: 96, depth: 0.45, damping: 0.05 });
  const dt = 1 / 120;
  for (let s = 0; s < 150; s++) {
    const t = s * dt;
    wk.clearDraft();
    wk.stampBody({ type: 'ball', cx: -2.0 + 2.0 * t, cy: 0.0, cz: 0, r: 0.3 }, 0.0);
    wk.step(dt);
  }
  let maxAsym = 0, maxWake = 0;
  for (let j = 0; j < wk.N; j++) {
    const mirrorJ = wk.N - 1 - j;
    for (let i = 0; i < wk.N; i++) {
      const a = wk.eta[j * wk.N + i], b = wk.eta[mirrorJ * wk.N + i];
      maxAsym = Math.max(maxAsym, Math.abs(a - b));
      maxWake = Math.max(maxWake, Math.abs(a));
    }
  }
  checks += 2;
  assert(maxWake > 0.008, `towed wake too weak: ${maxWake.toFixed(4)}`);
  assert(maxAsym < 1e-10, `wake not symmetric: maxAsym=${maxAsym}`);
  console.log(`towed sphere wake: maxEta=${maxWake.toFixed(4)} m, maxAsym=${maxAsym.toExponential(2)}`);
}

// 4. Wetness darkening & exponential drying
{
  const st = { wetness: 0 };
  trackWetness({ volume: 0.1, submergedFraction: 0.7 }, 1 / 60, st, 12);
  checks++;
  assert(st.wetness > 0.9, `expected wetness > 0.9 after plunge, got ${st.wetness}`);
  const w0 = st.wetness;
  for (let i = 0; i < 600; i++) trackWetness({ volume: 0, submergedFraction: 0 }, 1 / 60, st, 12); // 10 s dry
  near(st.wetness, w0 * Math.exp(-10 / 12), 0.01, 'exponential drying decay');
  console.log(`wetness: plunge=${w0.toFixed(3)}, after 10s dry=${st.wetness.toFixed(4)} (exact ${(w0 * Math.exp(-10 / 12)).toFixed(4)})`);
}

// 5. Two-way radiation damping (raft bobbing WITH wake vs WITHOUT wake) + Archimedes check
async function runCoupling() {
  await R.init();
  const calm = { height: () => 0 };
  const simBob = withWake => {
    const w = forces.world(R, 60);
    const rb = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.08, 0).setCanSleep(false));
    const box = [1, 0.2, 1];
    w.createCollider(R.ColliderDesc.cuboid(0.5, 0.1, 0.5).setDensity(RHO * 0.5), rb);
    w.step();
    const wk = withWake ? createWake({ cx: 0, cz: 0, span: 12, n: 64, depth: 0.45, damping: 0.05 }) : null;
    const wet = floater(rb, new T.BoxGeometry(...box), wk ? wk.wrapWater(calm) : calm, { drag: 0.4 });
    const dt = w.timestep;
    let sumY = 0, sqY = 0, cnt = 0;
    for (let i = 0; i < Math.round(6 / dt); i++) {
      const t = i * dt;
      if (i % EVERY === 0) {
        if (wk) {
          const p = rb.translation(), q = rb.rotation();
          wk.clearDraft();
          wk.stampBody({ type: 'box', cx: p.x, cy: p.y, cz: p.z, hx: 0.5, hy: 0.1, hz: 0.5, qx: q.x, qy: q.y, qz: q.z, qw: q.w }, 0);
          wk.step(EVERY * dt);
        }
        wet(t, EVERY * dt);
      }
      w.step();
      if (t >= 3.0) {
        const y = rb.translation().y;
        sumY += y; sqY += y * y; cnt++;
      }
    }
    w.free();
    return { mean: sumY / cnt, rms: Math.sqrt(sqY / cnt) };
  };
  const noWk = simBob(false);
  const wiWk = simBob(true);
  checks += 2;
  assert(Math.abs(wiWk.mean) < 0.008, `coupled Archimedes mean drifted: ${wiWk.mean.toFixed(4)}`);
  assert(wiWk.rms <= noWk.rms * 0.75, `expected radiation damping >= 25%: with=${wiWk.rms.toFixed(4)} vs without=${noWk.rms.toFixed(4)}`);
  console.log(`2-way radiation damping: noWake rms=${noWk.rms.toFixed(4)}m vs withWake rms=${wiWk.rms.toFixed(4)}m (${(100 * (1 - wiWk.rms / noWk.rms)).toFixed(1)}% drop), eqMean=${wiWk.mean.toFixed(4)}m`);
}

// 6. End-to-end GPU WAKE packet render check
async function gpu() {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { render } = require('../tools/gauntlet');
  const bin = path.join(__dirname, '../film/build/bin', process.platform === 'win32' ? 'eidolon-film.exe' : 'eidolon-film');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eid-wake-'));
  const src = `game "WakeGPU" { size 128 x 72 }
on start {
  studio_begin(128, 72, 24, 32)
  studio_sky("ffffff", 22, 0.03, 8, 3)
  studio_day(36, 55, 0.08, 0.35)
  studio_paint("0a2e38", 0.04, 0, 0, 0)
  studio_surface("water")
  studio_wave(0.003, 4.0, 40, 0)
  studio_sea(0, 0, 0, 28, 28, 128)
  studio_tide(10, 9.81)
  studio_wake(12, 80, 0.45, 0.06)
  studio_paint("6e6a66", 0.78, 0, 0, 0)
  studio_ball(-0.2, 0.85, 0, 0.32)
  studio_body(2400, 0.5, 0.1)
  studio_float(1)
  studio_camera(0, 0, 2.2, 4.0, 0, 0.0, 0, 42, 4.5, 0)
}`;
  const { images } = await render(bin, src, 'wake', dir, { picture: true, denoise: true });
  const a = images[0].data, b = images[31].data;
  let diff = 0, n = images[0].w * images[0].h;
  for (let i = 0; i < n; i++) {
    diff += Math.abs(a[4 * i] - b[4 * i]) + Math.abs(a[4 * i + 1] - b[4 * i + 1]) + Math.abs(a[4 * i + 2] - b[4 * i + 2]);
  }
  const meanDiff = diff / (3 * n);
  checks++;
  assert(Number.isFinite(meanDiff) && meanDiff > 0.015, `expected visible wake motion, got meanDiff=${meanDiff.toFixed(4)}`);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`gpu WAKE render: 32 frames ok, frame0-vs-31 meanDiff=${meanDiff.toFixed(4)}`);
}

runCoupling()
  .then(() => process.argv.includes('--gpu') ? gpu() : Promise.resolve())
  .then(() => console.log(`Wake: ${checks} answers passed.`))
  .catch(e => { console.error(e); process.exitCode = 1; });
