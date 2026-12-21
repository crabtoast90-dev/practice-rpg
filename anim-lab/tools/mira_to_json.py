"""motion.npz + rig.json -> per-frame world joint positions and hips rotation (JSON) for the browser transfer."""
import json,sys,numpy as np
motion,rigjson,out=sys.argv[1:4]
r=json.load(open(rigjson)); names=r['names']; par=r['parents']; J=np.array(r['joints'],float)
m=np.load(motion,allow_pickle=False); R=m['rotations'].astype(float); root=m['root'].astype(float); fps=float(m['fps'])
T,N=R.shape[:2]; P=np.zeros((T,N,3)); G=np.zeros((T,N,3,3))
for t in range(T):
  for i in range(N):
    p=par[i]
    if p<0: G[t,i]=R[t,i]; P[t,i]=root[t]
    else: G[t,i]=G[t,p]@R[t,i]; P[t,i]=P[t,p]+G[t,p]@(J[i]-J[p])
json.dump({'fps':fps,'names':names,'parents':par,'rest':J.tolist(),'pos':P.round(5).tolist(),'hipsG':G[:,0].round(6).tolist(),
  'G':G.reshape(T,N,9).round(6).tolist()},open(out,'w'))
print(T,'frames',N,'joints fps',fps,'rest hips y',J[0,1],'root y range',root[:,1].min(),root[:,1].max())
