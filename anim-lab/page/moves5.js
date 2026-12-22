// Test 5: the three moves on the source knight (Mixamo skeleton, faces +z, metres, feet at y=0).
// attack: the test 4 video fit, rebuilt from cleaned key poses (no frame-to-frame noise), feet locked, both hands on the grip.
// idle:   the attack's first pose, breathing and shifting weight, feet locked.
// walk:   a gait built from footsteps (start, steady steps, stop), sword carried low in the right hand.
// Each move writes the source rig's pose and returns where each foot must be (world, holder space) and the grip weights.
import * as THREE from 'three';
import { Pose, twoBoneIK, smooth, smoother, clamp01 } from './rig5.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _v = V(), _w = V(), _q = Q(), _e = new THREE.Euler();
const FPS = 24;

// ---- sample a fitted clip (three.js AnimationClip JSON) into per-frame poses on the rig ----
export function sampleClip(rig, clipJson, n) {
  const clip = THREE.AnimationClip.parse(clipJson);
  const mixer = new THREE.AnimationMixer(rig.root); const act = mixer.clipAction(clip); act.play();
  const frames = [];
  for (let f = 0; f < n; f++) { mixer.setTime(f / FPS); frames.push(Pose.fromRig(rig)); }
  act.stop(); mixer.uncacheRoot(rig.root); rig.reset();
  // keep each bone's quaternion on one hemisphere through time
  for (let f = 1; f < n; f++) frames[f].q.forEach((q, i) => { if (q.dot(frames[f - 1].q[i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); });
  return frames;
}

// ---- key poses: each key is a Gaussian-weighted average of the frames round it (sigma in frames) ----
function keyAt(frames, f, sigma) {
  const p = new Pose(frames[0].names); const r = Math.ceil(sigma * 2.5);
  const acc = frames[0].q.map(() => new THREE.Vector4()); let W = 0; const hp = V();
  for (let k = -r; k <= r; k++) {
    const j = Math.min(frames.length - 1, Math.max(0, f + k)); const w = sigma < 0.3 ? (k === 0 ? 1 : 0) : Math.exp(-k * k / (2 * sigma * sigma));
    frames[j].q.forEach((q, i) => { acc[i].x += q.x * w; acc[i].y += q.y * w; acc[i].z += q.z * w; acc[i].w += q.w * w; });
    hp.addScaledVector(frames[j].hp, w); W += w;
  }
  p.q.forEach((q, i) => q.set(acc[i].x, acc[i].y, acc[i].z, acc[i].w).normalize()); p.hp.copy(hp.multiplyScalar(1 / W));
  return p;
}
// cubic Hermite through keys (times in seconds), Catmull-Rom tangents scaled by tension, quaternions component-wise then normalised
export class KeyTrack {
  constructor(keys, times, tension = 0.85) { this.k = keys; this.t = times; this.ten = tension; }
  sample(t, out) {
    const { k, t: T } = this; const n = T.length;
    if (t <= T[0]) return out.copy(k[0]); if (t >= T[n - 1]) return out.copy(k[n - 1]);
    let i = 0; while (T[i + 1] < t) i++;
    const t0 = T[i], t1 = T[i + 1], h = t1 - t0, s = (t - t0) / h;
    const h00 = 2 * s * s * s - 3 * s * s + 1, h10 = s * s * s - 2 * s * s + s, h01 = -2 * s * s * s + 3 * s * s, h11 = s * s * s - s * s;
    const im = Math.max(0, i - 1), ip = Math.min(n - 1, i + 2);
    const P0 = k[i], P1 = k[i + 1], Pm = k[im], Pp = k[ip];
    const tm = T[im], tp = T[ip];
    const m = (A, B, ta, tb) => (tb > ta ? 1 / (tb - ta) : 0);
    const m0s = this.ten * h * m(Pm, P1, tm, t1), m1s = this.ten * h * m(P0, Pp, t0, tp);
    for (let b = 0; b < out.q.length; b++) {
      const a = P0.q[b], c = P1.q[b], am = Pm.q[b], cp = Pp.q[b];
      const comp = (x0, x1, xm, xp) => h00 * x0 + h10 * (x1 - xm) * m0s + h01 * x1 + h11 * (xp - x0) * m1s;
      out.q[b].set(comp(a.x, c.x, am.x, cp.x), comp(a.y, c.y, am.y, cp.y), comp(a.z, c.z, am.z, cp.z), comp(a.w, c.w, am.w, cp.w)).normalize();
    }
    const H = (x0, x1, xm, xp) => h00 * x0 + h10 * (x1 - xm) * m0s + h01 * x1 + h11 * (xp - x0) * m1s;
    out.hp.set(H(P0.hp.x, P1.hp.x, Pm.hp.x, Pp.hp.x), H(P0.hp.y, P1.hp.y, Pm.hp.y, Pp.hp.y), H(P0.hp.z, P1.hp.z, Pm.hp.z, Pp.hp.z));
    return out;
  }
}

// ---- foot geometry measured on the rig (rest pose): ankle height, heel and toe pivots relative to the ankle ----
export function footGeom(rig) {
  const d = rig.desc, P = n => rig.restWorldPos.get(n);
  const mk = (leg) => { const ank = P(leg[2]), toe = P(leg[3]); return { ankH: ank.y, toeFwd: toe.z - ank.z + 0.04 * rig.legLen / 0.86, heelBack: 0.05 * rig.legLen / 0.86, side: ank.x }; };
  return { L: mk(d.legL), R: mk(d.legR) };
}

// ---- grip: the sword frame on the right hand, and where the left hand goes on it ----
// gripFrame(out): world matrix, Y along the blade, origin in the middle of the right fist.
export class Grip {
  constructor(rig, gripFrame, opts = {}) {
    this.rig = rig; this.frame = gripFrame; this.below = opts.below ?? 0.095; // left fist centre, this far toward the pommel
    const d = rig.desc, g = n => rig.g(n);
    this.hand = g(d.armL[2]); this.fore = g(d.armL[1]); this.upper = g(d.armL[0]);
    this.palm = opts.palmL; // function(rig) -> left palm centre (world)
    this.rel = null; // left hand rotation relative to the grip frame, captured once
    this.M = new THREE.Matrix4(); this.Mi = new THREE.Matrix4();
  }
  // capture the left hand's rotation relative to the grip frame from the current pose
  capture(qWorld) { this.frame(this.M); const gq = Q().setFromRotationMatrix(this.M); this.rel = gq.invert().multiply(qWorld || this.rig.wq(this.hand, Q())); }
  // put the left fist on the grip by weight w (0 = leave the arm alone)
  apply(w, pole) {
    if (w <= 0.001) return;
    const rig = this.rig; this.frame(this.M);
    const Y = V().setFromMatrixColumn(this.M, 1).normalize(), O = V().setFromMatrixPosition(this.M);
    const gq = Q().setFromRotationMatrix(this.M); const want = gq.multiply(this.rel);
    const cur = rig.wq(this.hand, Q()); const qT = cur.clone().slerp(want, w);
    // wrist target so the palm centre lands on the grip point
    const gp = O.clone().addScaledVector(Y, -this.below);
    const handPos = rig.wp(this.hand, V()); const palmNow = this.palm(rig);
    const off = palmNow.sub(handPos).applyQuaternion(cur.clone().invert()).applyQuaternion(qT); // palm offset, turned to the new rotation
    const wristT = gp.sub(off); const target = handPos.clone().lerp(wristT, w);
    twoBoneIK(rig, this.upper, this.fore, this.hand, target, pole, 1, qT);
  }
}

// ---- the source knight's moves ----
export function buildMoves(rig, fitFrames, opts) {
  const d = rig.desc, g = n => rig.g(n);
  const names = rig.bones.map(b => b.name);
  // ---------- ATTACK: keys from the fit ----------
  // key frames (24 fps): sparse in the slow parts, dense through the downswing (50-62) so the strike keeps its snap.
  // (frame 58 of the fit has the blade flipped; keys skip it)
  const keyF = [0, 6, 12, 18, 24, 30, 36, 42, 47, 51, 54, 57, 60, 62, 65, 69, 74, 80, 86, 92, 98, 104, 110, 116, 119];
  const sig = f => (f >= 50 && f <= 63 ? 0.6 : f >= 44 && f <= 70 ? 1.4 : 2.6);
  const keys = keyF.map(f => keyAt(fitFrames, f, sig(f)));
  // the last key is the first: the attack ends where idle begins
  keys[keys.length - 1].copy(keys[0]);
  const track = new KeyTrack(keys, keyF.map(f => f / FPS), 0.8);
  const attackDur = 119 / FPS, hitT = 60 / FPS;
  const start = keys[0];

  // foot plants for the attack (fit contacts): left planted throughout; right planted 0-49, 59-91, 103-119
  const tmp = new Pose(names);
  const footAt = (t, leg) => { track.sample(t, tmp); tmp.write(rig); rig.root.updateMatrixWorld(true); return { p: rig.wp(g(leg[2]), V()), q: rig.wq(g(leg[2]), Q()) }; };
  const plantsR = [[0, 49], [59, 91], [103, 119]].map(([a, b]) => { const s = footAt(a / FPS, d.legR); return { a: a / FPS, b: b / FPS, ...s }; });
  // the first and last plants are the idle stance
  const stanceL = footAt(0, d.legL), stanceR = plantsR[0];
  plantsR[2].p.copy(stanceR.p); plantsR[2].q.copy(stanceR.q);
  // the fit's legs are lost under the skirt through the strike (feet float 50-70 cm up): the lunge step is authored.
  // right foot steps 40 cm forward and a little out, toes turned out slightly.
  const lunge = opts?.lunge ?? new THREE.Vector3(-0.03, 0, 0.40);
  plantsR[1].p.copy(stanceR.p).add(lunge); plantsR[1].q.copy(stanceR.q).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.12));
  const legBones = [...d.legL, ...d.legR];
  rig.reset(); rig.root.updateMatrixWorld(true);

  const restHipsY = start.hp.y;
  return {
    names, start, track, attackDur, hitT, stanceL, stanceR, plantsR, keyF,
    // pose the rig for the attack at time t; returns foot targets
    attack(t, out) {
      track.sample(t, out);
      for (const n of legBones) out.get(n).copy(start.get(n)); // legs come from IK onto the plants
      // right foot: planted windows hold their spot; between, swing from one plant to the next with a lift
      let R;
      const pr = plantsR.find(p => t >= p.a && t <= p.b);
      if (pr) R = { p: pr.p, q: pr.q, w: 1 };
      else {
        const i = plantsR.findIndex(p => p.a > t), A = plantsR[i - 1], B = plantsR[i];
        const s = smoother((t - A.b) / (B.a - A.b));
        const p = A.p.clone().lerp(B.p, s); p.y += Math.sin(Math.PI * s) * 0.06;
        R = { p, q: A.q.clone().slerp(B.q, s), w: 1 };
      }
      return { L: { p: stanceL.p, q: stanceL.q, w: 1 }, R };
    },
    // left hand on the grip: off at rest, joins as the hands come together (0.55-0.85 s), leaves on the way back down (4.2-4.5 s)
    gripW(t) { return smooth((t - 0.5) / 0.4) * (1 - smooth((t - 4.15) / 0.35)); },
    // ---------- IDLE: the start pose breathing ----------
    idle(t, out) {
      out.copy(start);
      const br = Math.sin(t * 2 * Math.PI / 3.6), sway = Math.sin(t * 2 * Math.PI / 7.2 + 0.6), slow = Math.sin(t * 2 * Math.PI / 11 + 1.3);
      out.hp.y = restHipsY - 0.006 - 0.004 * br; out.hp.x += 0.012 * sway; out.hp.z += 0.004 * slow;
      const add = (n, x, y, z) => { const q = out.get(n); if (q) q.multiply(_q.setFromEuler(_e.set(x, y, z))); };
      add(d.spine[1], 0.012 * br, 0.01 * slow, -0.01 * sway);
      add(d.spine[2], 0.016 * br, 0.008 * slow, -0.008 * sway);
      add(d.clavL, 0, 0, 0.012 * br); add(d.clavR, 0, 0, -0.012 * br);
      add(d.head, -0.02 * br + 0.01 * slow, -0.03 * slow, 0.015 * sway);
      add(d.armL[0], 0.02 * slow, 0, 0.01 * br); add(d.armR[0], -0.015 * slow, 0, -0.01 * br);
      return { L: { p: stanceL.p, q: stanceL.q, w: 1 }, R: { p: stanceR.p, q: stanceR.q, w: 1 } };
    },
  };
}

