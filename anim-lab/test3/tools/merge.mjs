// base rig + one clip per retarget file -> one GLB with all clips; then a web copy (meshopt, webp 2048)
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {textureCompress,meshopt,prune,dedup} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';import sharp from 'sharp';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const [baseF,outFull,outWeb,...clips]=process.argv.slice(2); // clips as name=file
const base=await io.read(baseF);const root=base.getRoot();
const byName=new Map(root.listNodes().map(n=>[n.getName(),n]));
for(const a of root.listAnimations())a.dispose();
for(const s of clips){const [name,f]=s.split('=');const d=await io.read(f);const a=d.getRoot().listAnimations()[0];
 const na=base.createAnimation(name);
 for(const ch of a.listChannels()){const tn=byName.get(ch.getTargetNode().getName());if(!tn)continue;
  const sm=ch.getSampler();const inA=base.createAccessor().setType('SCALAR').setArray(sm.getInput().getArray().slice());
  const outA=base.createAccessor().setType(sm.getOutput().getType()).setArray(sm.getOutput().getArray().slice());
  const ns=base.createAnimationSampler().setInput(inA).setOutput(outA).setInterpolation(sm.getInterpolation());
  na.addSampler(ns).addChannel(base.createAnimationChannel().setTargetNode(tn).setTargetPath(ch.getTargetPath()).setSampler(ns));}}
const buf=root.listBuffers()[0];root.listAccessors().forEach(a=>a.setBuffer(buf));root.listBuffers().slice(1).forEach(b=>b.dispose());
await io.write(outFull,base);
await base.transform(dedup(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[2048,2048]}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write(outWeb,base);console.log('ok',root.listAnimations().map(a=>a.getName()));
