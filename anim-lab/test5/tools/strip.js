// args via window.__args: {seq, t0, n, fps, views:[[ang,dist],...]}; returns one image per (view, frame)
const a=window.__args;const out={};__lab5.seek(a.seq,a.t0);
for(let k=0;k<a.n;k++){for(const [ang,dist] of a.views){__lab5.view(ang,dist);out[`${ang}_${dist}_${String(k).padStart(3,'0')}`]=__lab5.frame();}__lab5.adv(1/a.fps);}
return out;
