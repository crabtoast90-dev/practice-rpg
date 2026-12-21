// node shoot.mjs <model path rel to anim-lab/render> <outdir> <name:clip:t:view ...>   (clip may be '-')
import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');import fs from 'fs';
const [m,out,...shots]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:600,height:800}});
p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto(`http://localhost:8765/render/view2.html?m=${encodeURIComponent(m)}${process.env.Q||''}`);await p.waitForFunction(()=>window.__ready,null,{timeout:240000});
console.log(await p.evaluate(()=>({clips:__v.clips,bbox:__v.bbox()})));
fs.mkdirSync(out,{recursive:true});
for(const s of shots){const [name,clip,t,view,fol]=s.split(':');const d=await p.evaluate(([c,t,v,f])=>__v.set(c==='-'?null:c,+t,v,f?{follow:f}:undefined),[clip,t,view,fol]);fs.writeFileSync(`${out}/${name}.png`,Buffer.from(d.split(',')[1],'base64'))}
await b.close();
