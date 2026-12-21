import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');
const [m,q,...clips]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:200,height:200}});
await p.goto(`http://localhost:8765/render/view2.html?m=${encodeURIComponent(m)}${q}&w=100&h=100`);await p.waitForFunction(()=>window.__ready,null,{timeout:240000});
for(const c of clips){const r=await p.evaluate(c=>{const d=__v.clips.find(x=>x.startsWith(c+':'));const dur=+d.split(':')[1];const out=[];
 for(let t=0;t<dur;t+=1/60){__v.set(c,t,'front');const P=__v.pos(['LeftFoot','RightFoot','LeftToeBase','RightToeBase','Hips']);out.push([t,P])}return {dur,out}},c);
 // planted foot: the lower toe; its forward (z) speed while it is within 3 cm of the lowest height
 let sp=[];const o=r.out;let minY=Math.min(...o.map(f=>Math.min(f[1].LeftToeBase[1],f[1].RightToeBase[1])));
 for(let i=1;i<o.length;i++){for(const s of ['Left','Right']){const a=o[i-1][1][s+'ToeBase'],bb=o[i][1][s+'ToeBase'];if(a[1]<minY+(+process.env.TH||0.03)&&bb[1]<minY+(+process.env.TH||0.03))sp.push(-(bb[2]-a[2])*60)}}
 sp.sort((x,y)=>x-y);const med=sp[sp.length>>1];
 const V={walk:1.13,run:3.8}[c]||0;const slides=[];for(const s of ['Left','Right']){let run=null;for(let i=1;i<o.length;i++){const a=o[i-1][1][s+'ToeBase'],bb=o[i][1][s+'ToeBase'];const pl=a[1]<minY+(+process.env.TH||0.03)&&bb[1]<minY+(+process.env.TH||0.03);if(pl){if(!run)run={x:0,z:0,n:0};run.z+=(bb[2]-a[2])+V/60;run.x+=bb[0]-a[0];run.n++}else if(run){if(run.n>3)slides.push(Math.hypot(run.x,run.z));run=null}}}
 console.log(c,'slide per planted step cm: mean',(100*slides.reduce((a,b)=>a+b,0)/slides.length).toFixed(1),'worst',(100*Math.max(...slides)).toFixed(1),'steps',slides.length);
 const hips=o.map(f=>f[1].Hips);const hx=hips.map(h=>h[0]),hz=hips.map(h=>h[2]);
 console.log(c,'dur',r.dur,'planted toe speed median',med?.toFixed(3),'n',sp.length,'hips x range',Math.min(...hx).toFixed(3),Math.max(...hx).toFixed(3),'z',Math.min(...hz).toFixed(3),Math.max(...hz).toFixed(3),'minToeY',minY.toFixed(3))}
await b.close();
