'use strict';
// XPBD Cloth & Volumetric Stable Neo-Hookean Soft Bodies (Macklin et al. 2016; Macklin & Muller 2021).
// Pure JS + Three.js BufferGeometry, zero external dependencies.
const T = require('three');
const G = 9.81;

function createCloth(opts) {
  const {
    x = 0, y = 2, z = 0,
    width = 2, height = 2,
    nx = 16, nz = 16,
    density = 0.25, stiffness = 400, bend = 0,
    windX = 0, windZ = 0,
    pin = 'free',
    floorY = 0,
    gravity = G,
  } = opts;
  const cols = Math.max(1, Math.round(nx));
  const rows = Math.max(1, Math.round(nz));
  const nv = (cols + 1) * (rows + 1);
  const pos = new Float64Array(nv * 3);
  const prev = new Float64Array(nv * 3);
  const vel = new Float64Array(nv * 3);
  const invM = new Float64Array(nv);
  const mass = new Float64Array(nv);
  const pinned = new Uint8Array(nv);

  const vertical = pin === 'top' || pin === 'corners' || pin === 'left';
  const idx = (i, j) => j * (cols + 1) + i;

  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const k = idx(i, j);
      const u = i / cols - 0.5;
      const v = j / rows;
      let px, py, pz;
      if (vertical) {
        px = x + u * width;
        py = y - v * height;
        pz = z;
      } else {
        px = x + u * width;
        py = y;
        pz = z + (v - 0.5) * height;
      }
      pos[3 * k] = prev[3 * k] = px;
      pos[3 * k + 1] = prev[3 * k + 1] = py;
      pos[3 * k + 2] = prev[3 * k + 2] = pz;

      if (
        (pin === 'top' && j === 0) ||
        (pin === 'corners' && j === 0 && (i === 0 || i === cols)) ||
        (pin === 'left' && i === 0)
      ) {
        pinned[k] = 1;
      }
    }
  }

  // Triangles & exact area-weighted vertex masses.
  const tris = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i, j + 1), d = idx(i + 1, j + 1);
      if ((i + j) & 1) {
        tris.push(a, c, b, b, c, d);
      } else {
        tris.push(a, c, d, a, d, b);
      }
    }
  }
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ax = pos[3 * b] - pos[3 * a], ay = pos[3 * b + 1] - pos[3 * a + 1], az = pos[3 * b + 2] - pos[3 * a + 2];
    const bx = pos[3 * c] - pos[3 * a], by = pos[3 * c + 1] - pos[3 * a + 1], bz = pos[3 * c + 2] - pos[3 * a + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const area = 0.5 * Math.hypot(cx, cy, cz);
    const dm = (density * area) / 3;
    mass[a] += dm; mass[b] += dm; mass[c] += dm;
  }
  for (let k = 0; k < nv; k++) invM[k] = pinned[k] ? 0 : (mass[k] > 1e-12 ? 1 / mass[k] : 0);

  // Distance constraints with true SI tributary-width axial compliance:
  // vertical strip of width W, height H, sheet stiffness E -> K = E * W / H.
  const cons = [];
  const dx = width / cols;
  const dz = height / rows;
  const addC = (a, b, alpha) => {
    const rest = Math.hypot(pos[3 * b] - pos[3 * a], pos[3 * b + 1] - pos[3 * a + 1], pos[3 * b + 2] - pos[3 * a + 2]);
    if (rest > 1e-9 && (invM[a] > 0 || invM[b] > 0)) cons.push({ a, b, rest, alpha, lam: 0 });
  };
  for (let j = 0; j <= rows; j++) {
    const hTrib = (j === 0 || j === rows ? 0.5 : 1.0) * dz;
    for (let i = 0; i < cols; i++) {
      addC(idx(i, j), idx(i + 1, j), dx / Math.max(1e-6, stiffness * hTrib));
    }
  }
  for (let i = 0; i <= cols; i++) {
    const wTrib = (i === 0 || i === cols ? 0.5 : 1.0) * dx;
    for (let j = 0; j < rows; j++) {
      addC(idx(i, j), idx(i, j + 1), dz / Math.max(1e-6, stiffness * wTrib));
    }
  }
  if (bend > 0) {
    // Diagonal shear + 2-hop bending distance constraints.
    const shearE = Math.max(1e-6, stiffness * 0.25 * Math.min(dx, dz));
    const diag = Math.hypot(dx, dz);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        addC(idx(i, j), idx(i + 1, j + 1), diag / shearE);
        addC(idx(i + 1, j), idx(i, j + 1), diag / shearE);
      }
    }
    const alphaB = 1 / bend;
    for (let j = 0; j <= rows; j++) for (let i = 0; i + 2 <= cols; i++) addC(idx(i, j), idx(i + 2, j), alphaB);
    for (let i = 0; i <= cols; i++) for (let j = 0; j + 2 <= rows; j++) addC(idx(i, j), idx(i, j + 2), alphaB);
  }

  // Initial Three.js BufferGeometry
  const geo = new T.BufferGeometry();
  const fpos = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) fpos[i] = pos[i];
  geo.setAttribute('position', new T.BufferAttribute(fpos, 3));
  geo.setIndex(tris);
  geo.computeVertexNormals();

  const extF = new Float64Array(nv * 3);
  const sim = {
    kind: 'cloth',
    mesh: geo,
    nv,
    tris,
    pos,
    vel,
    mass,
    invM,
    pinned,
    cons,
    cols,
    rows,
    width,
    height,
    gravity,
    floorY,
    windX,
    windZ,
    damping: 0.15,
    mu: 0.55,
    margin: 0.006,
    setForce(i, fx, fy, fz) {
      extF[3 * i] = fx; extF[3 * i + 1] = fy; extF[3 * i + 2] = fz;
    },
    clearForces() { extF.fill(0); },
    setWind(wx, wz) { sim.windX = wx; sim.windZ = wz; },
    step(dt, substeps = 16, iters = 6, colliders = []) {
      const h = dt / substeps;
      const h2 = h * h;
      const damp = Math.exp(-sim.damping * h);
      const wx = sim.windX, wz = sim.windZ;
      const hasWind = wx !== 0 || wz !== 0;
      const windF = hasWind ? new Float64Array(nv * 3) : null;

      for (let s = 0; s < substeps; s++) {
        if (hasWind) {
          windF.fill(0);
          for (let t = 0; t < tris.length; t += 3) {
            const a = tris[t], b = tris[t + 1], c = tris[t + 2];
            const ax = pos[3 * b] - pos[3 * a], ay = pos[3 * b + 1] - pos[3 * a + 1], az = pos[3 * b + 2] - pos[3 * a + 2];
            const bx = pos[3 * c] - pos[3 * a], by = pos[3 * c + 1] - pos[3 * a + 1], bz = pos[3 * c + 2] - pos[3 * a + 2];
            const nx_ = ay * bz - az * by, ny_ = az * bx - ax * bz, nz_ = ax * by - ay * bx;
            const nlen = Math.hypot(nx_, ny_, nz_);
            if (nlen < 1e-12) continue;
            const area = 0.5 * nlen;
            const unx = nx_ / nlen, uny = ny_ / nlen, unz = nz_ / nlen;
            const vx = (vel[3 * a] + vel[3 * b] + vel[3 * c]) / 3;
            const vy = (vel[3 * a + 1] + vel[3 * b + 1] + vel[3 * c + 1]) / 3;
            const vz = (vel[3 * a + 2] + vel[3 * b + 2] + vel[3 * c + 2]) / 3;
            const rx = wx - vx, ry = -vy, rz = wz - vz;
            const vn = rx * unx + ry * uny + rz * unz;
            // Aerodynamic pressure drag: 0.5 * rho_air * Cd * A * |vn| * vn * n
            const mag = (0.5 * 1.225 * 1.2 * area * Math.abs(vn) * vn) / 3;
            const fx = unx * mag, fy = uny * mag, fz = unz * mag;
            windF[3 * a] += fx; windF[3 * a + 1] += fy; windF[3 * a + 2] += fz;
            windF[3 * b] += fx; windF[3 * b + 1] += fy; windF[3 * b + 2] += fz;
            windF[3 * c] += fx; windF[3 * c + 1] += fy; windF[3 * c + 2] += fz;
          }
        }
        for (let k = 0; k < nv; k++) {
          const o = 3 * k;
          prev[o] = pos[o]; prev[o + 1] = pos[o + 1]; prev[o + 2] = pos[o + 2];
          const w = invM[k];
          if (w === 0) continue;
          let ax = extF[o] * w;
          let ay = -sim.gravity + extF[o + 1] * w;
          let az = extF[o + 2] * w;
          if (hasWind) {
            ax += windF[o] * w; ay += windF[o + 1] * w; az += windF[o + 2] * w;
          }
          vel[o] = (vel[o] + ax * h) * damp;
          vel[o + 1] = (vel[o + 1] + ay * h) * damp;
          vel[o + 2] = (vel[o + 2] + az * h) * damp;
          pos[o] += vel[o] * h;
          pos[o + 1] += vel[o + 1] * h;
          pos[o + 2] += vel[o + 2] * h;
        }
        for (let c = 0; c < cons.length; c++) cons[c].lam = 0;
        for (let it = 0; it < iters; it++) {
          for (let c = 0; c < cons.length; c++) {
            const q = cons[c];
            const wa = invM[q.a], wb = invM[q.b], wSum = wa + wb;
            if (wSum === 0) continue;
            const oa = 3 * q.a, ob = 3 * q.b;
            const dx_ = pos[ob] - pos[oa], dy_ = pos[ob + 1] - pos[oa + 1], dz_ = pos[ob + 2] - pos[oa + 2];
            const d = Math.hypot(dx_, dy_, dz_);
            if (d < 1e-10) continue;
            const C = d - q.rest;
            const aT = q.alpha / h2;
            const dLam = (-C - aT * q.lam) / (wSum + aT);
            q.lam += dLam;
            const nx_ = dx_ / d, ny_ = dy_ / d, nz_ = dz_ / d;
            if (wa > 0) { pos[oa] -= wa * dLam * nx_; pos[oa + 1] -= wa * dLam * ny_; pos[oa + 2] -= wa * dLam * nz_; }
            if (wb > 0) { pos[ob] += wb * dLam * nx_; pos[ob + 1] += wb * dLam * ny_; pos[ob + 2] += wb * dLam * nz_; }
          }
          resolveCollisions(pos, prev, invM, nv, sim.floorY, sim.margin, sim.mu, colliders);
        }
        for (let k = 0; k < nv; k++) {
          if (invM[k] === 0) continue;
          const o = 3 * k;
          vel[o] = (pos[o] - prev[o]) / h;
          vel[o + 1] = (pos[o + 1] - prev[o + 1]) / h;
          vel[o + 2] = (pos[o + 2] - prev[o + 2]) / h;
        }
      }
    },
    syncGeometry() {
      const a = geo.attributes.position.array;
      for (let i = 0; i < nv * 3; i++) a[i] = pos[i];
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
    },
    maxStrain() {
      let mx = 0;
      for (let c = 0; c < cons.length; c++) {
        const q = cons[c];
        if (q.alpha >= 1e-2 && q.rest > Math.max(dx, dz) * 1.1) continue; // skip 2-hop bend
        const oa = 3 * q.a, ob = 3 * q.b;
        const d = Math.hypot(pos[ob] - pos[oa], pos[ob + 1] - pos[oa + 1], pos[ob + 2] - pos[oa + 2]);
        const st = Math.abs(d - q.rest) / q.rest;
        if (st > mx) mx = st;
      }
      return mx;
    },
  };
  return sim;
}

