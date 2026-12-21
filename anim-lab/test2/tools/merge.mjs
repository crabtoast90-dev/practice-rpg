import {NodeIO} from '@gltf-transform/core';
const io=new NodeIO();const R='/home/user/practice-rpg/anim-lab/test2/model/rig3/';
const base=await io.read(R+'rigged.glb');const root=base.getRoot();
const byName=new Map(root.listNodes().map(n=>[n.getName(),n]));
const map={idle:'a0',stance:'a89',walk:'a613',walk2:'a692',run:'a657',runfight:'a631',slash:'a219',leftslash:'a97',basewalk:'basic_walking',baserun:'basic_running'};
for(const [name,f] of Object.entries(map)){
 const d=await io.read(R+f+'.glb');const a=d.getRoot().listAnimations()[0];
 const na=base.createAnimation(name);
 for(const ch of a.listChannels()){const tn=byName.get(ch.getTargetNode().getName());if(!tn)continue;
  const s=ch.getSampler();const inA=base.createAccessor().setType('SCALAR').setArray(s.getInput().getArray().slice());
  const outA=base.createAccessor().setType(s.getOutput().getType()).setArray(s.getOutput().getArray().slice());
  const ns=base.createAnimationSampler().setInput(inA).setOutput(outA).setInterpolation(s.getInterpolation());
  na.addSampler(ns).addChannel(base.createAnimationChannel().setTargetNode(tn).setTargetPath(ch.getTargetPath()).setSampler(ns));}
}
const buf=root.listBuffers()[0];root.listAccessors().forEach(a=>a.setBuffer(buf));
await io.write(process.argv[2],base);
