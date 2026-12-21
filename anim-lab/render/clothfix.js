// Re-weight long cloth (dress, cape) off the shins/feet: vertices far from the leg bones follow hips + thighs.
import * as THREE from 'three';
export function clothFix(root,{r0=0.075,r1=0.14,toHips=0.6}={}){
  let changed=0,total=0;
  root.traverse(m=>{ if(!m.isSkinnedMesh) return;
    const sk=m.skeleton, names=sk.bones.map(b=>b.name.replace('mixamorig',''));
    const idx=n=>names.indexOf(n); const bp=sk.boneInverses.map(inv=>new THREE.Vector3().setFromMatrixPosition(inv.clone().invert()));
    const side={}; for(const s of ['Left','Right']) side[s]={up:idx(s+'UpLeg'),legs:['Leg','Foot','ToeBase','Toe_End'].map(n=>idx(s+n)).filter(i=>i>=0),
      segs:[[s+'UpLeg',s+'Leg'],[s+'Leg',s+'Foot'],[s+'Foot',s+'ToeBase']].map(([a,b])=>[bp[idx(a)],bp[idx(b)]])};
    const hips=idx('Hips'); const legSet=new Map(); for(const s in side){legSet.set(side[s].up,s);side[s].legs.forEach(i=>legSet.set(i,s));}
    const g=m.geometry,P=g.attributes.position,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight; const v=new THREE.Vector3(),seg=new THREE.Line3(),c=new THREE.Vector3();
    for(let i=0;i<P.count;i++){ total++;
      const w=new Map(); for(let j=0;j<4;j++){const b=SI.getComponent(i,j),x=SW.getComponent(i,j); if(x>0) w.set(b,(w.get(b)||0)+x);}
      if(![...w.keys()].some(b=>legSet.has(b))) continue;
      v.fromBufferAttribute(P,i).applyMatrix4(m.bindMatrix);
      let d=1e9; for(const s in side) for(const [a,b] of side[s].segs){seg.set(a,b);seg.closestPointToPoint(v,true,c);d=Math.min(d,c.distanceTo(v));}
      const keep=THREE.MathUtils.clamp((r1-d)/(r1-r0),0,1); if(keep>=1) continue; changed++;
      for(const [b,x] of [...w]){ const s=legSet.get(b); if(!s) continue; const moved=x*(1-keep); if(moved<=0) continue;
        w.set(b,x-moved); w.set(hips,(w.get(hips)||0)+moved*toHips); w.set(side[s].up,(w.get(side[s].up)||0)+moved*(1-toHips)); }
      const top=[...w].filter(([,x])=>x>1e-4).sort((a,b)=>b[1]-a[1]).slice(0,4); const sum=top.reduce((a,[,x])=>a+x,0);
      for(let j=0;j<4;j++){SI.setComponent(i,j,top[j]?top[j][0]:0);SW.setComponent(i,j,top[j]?top[j][1]/sum:0);}
    }
    SI.needsUpdate=SW.needsUpdate=true; });
  return {changed,total};
}
