"""Cleanup: where a planted foot strays more than 5 cm from its plant, rebuild that leg (and hips position) from the good frames either side.
python fixfeet4.py rig.glb cams.json theta_in.npy contacts.json theta_out.npy [cfg.json]"""
import sys,os,json,numpy as np;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from solve4 import *
rigp,camp,thi,cp,tho=sys.argv[1:6];cfg=json.load(open(sys.argv[6])) if len(sys.argv)>6 else {}
m=Model(rigp,json.load(open(camp)),{});setup_gear(m,cfg);th=np.load(thi).copy();G=m.G(th);fixed=[]
for side,a,b in json.load(open(cp)):
  p=G[a:b+1,m.rig.idx[side+'Foot'],:3,3];d=np.linalg.norm(p[:,[0,2]]-np.median(p[:,[0,2]],0),axis=1);bad=np.nonzero(d>0.05)[0]+a
  if not len(bad):continue
  good=np.setdiff1d(np.arange(a,b+1),bad)
  cols=[]
  for n in ('UpLeg','Leg','Foot','ToeBase'):j=SOLVE.index(side+n);cols+=list(range(3+3*j,6+3*j))
  for c in cols:th[bad,c]=np.interp(bad,good,th[good,c])
  fixed.append([side,bad.tolist()])
np.save(tho,th);print('rebuilt',fixed)
