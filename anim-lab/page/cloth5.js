// Test 5 cloth: position-based cloth with small fixed sub-steps, air drag per triangle (so a fast move makes it fly
// out and trail), stiff stretch, soft bending, long-range limits from the pins (no rubber stretching), capsule
// contacts with friction against the body, legs, arms, head and blade, and the floor.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4();

// capsule list; each capsule's ends are recomputed by fn(p, q) every step
export class Capsules {
  constructor() { this.list = []; }
  add(fn, r) { const c = { fn, r, p: new THREE.Vector3(), q: new THREE.Vector3(), pp: new THREE.Vector3(), pq: new THREE.Vector3() }; this.list.push(c); return c; }
  bone(a, b, r, push = null) { return this.add((p, q) => { a.getWorldPosition(p); b.getWorldPosition(q); if (push) { const f = push(); p.add(f); q.add(f); } }, r); }
  update() { for (const c of this.list) { c.pp.copy(c.p); c.pq.copy(c.q); c.fn(c.p, c.q); } }
  // push point x out of every capsule (radius + margin); friction keeps a sliding point moving with the surface
  collide(x, prev, margin, friction) {
    let hit = false;
    for (const c of this.list) {
      _a.subVectors(c.q, c.p); const L2 = _a.lengthSq();
      let t = L2 > 1e-10 ? _b.subVectors(x, c.p).dot(_a) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      _v.copy(c.p).addScaledVector(_a, t); _n.subVectors(x, _v); const d = _n.length(), R = c.r + margin;
      if (d < R) {
        if (d < 1e-7) _n.set(0, 0, -1); else _n.multiplyScalar(1 / d);
        x.copy(_v).addScaledVector(_n, R); hit = true;
        if (friction > 0) { // move prev so the tangential velocity relative to the capsule's motion is damped
          _c.copy(c.pp).lerp(c.pq, t); _c.subVectors(_v, _c); // surface displacement this step
          _b.subVectors(x, prev).sub(_c); const vn = _b.dot(_n); _b.addScaledVector(_n, -vn); // tangential part
          prev.addScaledVector(_b, friction);
        }
      }
    }
    return hit;
  }
}

