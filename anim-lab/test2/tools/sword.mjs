import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {dequantize} from '@gltf-transform/functions';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read(process.argv[2]);await d.transform(dequantize());const r=d.getRoot();
const node=r.listNodes().find(n=>n.getMesh());const W=node.getWorldMatrix();const p=node.getMesh().listPrimitives()[0];
const P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL');const v=P.getArray(),n=N?N.getArray():null;
const ap=(m,x,y,z,w)=>[m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w];
for(let i=0;i<v.length;i+=3){const q=ap(W,v[i],v[i+1],v[i+2],1);v[i]=q[0];v[i+1]=q[1];v[i+2]=q[2];if(n){const m=ap(W,n[i],n[i+1],n[i+2],0);n[i]=m[0];n[i+1]=m[1];n[i+2]=m[2]}}
let mn=[9,9,9],mx=[-9,-9,-9];for(let i=0;i<v.length;i+=3)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],v[i+k]);mx[k]=Math.max(mx[k],v[i+k])}
const ext=mx.map((x,k)=>x-mn[k]);const ax=ext.indexOf(Math.max(...ext));console.log('extent',ext,'long axis',ax);
// width profile along the long axis, find crossguard (widest) and which end is the tip (thin end far from guard)
const B=100,wid=new Array(B).fill(0);for(let i=0;i<v.length;i+=3){const t=Math.min(B-1,((v[i+ax]-mn[ax])/ext[ax]*B)|0);let w=0;for(let k=0;k<3;k++)if(k!==ax)w=Math.max(w,Math.abs(v[i+k]-(mn[k]+mx[k])/2));wid[t]=Math.max(wid[t],w)}
const g=wid.indexOf(Math.max(...wid));const tipLow=g>B/2; // guard nearer the high end -> tip at low end
const guardT=g/B;const pommelT=tipLow?1:0;const gripT=guardT+(pommelT-guardT)*0.45;
console.log('guard at',guardT,'tip at',tipLow?'low':'high','grip',gripT);
const gripPos=mn[ax]+gripT*ext[ax];const s=1.0/ext[ax];const sign=tipLow?-1:1;
// new frame: Y = toward the tip
const other=[0,1,2].filter(k=>k!==ax);
for(let i=0;i<v.length;i+=3){const o=[v[i],v[i+1],v[i+2]];const c=other.map(k=>o[k]-(mn[k]+mx[k])/2);v[i]=c[0]*s;v[i+1]=(o[ax]-gripPos)*sign*s;v[i+2]=c[1]*s*(sign);
 if(n){const m=[n[i],n[i+1],n[i+2]];n[i]=m[other[0]];n[i+1]=m[ax]*sign;n[i+2]=m[other[1]]*sign}}
// keep handedness: if the mapping (x=other0, y=ax*sign, z=other1*sign) is a reflection, flip x
const det=(()=>{const M=[[0,0,0],[0,0,0],[0,0,0]];M[0][other[0]]=1;M[1][ax]=sign;M[2][other[1]]=sign;return M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])-M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])+M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0])})();
if(det<0){for(let i=0;i<v.length;i+=3){v[i]=-v[i];if(n)n[i]=-n[i]}const I=p.getIndices().getArray();for(let i=0;i<I.length;i+=3){const t=I[i+1];I[i+1]=I[i+2];I[i+2]=t}p.getIndices().setArray(I)}
P.setArray(v);if(n)N.setArray(n);for(const x of r.listNodes())x.setRotation([0,0,0,1]).setScale([1,1,1]).setTranslation([0,0,0]);
node.setName('sword');await io.write(process.argv[3],d);console.log('det',det);
