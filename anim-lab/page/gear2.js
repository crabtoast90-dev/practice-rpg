// Test 2 gear: cloth that moves on its own (skirt, ribbons, cape) and a rigid sword on a hand socket.
// Recipe from Meng To's character-rig/assembly.md: pinned roots on animated bones, fixed-step Verlet with
// damped velocity and gravity, segment length and length-from-pin limits, contact with torso, hips and legs,
// pins reapplied every iteration, reset on teleport. All sizes in metres for a 1.7 m knight.
import * as THREE from 'three';

const B = n => 'mixamorig' + n;
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();

// Capsules between two bones (radius r, optional offset in the character's facing frame). Updated each step.
export function makeColliders(root) {
  const get = n => root.getObjectByName(B(n));
  const defs = [
    // [boneA, boneB, radius, push forward (z) of the line, from the body centre]
    ['Hips', 'Spine1', 0.155, 0.03],
    ['Spine1', 'Spine2', 0.15, 0.03],
    ['Spine2', 'Neck', 0.13, 0.02],
    ['LeftUpLeg', 'RightUpLeg', 0.085, 0.02],
    ['LeftUpLeg', 'LeftLeg', 0.08, 0.0],
    ['RightUpLeg', 'RightLeg', 0.08, 0.0],
    ['LeftLeg', 'LeftFoot', 0.06, 0.0],
    ['RightLeg', 'RightFoot', 0.06, 0.0],
    ['LeftArm', 'LeftForeArm', 0.06, 0.0],
    ['RightArm', 'RightForeArm', 0.06, 0.0],
  ];
  const caps = defs.map(([a, b, r, f]) => ({ a: get(a), b: get(b), r, f, p: new THREE.Vector3(), q: new THREE.Vector3() }));
  const extra = []; // capsules whose ends are computed each step: {fn(p,q), r}
  const hips = get('Hips');
  const fwd = new THREE.Vector3();
  return {
    caps,
    update() {
      // the character's forward direction: hips' facing projected flat
      fwd.set(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion())); fwd.y = 0; fwd.normalize();
      for (const c of caps) { if (c.fn) continue; c.a.getWorldPosition(c.p); c.b.getWorldPosition(c.q); c.p.addScaledVector(fwd, c.f); c.q.addScaledVector(fwd, c.f); }
      for (const c of extra) c.fn(c.p, c.q);
    },
    add(fn, r) { const c = { fn, r, p: new THREE.Vector3(), q: new THREE.Vector3() }; extra.push(c); caps.push(c); return c; },
    // a second set that shares these capsules and adds its own (the cape also slides over the skirt)
    with(more) { const base = this; return { update() { base.update(); for (const c of more) c.fn(c.p, c.q); }, push(p, m) { base.push(p, m); pushList(more, p, m); } }; },
    push(p, margin) { pushList(caps, p, margin); },
  };
}
function pushList(caps, p, margin) {
      for (const c of caps) {
        _a.subVectors(c.q, c.p); const L2 = _a.lengthSq();
        let t = L2 > 1e-8 ? _b.subVectors(p, c.p).dot(_a) / L2 : 0; t = Math.max(0, Math.min(1, t));
        _v.copy(c.p).addScaledVector(_a, t); _b.subVectors(p, _v); const d = _b.length(), R = c.r + margin;
        if (d < R) { if (d < 1e-6) _b.set(0, 0, -1); else _b.multiplyScalar(1 / d); p.copy(_v).addScaledVector(_b, R); }
      }
}