function resolveCollisions(pos, prev, invM, nv, floorY, margin, mu, colliders) {
  for (let k = 0; k < nv; k++) {
    if (invM[k] === 0) continue;
    const o = 3 * k;
    let px = pos[o], py = pos[o + 1], pz = pos[o + 2];
    const ox = prev[o], oy = prev[o + 1], oz = prev[o + 2];

    if (floorY !== null && py < floorY + margin) {
      const pen = floorY + margin - py;
      py = floorY + margin;
      const dtx = px - ox, dtz = pz - oz;
      const tl = Math.hypot(dtx, dtz);
      const maxFric = mu * pen;
      if (tl > 1e-10) {
        const s = Math.min(1, maxFric / tl);
        px -= dtx * s;
        pz -= dtz * s;
      }
    }

    for (let ci = 0; ci < colliders.length; ci++) {
      const col = colliders[ci];
      if (col.type === 'ball') {
        const rx = px - col.cx, ry = py - col.cy, rz = pz - col.cz;
        const rMin = col.r + margin;
        const d2 = rx * rx + ry * ry + rz * rz;
        if (d2 < rMin * rMin) {
          const d = Math.sqrt(Math.max(1e-16, d2));
          const nx_ = rx / d, ny_ = ry / d, nz_ = rz / d;
          const pen = rMin - d;
          px += nx_ * pen; py += ny_ * pen; pz += nz_ * pen;
          // Tangential friction
          const dx_ = px - ox, dy_ = py - oy, dz_ = pz - oz;
          const dn = dx_ * nx_ + dy_ * ny_ + dz_ * nz_;
          const tx = dx_ - dn * nx_, ty = dy_ - dn * ny_, tz = dz_ - dn * nz_;
          const tl = Math.hypot(tx, ty, tz);
          if (tl > 1e-10) {
            const s = Math.min(1, (mu * pen) / tl);
            px -= tx * s; py -= ty * s; pz -= tz * s;
          }
        }
      } else if (col.type === 'box') {
        // Transform into box local space via inverse quaternion q^-1 = (-qx, -qy, -qz, qw)
        const lx = px - col.cx, ly = py - col.cy, lz = pz - col.cz;
        const [qpx, qpy, qpz] = quatRotate(col.iqx, col.iqy, col.iqz, col.iqw, lx, ly, lz);
        const hx = col.hx + margin, hy = col.hy + margin, hz = col.hz + margin;
        if (Math.abs(qpx) < hx && Math.abs(qpy) < hy && Math.abs(qpz) < hz) {
          const ox_ = hx - Math.abs(qpx), oy_ = hy - Math.abs(qpy), oz_ = hz - Math.abs(qpz);
          let bx = qpx, by = qpy, bz = qpz, pen = ox_;
          if (ox_ <= oy_ && ox_ <= oz_) { bx = qpx >= 0 ? hx : -hx; pen = ox_; }
          else if (oy_ <= oz_) { by = qpy >= 0 ? hy : -hy; pen = oy_; }
          else { bz = qpz >= 0 ? hz : -hz; pen = oz_; }
          const [wx, wy, wz] = quatRotate(col.qx, col.qy, col.qz, col.qw, bx, by, bz);
          px = col.cx + wx; py = col.cy + wy; pz = col.cz + wz;
          const dx_ = px - ox, dy_ = py - oy, dz_ = pz - oz;
          const dlen = Math.hypot(dx_, dy_, dz_);
          if (dlen > 1e-10) {
            const s = Math.min(1, (mu * pen) / dlen) * 0.5;
            px -= dx_ * s; py -= dy_ * s; pz -= dz_ * s;
          }
        }
      }
    }

    pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz;
  }
}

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

