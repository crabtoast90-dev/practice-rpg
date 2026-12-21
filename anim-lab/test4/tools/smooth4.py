"""Test 4 option A: smooth the twitch on the saved Stage 2 fit (no new video, no new fit).
python smooth4.py preset(moderate|strong|none) out.npy    (then export_smooth4.py, eval_smooth4.py; alpha.npz = matte4.py on video/s3_1080.mp4)
Steps: (1) blade fix: right wrist turned so the blade follows the video's measured blade angle, frames 57-100;
(2) despike: single-frame flips on arms, neck/head, feet/toes replaced from their neighbours;
(3) smoothing (Whittaker, per joint, frame weights): arms in their own space; hands, head and feet by their world
    direction (so a twitch further up the body doesn't shake them); much lighter through the downswing and hit;
(4) planted feet: held at the plant's own orientation."""
from smooth4_common import *
import sys
from scipy.sparse import diags,eye as speye
from scipy.sparse.linalg import spsolve
PRESETS={'none':None,
 'moderate':dict(arm=3,hand=4,head=6,foot=6,toe=6),
 'strong':dict(arm=12,hand=15,head=30,foot=30,toe=30)}
STRIKE_MULT=0.02   # smoothing kept to 2% through the downswing and hit
# video blade angle in the side panel (0 = straight down, 90 = pointing forward level, 180 = up; negative = tilted back), read off the 1080p video
BLADE_KEYS={57:-150,59:59,60:34,62:36,64:40,66:39,70:38,76:39,84:35,88:47,92:74,96:96,100:108}
FIX=(57,100,4)   # first, last frame at full strength, blend-out frames after
def strike_w(T):
  """per-frame smoothing multiplier: 1 = full smoothing, STRIKE_MULT through the downswing (52-60) and hit, ramps 46-52 and 60-66"""
  t=np.arange(T,dtype=float);w=np.ones(T)
  lo=np.clip((t-46)/6,0,1);hi=np.clip((66-t)/6,0,1);core=np.minimum(lo,hi)
  return 1-(1-STRIKE_MULT)*core
def whit(Y,lam,wdata):
  """Y [T,k]; minimise sum w (x-y)^2 + sum lam_t (d2 x)^2"""
  T=len(Y);D=diags([1,-2,1],[0,1,2],shape=(T-2,T));L=diags(lam[1:-1])
  A=(diags(wdata)+D.T@L@D).tocsc();return np.column_stack([spsolve(A,wdata*Y[:,k]) for k in range(Y.shape[1])])
def qcont(q):
  q=q.copy()
  for t in range(1,len(q)):
    if np.dot(q[t],q[t-1])<0:q[t]=-q[t]
  return q
def smooth_rots(Rs,lam,wdata):
  q=qcont(Rot.from_matrix(Rs).as_quat());s=whit(q,lam,wdata);return Rot.from_quat(s/np.linalg.norm(s,axis=1,keepdims=True)).as_matrix()
def spikes(Rs,thr=20):
  """frames where the rotation jumps away and comes back (> thr deg off the midpoint of its neighbours)"""
  T=len(Rs);bad=[]
  r=Rot.from_matrix(Rs)
  for t in range(1,T-1):
    mid=Rot.from_rotvec((r[t-1].inv()*r[t+1]).as_rotvec()*0.5)*r[t-1] if False else None
    a=np.degrees((r[t-1].inv()*r[t]).magnitude());b=np.degrees((r[t].inv()*r[t+1]).magnitude());c=np.degrees((r[t-1].inv()*r[t+1]).magnitude())
    if min(a,b)>thr and c<0.5*min(a,b):bad.append(t)
  return bad
def to_theta(m,R):
  th=np.zeros((len(R),m.D))
  for j,i in enumerate(m.J):th[:,3+3*j:6+3*j]=Rot.from_matrix(np.einsum('ji,tjk->tik',m.rig.restR[i],R[:,i])).as_rotvec()
  return th