// A grid of particles. rest(c,r) gives the bind-pose position (character at origin, rest pose);
// pin(c,r) names the bone a particle is pinned to (or null). wrap: columns join round (skirt), except rows >= openFrom.
export class Cloth {
  constructor({ root, cols, rows, rest, pin, uv, map, colliders, wrap = false, openFrom = Infinity, color = 0xffffff,
    gravity = 9.8, damping = 0.985, drag = 1.2, margin = 0.012, iters = 10, stretch = 1.04, roughness = 0.85, normalMap = null }) {
    Object.assign(this, { root, cols, rows, wrap, openFrom, gravity, damping, drag, margin, iters, stretch, colliders });
    const N = cols * rows; this.N = N;
    this.p = Array.from({ length: N }, () => new THREE.Vector3());
    this.o = Array.from({ length: N }, () => new THREE.Vector3());
    this.restP = [];
    this.pins = []; // {i, bone, local}
    root.updateMatrixWorld(true);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = rest(c, r); this.restP.push(x.clone());
      const bn = pin(c, r);
      if (bn) { const bone = root.getObjectByName(B(bn)); this.pins.push({ i, bone, local: x.clone().applyMatrix4(_m.copy(bone.matrixWorld).invert()) }); }
    }
    this.pinned = new Uint8Array(N); for (const q of this.pins) this.pinned[q.i] = 1;
    // constraints: [i, j, restLength]
    const cons = [], add = (i, j) => cons.push([i, j, this.restP[i].distanceTo(this.restP[j])]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c + 1 < cols) add(i, i + 1); else if (wrap && r < openFrom) add(i, r * cols);
      if (r + 1 < rows) add(i, i + cols);
      if (r + 2 < rows) add(i, i + 2 * cols); // bend, vertical
      if (c + 2 < cols) add(i, i + 2); else if (wrap && r < openFrom) add(i, r * cols + (c + 2) % cols);
      if (r + 1 < rows && c + 1 < cols) { add(i, i + cols + 1); add(i + 1, i + cols); } // shear
    }
    this.cons = cons;
    // length-from-root limit: each particle stays within (path length down its column) * stretch of the top row
    this.colLen = Array.from({ length: N }, (_, i) => { const c = i % cols, r = (i / cols) | 0; let s = 0; for (let k = 1; k <= r; k++) s += this.restP[k * cols + c].distanceTo(this.restP[(k - 1) * cols + c]); return s; });
    // mesh: cols+1 render columns when wrapped (seam duplicate)
    const RC = wrap ? cols + 1 : cols; this.RC = RC;
    const pos = new Float32Array(RC * rows * 3), uvs = new Float32Array(RC * rows * 2), idx = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < RC; c++) { const k = r * RC + c; const [u, v] = uv(c, r); uvs[k * 2] = u; uvs[k * 2 + 1] = v; }
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < RC; c++) {
      if (wrap && c === RC - 2 && r >= openFrom - 1) continue; // the slit stays open
      const a = r * RC + c, b = a + 1, d = a + RC, e = d + 1; idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, color, roughness, metalness: 0, side: THREE.DoubleSide, normalMap }));
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.wind = new THREE.Vector3(); // air flowing past the knight (m/s), e.g. -forward * speed on the treadmill
    this.reset();
  }
  pinTarget(q, out) { return out.copy(q.local).applyMatrix4(q.bone.matrixWorld); }
  // put every particle where the bones say, with no velocity (spawn and teleport)
  reset() {
    this.root.updateMatrixWorld(true);
    // carry the rest shape along with the hips so a reset in any pose starts close
    const hips = this.root.getObjectByName(B('Hips'));
    const h0 = this._h0 || (this._h0 = { inv: null });
    if (!h0.inv) { h0.inv = hips.matrixWorld.clone().invert(); }
    _m.multiplyMatrices(hips.matrixWorld, h0.inv);
    for (let i = 0; i < this.N; i++) { this.p[i].copy(this.restP[i]).applyMatrix4(_m); this.o[i].copy(this.p[i]); }
    for (const q of this.pins) { this.pinTarget(q, this.p[q.i]); this.o[q.i].copy(this.p[q.i]); }
  }
  step(dt) {
    const { p, o, N } = this; this.colliders.update();
    const k = Math.exp(-this.drag * dt);
    for (let i = 0; i < N; i++) {
      if (this.pinned[i]) continue;
      // velocity relative to the air, damped toward the wind, plus gravity
      _v.subVectors(p[i], o[i]).multiplyScalar(this.damping);
      _a.copy(this.wind).multiplyScalar(dt); _v.sub(_a).multiplyScalar(k).add(_a);
      const sp = _v.length(), cap = 7 * dt; if (sp > cap) _v.multiplyScalar(cap / sp); // a hard cut can't fling the cloth
      o[i].copy(p[i]); p[i].add(_v); p[i].y -= this.gravity * dt * dt;
    }
    for (const q of this.pins) { o[q.i].copy(p[q.i]); this.pinTarget(q, p[q.i]); }
    const C = this.cons;
    for (let it = 0; it < this.iters; it++) {
      for (let n = 0; n < C.length; n++) {
        const [i, j, L] = C[n]; const a = p[i], b = p[j];
        _v.subVectors(b, a); const d = _v.length(); if (d < 1e-9) continue;
        const wi = this.pinned[i] ? 0 : 1, wj = this.pinned[j] ? 0 : 1, w = wi + wj; if (!w) continue;
        const diff = (d - L) / d / w; a.addScaledVector(_v, diff * wi); b.addScaledVector(_v, -diff * wj);
      }
      // length limits from the pinned top row, then contacts and ground
      for (let i = 0; i < N; i++) {
        if (this.pinned[i]) continue;
        const top = p[i % this.cols], lim = this.colLen[i] * this.stretch;
        _v.subVectors(p[i], top); const d = _v.length(); if (d > lim) p[i].copy(top).addScaledVector(_v, lim / d);
        this.colliders.push(p[i], this.margin);
        if (p[i].y < 0.01) p[i].y = 0.01;
      }
      for (const q of this.pins) this.pinTarget(q, p[q.i]);
    }
  }
  draw() {
    const a = this.geo.attributes.position.array, { cols, RC, rows } = this;
    for (let r = 0; r < rows; r++) for (let c = 0; c < RC; c++) { const s = this.p[r * cols + (c % cols)], k = (r * RC + c) * 3; a[k] = s.x; a[k + 1] = s.y; a[k + 2] = s.z; }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}

