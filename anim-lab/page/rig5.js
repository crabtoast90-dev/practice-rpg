// Test 5: rig helpers shared by both bodies. Humanoid descriptors, two-bone IK, pose buffers,
// retargeting from the source knight (Mixamo names, A-pose) onto any humanoid by matched bone segments.
import * as THREE from 'three';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), _q3 = Q(), _qs = Q();

// --- descriptors: which bone is which on each rig ---
export const MIXAMO = {
  hips: 'mixamorigHips', spine: ['mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2'], neck: 'mixamorigNeck', head: 'mixamorigHead',
  clavL: 'mixamorigLeftShoulder', clavR: 'mixamorigRightShoulder',
  armL: ['mixamorigLeftArm', 'mixamorigLeftForeArm', 'mixamorigLeftHand'], armR: ['mixamorigRightArm', 'mixamorigRightForeArm', 'mixamorigRightHand'],
  legL: ['mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'mixamorigLeftToeBase'], legR: ['mixamorigRightUpLeg', 'mixamorigRightLeg', 'mixamorigRightFoot', 'mixamorigRightToeBase'],
  knuckL: 'mixamorigLeftHandMiddle1', knuckR: 'mixamorigRightHandMiddle1',
};
export const KAYKIT = {
  hips: 'hips', spine: ['spine', 'chest'], neck: null, head: 'head', clavL: null, clavR: null,
  armL: ['upperarml', 'lowerarml', 'wristl'], armR: ['upperarmr', 'lowerarmr', 'wristr'],
  legL: ['upperlegl', 'lowerlegl', 'footl', 'toesl'], legR: ['upperlegr', 'lowerlegr', 'footr', 'toesr'],
  knuckL: 'handslotl', knuckR: 'handslotr',
};
// target bone -> source bone whose world rotation change it copies
export const KAYKIT_FROM_MIXAMO = {
  hips: 'mixamorigHips', spine: 'mixamorigSpine1', chest: 'mixamorigSpine2', head: 'mixamorigHead',
  upperarml: 'mixamorigLeftArm', lowerarml: 'mixamorigLeftForeArm', wristl: 'mixamorigLeftHand',
  upperarmr: 'mixamorigRightArm', lowerarmr: 'mixamorigRightForeArm', wristr: 'mixamorigRightHand',
  upperlegl: 'mixamorigLeftUpLeg', lowerlegl: 'mixamorigLeftLeg', footl: 'mixamorigLeftFoot', toesl: 'mixamorigLeftToeBase',
  upperlegr: 'mixamorigRightUpLeg', lowerlegr: 'mixamorigRightLeg', footr: 'mixamorigRightFoot', toesr: 'mixamorigRightToeBase',
};

export class Rig {
  constructor(root, desc) {
    this.root = root; this.desc = desc;
    this.bones = []; root.traverse(o => { if (o.isBone) this.bones.push(o); });
    this.by = Object.fromEntries(this.bones.map(b => [b.name, b]));
    this.g = n => this.by[n];
    root.updateMatrixWorld(true);
    this.restLocal = new Map(this.bones.map(b => [b.name, b.quaternion.clone()]));
    this.restPos = new Map(this.bones.map(b => [b.name, b.position.clone()]));
    this.restWorld = new Map(this.bones.map(b => [b.name, b.getWorldQuaternion(Q())]));
    this.restWorldPos = new Map(this.bones.map(b => [b.name, b.getWorldPosition(V())]));
    const P = n => this.restWorldPos.get(n);
    const L = desc.legL; this.legLen = P(L[0]).distanceTo(P(L[1])) + P(L[1]).distanceTo(P(L[2]));
    this.hipH = P(desc.hips).y; this.ankleH = P(L[2]).y;
    const A = desc.armL; this.armLen = P(A[0]).distanceTo(P(A[1])) + P(A[1]).distanceTo(P(A[2]));
  }
  reset() { for (const b of this.bones) { b.quaternion.copy(this.restLocal.get(b.name)); b.position.copy(this.restPos.get(b.name)); } }
  // world <-> local rotation helpers (matrices must be current)
  setWorldQuat(bone, qw) { bone.parent.getWorldQuaternion(_qs); bone.quaternion.copy(_qs.invert().multiply(qw)); bone.updateMatrixWorld(true); }
  wq(bone, out = Q()) { return bone.getWorldQuaternion(out); }
  wp(bone, out = V()) { return bone.getWorldPosition(out); }
}

// --- pose buffers: local quaternions by bone name + hips position (in the rig's own space) ---
export class Pose {
  constructor(names) { this.names = names; this.q = names.map(() => Q()); this.hp = V(); this.idx = new Map(names.map((n, i) => [n, i])); }
  static fromRig(rig) { const p = new Pose(rig.bones.map(b => b.name)); p.read(rig); return p; }
  read(rig) { this.names.forEach((n, i) => this.q[i].copy(rig.by[n].quaternion)); this.hp.copy(rig.by[rig.desc.hips].position); return this; }
  write(rig) { this.names.forEach((n, i) => rig.by[n].quaternion.copy(this.q[i])); rig.by[rig.desc.hips].position.copy(this.hp); }
  copy(o) { for (let i = 0; i < this.q.length; i++) this.q[i].copy(o.q[i]); this.hp.copy(o.hp); return this; }
  lerp(o, w) { if (w <= 0) return this; for (let i = 0; i < this.q.length; i++) this.q[i].slerp(o.q[i], w); this.hp.lerp(o.hp, w); return this; }
  get(n) { return this.q[this.idx.get(n)]; }
}

// --- two-bone IK: put c at target, bend plane through pole. Keeps the end bone's world rotation if keepEnd. ---
export function twoBoneIK(rig, a, b, c, target, pole, weight = 1, keepEnd = null) {
  if (weight <= 0) return;
  const A = rig.wp(a, V()), B = rig.wp(b, V()), C = rig.wp(c, V());
  const endW = keepEnd || rig.wq(c, Q());
  const T = _e.copy(C).lerp(target, weight);
  const la = A.distanceTo(B), lb = B.distanceTo(C);
  const at = _a.subVectors(T, A); let d = at.length();
  d = Math.min(Math.max(d, Math.abs(la - lb) + 1e-4), la + lb - 1e-4); at.normalize();
  const n = _b.subVectors(pole, A).cross(at); if (n.lengthSq() < 1e-10) n.subVectors(B, A).cross(at); n.normalize();
  const perp = _c.crossVectors(n, at).normalize(); // in the plane, toward the pole side
  const cosA = (la * la + d * d - lb * lb) / (2 * la * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const Bn = _d.copy(A).addScaledVector(at, la * cosA).addScaledVector(perp, la * sinA);
  // rotate a so b moves from B to Bn
  rotateBoneToward(rig, a, B.clone().sub(A).normalize(), Bn.clone().sub(A).normalize());
  const B2 = rig.wp(b, V()), C2 = rig.wp(c, V());
  const Tt = A.clone().addScaledVector(at, d);
  rotateBoneToward(rig, b, C2.sub(B2).normalize(), Tt.sub(B2).normalize());
  rig.setWorldQuat(c, endW);
}
export function rotateBoneToward(rig, bone, from, to) {
  _q.setFromUnitVectors(from, to); const w = rig.wq(bone, _q2); rig.setWorldQuat(bone, _q3.copy(_q).multiply(w));
}

// --- retarget: target rig copies each mapped source bone's world rotation change from a matched calibration pose ---
// Calibration: the target's rest pose with each mapped segment swung to point like the source's rest segment.
export class Retarget {
  constructor(src, dst, map) {
    this.src = src; this.dst = dst; this.map = map;
    dst.reset(); dst.root.updateMatrixWorld(true);
    // child joint used for each target bone's direction (its first mapped child, or first child bone)
    const childOf = b => b.children.find(c => c.isBone && map[c.name]) || b.children.find(c => c.isBone);
    const srcChild = n => { const b = src.by[n]; const tgtChild = childOf(dst.by[Object.keys(map).find(k => map[k] === n)]); return tgtChild && map[tgtChild.name] ? src.by[map[tgtChild.name]] : b.children.find(c => c.isBone); };
    this.order = dst.bones.filter(b => map[b.name]); // traversal order = parents first
    const skipSwing = new Set([dst.desc.hips, ...dst.desc.spine, dst.desc.head]);
    for (const b of this.order) {
      const tc = childOf(b), sn = map[b.name], sc = srcChild(sn);
      if (!tc || !sc || skipSwing.has(b.name)) continue;
      const td = rig_dir(dst, b, tc), sd = src.restWorldPos.get(sc.name).clone().sub(src.restWorldPos.get(sn)).normalize();
      _q.setFromUnitVectors(td, sd); dst.setWorldQuat(b, _q.multiply(dst.wq(b, Q())));
    }
    dst.root.updateMatrixWorld(true);
    this.cal = new Map(this.order.map(b => [b.name, dst.wq(b, Q())]));
    this.calPose = Pose.fromRig(dst);
    this.legRatio = dst.legLen / src.legLen;
    dst.reset(); dst.root.updateMatrixWorld(true);
  }
  // src rig must be posed (matrices current). Writes dst bones.
  apply() {
    const { src, dst, map } = this;
    this.calPose.write(dst);
    const sh = src.by[src.desc.hips], dh = dst.by[dst.desc.hips];
    const d = _a.copy(sh.position).sub(src.restPos.get(src.desc.hips));
    // hips: source hips' change, in the target hips' parent space (both parents are unrotated roots here)
    dh.position.copy(dst.restPos.get(dst.desc.hips)).addScaledVector(d, this.legRatio / (dh.parent.getWorldScale(_b).x / sh.parent.getWorldScale(_c).x));
    dst.root.updateMatrixWorld(true);
    for (const b of this.order) {
      const s = src.by[map[b.name]];
      const w = src.wq(s, _q).multiply(_q2.copy(src.restWorld.get(s.name)).invert()).multiply(this.cal.get(b.name));
      // world rotations are measured in each root's space: remove the roots' own rotations
      dst.setWorldQuat(b, w);
    }
  }
}
function rig_dir(rig, a, b) { return rig.wp(b, V()).sub(rig.wp(a, V())).normalize(); }

// smooth step helpers
export const clamp01 = x => Math.max(0, Math.min(1, x));
export const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const smoother = x => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };

// Joint tearing fix: smooth the auto-rig's skin weights across the mesh surface around the big joints
// (shoulders, elbows, hips, knees), leaving hands, fingers and head alone. Vertices at the same spot are welded for adjacency.
export function smoothSkinWeights(mesh, allow, iters = 5, mix = 0.5) {
  const g = mesh.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, N = P.count;
  const names = mesh.skeleton.bones.map(b => b.name), ok = names.map(n => allow(n));
  const key = i => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
  const weld = new Map(), rep = new Int32Array(N);
  for (let i = 0; i < N; i++) { const k = key(i); if (!weld.has(k)) weld.set(k, i); rep[i] = weld.get(k); }
  const nb = new Map(); const idx = g.index.array;
  const link = (a, b) => { a = rep[a]; b = rep[b]; if (a === b) return; (nb.get(a) || nb.set(a, new Set()).get(a)).add(b); };
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; link(a, b); link(b, a); link(b, c); link(c, b); link(a, c); link(c, a); }
  const NB = names.length; let W = new Float32Array(N * NB);
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) W[rep[i] * NB + SI.getComponent(i, k)] += i === rep[i] ? SW.getComponent(i, k) : 0;
  // only vertices whose weights are entirely on allowed bones take part
  const act = new Uint8Array(N); let nAct = 0;
  for (const i of nb.keys()) { let good = true; for (let b = 0; b < NB; b++) if (W[i * NB + b] > 0.01 && !ok[b]) { good = false; break; } if (good) { act[i] = 1; nAct++; } }
  for (let it = 0; it < iters; it++) {
    const W2 = W.slice();
    for (const [i, s] of nb) { if (!act[i]) continue; const o = i * NB; for (let b = 0; b < NB; b++) { let sum = 0; for (const j of s) sum += W[j * NB + b]; W2[o + b] = W[o + b] * (1 - mix) + mix * sum / s.size; } }
    W = W2;
  }
  for (let i = 0; i < N; i++) {
    const r = rep[i]; if (!act[r]) continue; const o = r * NB;
    const top = []; for (let b = 0; b < NB; b++) if (W[o + b] > 1e-4) top.push([W[o + b], b]);
    top.sort((x, y) => y[0] - x[0]); const t4 = top.slice(0, 4); const s = t4.reduce((a, x) => a + x[0], 0) || 1;
    for (let k = 0; k < 4; k++) { SI.setComponent(i, k, t4[k] ? t4[k][1] : 0); SW.setComponent(i, k, t4[k] ? t4[k][0] / s : 0); }
  }
  SI.needsUpdate = SW.needsUpdate = true;
  return nAct;
}