export class Cloth {
  // rest(c,r) -> bind position (holder space at the time of building); pin(c,r) -> bone or null
  constructor({ cols, rows, rest, pin, uv, map, caps, wrap = false, openFrom = Infinity, color = 0xffffff, density = 0.35, cd = 1.1,
    margin = 0.012, friction = 0.4, bendStiff = 0.25, damping = 0.4, roughness = 0.85, side = THREE.DoubleSide, alphaTest = 0, iters = 2 }) {
    Object.assign(this, { cols, rows, wrap, openFrom, caps, margin, friction, density, cd, damping, iters });
    const N = cols * rows; this.N = N;
    this.x = new Float32Array(N * 3); this.p = new Float32Array(N * 3); this.w = new Float32Array(N).fill(1);
    this.restP = []; this.pins = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, X = rest(c, r); this.restP.push(X.clone());
      const bone = pin(c, r);
      if (bone) { bone.updateMatrixWorld(true); this.pins.push({ i, bone, local: X.clone().applyMatrix4(_m.copy(bone.matrixWorld).invert()) }); this.w[i] = 0; }
    }
    const idx = (c, r) => r * cols + ((c % cols) + cols) % cols;
    const hasCol = (c, r) => c < cols || (wrap && r < openFrom);
    const st = [], bd = [];
    const add = (L, i, j) => L.push(i, j, this.restP[i].distanceTo(this.restP[j]));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = idx(c, r);
      if (hasCol(c + 1, r)) add(st, i, idx(c + 1, r));
      if (r + 1 < rows) add(st, i, idx(c, r + 1));
      if (r + 1 < rows && hasCol(c + 1, r) && hasCol(c + 1, r + 1)) { add(st, i, idx(c + 1, r + 1)); add(st, idx(c + 1, r), idx(c, r + 1)); }
      if (r + 2 < rows) add(bd, i, idx(c, r + 2));
      if (hasCol(c + 2, r) && (c + 2 < cols || wrap)) add(bd, i, idx(c + 2, r));
    }
    this.st = st; this.bd = bd; this.bendStiff = bendStiff;
    // long-range limits: each free particle stays within its rest path length (down its column) of its column's pin
    this.lra = [];
    for (let i = 0; i < N; i++) {
      if (!this.w[i]) continue; const c = i % cols, r = (i / cols) | 0; let s = 0, top = -1;
      for (let k = r; k > 0; k--) { s += this.restP[k * cols + c].distanceTo(this.restP[(k - 1) * cols + c]); if (!this.w[(k - 1) * cols + c]) { top = (k - 1) * cols + c; break; } }
      if (top >= 0) this.lra.push(i, top, s * 1.03);
    }
    // render mesh (seam column duplicated when wrapped)
    const RC = wrap ? cols + 1 : cols; this.RC = RC;
    const pos = new Float32Array(RC * rows * 3), uvs = new Float32Array(RC * rows * 2), tri = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < RC; c++) { const k = r * RC + c; const [u, v] = uv(c, r); uvs[k * 2] = u; uvs[k * 2 + 1] = v; }
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < RC; c++) {
      if (wrap && c === RC - 2 && r >= openFrom - 1) continue;
      const a = r * RC + c, b = a + 1, d = a + RC, e = d + 1; tri.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); geo.setIndex(tri);
    this.geo = geo;
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, color, roughness, metalness: 0, side, alphaTest }));
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    // simulation triangles (particle indices) for air drag, with per-particle mass from area
    this.tris = []; const area = new Float32Array(N);
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < cols; c++) {
      if (!hasCol(c + 1, r) || !hasCol(c + 1, r + 1)) continue;
      const a = idx(c, r), b = idx(c + 1, r), d = idx(c, r + 1), e = idx(c + 1, r + 1);
      for (const [i, j, k] of [[a, d, b], [b, d, e]]) { this.tris.push(i, j, k); const A = _a.subVectors(this.restP[j], this.restP[i]).cross(_b.subVectors(this.restP[k], this.restP[i])).length() / 2; area[i] += A / 3; area[j] += A / 3; area[k] += A / 3; }
    }
    this.mass = Float32Array.from(area, a => Math.max(1e-5, a * density));
    this.f = new Float32Array(N * 3);
    this.reset();
  }
  pinPos(q, out) { return out.copy(q.local).applyMatrix4(q.bone.matrixWorld); }
  reset(xform) {
    for (let i = 0; i < this.N; i++) { const v = _v.copy(this.restP[i]); if (xform) v.applyMatrix4(xform); this.x.set([v.x, v.y, v.z], i * 3); this.p.set([v.x, v.y, v.z], i * 3); }
    for (const q of this.pins) { this.pinPos(q, _v); this.x.set([_v.x, _v.y, _v.z], q.i * 3); this.p.set([_v.x, _v.y, _v.z], q.i * 3); }
  }
  step(dt, wind) {
    const { x, p, w, N, f, mass } = this;
    // air drag per triangle on the velocity relative to the air
    f.fill(0);
    const T = this.tris, inv = 1 / dt;
    for (let t = 0; t < T.length; t += 3) {
      const i = T[t] * 3, j = T[t + 1] * 3, k = T[t + 2] * 3;
      _a.set(x[j] - x[i], x[j + 1] - x[i + 1], x[j + 2] - x[i + 2]); _b.set(x[k] - x[i], x[k + 1] - x[i + 1], x[k + 2] - x[i + 2]);
      _n.crossVectors(_a, _b); const A2 = _n.length(); if (A2 < 1e-9) continue; _n.multiplyScalar(1 / A2); const A = A2 / 2;
      _v.set((x[i] - p[i] + x[j] - p[j] + x[k] - p[k]) * inv / 3 - wind.x, (x[i + 1] - p[i + 1] + x[j + 1] - p[j + 1] + x[k + 1] - p[k + 1]) * inv / 3 - wind.y, (x[i + 2] - p[i + 2] + x[j + 2] - p[j + 2] + x[k + 2] - p[k + 2]) * inv / 3 - wind.z);
      const vn = _v.dot(_n); const F = -0.5 * 1.2 * this.cd * A * vn * Math.abs(vn) / 3; // drag on the normal part only
      for (const s of [i, j, k]) { f[s] += _n.x * F; f[s + 1] += _n.y * F; f[s + 2] += _n.z * F; }
    }
    const keep = Math.exp(-this.damping * dt);
    for (let n = 0; n < N; n++) {
      if (!w[n]) continue; const s = n * 3, im = dt * dt / mass[n];
      const vx = (x[s] - p[s]) * keep, vy = (x[s + 1] - p[s + 1]) * keep, vz = (x[s + 2] - p[s + 2]) * keep;
      p[s] = x[s]; p[s + 1] = x[s + 1]; p[s + 2] = x[s + 2];
      x[s] += vx + f[s] * im; x[s + 1] += vy + f[s + 1] * im - 9.81 * dt * dt; x[s + 2] += vz + f[s + 2] * im;
    }
    for (const q of this.pins) { const s = q.i * 3; p[s] = x[s]; p[s + 1] = x[s + 1]; p[s + 2] = x[s + 2]; this.pinPos(q, _v); x[s] = _v.x; x[s + 1] = _v.y; x[s + 2] = _v.z; }
    for (let it = 0; it < this.iters; it++) {
      this.solve(this.st, 1); this.solve(this.bd, this.bendStiff);
      // long-range limits
      const L = this.lra;
      for (let k = 0; k < L.length; k += 3) {
        const i = L[k] * 3, j = L[k + 1] * 3, lim = L[k + 2];
        const dx = x[i] - x[j], dy = x[i + 1] - x[j + 1], dz = x[i + 2] - x[j + 2], dd = Math.hypot(dx, dy, dz);
        if (dd > lim) { const s = lim / dd; x[i] = x[j] + dx * s; x[i + 1] = x[j + 1] + dy * s; x[i + 2] = x[j + 2] + dz * s; }
      }
    }
    // contacts
    const X = new THREE.Vector3(), P = new THREE.Vector3();
    for (let n = 0; n < N; n++) {
      if (!w[n]) continue; const s = n * 3;
      X.set(x[s], x[s + 1], x[s + 2]); P.set(p[s], p[s + 1], p[s + 2]);
      this.caps.collide(X, P, this.margin, this.friction);
      if (X.y < 0.012) { X.y = 0.012; P.x += (X.x - P.x) * 0.6; P.z += (X.z - P.z) * 0.6; }
      x[s] = X.x; x[s + 1] = X.y; x[s + 2] = X.z; p[s] = P.x; p[s + 1] = P.y; p[s + 2] = P.z;
    }
  }
  solve(C, k) {
    const x = this.x, w = this.w;
    for (let n = 0; n < C.length; n += 3) {
      const i = C[n] * 3, j = C[n + 1] * 3, L = C[n + 2];
      const wi = w[C[n]], wj = w[C[n + 1]], ws = wi + wj; if (!ws) continue;
      const dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], d = Math.hypot(dx, dy, dz); if (d < 1e-9) continue;
      const s = k * (d - L) / d / ws;
      x[i] += dx * s * wi; x[i + 1] += dy * s * wi; x[i + 2] += dz * s * wi;
      x[j] -= dx * s * wj; x[j + 1] -= dy * s * wj; x[j + 2] -= dz * s * wj;
    }
  }
  draw() {
    const a = this.geo.attributes.position.array, { cols, RC, rows, x } = this;
    for (let r = 0; r < rows; r++) for (let c = 0; c < RC; c++) { const s = (r * cols + (c % cols)) * 3, k = (r * RC + c) * 3; a[k] = x[s]; a[k + 1] = x[s + 1]; a[k + 2] = x[s + 2]; }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
  }
}

