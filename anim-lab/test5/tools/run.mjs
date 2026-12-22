// Headless runner: serves the repo (three from node_modules in place of the CDN), opens a page, runs a script file in it.
// node run.mjs <page path+query> <script.js (evaluated, must return JSON-able)> [out.json] [WxH]
import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');import http from 'http';import fs from 'fs';import path from 'path';
const root='/home/user/practice-rpg';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.mp4':'video/mp4','.bin':'application/octet-stream','.gltf':'model/gltf+json'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}
 if(f.endsWith('.html'))d=Buffer.from(d.toString().replaceAll('https://cdn.jsdelivr.net/npm/three@0.186.1/','/node_modules/three/'));
 r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
await new Promise(r=>srv.on('listening',r));const port=srv.address().port;
const [W,H]=(process.argv[5]||'1600x900').split('x').map(Number);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:W,height:H}});
const errs=[];p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log('console:',m.text());if(m.type()==='error')errs.push(m.text())}else if(process.env.V)console.log('log:',m.text())});p.on('pageerror',e=>{console.log('pageerror',e.message);errs.push(e.message)});
p.on('requestfailed',q=>{console.log('reqfail',q.url());errs.push(q.url())});
await p.goto(`http://127.0.0.1:${port}/${process.argv[2]}`);await p.waitForFunction('window.__ready',null,{timeout:300000});
const code=fs.readFileSync(process.argv[3],'utf8');
const res=await p.evaluate(`(async()=>{${code}})()`);
if(process.argv[4]){
 // any value that is a data: URL is written as an image next to the json
 const dir=path.dirname(process.argv[4]);fs.mkdirSync(dir,{recursive:true});
 const walk=(o,k)=>{if(typeof o==='string'&&o.startsWith('data:image/')){const ext=o.startsWith('data:image/png')?'png':'jpg';const fn=path.join(dir,k+'.'+ext);fs.writeFileSync(fn,Buffer.from(o.split(',')[1],'base64'));return fn}
  if(o&&typeof o==='object'){for(const kk of Object.keys(o))o[kk]=walk(o[kk],k?k+'_'+kk:kk)}return o};
 fs.writeFileSync(process.argv[4],JSON.stringify(walk(res,''),null,1));
}else console.log(JSON.stringify(res,null,1).slice(0,20000));
await b.close();srv.close();if(errs.length)process.exitCode=2;