// ---------- WALK: footsteps from a speed profile ----------
// plan(duration): speed ramps up over the first step, holds, ramps down to a stop in the stance the idle uses.
export function buildWalk(rig, M, opts = {}) {
  const d = rig.desc, g = n => rig.g(n);
  const T = opts.step ?? 0.56;              // seconds per step (cadence ~107 steps/min: a deliberate walk in armour)
  const vMax = opts.speed ?? 1.15;          // m/s at full stride for a 1.7 m body (step 0.64 m)
  const scale = rig.legLen / 0.86;
  const v = vMax * scale;
  const walkT = opts.walkT ?? 4.0;          // time spent walking before the stop begins
  // stance offsets (relative to the hips' ground point) from the idle
  const hip0 = M.start.hp.clone();
  const offL = M.stanceL.p.clone().sub(hip0).setY(0), offR = M.stanceR.p.clone().sub(hip0).setY(0);
  const width = 0.5 * (offL.x - offR.x); // half stance width
  const walkOffL = new THREE.Vector3(Math.min(width, 0.105 * scale), 0, 0), walkOffR = new THREE.Vector3(-Math.min(width, 0.105 * scale), 0, 0);
  // speed profile: 0 for 0.3 s, ramps over 0.7 s, holds, ramps down over the last 2 steps
  const t0 = 0.35, tUp = 0.75, tDown = 1.0;
  const speed = t => t < t0 ? 0 : t < t0 + tUp ? v * smooth((t - t0) / tUp) : t < t0 + walkT ? v : v * (1 - smooth((t - t0 - walkT) / tDown));
  const dz = 1 / 240; const Z = [0]; const tEnd = t0 + walkT + tDown + 1.2;
  for (let t = 0; t < tEnd; t += dz) Z.push(Z.at(-1) + speed(t) * dz);
  const hipZ = t => { const f = t / dz, i = Math.min(Z.length - 2, Math.max(0, Math.floor(f))); return Z[i] + (Z[i + 1] - Z[i]) * (f - i); };
  const zStop = Z.at(-1);
  // footsteps: right foot steps first at t0. Step k (k=0,1,...) lifts at t0+k*T, lands at t0+k*T+swing.
  const swing = 0.42 * 2 * T;               // 40-ish % of the cycle in the air
  const steps = []; const feet = { L: [], R: [] };
  feet.L.push({ t: -1, z: offL.z, x: offL.x }); feet.R.push({ t: -1, z: offR.z, x: offR.x });
  for (let k = 0; ; k++) {
    const side = k % 2 === 0 ? 'R' : 'L';
    const lift = t0 + k * T, land = lift + swing;
    const stopping = hipZ(land + 0.6) >= zStop - 1e-3 || land > t0 + walkT + tDown;
    // lands ahead of the hips by half a step (at the speed it will be walking), or beside the other foot when stopping
    const lead = speed(land) * T * 0.5;
    const off = stopping ? (side === 'L' ? offL : offR) : (side === 'L' ? walkOffL : walkOffR);
    const z = (stopping ? zStop : hipZ(land) + lead) + off.z;
    const prev = feet[side].at(-1);
    steps.push({ side, lift, land, from: prev, to: { t: land, z, x: off.x } }); feet[side].push({ t: land, z, x: off.x });
    if (stopping) { // the other foot also settles if it is not already in stance
      const o = side === 'L' ? 'R' : 'L', oo = o === 'L' ? offL : offR, op = feet[o].at(-1);
      if (Math.abs(op.z - (zStop + oo.z)) > 0.01 || Math.abs(op.x - oo.x) > 0.01) { const l2 = lift + T, la2 = l2 + swing; steps.push({ side: o, lift: l2, land: la2, from: op, to: { t: la2, z: zStop + oo.z, x: oo.x } }); feet[o].push({ t: la2, z: zStop + oo.z, x: oo.x }); }
      break;
    }
  }
  const dur = Math.max(...steps.map(s => s.land)) + 0.8;
  const ankH = M.stanceL.p.y;
  const RP = n => rig.restWorldPos.get(n);
  const toeV = RP(d.legL[3]).clone().sub(RP(d.legL[2])); // ankle -> toe joint, rest
  const toeY = RP(d.legL[3]).y, toeD = Math.hypot(toeV.x, toeV.z);
  const X = new THREE.Vector3(1, 0, 0);
  // ankle position for a foot pitched by `pitch` about a pivot on the ground: toe joint (pitch>0) or heel (pitch<0)
  const roll = (gx, gz, pitch) => {
    if (pitch >= 0) { const piv = new THREE.Vector3(gx, toeY, gz + toeD); return piv.clone().add(new THREE.Vector3(0, ankH - toeY, -toeD).applyAxisAngle(X, pitch)); }
    const piv = new THREE.Vector3(gx, 0.0, gz - 0.06 * scale); return piv.clone().add(new THREE.Vector3(0, ankH, 0.06 * scale).applyAxisAngle(X, pitch));
  };
  const pitch0L = M.stanceL.q.clone(), pitch0R = M.stanceR.q.clone();
  const yawQ = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
  // foot pose (ankle position + pitch) for a side at time t
  function foot(side, t) {
    const st = steps.filter(s => s.side === side);
    const s = st.find(s => t >= s.lift - 0.2 * T && t <= s.land + 0.25 * T);
    const base = side === 'L' ? pitch0L : pitch0R;
    let p, pitch = 0, air = 0;
    const last = [...st].reverse().find(s => s.land <= t);
    const restSpot = last ? last.to : (side === 'L' ? feet.L[0] : feet.R[0]);
    if (!s) { p = new THREE.Vector3(restSpot.x, ankH, restSpot.z); }
    else {
      const len = s.to.z - s.from.z, big = clamp01(Math.abs(len) / (0.35 * scale));
      if (t < s.lift) { // heel rises, foot rolls on the toe (pre-swing)
        const u = smooth((t - (s.lift - 0.2 * T)) / (0.2 * T)); pitch = 0.32 * big * u;
        p = roll(s.from.x, s.from.z, pitch);
      } else if (t <= s.land) { // swing: arc forward, toe clears, foot pitches from toe-off to heel-strike
        const u = (t - s.lift) / (s.land - s.lift), e = smoother(u);
        p = new THREE.Vector3(s.from.x + (s.to.x - s.from.x) * e, ankH, s.from.z + len * e);
        const lift = (0.055 + 0.03 * big) * scale * Math.sin(Math.PI * Math.pow(u, 0.85));
        p.y += lift * (0.35 + 0.65 * big);
        pitch = 0.32 * big * (1 - smooth(u / 0.55)) - 0.22 * big * smooth((u - 0.45) / 0.55);
        const r0 = roll(0, 0, pitch); p.y += r0.y - ankH; p.z += r0.z;
        air = Math.sin(Math.PI * u);
      } else { // heel strike, then the foot rolls flat
        const u = smooth((t - s.land) / (0.25 * T)); pitch = -0.22 * big * (1 - u);
        p = roll(s.to.x, s.to.z, pitch);
      }
    }
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch).multiply(base);
    return { p, q, w: 1, air };
  }
  // phase of the gait for hips and arms: +1 when the left foot is forward, -1 when the right is
  function lead(t) { const L = foot('L', t).p.z, R = foot('R', t).p.z; return (L - R) / (0.64 * scale); }
  const walkAmt = t => speed(t) / v;
  return {
    dur, steps, hipZ, speed, v,
    pose(t, out) {
      M.idle(t, out); // breathing carries on underneath
      const a = walkAmt(t), ld = lead(t);
      const Lf = foot('L', t), Rf = foot('R', t);
      // hips: forward with the plan; bob (low at double support, high mid-stance), sway over the standing foot
      const ph = (t - t0) / T; const bob = 0.5 + 0.5 * Math.cos(2 * Math.PI * ph);
      const swayS = Math.sin(Math.PI * ph);
      const hz = hipZ(t);
      out.hp.z += hz; out.hp.y -= a * (0.018 * scale + 0.014 * scale * bob); out.hp.x += a * 0.018 * scale * swayS * (Math.floor(ph) % 2 === 0 ? 1 : -1) * 0 + a * 0.016 * scale * Math.sin(Math.PI * (ph + 1));
      const yaw = 0.07 * ld * a, roll = 0.04 * a * Math.sin(Math.PI * (ph + 1)), tilt = 0.05 * a;
      const add = (n, x, y, z) => { const q = out.get(n); if (q) q.premultiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); };
      const addL = (n, x, y, z) => { const q = out.get(n); if (q) q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); };
      add(d.hips, tilt, yaw, roll);
      addL(d.spine[0], -tilt * 0.4, -yaw * 0.6, -roll * 0.5); addL(d.spine[2], 0, -yaw * 0.7, -roll * 0.4);
      addL(d.head, -tilt * 0.4, yaw * 0.3, 0);
      // left arm swings against the left leg; the sword arm swings a little and keeps the blade forward-down
      addL(d.armL[0], -0.22 * ld * a, 0, 0); addL(d.armL[1], 0, 0, 0);
      addL(d.armR[0], 0.1 * ld * a, 0, 0);
      return { L: Lf, R: Rf, walk: a };
    },
  };
}
