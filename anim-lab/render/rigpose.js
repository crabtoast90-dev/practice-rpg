// Pose a skinned rig from world-space intent: hips, spine lean, aimed bones, two-bone IK. Pure function of inputs.
import * as THREE from 'three';
const V=()=>new THREE.Vector3(), Q=()=>new THREE.Quaternion();
export class RigPose{
  constructor(root,prefix='mixamorig'){
    this.root=root;this.b={};root.traverse(o=>{if(o.isBone)this.b[o.name.replace(prefix,'')]=o});
    this.rest={};for(const[k,o]of Object.entries(this.b))this.rest[k]={q:o.quaternion.clone(),p:o.position.clone()};
    this.reset();root.updateMatrixWorld(true);
    this.restW={};for(const[k,o]of Object.entries(this.b))this.restW[k]={p:o.getWorldPosition(V()),q:o.getWorldQuaternion(Q())};
    const L=(a,c)=>this.restW[a].p.distanceTo(this.restW[c].p);
    this.len={LeftUpLeg:L('LeftUpLeg','LeftLeg'),LeftLeg:L('LeftLeg','LeftFoot'),RightUpLeg:L('RightUpLeg','RightLeg'),RightLeg:L('RightLeg','RightFoot'),
      LeftArm:L('LeftArm','LeftForeArm'),LeftForeArm:L('LeftForeArm','LeftHand'),RightArm:L('RightArm','RightForeArm'),RightForeArm:L('RightForeArm','RightHand')};
  }
  reset(){for(const[k,o]of Object.entries(this.b)){o.quaternion.copy(this.rest[k].q);o.position.copy(this.rest[k].p)}this.root.updateMatrixWorld(true)}
  wp(n){this.b[n].updateWorldMatrix(true,false);return this.b[n].getWorldPosition(V())}
  // rotate bone by a world-space rotation dq (about its own origin)
  worldRot(n,dq){const o=this.b[n];o.updateWorldMatrix(true,false);const pw=o.parent.getWorldQuaternion(Q());const w=o.getWorldQuaternion(Q());
    o.quaternion.copy(pw.clone().invert().multiply(dq.clone().multiply(w)));o.updateMatrixWorld(true)}
  setWorldQuat(n,wq){const o=this.b[n];o.updateWorldMatrix(true,false);const pw=o.parent.getWorldQuaternion(Q());o.quaternion.copy(pw.invert().multiply(wq));o.updateMatrixWorld(true)}
  aim(n,child,dir){const a=this.wp(n),c=this.wp(child);const cur=c.sub(a).normalize();this.worldRot(n,Q().setFromUnitVectors(cur,dir.clone().normalize()))}
  euler(x,y,z){return Q().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(x),THREE.MathUtils.degToRad(y),THREE.MathUtils.degToRad(z),'YXZ'))}
  hips(off,rot){const h=this.b.Hips;h.position.copy(this.rest.Hips.p).add(off);h.quaternion.copy(rot.clone().multiply(this.rest.Hips.q));h.updateMatrixWorld(true)}
  spine(rot,weights=[.3,.35,.35]){['Spine','Spine1','Spine2'].forEach((n,i)=>this.worldRot(n,Q().slerp(rot,weights[i])))}
  ik(upper,lower,end,target,pole){const A=this.wp(upper),l1=this.len[upper],l2=this.len[lower];
    let d=target.clone().sub(A);let dist=Math.min(d.length(),(l1+l2)*0.9995);const dir=d.normalize();
    const a=(l1*l1-l2*l2+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,l1*l1-a*a));
    const p=pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const knee=A.clone().add(dir.clone().multiplyScalar(a)).add(p.multiplyScalar(h));
    this.aim(upper,lower,knee.clone().sub(A));
    const T=A.clone().add(dir.multiplyScalar(dist));this.aim(lower,end,T.sub(this.wp(lower)))}
  footFlat(n,yawDeg=0){this.setWorldQuat(n,this.euler(0,yawDeg,0).multiply(this.restW[n].q))}
  sampleTracks(){const out={};for(const[k,o]of Object.entries(this.b))out[k]={q:o.quaternion.toArray(),p:o.position.toArray()};return out}
}
// Bake per-frame bone samples into a clip (24 fps)
export function bake(name,frames,fps,prefix='mixamorig'){
  const names=Object.keys(frames[0]);const times=frames.map((_,i)=>i/fps);const tracks=[];
  for(const n of names){tracks.push(new THREE.QuaternionKeyframeTrack(prefix+n+'.quaternion',times,frames.flatMap(f=>f[n].q)));
    if(n==='Hips')tracks.push(new THREE.VectorKeyframeTrack(prefix+n+'.position',times,frames.flatMap(f=>f[n].p)));}
  return new THREE.AnimationClip(name,(frames.length-1)/fps,tracks);
}
