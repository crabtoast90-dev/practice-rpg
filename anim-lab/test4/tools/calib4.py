"""Recover the two panel cameras: orthographic, yaw + scale + centre, by matching the rest-pose silhouette to frame 0's matte."""
import sys,json,numpy as np;sys.path.insert(0,'.')
from rig4 import *
from scipy.optimize import minimize
rig=Rig(sys.argv[1]);A=np.load(sys.argv[2])['alpha'];out=sys.argv[3];cols=2
T,H,W=A.shape;pw=W//cols;ras=Raster(pw,H)
P=rig.skin(rig.rest())
def iou(a,b):return (a&b).sum()/max((a|b).sum(),1)
cams=[]
for v in range(cols):
  m=A[0,:,v*pw:(v+1)*pw]>127;ys,xs=np.nonzero(m)
  best=None
  for yaw in ((0,180) if v==0 else (90,-90)):
    R=cam_axes(yaw);q=P@R.T
    s=(ys.max()-ys.min())/(q[:,1].max()-q[:,1].min())
    cam=dict(yaw=yaw,s=s,cx=(xs.max()+xs.min())/2-s*(q[:,0].max()+q[:,0].min())/2,cy=ys.max()+s*q[:,1].min())
    f=lambda x:-iou(ras.render(P,rig.F,dict(yaw=yaw+x[3],s=x[0],cx=x[1],cy=x[2]))[...,3]>0,m)
    x0=[cam['s'],cam['cx'],cam['cy'],0]
    r=minimize(f,x0,method='Nelder-Mead',options=dict(initial_simplex=[x0]+[np.add(x0,d).tolist() for d in ([s*0.02,0,0,0],[0,3,0,0],[0,0,3,0],[0,0,0,3])],maxiter=250,xatol=0.05,fatol=1e-4))
    c=dict(yaw=float(yaw+r.x[3]),s=float(r.x[0]),cx=float(r.x[1]),cy=float(r.x[2]),iou=float(-r.fun),panel=[v*pw,0,pw,H])
    print(v,yaw,c)
    if best is None or c['iou']>best['iou']:best=c
  cams.append(best)
json.dump(cams,open(out,'w'),indent=1);print(json.dumps(cams))