// a set of cloth pieces sharing one fixed clock (1/240 s steps)
export class ClothSet {
  constructor(parts, caps) { this.parts = parts; this.caps = caps; this.acc = 0; this.wind = new THREE.Vector3(); this.h = 1 / 240; }
  get meshes() { return this.parts.map(p => p.mesh); }
  advance(dt) {
    this.acc += dt; let n = 0;
    while (this.acc >= this.h && n < 40) { this.caps.update(); for (const p of this.parts) p.step(this.h, this.wind); this.acc -= this.h; n++; }
    if (n === 40) this.acc = 0;
  }
  draw() { for (const p of this.parts) p.draw(); }
  reset(x) { for (const p of this.parts) p.reset(x); }
}

// ---- the source knight's cloth: skirt, two ribbons, cape (shapes from test 2, sizes in metres for a 1.7 m body) ----
export function knightCloth5(rig, tex, blade) {
  const g = n => rig.g('mixamorig' + n);
  const caps = new Capsules();
  const hips = g('Hips'), fwd = () => _c.set(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  const f = k => () => fwd().clone().multiplyScalar(k);
  caps.bone(g('Hips'), g('Spine1'), 0.15, f(0.025));
  caps.bone(g('Spine1'), g('Spine2'), 0.145, f(0.025));
  caps.bone(g('Spine2'), g('Neck'), 0.125, f(0.015));
  caps.bone(g('Neck'), g('Head'), 0.06);
  caps.add((p, q) => { g('Head').getWorldPosition(p); g('HeadTop_End').getWorldPosition(q); p.lerp(q, 0.35); q.lerp(p, 0.3); }, 0.1);
  caps.bone(g('LeftUpLeg'), g('RightUpLeg'), 0.085, f(0.01));
  for (const s of ['Left', 'Right']) {
    caps.bone(g(s + 'UpLeg'), g(s + 'Leg'), 0.09); caps.bone(g(s + 'Leg'), g(s + 'Foot'), 0.068);
    caps.bone(g(s + 'Arm'), g(s + 'ForeArm'), 0.05); caps.bone(g(s + 'ForeArm'), g(s + 'Hand'), 0.042);
    caps.bone(g(s + 'Shoulder'), g(s + 'Arm'), 0.07);
  }
  if (blade) caps.add(blade, 0.03);
  // Skirt: hangs from under the belt to the ankles; flares; slit at the front over her left leg.
  const SC = 28, SR = 16, top = 1.0, bot = 0.12, cz = 0.025, a0 = Math.PI / 2 - 0.35;
  const skirt = new Cloth({ cols: SC, rows: SR, wrap: true, openFrom: 7, map: tex.skirt, caps, margin: 0.014, iters: 3, density: 0.5, cd: 0.9, bendStiff: 0.35, friction: 0.5,
    rest: (c, r) => { const t = r / (SR - 1), ang = a0 - (c / SC) * Math.PI * 2, rx = 0.14 + 0.16 * t, rz = 0.09 + 0.155 * t; return new THREE.Vector3(Math.cos(ang) * rx, top - (top - bot) * t, cz + Math.sin(ang) * rz); },
    pin: (c, r) => r === 0 ? hips : null, uv: (c, r) => [c / SC, 1 - r / (SR - 1)] });
  const ribbons = [-0.03, 0.035].map((x0, k) => new Cloth({ cols: 2, rows: 14, map: tex.ribbon, caps, margin: 0.03 + 0.004 * k, density: 0.9, cd: 0.5, bendStiff: 0.05, damping: 1.2, roughness: 0.5,
    rest: (c, r) => new THREE.Vector3(x0 + c * 0.032, 1.0 - r * (0.62 + 0.1 * k) / 13, 0.205 + 0.01 * r / 13), pin: (c, r) => r === 0 ? hips : null, uv: (c, r) => [c, 1 - r / 13] }));
  // Cape: over the shoulders and round the back of the neck, to the floor, flaring. It also slides over the skirt.
  const capeCaps = new Capsules(); capeCaps.list = caps.list.slice();
  const mid = (a, b, out) => out.copy(g(a).getWorldPosition(_a)).add(g(b).getWorldPosition(_b)).multiplyScalar(0.5);
  capeCaps.add((p, q) => { g('Hips').getWorldPosition(p); p.y -= 0.05; mid('LeftLeg', 'RightLeg', q); p.addScaledVector(fwd(), -0.01); q.addScaledVector(fwd(), -0.01); }, 0.225);
  capeCaps.add((p, q) => { mid('LeftLeg', 'RightLeg', p); mid('LeftFoot', 'RightFoot', q); q.y = Math.max(q.y, 0.25); }, 0.28);
  const CC = 18, CR = 22;
  const cape = new Cloth({ cols: CC, rows: CR, map: tex.cape, caps: capeCaps, margin: 0.018, density: 0.35, cd: 0.9, bendStiff: 0.45, friction: 0.35, alphaTest: 0.5, color: 0xf3f0ea, damping: 0.25, iters: 4,
    rest: (c, r) => { const t = r / (CR - 1), s = c / (CC - 1), ang = Math.PI * (0.06 + 0.88 * s), rx = 0.2 + 0.3 * t, rz = 0.12 + 0.12 * t; return new THREE.Vector3(Math.cos(ang) * rx, 1.38 - 1.3 * t, 0.02 - Math.sin(ang) * rz - 0.05 * t); },
    // pinned to the upper chest only: pinning the edges to the collarbones lifted them into a box fold whenever the arm rose
    pin: (c, r) => r <= 1 ? g('Spine2') : null,
    uv: (c, r) => [1 - c / (CC - 1), 1 - r / (CR - 1)] });
  // the cape is updated against its own list (which includes the shared body capsules)
  const set = new ClothSet([skirt, ...ribbons, cape], caps);
  const upd = set.caps.update.bind(set.caps);
  set.caps = { update() { upd(); for (const c of capeCaps.list.slice(caps.list.length)) { c.pp.copy(c.p); c.pq.copy(c.q); c.fn(c.p, c.q); } } };
  return set;
}
