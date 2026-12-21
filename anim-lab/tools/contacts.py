"""Find planted-foot windows from transferred ankle positions: near the floor and slow. Short gaps are merged."""
import json,sys,math
d=json.load(open(sys.argv[1])); feet=d['feet']; fps=24; out=[]
for s,i in (('Left',0),('Right',1)):
  p=[f[i] for f in feet]; lo=min(q[1] for q in p)
  ok=[p[t][1]<lo+0.035 and (t==0 or math.hypot(p[t][0]-p[t-1][0],p[t][2]-p[t-1][2])*fps<0.45) for t in range(len(p))]
  win=[];t=0
  while t<len(ok):
    if ok[t]:
      a=t
      while t<len(ok) and ok[t]: t+=1
      win.append([a,t-1])
    else: t+=1
  merged=[]
  for a,b in win:
    if merged and a-merged[-1][1]<=6: merged[-1][1]=b
    else: merged.append([a,b])
  out+= [[s,a,b] for a,b in merged if b-a>=3]
print(json.dumps(out,separators=(',',':')))
