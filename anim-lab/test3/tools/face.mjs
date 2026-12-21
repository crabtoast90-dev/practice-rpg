import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read(process.argv[2]);const r=d.getRoot();
const meshNode=r.listNodes().find(n=>n.getMesh());const W=meshNode.getWorldMatrix();
const ap=(m,x,y,z,w)=>[m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w];
const rot=q=>[-q[2],q[1],q[0]]; // facing +X -> +Z
const p=meshNode.getMesh().listPrimitives()[0];
const P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL');const v=P.getArray(),n=N.getArray();
let minY=1e9,maxY=-1e9,cx=0,cz=0;const c=v.length/3;
for(let i=0;i<v.length;i+=3){const q=rot(ap(W,v[i],v[i+1],v[i+2],1));v[i]=q[0];v[i+1]=q[1];v[i+2]=q[2];minY=Math.min(minY,q[1]);maxY=Math.max(maxY,q[1]);cx+=q[0]/c;cz+=q[2]/c;
 const m=rot(ap(W,n[i],n[i+1],n[i+2],0));const L=Math.hypot(...m)||1;n[i]=m[0]/L;n[i+1]=m[1]/L;n[i+2]=m[2]/L}
const s=1.7/(maxY-minY);for(let i=0;i<v.length;i+=3){v[i]=(v[i]-cx)*s;v[i+1]=(v[i+1]-minY)*s;v[i+2]=(v[i+2]-cz)*s}
P.setArray(v);N.setArray(n);
for(const x of r.listNodes()){x.setRotation([0,0,0,1]).setScale([1,1,1]).setTranslation([0,0,0])}
await io.write(process.argv[3],d);console.log('scale',s);
