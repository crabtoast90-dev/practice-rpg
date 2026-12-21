import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from 'meshoptimizer';await MeshoptDecoder.ready;
const d=await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder}).read(process.argv[2]);
for(const a of d.getRoot().listAnimations()){const ch=a.listChannels();let tmax=0,n=0;const paths={};for(const c of ch){const i=c.getSampler().getInput().getArray();tmax=Math.max(tmax,i[i.length-1]);n=Math.max(n,i.length);paths[c.getTargetPath()]=(paths[c.getTargetPath()]||0)+1}
 const h=ch.find(c=>/Hips/.test(c.getTargetNode().getName())&&c.getTargetPath()==='translation');const v=h?.getSampler().getOutput().getArray();
 console.log(a.getName(),'dur',tmax.toFixed(2),'keys',n,paths,'hips0',v&&[...v.slice(0,3)].map(x=>x.toFixed(3)),'hipsEnd',v&&[...v.slice(-3)].map(x=>x.toFixed(3)))}
