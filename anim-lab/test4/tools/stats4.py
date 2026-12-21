"""Hit frame, motion window, foot slide on planted windows, per-frame overlap summary.
python stats4.py rig.glb cams.json theta.npy scores.npy contacts.json [cfg.json]"""
import sys,os,json,numpy as np;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from solve4 import *
rigp,camp,thp,scp,cp=sys.argv[1:6];cfg=json.load(open(sys.argv[6])) if len(sys.argv)>6 else {}
m=Model(rigp,json.load(open(camp)),{});setup_gear(m,cfg);th=np.load(thp);G=m.G(th);sc=np.load(scp);T=len(th)
hands=(G[:,m.rig.idx['RightHand'],:3,3]+G[:,m.rig.idx['LeftHand'],:3,3])/2
y=hands[:,1];top=int(np.argmax(y));vy=np.gradient(y)*24
# hit: first frame after the top where the downward speed has dropped below 20% of its peak
pk=top+int(np.argmin(vy[top:]));hit=pk+int(np.argmax(vy[pk:]>0.2*vy[pk]))
mv=np.linalg.norm(np.diff(th,axis=0),axis=1);act=np.nonzero(mv>0.02)[0]
res={'top':top,'peak_down_speed_frame':pk,'peak_down_speed':round(float(-vy[pk]),2),'hit':hit,'hands_y_top':round(float(y[top]),2),'hands_y_hit':round(float(y[hit]),2),'motion':[int(act[0]),int(act[-1])+1]}
slide={}
for side,a,b in json.load(open(cp)):
  p=G[a:b+1,m.rig.idx[side+'Foot'],:3,3];slide[f'{side} {a}-{b}']=round(float(np.linalg.norm(p[:,[0,2]]-p[0,[0,2]],axis=1).max()*100),1)
res['foot_slide_cm']=slide
res['overlap']={'front':round(float(sc[:,0].mean()*100),1),'side':round(float(sc[:,1].mean()*100),1),'worst_side':[[int(i),round(float(sc[i,1]*100),1)] for i in np.argsort(sc[:,1])[:5]]}
print(json.dumps(res))