function inv3x3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-18) return null;
  const inv = 1 / det;
  return [
    A * inv, -(b * i - c * h) * inv, (b * f - c * e) * inv,
    B * inv, (a * i - c * g) * inv, -(a * f - c * d) * inv,
    C * inv, -(a * h - b * g) * inv, (a * e - b * d) * inv,
  ];
}

function createSoftBody(opts) {
  const {
    x = 0, y = 1, z = 0,
    radius = 0.35,
    detail = 3,
    density = 1100,
    youngs = 60000,
    poisson = 0.45,
    damping = 0.15,
    floorY = 0,
    gravity = G,
    vx = 0, vy = 0, vz = 0,
  } = opts;
  const N = Math.max(2, Math.min(6, Math.round(detail)));
  const S = N + 1;
  const nv = S * S * S;
  const vid = (i, j, k) => (k * S + j) * S + i;

  const rest = new Float64Array(nv * 3);
  const pos = new Float64Array(nv * 3);
  const prev = new Float64Array(nv * 3);
  const vel = new Float64Array(nv * 3);
  const mass = new Float64Array(nv);
  const invM = new Float64Array(nv);

  // Smooth elliptical cube-to-sphere mapping (conformal-like, avoids pole degeneracy).
  for (let k = 0; k <= N; k++) {
    const w = (2 * k) / N - 1;
    for (let j = 0; j <= N; j++) {
      const v = (2 * j) / N - 1;
      for (let i = 0; i <= N; i++) {
        const u = (2 * i) / N - 1;
        const u2 = u * u, v2 = v * v, w2 = w * w;
        const sx = u * Math.sqrt(Math.max(0, 1 - 0.5 * v2 - 0.5 * w2 + (v2 * w2) / 3));
        const sy = v * Math.sqrt(Math.max(0, 1 - 0.5 * w2 - 0.5 * u2 + (w2 * u2) / 3));
        const sz = w * Math.sqrt(Math.max(0, 1 - 0.5 * u2 - 0.5 * v2 + (u2 * v2) / 3));
        const id = 3 * vid(i, j, k);
        rest[id] = pos[id] = prev[id] = x + sx * radius;
        rest[id + 1] = pos[id + 1] = prev[id + 1] = y + sy * radius;
        rest[id + 2] = pos[id + 2] = prev[id + 2] = z + sz * radius;
        vel[id] = vx; vel[id + 1] = vy; vel[id + 2] = vz;
      }
    }
  }

  // Conforming alternating-parity 5-tet decomposition.
  const tets = [];
  const EVEN = [[0, 1, 2, 4], [1, 3, 2, 7], [1, 4, 5, 7], [2, 4, 6, 7], [1, 2, 4, 7]];
  const ODD = [[0, 1, 3, 5], [0, 2, 3, 6], [0, 4, 5, 6], [3, 5, 6, 7], [0, 3, 5, 6]];

  const tetVol = (arr, a, b, c, d) => {
    const ax = arr[3 * b] - arr[3 * a], ay = arr[3 * b + 1] - arr[3 * a + 1], az = arr[3 * b + 2] - arr[3 * a + 2];
    const bx = arr[3 * c] - arr[3 * a], by = arr[3 * c + 1] - arr[3 * a + 1], bz = arr[3 * c + 2] - arr[3 * a + 2];
    const cx = arr[3 * d] - arr[3 * a], cy = arr[3 * d + 1] - arr[3 * a + 1], cz = arr[3 * d + 2] - arr[3 * a + 2];
    return (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  };

  let restVolume = 0;
  for (let k = 0; k < N; k++) {
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const cv = [
          vid(i, j, k), vid(i + 1, j, k), vid(i, j + 1, k), vid(i + 1, j + 1, k),
          vid(i, j, k + 1), vid(i + 1, j, k + 1), vid(i, j + 1, k + 1), vid(i + 1, j + 1, k + 1),
        ];
        const pat = ((i + j + k) & 1) ? ODD : EVEN;
        for (const q of pat) {
          let a = cv[q[0]], b = cv[q[1]], c = cv[q[2]], d = cv[q[3]];
          let V0 = tetVol(rest, a, b, c, d);
          if (V0 < 0) { const tmp = c; c = d; d = tmp; V0 = -V0; }
          if (V0 < 1e-12) continue;
          const Dm = [
            rest[3 * b] - rest[3 * a], rest[3 * c] - rest[3 * a], rest[3 * d] - rest[3 * a],
            rest[3 * b + 1] - rest[3 * a + 1], rest[3 * c + 1] - rest[3 * a + 1], rest[3 * d + 1] - rest[3 * a + 1],
            rest[3 * b + 2] - rest[3 * a + 2], rest[3 * c + 2] - rest[3 * a + 2], rest[3 * d + 2] - rest[3 * a + 2],
          ];
          const DmInv = inv3x3(Dm);
          if (!DmInv) continue;
          tets.push({ a, b, c, d, V0, DmInv, lamD: 0, lamH: 0 });
          const dm = (density * V0) / 4;
          mass[a] += dm; mass[b] += dm; mass[c] += dm; mass[d] += dm;
          restVolume += V0;
        }
      }
    }
  }
  for (let i = 0; i < nv; i++) invM[i] = mass[i] > 1e-12 ? 1 / mass[i] : 0;

  // Boundary triangle extraction oriented outward.
  const faceCount = new Map();
  const addFace = (a, b, c) => {
    const key = [a, b, c].sort((p, q) => p - q).join(',');
    const cur = faceCount.get(key);
    if (cur) cur.n++;
    else faceCount.set(key, { a, b, c, n: 1 });
  };
  for (const t of tets) {
    addFace(t.a, t.b, t.c);
    addFace(t.a, t.b, t.d);
    addFace(t.a, t.c, t.d);
    addFace(t.b, t.c, t.d);
  }
  const tris = [];
  for (const f of faceCount.values()) {
    if (f.n !== 1) continue;
    let { a, b, c } = f;
    const ax = rest[3 * b] - rest[3 * a], ay = rest[3 * b + 1] - rest[3 * a + 1], az = rest[3 * b + 2] - rest[3 * a + 2];
    const bx = rest[3 * c] - rest[3 * a], by = rest[3 * c + 1] - rest[3 * a + 1], bz = rest[3 * c + 2] - rest[3 * a + 2];
    const nx_ = ay * bz - az * by, ny_ = az * bx - ax * bz, nz_ = ax * by - ay * bx;
    const cx = (rest[3 * a] + rest[3 * b] + rest[3 * c]) / 3 - x;
    const cy = (rest[3 * a + 1] + rest[3 * b + 1] + rest[3 * c + 1]) / 3 - y;
    const cz = (rest[3 * a + 2] + rest[3 * b + 2] + rest[3 * c + 2]) / 3 - z;
    if (nx_ * cx + ny_ * cy + nz_ * cz < 0) { const tmp = b; b = c; c = tmp; }
    tris.push(a, b, c);
  }

  const nu = Math.max(0, Math.min(0.48, poisson));
  const muL = youngs / (2 * (1 + nu));
  const lamL = Math.max(muL * 0.5, (youngs * nu) / ((1 + nu) * (1 - 2 * nu)));
  const hTarget = 1 + muL / lamL;

  const geo = new T.BufferGeometry();
  const fpos = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) fpos[i] = pos[i];
  geo.setAttribute('position', new T.BufferAttribute(fpos, 3));
  geo.setIndex(tris);
  geo.computeVertexNormals();

  // Compute F = Ds * DmInv (row-major 3x3) and apply XPBD update for a given P(F).
  function solveTetConstraint(t, alpha, lamKey, isHydro, h2) {
    const { a, b, c, d, DmInv: D } = t;
    const oa = 3 * a, ob = 3 * b, oc = 3 * c, od = 3 * d;
    const ds00 = pos[ob] - pos[oa], ds01 = pos[oc] - pos[oa], ds02 = pos[od] - pos[oa];
    const ds10 = pos[ob + 1] - pos[oa + 1], ds11 = pos[oc + 1] - pos[oa + 1], ds12 = pos[od + 1] - pos[oa + 1];
    const ds20 = pos[ob + 2] - pos[oa + 2], ds21 = pos[oc + 2] - pos[oa + 2], ds22 = pos[od + 2] - pos[oa + 2];

    const f00 = ds00 * D[0] + ds01 * D[3] + ds02 * D[6];
    const f01 = ds00 * D[1] + ds01 * D[4] + ds02 * D[7];
    const f02 = ds00 * D[2] + ds01 * D[5] + ds02 * D[8];
    const f10 = ds10 * D[0] + ds11 * D[3] + ds12 * D[6];
    const f11 = ds10 * D[1] + ds11 * D[4] + ds12 * D[7];
    const f12 = ds10 * D[2] + ds11 * D[5] + ds12 * D[8];
    const f20 = ds20 * D[0] + ds21 * D[3] + ds22 * D[6];
    const f21 = ds20 * D[1] + ds21 * D[4] + ds22 * D[7];
    const f22 = ds20 * D[2] + ds21 * D[5] + ds22 * D[8];

    let C, p00, p01, p02, p10, p11, p12, p20, p21, p22;
    if (isHydro) {
      // Cofactor matrix P_H = [f1 x f2, f2 x f0, f0 x f1] (columns)
      p00 = f11 * f22 - f21 * f12; p10 = f21 * f02 - f01 * f22; p20 = f01 * f12 - f11 * f02;
      p01 = f12 * f20 - f22 * f10; p11 = f22 * f00 - f02 * f20; p21 = f02 * f10 - f12 * f00;
      p02 = f10 * f21 - f20 * f11; p12 = f20 * f01 - f00 * f21; p22 = f00 * f11 - f10 * f01;
      const J = f00 * p00 + f10 * p10 + f20 * p20;
      C = J - hTarget;
    } else {
      const r2 = f00 * f00 + f01 * f01 + f02 * f02 + f10 * f10 + f11 * f11 + f12 * f12 + f20 * f20 + f21 * f21 + f22 * f22;
      const r = Math.sqrt(Math.max(1e-18, r2));
      const invR = 1 / r;
      C = r;
      p00 = f00 * invR; p01 = f01 * invR; p02 = f02 * invR;
      p10 = f10 * invR; p11 = f11 * invR; p12 = f12 * invR;
      p20 = f20 * invR; p21 = f21 * invR; p22 = f22 * invR;
    }

    // G = P * DmInv^T -> columns are g1, g2, g3; g0 = -(g1 + g2 + g3)
    const g1x = p00 * D[0] + p01 * D[1] + p02 * D[2];
    const g1y = p10 * D[0] + p11 * D[1] + p12 * D[2];
    const g1z = p20 * D[0] + p21 * D[1] + p22 * D[2];

    const g2x = p00 * D[3] + p01 * D[4] + p02 * D[5];
    const g2y = p10 * D[3] + p11 * D[4] + p12 * D[5];
    const g2z = p20 * D[3] + p21 * D[4] + p22 * D[5];

    const g3x = p00 * D[6] + p01 * D[7] + p02 * D[8];
    const g3y = p10 * D[6] + p11 * D[7] + p12 * D[8];
    const g3z = p20 * D[6] + p21 * D[7] + p22 * D[8];

    const g0x = -(g1x + g2x + g3x);
    const g0y = -(g1y + g2y + g3y);
    const g0z = -(g1z + g2z + g3z);

    const wa = invM[a], wb = invM[b], wc = invM[c], wd = invM[d];
    const wSum =
      wa * (g0x * g0x + g0y * g0y + g0z * g0z) +
      wb * (g1x * g1x + g1y * g1y + g1z * g1z) +
      wc * (g2x * g2x + g2y * g2y + g2z * g2z) +
      wd * (g3x * g3x + g3y * g3y + g3z * g3z);
    const aT = alpha / h2;
    const denom = wSum + aT;
    if (denom < 1e-18) return;
    const dLam = (-C - aT * t[lamKey]) / denom;
    t[lamKey] += dLam;

    pos[oa] += wa * dLam * g0x; pos[oa + 1] += wa * dLam * g0y; pos[oa + 2] += wa * dLam * g0z;
    pos[ob] += wb * dLam * g1x; pos[ob + 1] += wb * dLam * g1y; pos[ob + 2] += wb * dLam * g1z;
    pos[oc] += wc * dLam * g2x; pos[oc + 1] += wc * dLam * g2y; pos[oc + 2] += wc * dLam * g2z;
    pos[od] += wd * dLam * g3x; pos[od + 1] += wd * dLam * g3y; pos[od + 2] += wd * dLam * g3z;
  }

  const sim = {
    kind: 'soft',
    mesh: geo,
    nv,
    tris,
    tets,
    rest,
    pos,
    vel,
    mass,
    invM,
    restVolume,
    gravity,
    floorY,
    damping,
    mu: 0.5,
    margin: 0.002,
    setVelocity(svx, svy, svz) {
      for (let i = 0; i < nv; i++) { vel[3 * i] = svx; vel[3 * i + 1] = svy; vel[3 * i + 2] = svz; }
    },
    step(dt, substeps = 16, iters = 4, colliders = []) {
      const h = dt / substeps;
      const h2 = h * h;
      const damp = Math.exp(-sim.damping * h);
      for (let s = 0; s < substeps; s++) {
        for (let k = 0; k < nv; k++) {
          const o = 3 * k;
          prev[o] = pos[o]; prev[o + 1] = pos[o + 1]; prev[o + 2] = pos[o + 2];
          if (invM[k] === 0) continue;
          vel[o] *= damp;
          vel[o + 1] = (vel[o + 1] - sim.gravity * h) * damp;
          vel[o + 2] *= damp;
          pos[o] += vel[o] * h;
          pos[o + 1] += vel[o + 1] * h;
          pos[o + 2] += vel[o + 2] * h;
        }
        for (let ti = 0; ti < tets.length; ti++) { tets[ti].lamD = 0; tets[ti].lamH = 0; }
        for (let it = 0; it < iters; it++) {
          for (let ti = 0; ti < tets.length; ti++) {
            const t = tets[ti];
            solveTetConstraint(t, 1 / (muL * t.V0), 'lamD', false, h2);
            solveTetConstraint(t, 1 / (lamL * t.V0), 'lamH', true, h2);
          }
          resolveCollisions(pos, prev, invM, nv, sim.floorY, sim.margin, sim.mu, colliders);
        }
        for (let k = 0; k < nv; k++) {
          if (invM[k] === 0) continue;
          const o = 3 * k;
          vel[o] = (pos[o] - prev[o]) / h;
          vel[o + 1] = (pos[o + 1] - prev[o + 1]) / h;
          vel[o + 2] = (pos[o + 2] - prev[o + 2]) / h;
        }
      }
    },
    syncGeometry() {
      const a = geo.attributes.position.array;
      for (let i = 0; i < nv * 3; i++) a[i] = pos[i];
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
    },
    volume() {
      let v = 0;
      for (const t of tets) v += tetVol(pos, t.a, t.b, t.c, t.d);
      return v;
    },
    minDetF() {
      let mn = Infinity;
      for (const t of tets) {
        const j = tetVol(pos, t.a, t.b, t.c, t.d) / t.V0;
        if (j < mn) mn = j;
      }
      return mn;
    },
    centerOfMass() {
      let sx = 0, sy = 0, sz = 0, sm = 0;
      for (let i = 0; i < nv; i++) {
        const m = mass[i]; sm += m;
        sx += m * pos[3 * i]; sy += m * pos[3 * i + 1]; sz += m * pos[3 * i + 2];
      }
      return [sx / sm, sy / sm, sz / sm];
    },
    momentum() {
      let px = 0, py = 0, pz = 0;
      for (let i = 0; i < nv; i++) {
        const m = mass[i];
        px += m * vel[3 * i]; py += m * vel[3 * i + 1]; pz += m * vel[3 * i + 2];
      }
      return [px, py, pz];
    },
    angularMomentum() {
      const [cx, cy, cz] = sim.centerOfMass();
      let lx = 0, ly = 0, lz = 0;
      for (let i = 0; i < nv; i++) {
        const m = mass[i];
        const rx = pos[3 * i] - cx, ry = pos[3 * i + 1] - cy, rz = pos[3 * i + 2] - cz;
        const vx_ = vel[3 * i], vy_ = vel[3 * i + 1], vz_ = vel[3 * i + 2];
        lx += m * (ry * vz_ - rz * vy_);
        ly += m * (rz * vx_ - rx * vz_);
        lz += m * (rx * vy_ - ry * vx_);
      }
      return [lx, ly, lz];
    },
    kineticEnergy() {
      let e = 0;
      for (let i = 0; i < nv; i++) {
        const o = 3 * i;
        e += 0.5 * mass[i] * (vel[o] * vel[o] + vel[o + 1] * vel[o + 1] + vel[o + 2] * vel[o + 2]);
      }
      return e;
    },
  };
  return sim;
}

