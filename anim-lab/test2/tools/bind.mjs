import {NodeIO} from '@gltf-transform/core';
const d=await new NodeIO().read(process.argv[2]);const r=d.getRoot();const sk=r.listSkins()[0];
const ibm=sk.getInverseBindMatrices().getArray();const J=sk.listJoints();
// invert 4x4 (column-major) translation only approx: bind joint world pos = -R^T t
function pos(m){const R=[[m[0],m[4],m[8]],[m[1],m[5],m[9]],[m[2],m[6],m[10]]],t=[m[12],m[13],m[14]];return [0,1,2].map(i=>-(R[0][i]*t[0]+R[1][i]*t[1]+R[2][i]*t[2]))}
function wm(n){let m=n.getWorldMatrix();return [m[12],m[13],m[14]]}
for(const [i,j] of J.entries()){const nm=j.getName();if(/Bone_/.test(nm))continue;
 const b=pos(ibm.slice(i*16,i*16+16)).map(x=>x.toFixed(3)),w=wm(j).map(x=>x.toFixed(3));
 const tr=j.getTranslation().map(x=>x.toFixed(3)), s=j.getScale().map(x=>x.toFixed(2));
 console.log(nm.padEnd(14),'bind',b.join(','),' rest',w.join(','),' s',s.join(','))}
for(const a of r.listAnimations().slice(0,1)) {const paths={};a.listChannels().forEach(c=>paths[c.getTargetPath()]=(paths[c.getTargetPath()]||0)+1);console.log(paths)}