// --- the knight's three cloth pieces, sized from the body measurements (bind pose, facing +z, feet at y=0) ---
export function knightCloth(root, tex) {
  const colliders = makeColliders(root);
  // Skirt: hangs from just under the belt (y 0.99) to the ankles; flares; open slit at the front over her left leg.
  const SC = 28, SR = 16, top = 1.0, bot = 0.12, cz = 0.045;
  const slitCol = 0; // columns start at the slit (front-left, about 20 degrees left of centre)
  const a0 = Math.PI / 2 - 0.35; // angle of the slit, 0 = +x (her left)
  const skirt = new Cloth({
    root, colliders, cols: SC, rows: SR, wrap: true, openFrom: 7, map: tex.skirt, color: 0xffffff, margin: 0.014, iters: 12,
    rest: (c, r) => {
      const t = r / (SR - 1), ang = a0 - (c / SC) * Math.PI * 2;
      const rx = 0.15 + 0.15 * t, rz = 0.12 + 0.125 * t;
      return new THREE.Vector3(Math.cos(ang) * rx, top - (top - bot) * t, cz + Math.sin(ang) * rz);
    },
    pin: (c, r) => r === 0 ? 'Hips' : null,
    uv: (c, r) => [c / SC, 1 - r / (SR - 1)],
  });
  // Ribbons: two gold strips hanging from the front of the belt.
  const ribbons = [-0.03, 0.035].map((x0, k) => new Cloth({
    root, colliders, cols: 2, rows: 14, map: tex.ribbon, margin: 0.03 + 0.004 * k, iters: 10, drag: 1.8,
    rest: (c, r) => new THREE.Vector3(x0 + c * 0.032, 1.0 - r * (0.62 + 0.1 * k) / 13, 0.205 + 0.01 * r / 13),
    pin: (c, r) => r === 0 ? 'Hips' : null,
    uv: (c, r) => [c, 1 - r / 13], roughness: 0.5,
  }));
  // Cape: from the shoulders round the back of the neck, to the floor, flaring.
  const CC = 18, CR = 20;
  const g = n => root.getObjectByName(B(n)), w = new THREE.Vector3(), w2 = new THREE.Vector3();
  const mid = (a, b, out) => out.copy(g(a).getWorldPosition(w)).add(g(b).getWorldPosition(w2)).multiplyScalar(0.5);
  const skirtShape = [
    { fn: (p, q) => { g('Hips').getWorldPosition(p); p.y -= 0.05; mid('LeftLeg', 'RightLeg', q); }, r: 0.2, p: new THREE.Vector3(), q: new THREE.Vector3() },
    { fn: (p, q) => { mid('LeftLeg', 'RightLeg', p); mid('LeftFoot', 'RightFoot', q); q.y = Math.max(q.y, 0.25); }, r: 0.26, p: new THREE.Vector3(), q: new THREE.Vector3() },
  ];
  const cape = new Cloth({
    root, colliders: colliders.with(skirtShape), cols: CC, rows: CR, map: tex.cape, margin: 0.018, iters: 12, drag: 1.4,
    rest: (c, r) => {
      const t = r / (CR - 1), s = c / (CC - 1); const ang = Math.PI * (0.06 + 0.88 * s); // her left shoulder round the back to her right
      const rx = 0.2 + 0.3 * t, rz = 0.12 + 0.12 * t;
      return new THREE.Vector3(Math.cos(ang) * rx, 1.38 - 1.3 * t, 0.02 - Math.sin(ang) * rz - 0.05 * t);
    },
    pin: (c, r) => r === 0 ? (c < 4 ? 'LeftShoulder' : c > CC - 5 ? 'RightShoulder' : 'Spine2') : (r === 1 && (c < 2 || c > CC - 3) ? (c < 2 ? 'LeftShoulder' : 'RightShoulder') : null),
    uv: (c, r) => [1 - c / (CC - 1), 1 - r / (CR - 1)],
  });
  const parts = [skirt, ...ribbons, cape];
  return {
    parts, colliders,
    meshes: parts.map(p => p.mesh),
    setWind(v) { for (const p of parts) p.wind.copy(v); },
    reset() { for (const p of parts) p.reset(); },
    // fixed step 1/120 s
    advance(dt) { this.acc = (this.acc || 0) + dt; let n = 0; while (this.acc >= 1 / 120 && n < 12) { for (const p of parts) p.step(1 / 120); this.acc -= 1 / 120; n++; } if (n === 12) this.acc = 0; },
    draw() { for (const p of parts) p.draw(); },
  };
}