// Bake all cloth & soft-body objects across scene frames against static/dynamic rigid colliders.
function bakeFrames(scene, moves, deforms) {
  const { frames, fps, objects } = scene;
  const dt = 1 / fps;
  const streams = deforms.map(o => new Float32Array(frames * o.owner.deform.nv * 3));
  const solids = objects.filter(o => !o.child && !o.owner.deform && o.owner.shape);
  const p = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3(), qi = new T.Quaternion();

  // Detect lowest horizontal static floor plane height (if any box sits flat near y <= 0).
  let floorY = null;
  for (const s of solids) {
    if (s.owner.shape?.dims && !s.owner.rb?.isDynamic() && !s.owner.keys.length) {
      s.owner.matrix.decompose(p, q, sc);
      const top = p.y + s.owner.shape.dims[1] * 0.5;
      if (s.owner.shape.dims[0] >= 4 && s.owner.shape.dims[2] >= 4 && top <= 0.05) {
        if (floorY === null || top > floorY) floorY = top;
      }
    }
  }
  for (const o of deforms) {
    if (floorY !== null && o.owner.deform.floorY === 0) o.owner.deform.floorY = floorY;
  }

  for (let f = 0; f < frames; f++) {
    const colliders = [];
    const now = moves?.[f];
    for (const s of solids) {
      const a = s.owner;
      const pose = now?.get(a);
      if (pose) {
        p.set(...pose.at); q.copy(pose.turn);
      } else {
        a.matrix.decompose(p, q, sc);
      }
      if (a.shape.radius) {
        colliders.push({ type: 'ball', cx: p.x, cy: p.y, cz: p.z, r: a.shape.radius });
      } else if (a.shape.dims) {
        qi.copy(q).invert();
        colliders.push({
          type: 'box', cx: p.x, cy: p.y, cz: p.z,
          hx: a.shape.dims[0] * 0.5, hy: a.shape.dims[1] * 0.5, hz: a.shape.dims[2] * 0.5,
          qx: q.x, qy: q.y, qz: q.z, qw: q.w,
          iqx: qi.x, iqy: qi.y, iqz: qi.z, iqw: qi.w,
        });
      }
    }
    for (let d = 0; d < deforms.length; d++) {
      const sim = deforms[d].owner.deform;
      const out = streams[d];
      const off = f * sim.nv * 3;
      for (let i = 0; i < sim.nv * 3; i++) out[off + i] = sim.pos[i];
      if (f + 1 < frames) sim.step(dt, 16, 4, colliders);
    }
  }
  return streams;
}

module.exports = { createCloth, createSoftBody, bakeFrames, G };
