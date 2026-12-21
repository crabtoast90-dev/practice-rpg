from smooth4_common import *
from smooth4 import BLADE_KEYS
import sys
m=model();A=np.load(os.environ.get('ALPHA','alpha.npz'))['alpha'];sil=Silhouettes(m,A)
def ev(th,name):
  G=m.G(th);g=G[KEEP];n=len(KEEP)-2;calm=np.r_[0:36,70:n]
  J={}
  for nm in ('Head','LeftHand','RightHand','LeftFoot','RightFoot','RightToeBase'):
    a=pos_jit(g[:,m.rig.idx[nm],:3,3],TIMES);J[nm+' mm']=round(float(np.sqrt((a[calm]**2).mean())),1)
  for nm in ('Head','LeftHand','RightHand','RightFoot'):
    a=ang_jit(g[:,m.rig.idx[nm],:3,:3],TIMES);J[nm+' deg']=round(float(np.sqrt((a[calm]**2).mean())),2)
  b=blade_dirs(m,g);ba=ang_jit(np.stack([Rot.align_vectors([x],[[0,0,1]])[0].as_matrix() for x in b]),TIMES)
  J['blade deg']=round(float(np.sqrt((ba[calm]**2).mean())),2)
  hands=(G[:,m.rig.idx['RightHand'],:3,3]+G[:,m.rig.idx['LeftHand'],:3,3])/2;y=hands[KEEP,1];vy=np.gradient(y,TIMES)
  top=int(np.argmax(y));pk=top+int(np.argmin(vy[top:]));hit=pk+int(np.argmax(vy[pk:]>0.2*vy[pk]))
  S=dict(top=int(KEEP[top]),hit=int(KEEP[hit]),y_top=round(float(y[top]),3),y_hit=round(float(y[hit]),3),peak_down=round(float(-vy[pk]),2))
  sl={}
  for side,a,b_ in CONTACTS:
    for part in ('Foot','ToeBase'):
      p=G[a:b_+1,m.rig.idx[side+part],:3,3];sl[f'{side}{part[0]} {a}-{b_}']=round(float(np.linalg.norm(p[:,[0,2]]-p[0,[0,2]],axis=1).max()*100),1)
  toe_low=round(float(min(G[:,m.rig.idx[s+'ToeBase'],1,3].min()-m.G0[m.rig.idx[s+'ToeBase'],1,3] for s in ('Left','Right'))*100),1)
  bl=blade_dirs(m,G);err=[]
  for k,a in BLADE_KEYS.items():
    a=np.radians(a);d=np.array([0,-np.cos(a),np.sin(a)]);err.append(np.degrees(np.arccos(np.clip(bl[k]@d,-1,1))))
  sc=sil.scores(G)[KEEP]
  print(f'== {name}');print(' twitch (calm frames, lower=steadier):',J);print(' strike:',S);print(' slide cm:',sl,' lowest toe vs floor cm',toe_low)
  print(f' blade off video: mean {np.mean(err):.0f} deg, worst {np.max(err):.0f}');print(f' overlap front {sc[:,0].mean()*100:.1f}% side {sc[:,1].mean()*100:.1f}%')
for f in sys.argv[1:]:
  ev(TH if f=='orig' else np.load(f),f)
