"""trim.py in.json out.json first_frame last_frame fps hit_seconds_in_source -> clip with times shifted to 0, ends at last frame."""
import json,sys
src,dst,a,b,fps,hit=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),float(sys.argv[5]),float(sys.argv[6])
d=json.load(open(src)); c=d['clip']; t0,t1=a/fps,b/fps
import math
BL=int(sys.argv[7]) if len(sys.argv)>7 else 8  # frames blended into the start pose at the end
for tr in c['tracks']:
  n=len(tr['values'])//len(tr['times']); rest=tr['values'][:n]
  for i,t in enumerate(tr['times']):  # ease the end of the window into the exact frame-0 pose
    k=(t-(t1-BL/fps))/(BL/fps)
    if 0<k<=1+1e-6:
      w=k*k*(3-2*k); v=tr['values'][i*n:(i+1)*n]
      if n==4 and sum(a*b for a,b in zip(v,rest))<0: v=[-x for x in v]
      m=[a+(b-a)*w for a,b in zip(v,rest)]
      if n==4: L=math.sqrt(sum(x*x for x in m)); m=[x/L for x in m]
      tr['values'][i*n:(i+1)*n]=m
  keep=[i for i,t in enumerate(tr['times']) if t0-1e-6<=t<=t1+1e-6]
  tr['times']=[round(tr['times'][i]-t0,6) for i in keep]; tr['values']=[v for i in keep for v in tr['values'][i*n:(i+1)*n]]
c['duration']=round(t1-t0,6); json.dump({'clip':c,'hit':round(hit-t0,4),'window':[a,b]},open(dst,'w'))
print(dst,c['duration'],'hit',round(hit-t0,3))
