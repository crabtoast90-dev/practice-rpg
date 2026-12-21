// Render the Stage 2 reference picture and export gear meshes + cameras. node shoot4.mjs outdir
import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');import http from 'http';import fs from 'fs';import path from 'path';
const root='/home/user/practice-rpg',out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(8765);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1920,height:1080}});
p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text())});p.on('pageerror',e=>console.log('pageerror',e.message));
await p.goto('http://127.0.0.1:8765/anim-lab/test4/render/ref4.html?'+(process.argv[3]||''));await p.waitForFunction('window.__ready',null,{timeout:120000});
const png=await p.evaluate('window.__shot()');fs.writeFileSync(out+'/two_panel.png',Buffer.from(png.split(',')[1],'base64'));
fs.writeFileSync(out+'/cams.json',JSON.stringify(await p.evaluate('window.__cams()'),null,1));
fs.writeFileSync(out+'/start.json',JSON.stringify(await p.evaluate('window.__start()')));
fs.writeFileSync(out+'/gear.json',JSON.stringify(await p.evaluate('window.__gear()')));
await b.close();srv.close();console.log('ok');
