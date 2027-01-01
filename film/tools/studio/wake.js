'use strict';
// Two-way linearized shallow-water wake & wetness solver on a staggered Arakawa-C grid.
// Bodies stamp exact vertical submerged draft into the grid; displaced water radiates
// outward at c = sqrt(g * H) with quadratic absorbing sponge borders so waves never reflect.
const G = 9.81;

function quatRotate(qx, qy, qz, qw, x, y, z) {
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  return [
    x + qw * tx + (qy * tz - qz * ty),
    y + qw * ty + (qz * tx - qx * tz),
    z + qw * tz + (qx * ty - qy * tx),
  ];
}

function createWake({ cx = 0, cz = 0, span = 14, n = 96, depth = 0.45, damping = 0.08 } = {}) {
  const N = Math.max(16, Math.min(256, Math.round(n)));
  const dx = span / N;
  const x0 = cx - span * 0.5;
  const z0 = cz - span * 0.5;
  const H = Math.max(0.05, depth);
  const c = Math.sqrt(G * H);

  const eta = new Float64Array(N * N);
  const u = new Float64Array((N + 1) * N);
  const v = new Float64Array(N * (N + 1));
  const uTmp = new Float64Array((N + 1) * N);
  const vTmp = new Float64Array(N * (N + 1));
  const draft = new Float64Array(N * N);
  const prevDraft = new Float64Array(N * N);
  const source = new Float64Array(N * N);

  const rim = Math.max(6, Math.round(N * 0.12));
  const maxSponge = (4.5 * c) / (rim * dx);
  const spongeAt = (i, j) => {
    const d = Math.min(i, N - 1 - i, j, N - 1 - j);
    if (d >= rim) return 0;
    const s = 1 - d / rim;
    return maxSponge * s * s;
  };
  const spU = new Float64Array((N + 1) * N);
  const spV = new Float64Array(N * (N + 1));
  for (let j = 0; j < N; j++) {
    for (let i = 1; i < N; i++) spU[j * (N + 1) + i] = Math.max(spongeAt(i - 1, j), spongeAt(i, j));
  }
  for (let j = 1; j < N; j++) {
    for (let i = 0; i < N; i++) spV[j * N + i] = Math.max(spongeAt(i, j - 1), spongeAt(i, j));
  }

  function clearDraft() {
    draft.fill(0);
  }

  function stampBody(spec, waterLevel = 0) {
    if (spec.type === 'ball') {
      const { cx: bx, cy: by, cz: bz, r } = spec;
      const i0 = Math.max(0, Math.floor((bx - r - x0) / dx));
      const i1 = Math.min(N - 1, Math.ceil((bx + r - x0) / dx));
      const j0 = Math.max(0, Math.floor((bz - r - z0) / dx));
      const j1 = Math.min(N - 1, Math.ceil((bz + r - z0) / dx));
      const r2 = r * r;
      const offsets = [-dx / 3, 0, dx / 3];
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * dx;
        for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + 0.5) * dx;
          let sum = 0;
          for (let oz = 0; oz < 3; oz++) {
            const sz = pz + offsets[oz];
            const dz = sz - bz;
            const dz2 = dz * dz;
            if (dz2 >= r2) continue;
            for (let ox = 0; ox < 3; ox++) {
              const sx = px + offsets[ox];
              const rx = sx - bx;
              const rem = r2 - rx * rx - dz2;
              if (rem <= 0) continue;
              const hz = Math.sqrt(rem);
              const wl = typeof waterLevel === 'function' ? waterLevel(sx, sz) : waterLevel;
              const sub = Math.min(by + hz, wl) - (by - hz);
              if (sub > 0) sum += sub;
            }
          }
          if (sum > 0) draft[j * N + i] += sum / 9;
        }
      }
    } else if (spec.type === 'box') {
      const { cx: bx, cy: by, cz: bz, hx, hy, hz, qx, qy, qz, qw } = spec;
      const iqx = -qx, iqy = -qy, iqz = -qz, iqw = qw;
      const reach = Math.hypot(hx, hy, hz);
      const i0 = Math.max(0, Math.floor((bx - reach - x0) / dx));
      const i1 = Math.min(N - 1, Math.ceil((bx + reach - x0) / dx));
      const j0 = Math.max(0, Math.floor((bz - reach - z0) / dx));
      const j1 = Math.min(N - 1, Math.ceil((bz + reach - z0) / dx));
      // Ray direction (0, 1, 0) in box-local frame
      const [dlx, dly, dlz] = quatRotate(iqx, iqy, iqz, iqw, 0, 1, 0);
      const half = [hx, hy, hz];
      const dls = [dlx, dly, dlz];
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * dx;
        for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + 0.5) * dx;
          const [olx, oly, olz] = quatRotate(iqx, iqy, iqz, iqw, px - bx, -by, pz - bz);
          const ols = [olx, oly, olz];
          let tmin = -1e9, tmax = 1e9;
          let hit = true;
          for (let ax = 0; ax < 3; ax++) {
            const d = dls[ax], o = ols[ax], h = half[ax];
            if (Math.abs(d) < 1e-8) {
              if (Math.abs(o) > h) { hit = false; break; }
            } else {
              let t1 = (-h - o) / d;
              let t2 = (h - o) / d;
              if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
              if (t1 > tmin) tmin = t1;
              if (t2 < tmax) tmax = t2;
              if (tmin > tmax) { hit = false; break; }
            }
          }
          if (!hit) continue;
          const wl = typeof waterLevel === 'function' ? waterLevel(px, pz) : waterLevel;
          const sub = Math.min(tmax, wl) - tmin;
          if (sub > 0) draft[j * N + i] += sub;
        }
      }
    }
  }

  function step(dt) {
    if (dt <= 0) return;
    const invDt = 1 / dt;
    const cap = 1.2 * H;
    for (let k = 0; k < N * N; k++) {
      source[k] = (draft[k] - prevDraft[k]) * invDt;
      prevDraft[k] = draft[k];
    }
    const sub = Math.max(1, Math.ceil((dt * c) / (0.38 * dx)));
    const h = dt / sub;
    const gOverDx = (G * h) / dx;
    const hOverDx = (H * h) / dx;
    const w0 = 10 / 12, w1 = 1 / 12;
    const nu = 0.025 * c * dx;
    const visc = Math.min(0.18, (nu * h) / (dx * dx));
    for (let s = 0; s < sub; s++) {
      for (let j = 0; j < N; j++) {
        const row = j * N;
        const jmRow = (j > 0 ? j - 1 : 0) * N;
        const jpRow = (j + 1 < N ? j + 1 : N - 1) * N;
        const uRow = j * (N + 1);
        for (let i = 1; i < N; i++) {
          const ui = uRow + i;
          const damp = Math.exp(-(damping + spU[ui]) * h);
          const dEta =
            w0 * (eta[row + i] - eta[row + i - 1]) +
            w1 * (eta[jmRow + i] - eta[jmRow + i - 1] + eta[jpRow + i] - eta[jpRow + i - 1]);
          u[ui] = (u[ui] - gOverDx * dEta) * damp;
        }
      }
      for (let j = 1; j < N; j++) {
        const row = j * N;
        const prevRow = (j - 1) * N;
        for (let i = 0; i < N; i++) {
          const im = i > 0 ? i - 1 : 0;
          const ip = i + 1 < N ? i + 1 : N - 1;
          const vi = row + i;
          const damp = Math.exp(-(damping + spV[vi]) * h);
          const dEta =
            w0 * (eta[row + i] - eta[prevRow + i]) +
            w1 * (eta[row + im] - eta[prevRow + im] + eta[row + ip] - eta[prevRow + ip]);
          v[vi] = (v[vi] - gOverDx * dEta) * damp;
        }
      }
      if (visc > 0) {
        uTmp.set(u);
        for (let j = 0; j < N; j++) {
          const uRow = j * (N + 1);
          const jmU = (j > 0 ? j - 1 : 0) * (N + 1);
          const jpU = (j + 1 < N ? j + 1 : N - 1) * (N + 1);
          for (let i = 1; i < N; i++) {
            const ui = uRow + i;
            uTmp[ui] = u[ui] + visc * (u[ui - 1] + u[ui + 1] + u[jmU + i] + u[jpU + i] - 4 * u[ui]);
          }
        }
        u.set(uTmp);
        vTmp.set(v);
        for (let j = 1; j < N; j++) {
          const row = j * N;
          const prevRow = (j - 1) * N;
          const nextRow = (j + 1) * N;
          for (let i = 0; i < N; i++) {
            const im = i > 0 ? i - 1 : 0;
            const ip = i + 1 < N ? i + 1 : N - 1;
            const vi = row + i;
            vTmp[vi] = v[vi] + visc * (v[row + im] + v[row + ip] + v[prevRow + i] + v[nextRow + i] - 4 * v[vi]);
          }
        }
        v.set(vTmp);
      }
      for (let j = 0; j < N; j++) {
        const row = j * N;
        const uRow = j * (N + 1);
        const vRow = j * N;
        const vNext = (j + 1) * N;
        for (let i = 0; i < N; i++) {
          const k = row + i;
          const div = (u[uRow + i + 1] - u[uRow + i]) + (v[vNext + i] - v[vRow + i]);
          let e = eta[k] + h * source[k] - hOverDx * div;
          if (e > cap) e = cap;
          else if (e < -cap) e = -cap;
          eta[k] = e;
        }
      }
    }
  }

  function elevation(x, z) {
    const gx = (x - x0) / dx - 0.5;
    const gz = (z - z0) / dx - 0.5;
    if (gx < 0 || gz < 0 || gx > N - 1 || gz > N - 1) return 0;
    const i = Math.min(N - 2, Math.max(0, gx | 0));
    const j = Math.min(N - 2, Math.max(0, gz | 0));
    const fx = gx - i, fz = gz - j;
    const row = j * N + i;
    const e00 = eta[row], e10 = eta[row + 1], e01 = eta[row + N], e11 = eta[row + N + 1];
    let val = (e00 * (1 - fx) + e10 * fx) * (1 - fz) + (e01 * (1 - fx) + e11 * fx) * fz;
    // Smooth taper to zero across outer 4 cells so wake patch blends seamlessly into the sea.
    const edge = Math.min(gx, gz, N - 1 - gx, N - 1 - gz);
    if (edge < 4) {
      const t = Math.max(0, edge / 4);
      val *= t * t * (3 - 2 * t);
    }
    return val;
  }

  function totalVolume() {
    let sum = 0;
    const cellA = dx * dx;
    for (let k = 0; k < N * N; k++) sum += eta[k];
    return sum * cellA;
  }

  function wrapWater(ambient) {
    return {
      ...ambient,
      wake: api,
      height: (x, z, t) => ambient.height(x, z, t) + elevation(x, z),
    };
  }

  const api = {
    N, cx, cz, span, dx, H, c,
    eta, u, v, draft, prevDraft,
    clearDraft, stampBody, step, elevation, totalVolume, wrapWater,
  };
  return api;
}

function trackWetness(info, dt, state, tauDry = 12) {
  if (info && info.volume > 1e-5) {
    const target = Math.min(1, Math.max(0, (info.submergedFraction ?? 1) * 1.5));
    state.wetness = Math.min(1, Math.max(state.wetness, target));
  } else {
    state.wetness *= Math.exp(-dt / Math.max(0.01, tauDry));
  }
  return state.wetness;
}

module.exports = { createWake, trackWetness, G };
