import {NodeIO} from '@gltf-transform/core';
const io=new NodeIO();
for (const f of process.argv.slice(2)){const d=await io.read(f);const r=d.getRoot();
const sk=r.listSkins()[0];const j=sk?sk.listJoints().map(n=>n.getName()):[];
const tri=r.listMeshes().reduce((s,m)=>s+m.listPrimitives().reduce((t,p)=>t+(p.getIndices()?p.getIndices().getCount()/3:0),0),0);
console.log(f.split('/').pop(),'tris',tri,'joints',j.length,'anims',r.listAnimations().map(a=>{let mx=0;a.listSamplers().forEach(s=>{const i=s.getInput();mx=Math.max(mx,i.getMax([])[0])});return a.getName()+':'+mx.toFixed(2)+'s'}).join(','),
 'tex',r.listTextures().length);
if(f.endsWith('rigged.glb'))console.log(j.join(' '));}