// --- sword on the right hand ---
// The grip frame is measured from the hand bones each frame: blade along the thumb side of the fist,
// centred in the palm. Fingers are curled round the grip by a pose layer after the clip.
export function makeSwordSocket(root) {
  const g = n => root.getObjectByName(B(n));
  const hand = g('RightHand'), mid = g('RightHandMiddle1'), idx = g('RightHandIndex1'), pinky = g('RightHandPinky1'), thumb = g('RightHandThumb1');
  const H = new THREE.Vector3(), M = new THREE.Vector3(), I = new THREE.Vector3(), P = new THREE.Vector3(), T = new THREE.Vector3();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4();
  // finger curl: per finger bone, a local axis computed once in the bind pose
  const fingers = [];
  root.updateMatrixWorld(true);
  hand.getWorldPosition(H); mid.getWorldPosition(M); idx.getWorldPosition(I); pinky.getWorldPosition(P);
  const across = new THREE.Vector3().subVectors(I, P).normalize(); // pinky -> index
  const along = new THREE.Vector3().subVectors(M, H).normalize();   // wrist -> knuckles
  for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (let k = 1; k <= 3; k++) {
    const bone = g(`RightHand${f}${k}`); if (!bone) continue;
    const ax = f === 'Thumb' ? along.clone() : across.clone(); // curl about the knuckle line
    const qw = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    fingers.push({ bone, axis: ax.applyQuaternion(qw).normalize(), thumb: f === 'Thumb', k });
  }
  return {
    curl: 1, sign: 1,
    // after the mixer: curl the fingers round the grip
    pose() {
      for (const f of fingers) {
        const a = this.sign * this.curl * (f.thumb ? 0.5 : (f.k === 1 ? 1.25 : 1.35));
        f.bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(f.axis, a));
      }
    },
    // carry layer: turn the wrist so the blade points along dir (world), by weight 0..1. For clips made for empty hands.
    carry(weight, dir) {
      if (weight <= 0.001) return;
      this.frame(_m); const y = new THREE.Vector3().setFromMatrixColumn(_m, 1);
      const q = new THREE.Quaternion().setFromUnitVectors(y, dir.clone().normalize());
      q.slerp(new THREE.Quaternion(), 1 - weight);
      const hw = hand.getWorldQuaternion(new THREE.Quaternion()), pw = hand.parent.getWorldQuaternion(new THREE.Quaternion());
      hand.quaternion.copy(pw.invert().multiply(q.multiply(hw)));
      hand.updateMatrixWorld(true);
    },
    // world matrix of the grip: Y = blade direction (out of the thumb side), X = across the palm, Z = out of the palm
    frame(out) {
      hand.getWorldPosition(H); mid.getWorldPosition(M); idx.getWorldPosition(I); pinky.getWorldPosition(P); thumb.getWorldPosition(T);
      X.subVectors(M, H).normalize();                    // wrist to knuckles
      Y.subVectors(I, P).normalize();                    // pinky side to index side: the blade comes out here
      Y.addScaledVector(X, -Y.dot(X)).normalize();
      Z.crossVectors(X, Y).normalize();
      basis.makeBasis(X, Y, Z);
      const c = H.clone().addScaledVector(X, 0.075).addScaledVector(Z, this.palm ?? -0.02);
      return out.copy(basis).setPosition(c);
    },
  };
}
