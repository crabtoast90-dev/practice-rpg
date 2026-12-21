import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');import fs from 'fs';
const [plan,out,W='1280',H='720']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+W,height:+H}});
p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text())});p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto('http://localhost:8765/page/knight2.html?test');await p.waitForFunction(()=>window.__ready,null,{timeout:180000});
fs.mkdirSync(out,{recursive:true});
for(const s of JSON.parse(fs.readFileSync(plan,'utf8'))){
 if(s.eval){console.log(s.eval.slice(0,40),'=>',JSON.stringify(await p.evaluate(s.eval)));continue}
 await p.evaluate(s=>{__lab2.run(s.clip,s.t,{script:s.script});__lab2.view(s.view,s.dist)},s);
 const d=await p.evaluate(()=>__lab2.frame());fs.writeFileSync(`${out}/${s.name}.png`,Buffer.from(d.split(',')[1],'base64'));}
await b.close();
