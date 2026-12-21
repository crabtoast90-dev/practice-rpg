// Test 3 spider: a walk written in code on Tripo's eight-leg rig (the rig's own walk preset drives one leg only).
// Recipe from Meng To's character-rig/motion.md: each foot planted on its own anchor, legs in two alternating groups
// (L1 R2 L3 R4 / R1 L2 R3 L4) with a small stagger inside each group, curved lift, short settle, body bob.
// In place: the floor scrolls under the spider at `speed`, so planted feet slide back with the floor.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion();

export function makeSpiderGait(root, { stride = 0.2, period = 0.9, lift = 0.07 } = {}) {
  root.updateMatrixWorld(true);
  // a leg = a chain of 6 bones ending in a leaf, hanging off the body bone, long enough to be a leg
  const body = root.getObjectByName('tripo0_Left_Limb_0') || root.getObjectByName('tripo::0_Left_Limb_0');
  const legs = [];
  for (const first of body.children) {
    const chain = [first]; let b = first;
    while (b.children.length === 1 && b.children[0].isBone) { b = b.children[0]; chain.push(b); }
    if (chain.length < 6 || b.children.length) continue;
    const tip = chain[chain.length - 1].getWorldPosition(new THREE.Vector3());
    const hip = chain[0].getWorldPosition(new THREE.Vector3());
    if (tip.distanceTo(hip) < 0.15 * root.scale.x) continue;
    legs.push({ chain, rest: tip.clone(), bind: chain.map(c => c.quaternion.clone()), hip });
  }
  const ground = Math.min(...legs.map(l => l.rest.y));
  for (const l of legs) l.rest.y = ground;
  // order legs front to back on each side: L1..L4, R1..R4 (front = +z, her left = +x)
  const L = legs.filter(l => l.rest.x > 0).sort((a, b) => b.rest.z - a.rest.z);
  const R = legs.filter(l => l.rest.x <= 0).sort((a, b) => b.rest.z - a.rest.z);
  const groupA = [L[0], R[1], L[2], R[3]], groupB = [R[0], L[1], R[2], L[3]];
  groupA.forEach((l, i) => { if (l) { l.phase = 0; l.stagger = i * 0.04; } });
  groupB.forEach((l, i) => { if (l) { l.phase = 0.5; l.stagger = i * 0.04; } });
  const bodyRest = body.position.clone();
  const duty = 0.56; // share of the cycle each foot is planted
  const speed = stride / (period * duty);

  function ik(leg, target) {
    const ch = leg.chain;
    ch.forEach((c, i) => c.quaternion.copy(leg.bind[i])); // start from the bind pose every frame: keeps the knees up
    root.updateMatrixWorld(true);
    const tipB = ch[ch.length - 1];
    for (let it = 0; it < 8; it++) {
      for (let j = ch.length - 2; j >= 0; j--) {
        const bone = ch[j];
        bone.getWorldPosition(_a); tipB.getWorldPosition(_b);
        const toTip = _b.sub(_a).normalize(), toT = _t.copy(target).sub(_a).normalize();
        const ang = Math.acos(Math.min(1, Math.max(-1, toTip.dot(toT))));
        if (ang < 1e-4) continue;
        _q.setFromUnitVectors(toTip, toT);
        // limit each step so the legs bend at every joint, not one
        _q.slerp(new THREE.Quaternion(), 1 - Math.min(1, 0.35 / ang));
        bone.getWorldQuaternion(_qw); bone.parent.getWorldQuaternion(_qp);
        bone.quaternion.copy(_qp.invert().multiply(_q.multiply(_qw)));
        bone.updateMatrixWorld(true);
      }
    }
  }

  return {
    legs, speed, enabled: true,
    // t in seconds; amount 0..1 (0 = stand still)
    update(t, amount = 1) {
      const S = stride * amount;
      body.position.copy(bodyRest);
      body.position.y += 0.012 * amount * Math.sin(t / period * Math.PI * 4);
      root.updateMatrixWorld(true);
      for (const l of legs) {
        const ph = ((t / period + l.phase + l.stagger) % 1 + 1) % 1; // 0..duty planted, duty..1 swinging
        const foot = _t.copy(l.rest);
        let h = 0, dz;
        if (ph < duty) { dz = S / 2 - S * (ph / duty); }
        else { const s = (ph - duty) / (1 - duty); const e = s * s * (3 - 2 * s); dz = -S / 2 + S * e; h = lift * amount * Math.sin(Math.PI * Math.min(1, s * 1.15)); }
        foot.z += dz; foot.y += h;
        ik(l, foot.clone());
      }
    },
    rest() { for (const l of legs) l.chain.forEach((c, i) => c.quaternion.copy(l.bind[i])); body.position.copy(bodyRest); },
  };
}
