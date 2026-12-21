import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from 'meshoptimizer';await MeshoptDecoder.ready;
const d=await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder}).read(process.argv[2]);const r=d.getRoot();
let tris=0,verts=0;const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
for(const n of r.listNodes()){const m=n.getMesh();if(!m)continue;const W=n.getWorldMatrix();
 for(const p of m.listPrimitives()){const P=p.getAttribute('POSITION');verts+=P.getCount();tris+=(p.getIndices()?p.getIndices().getCount():P.getCount())/3;
  const a=P.getArray();for(let i=0;i<a.length;i+=3){const x=a[i],y=a[i+1],z=a[i+2];const q=[W[0]*x+W[4]*y+W[8]*z+W[12],W[1]*x+W[5]*y+W[9]*z+W[13],W[2]*x+W[6]*y+W[10]*z+W[14]];for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],q[k]);mx[k]=Math.max(mx[k],q[k])}}}}
console.log({tris,verts,min:mn.map(v=>+v.toFixed(3)),max:mx.map(v=>+v.toFixed(3)),textures:r.listTextures().map(t=>t.getImage()?.byteLength+' '+t.getMimeType()),skins:r.listSkins().length,joints:r.listSkins()[0]?.listJoints().map(j=>j.getName()).slice(0,70).join(' '),anims:r.listAnimations().map(a=>a.getName())});
