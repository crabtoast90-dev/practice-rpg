// Sample key points at 60 Hz through a sequence; report per-point jerkiness: direction flips of acceleration and peak accelerations,
// and planted-foot slide (toe movement while the foot is low).
const a=window.__args||{seq:'all',dur:null};const dur=a.dur||__lab5.seqDur();__lab5.seek(a.seq,0);const S=[];
for(let t=0;t<dur;t+=1/60){S.push(__lab5.probe());__lab5.adv(1/60,120);}
const keys=['handR','handL','head','tip','toeL','toeR','bHandR','bHead','bFootL','bFootR'];const rep={};
for(const k of keys){const p=S.map(s=>s[k]);const acc=[];for(let i=1;i<p.length-1;i++)acc.push([0,1,2].map(j=>(p[i+1][j]-2*p[i][j]+p[i-1][j])*3600));
 let flips=0;for(let i=1;i<acc.length;i++){const d=acc[i][0]*acc[i-1][0]+acc[i][1]*acc[i-1][1]+acc[i][2]*acc[i-1][2];const m=Math.hypot(...acc[i])*Math.hypot(...acc[i-1]);if(m>4&&d/m<-0.5)flips++}
 const mags=acc.map(v=>Math.hypot(...v)).sort((x,y)=>x-y);const top=acc.map((v,i)=>[Math.hypot(...v),i]).sort((x,y)=>y[0]-x[0]).slice(0,3).map(([m,i])=>+(S[i+1].t).toFixed(2)+'s:'+m.toFixed(0));rep[k]={top,flipsPerSec:+(flips/dur).toFixed(2),medAcc:+mags[mags.length>>1].toFixed(2),p95Acc:+mags[Math.floor(mags.length*0.95)].toFixed(1),maxAcc:+mags.at(-1).toFixed(1)};}
// foot slide: horizontal motion of the toe while it is below 6 cm above its rest height
for(const k of ['toeL','toeR','bFootL','bFootR']){const p=S.map(s=>s[k]);const y0=Math.min(...p.map(v=>v[1]));let slide=0,worst=0,run=0;for(let i=1;i<p.length;i++){if(p[i][1]<y0+0.01&&p[i-1][1]<y0+0.01){const d=Math.hypot(p[i][0]-p[i-1][0],p[i][2]-p[i-1][2]);run+=d;slide+=d}else{worst=Math.max(worst,run);run=0}}rep[k].plantedSlide_cm=+(100*Math.max(worst,run)).toFixed(2)}
return rep;
