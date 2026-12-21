import {createRequire} from 'module';const {chromium,devices}=createRequire(import.meta.url)('playwright');
const out=process.argv[2];const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const [n,ctx] of [['laptop',{viewport:{width:1440,height:900}}],['phone',{...devices['iPhone 13']}]]){
 const c=await b.newContext(ctx);const p=await c.newPage();const errs=[];p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push(e.message));p.on('requestfailed',r=>errs.push('REQ '+r.url()));
 await p.goto('http://localhost:8765/page/knight3.html');await p.waitForFunction(()=>window.__ready,null,{timeout:240000});await p.waitForTimeout(4000);
 if(n==='laptop'){await p.click('[data-clip=walk]');await p.waitForTimeout(2500)}
 await p.screenshot({path:`${out}/${n}.png`,fullPage:n==='phone'});console.log(n,'errors',errs)}
await b.close();