def aim_blade(m,R,hips,world):
  G=world();rh=m.rig.idx['RightHand'];par=m.rig.parent;bl=blade_dirs(m,G);T=len(R)
  ks=sorted(BLADE_KEYS);ang=np.interp(np.arange(T),ks,[BLADE_KEYS[k] for k in ks])
  a0,a1,bo=FIX
  for t in range(a0,a1+bo+1):
    if t==58:continue
    a=np.radians(ang[min(t,a1)]);d=np.array([0,-np.cos(a),np.sin(a)])
    wt=1.0 if t<=a1 else 1-(t-a1)/(bo+1)
    b=bl[t];ax=np.cross(b,d);s=np.linalg.norm(ax);c=np.dot(b,d)
    rv=ax/max(s,1e-9)*np.arctan2(s,c)*wt
    R[t,rh]=np.linalg.inv(G[t,par[rh],:3,:3])@Rot.from_rotvec(rv).as_matrix()@G[t,rh,:3,:3]
def run(preset,log=print):
  m=model();th=TH.copy();T=len(th);R=localR(m,th);hips=th[:,:3].copy()
  def world():
    th2=to_theta(m,R);th2[:,:3]=hips;return m.G(th2)
  par=m.rig.parent;idx=m.rig.idx
  wdata=np.ones(T);wdata[58]=0   # frame 58 is dropped from the clip (blade flip): no data there
  # (1) blade fix
  aim_blade(m,R,hips,world);a0,a1,bo=FIX
  log('blade fix: frames %d-%d, blend out by %d'%(a0,a1,a1+bo))
  if preset is None:return m,R,hips
  P=PRESETS[preset];sw=strike_w(T)
  # (2) despike + (3) local smoothing of the arms and toes
  for side in ('Left','Right'):
    for n,key in (('Arm','arm'),('ForeArm','arm'),('ToeBase','toe')):
      i=idx[side+n];w=wdata.copy();sp=[t for t in spikes(R[:,i]) if not (52<=t<=60 and key=='arm')];w[sp]=0
      if sp:log(f'  despike {side+n}: frames {sp}')
      R[:,i]=smooth_rots(R[:,i],P[key]*(sw if key=='arm' else np.ones(T)),w)
  i=idx['Neck'];R[:,i]=smooth_rots(R[:,i],P['head']*np.ones(T),wdata)
  G0=world()
  for side in ('Left','Right'):
    plant=np.zeros(T,bool)
    for sd,a,b in CONTACTS:
      if sd==side:plant[a:b+1]=True
    if plant.all():continue
    for n in ('UpLeg','Leg'):
      i=idx[side+n];w=np.where(plant,1000.0,wdata);R[:,i]=smooth_rots(R[:,i],P['foot']*sw,w)
  # world-direction smoothing for hands, head, feet (applied parent-first)
  G=world()
  for n,key,lam in (('LeftHand','hand',None),('RightHand','hand',None),('Head','head',None),('LeftFoot','foot',None),('RightFoot','foot',None)):
    i=idx[n];W=G[:,i,:3,:3].copy();w=wdata.copy()
    sp=spikes(W)
    if key=='hand':sp=[t for t in sp if not 52<=t<=60]
    w[sp]=0
    if sp:log(f'  despike {n}: frames {sp}')
    lt=P[key]*(sw if key=='hand' else np.ones(T))
    if key=='foot':  # (4) planted: turn the foot so its toe stays on the plant's own spot
      tb=idx[n.replace('Foot','ToeBase')]
      for side,a,b in CONTACTS:
        if side+'Foot'!=n:continue
        tgt=np.median(G0[a:b+1,tb,:3,3],0)
        for t in range(a,b+1):
          cur=G[t,tb,:3,3]-G[t,i,:3,3];want=tgt-G[t,i,:3,3];want[1]=cur[1]  # keep the toe's height
          ax=np.cross(cur,want);sn=np.linalg.norm(ax);rv=ax/max(sn,1e-9)*np.arctan2(sn,cur@want)
          W[t]=Rot.from_rotvec(rv).as_matrix()@W[t]
        w[a:b+1]=1000
    Ws=smooth_rots(W,lt,w)
    R[:,i]=np.einsum('tji,tjk->tik',G[:,par[i],:3,:3],Ws)
    G=world()
  aim_blade(m,R,hips,world)  # (5) re-aim after smoothing: direction exact, roll smoothed
  return m,R,hips
if __name__=='__main__':
  preset=sys.argv[1];m,R,hips=run(None if preset=='none' else preset)
  th=to_theta(m,R);th[:,:3]=hips;np.save(sys.argv[2],th);print('saved',sys.argv[2])
