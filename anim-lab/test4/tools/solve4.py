"""Fit a two-panel video directly on our knight's own rig (no template body, no retargeting).

Stage J: 2D joints from both panels -> joint rotations of our skeleton (bone lengths fixed by the rig),
         with joint limits, planted feet pinned, floor, smoothness between frames.
Stage S: silhouette refinement: rendered outline of our skinned mesh pulled onto the video matte's outline
         in both panels (trimmed bidirectional contour matching, re-rendered every pass), same priors.

python solve4.py rig.glb tracks.npz alpha.npz cams.json outdir [config.json]
"""
import sys,os,json,time,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rig4 import *
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix
from scipy.spatial import cKDTree
import cv2

SOLVE=['Hips','Spine','Spine1','Spine2','Neck','Head',
       'LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand',
       'LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase']
# COCO-WholeBody index -> bone it rides on (offset calibrated from the first frames)
KP={0:'Head',1:'Head',2:'Head',3:'Head',4:'Head',5:'LeftArm',6:'RightArm',7:'LeftForeArm',8:'RightForeArm',
    9:'LeftHand',10:'RightHand',11:'LeftUpLeg',12:'RightUpLeg',13:'LeftLeg',14:'RightLeg',15:'LeftFoot',16:'RightFoot',
    17:'LeftToeBase',18:'LeftToeBase',19:'LeftFoot',20:'RightToeBase',21:'RightToeBase',22:'RightFoot',100:'LeftHand',121:'RightHand',96:'LeftHand',108:'LeftHand',117:'RightHand',129:'RightHand'}
KPI=list(KP)
# prior spread per solved joint (radians): how far from the start pose a joint is expected to rotate
SPREAD={'Hips':1.0,'Spine':0.5,'Spine1':0.5,'Spine2':0.5,'Neck':0.5,'Head':0.6,'LeftShoulder':0.25,'RightShoulder':0.25,
        'LeftHand':0.7,'RightHand':0.7,'LeftToeBase':0.5,'RightToeBase':0.5}

def smin(v):return 0.5*(v-np.sqrt(v*v+1e-6))  # smooth min(v,0)

def setup_gear(m,cfg):
  if cfg.get('start'):m.rig.set_start(json.load(open(cfg['start'])));m.G0=m.rig.rest()
  if cfg.get('gear'):
    gear=json.load(open(cfg['gear']))
    for g in gear:
      if g['name']=='cape' and cfg.get('cape_alpha'):g['alpha']=cfg['cape_alpha']
    ids=m.rig.add_gear(gear);m.gear_ids=ids
    m.set_hang([(np.array(ids[n]),'Hips',1.0) for n in ('skirt','ribbon1','ribbon2') if n in ids]+[(np.array(ids['cape']),'Spine2',1.0)])

class Model:
  def __init__(s,rigpath,cams,cfg):
    s.rig=Rig(rigpath);s.cams=cams;s.cfg=cfg
    s.J=[s.rig.idx[n] for n in SOLVE];s.D=3+3*len(s.J)
    s.G0=s.rig.rest()
    s.kb=np.array([s.rig.idx[KP[k]] for k in KPI])
    s.capew=None;s.px=cams[0]['s']/245.0  # pixel tolerances are set for 480-line video
  def set_hang(s,groups):
    """groups: list of (vertex ids, anchor bone, weight). Lower parts keep only the anchor's heading and horizontal travel."""
    s.G0=s.rig.rest();P0=s.rig.skin(s.G0);s.P0=P0;s.hang=[]
    for vid,bone,w in groups:
      vid=np.asarray(vid);a=s.rig.idx[bone];top=s.G0[a,1,3]
      ww=w*np.clip((top-0.02-P0[vid,1])/0.35,0,1);s.hang.append((vid,a,ww))
    s.capew=np.zeros(len(P0))
    for vid,a,ww in s.hang:s.capew[vid]=np.maximum(s.capew[vid],ww)
  def set_cape(s,w):
    """w: per-vertex cape weight 0..1. Cape hangs: lower parts keep only the chest's heading and horizontal travel."""
    P0=s.rig.skin(s.G0);s.P0=P0;ch=s.rig.idx['Spine2'];s.ch=ch;y0=s.G0[ch,1,3]
    s.capew=w*np.clip((y0-0.05-P0[:,1])/0.45,0,1)
  def verts(s,Gt,vid=None):
    P=s.rig.skin(Gt,vid)
    if s.capew is None:return P
    if getattr(s,'hang',None):return s._hang(Gt,P,vid)
    w=s.capew if vid is None else s.capew[vid]
    sel=w>0
    if not sel.any():return P
    P0=s.P0 if vid is None else s.P0[vid];c=Gt[s.ch,:3,3];c0=s.G0[s.ch,:3,3]
    fwd=Gt[s.ch,:3,:3]@np.linalg.inv(s.G0[s.ch,:3,:3])@np.array([0,0,1.]);yaw=np.arctan2(fwd[0],fwd[2])
    cy,sy=np.cos(yaw),np.sin(yaw);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    h=(P0[sel]-c0)@Ry.T;h[:,0]+=c[0];h[:,2]+=c[2];h[:,1]=P0[sel,1]
    h[:,1]=np.maximum(h[:,1],0.0)
    P=P.copy();P[sel]=P[sel]*(1-w[sel,None])+h*w[sel,None];return P
  def G(s,th):
    """th [...,D] -> world matrices [...,N,4,4]"""
    sh=th.shape[:-1];R=np.broadcast_to(s.rig.restR,sh+s.rig.restR.shape).copy()
    d=th[...,3:].reshape(sh+(len(s.J),3))
    R[...,s.J,:,:]=R[...,s.J,:,:]@rotvec(d)
    return s.rig.world(R,s.rig.restT[0]+th[...,:3])
  def kp3(s,G):
    """keypoints in world [...,K,3]"""
    M=G[...,s.kb,:,:];return np.einsum('...kij,kj->...ki',M[...,:3,:3],s.off)+M[...,:3,3]

def load_tracks(path,cams,jump=0.08):
  a=np.load(path);xy=a['xy'][:,:,KPI].astype(float);cf=a['confidence'][:,:,KPI].astype(float)
  # glitch filter: a point more than `jump` metres from the median of its 7-frame neighbourhood is ignored
  T=len(xy);from scipy.ndimage import median_filter
  for v,c in enumerate(cams):
    med=median_filter(xy[:,v],size=(7,1,1),mode='nearest');bad=np.linalg.norm(xy[:,v]-med,axis=-1)>jump*c['s']
    cf[:,v][bad]=0
  return xy,cf,float(a['fps'])

def calibrate_offsets(m,xy,cf,frames=range(0,6)):
  """3D position of each keypoint from both panels over the first (standing) frames, stored relative to its bone."""
  K=len(KPI);off=np.zeros((K,3))
  for k in range(K):
    b=m.kb[k];Gb=m.G0[b];prior=Gb[:3,3]
    A=[];y=[]
    for t in frames:
      for v,c in enumerate(m.cams):
        R=cam_axes(c['yaw']);w=cf[t,v,k]
        A.append(w*c['s']*R[0]);y.append(w*(xy[t,v,k,0]-c['cx']))
        A.append(-w*c['s']*R[1]);y.append(w*(xy[t,v,k,1]-c['cy']))
    lam=0.3*m.cams[0]['s']  # weak pull to the bone's own joint for points hidden in one view
    A+=list(lam*np.eye(3));y+=list(lam*prior)
    P=np.linalg.lstsq(np.array(A),np.array(y),rcond=None)[0]
    off[k]=np.linalg.inv(Gb)[:3,:3]@P+np.linalg.inv(Gb)[:3,3]
  return off

def knee_sign(m):
  """+1 if a positive x rotation of the shin bends the knee the natural way (foot goes back)."""
  out={}
  for side in ('Left','Right'):
    th=np.zeros(m.D);j=SOLVE.index(side+'Leg');th[3+3*j]=0.5
    out[side]=1 if (m.G(th)[m.rig.idx[side+'Foot'],2,3]<m.G0[m.rig.idx[side+'Foot'],2,3]) else -1
  return out

def contacts_auto(xy,cf,fps,cams):
  """planted-foot windows from the ankle/heel/toe tracks: slow in both panels and near the lowest height."""
  res=[]
  for side,ids in (('Left',[15,17,19]),('Right',[16,20,22])):
    ki=[KPI.index(i) for i in ids]
    p=xy[:,:,ki].mean(2)  # T,V,2
    sp=np.linalg.norm(np.diff(p,axis=0),axis=-1).max(1)*fps/cams[0]['s']  # m/s, worst panel
    sp=np.r_[sp[0],sp]
    low=p[:,:,1].max(1)  # lowest (largest y) per frame
    h=(p[:,0,1].max()-p[:,0,1])/cams[0]['s']
    ok=(sp<0.35)&(h<0.06)
    t=0
    while t<len(ok):
      if ok[t]:
        a=t
        while t<len(ok) and ok[t]:t+=1
        if t-1-a>=3:res.append([side,a,t-1])
      else:t+=1
  return res

def build_problem(m,T,xy,cf,contacts,extra=None,w=None):
  w={**dict(kp=1.0,sig_px=2.5*m.px,acc=0.02,vel=0.08,prior=1.0,lim=0.08,foot=0.004,floor=0.005),**(w or {})}
  D=m.D;K=len(KPI);ks=knee_sign(m)
  sigma=np.ones(D);
  for j,n in enumerate(SOLVE):sigma[3+3*j:6+3*j]=SPREAD.get(n,1.2)
  sigma[:3]=0.5
  lim_ids=[]  # (param index, kind)
  for side in ('Left','Right'):
    j=SOLVE.index(side+'Leg');lim_ids+=[(3+3*j+1,'off'),(3+3*j+2,'off'),(3+3*j,'knee'+side)]
    j=SOLVE.index(side+'ForeArm');lim_ids+=[(3+3*j+1,'twist')]
    j=SOLVE.index(side+'Arm');lim_ids+=[(3+3*j+1,'twist')]
    j=SOLVE.index(side+'UpLeg');lim_ids+=[(3+3*j+1,'twist')]
  fid={s:[m.rig.idx[s+'Foot'],m.rig.idx[s+'ToeBase']] for s in ('Left','Right')}
  floor0={s:[m.G0[i,1,3] for i in fid[s]] for s in fid}
  cwin=[]
  for side,a,b in contacts:
    for t in range(a+1,b+1):cwin.append((side,a,t))
  cfr=[(side,t) for side,a,b in contacts for t in range(a,b+1)]
  cw_t=np.array([t for side,a,t in cwin for i in fid[side]],int);cw_a=np.array([a for side,a,t in cwin for i in fid[side]],int);cw_i=np.array([i for side,a,t in cwin for i in fid[side]],int)
  cf_t=np.array([t for side,t in cfr for i in fid[side]],int);cf_i=np.array([i for side,t in cfr for i in fid[side]],int)
  cf_h=np.array([floor0[side][q] for side,t in cfr for q in range(2)])
  def resid(x):
    th=x.reshape(T,D);G=m.G(th);out=[]
    P=m.kp3(G)  # T,K,3
    for v,c in enumerate(m.cams):
      uv=project(P,c);e=(uv-xy[:,v])/w['sig_px']*np.sqrt(cf[:,v,:,None])*w['kp']
      out.append(e.ravel())
    out.append((np.diff(th,2,axis=0)/(w['acc']*sigma)).ravel())
    out.append((np.diff(th,1,axis=0)/(w['vel']*sigma*4)).ravel())
    out.append((th/(sigma*w['prior']*3)).ravel())
    L=[]
    for i,k in lim_ids:
      v=th[:,i]
      if k=='off':L.append(v/0.15)
      elif k=='twist':L.append(v/0.6)
      else:L.append(smin(v*ks[k[4:]])/0.05)
    out.append(np.concatenate(L)*1.0)
    if len(cw_t):
      out.append(((G[cw_t,cw_i,:3,3]-G[cw_a,cw_i,:3,3])/w['foot']).ravel())
      out.append((G[cf_t,cf_i,1,3]-cf_h)/w['floor'])
    # nothing below the floor
    fl=np.concatenate([smin(G[:,fid[s][q],1,3]-floor0[s][q]+0.01) for s in fid for q in (0,1)])/w['floor']
    out.append(fl)
    if extra is not None:out.append(extra(th,G))
    return np.concatenate(out)
  return resid

def sparsity(m,T,n_res_fn,x0,extra_rows=None):
  """Jacobian sparsity by probing frame blocks (residual rows touched when one frame's params change)."""
  D=m.D;r0=n_res_fn(x0);S=lil_matrix((len(r0),T*D),dtype=np.int8)
  for t in range(T):
    x=x0.copy();x[t*D:(t+1)*D]+=0.01*np.random.RandomState(t).randn(D)
    rows=np.nonzero(np.abs(n_res_fn(x)-r0)>0)[0]
    for r in rows:S[r,t*D:(t+1)*D]=1
  return S

def solve_frames(m,T,xy,cf,init=None):
  """frame-by-frame warm start (each frame from the previous), keypoints + priors only"""
  D=m.D;th=np.zeros((T,D)) if init is None else init.copy()
  for t in range(T):
    if t>0 and init is None:th[t]=th[t-1]
    f=build_problem(m,1,xy[t:t+1],cf[t:t+1],[])
    th[t]=least_squares(f,th[t],method='lm',max_nfev=400).x
  return th

def stage_J(m,xy,cf,contacts,th0,iters=40):
  T=len(xy);D=m.D
  f=build_problem(m,T,xy,cf,contacts)
  S=sparsity(m,T,f,th0.ravel())
  r=least_squares(f,th0.ravel(),jac_sparsity=S,method='trf',loss='soft_l1',f_scale=3.0,max_nfev=iters,x_scale='jac',verbose=0)
  return r.x.reshape(T,D),r

# ---------------- silhouettes ----------------
def contour(mask):
  c,_=cv2.findContours(mask.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
  c=[q[:,0] for q in c if len(q)>8]
  if not c:return np.zeros((0,2)),np.zeros((0,2))
  pix=np.concatenate(c).astype(float)
  b=cv2.GaussianBlur(mask.astype(np.float32),(0,0),2.0)
  x,y=pix[:,0].astype(int),pix[:,1].astype(int)
  dx=cv2.Sobel(b,cv2.CV_32F,1,0,ksize=3)[y,x];dy=cv2.Sobel(b,cv2.CV_32F,0,1,ksize=3)[y,x]
  n=-np.stack([dx,dy],1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9  # outward
  return pix,n

def iou(a,b):return (a&b).sum()/max((a|b).sum(),1)

def _hang(s,Gt,P,vid=None):
  P=P.copy()
  for gv,a,ww in s.hang:
    if vid is None:sel=gv;w=ww;dst=gv
    else:
      pos=np.searchsorted(gv,vid);pos=np.clip(pos,0,len(gv)-1);hit=gv[pos]==vid
      if not hit.any():continue
      dst=np.nonzero(hit)[0];sel=vid[hit];w=ww[pos[hit]]
    P0=s.P0[sel];c=Gt[a,:3,3];c0=s.G0[a,:3,3]
    fwd=Gt[a,:3,:3]@np.linalg.inv(s.G0[a,:3,:3])@np.array([0,0,1.]);yaw=np.arctan2(fwd[0],fwd[2])
    cy,sy=np.cos(yaw),np.sin(yaw);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    h=(P0-c0)@Ry.T;h[:,0]+=c[0];h[:,2]+=c[2];h[:,1]=P0[:,1]
    P[dst]=P[dst]*(1-w[:,None])+h*w[:,None]
  return P
Model._hang=_hang

class Silhouettes:
  def __init__(s,m,alpha):
    s.m=m;s.A=alpha;c=m.cams[0];s.pw,s.H=c['panel'][2],c['panel'][3];s.ras=Raster(s.pw,s.H)
    s.tgt=[]
    for t in range(len(alpha)):
      row=[]
      for v,cm in enumerate(m.cams):
        x,y,w,h=cm['panel'];mk=alpha[t,y:y+h,x:x+w]>127;row.append((mk,)+contour(mk))
      s.tgt.append(row)
  def render(s,G,t,v,mode=0):
    P=s.m.verts(G[t]);return s.ras.render(P,s.m.rig.F,s.m.cams[v],mode),P
  def scores(s,G):
    out=np.zeros((len(G),len(s.m.cams)))
    for t in range(len(G)):
      P=s.m.verts(G[t])
      for v,c in enumerate(s.m.cams):out[t,v]=iou(s.ras.render(P,s.m.rig.F,c)[...,3]>0,s.tgt[t][v][0])
    return out
  def associate(s,G,step=4,maxd=40):
    """for every frame and panel: points on the model's outline (as vertex+barycentric) matched to the video outline"""
    rig=s.m.rig;pairs=[]
    tree_cache={}
    for t in range(len(G)):
      P=s.m.verts(G[t])
      for v,c in enumerate(s.m.cams):
        img=s.ras.render(P,rig.F,c);mk=img[...,3]>0
        mp,mn=contour(mk);tm,tp,tn=s.tgt[t][v]
        if len(mp)==0 or len(tp)==0:continue
        mp,mn=mp[::step],mn[::step]
        # world point under each model outline pixel (step 1 px inside along the normal)
        q=np.round(mp-mn*1.0).astype(int);q[:,0]=q[:,0].clip(0,s.pw-1);q[:,1]=q[:,1].clip(0,s.H-1)
        W3=img[q[:,1],q[:,0],:3];ok=img[q[:,1],q[:,0],3]>0
        # nearest model vertex carries the point (skinning weights of that vertex)
        vid=cKDTree(P).query(W3)[1]
        # model->target and target->model
        A=np.c_[tp,tn*6];B=np.c_[mp,mn*6]
        i1=cKDTree(A).query(B)[1]
        tsel=np.arange(0,len(tp),step);i2=cKDTree(B).query(A[tsel])[1]
        mi=np.r_[np.arange(len(mp)),i2];ti=np.r_[i1,tsel]
        nrm=mn[mi]+tn[ti];nrm/=np.linalg.norm(nrm,axis=1,keepdims=True)+1e-9
        d=((tp[ti]-mp[mi])*nrm).sum(1);dist=np.linalg.norm(tp[ti]-mp[mi],axis=1)
        keep=ok[mi]&(dist<maxd)&((mn[mi]*tn[ti]).sum(1)>0.2)
        if keep.sum()==0:continue
        # target position for the carried vertex: its current projection moved by d along nrm
        uv=project(P[vid[mi[keep]]],c)
        pairs.append((t,v,vid[mi[keep]],uv+nrm[keep]*d[keep,None],nrm[keep],1.0/np.sqrt(keep.sum())))
    return pairs

def silhouette_term(m,pairs,T,sig_px=1.5,wsil=1.0,fw=None):
  # group by frame for speed
  byt={}
  for p in pairs:byt.setdefault(p[0],[]).append(p)
  def f(th,G):
    out=[]
    for t in range(T):
      for (_,v,vid,tgt,nrm,wt) in byt.get(t,[]):
        P=m.verts(G[t],vid);uv=project(P,m.cams[v])
        out.append(((tgt-uv)*nrm).sum(1)*wt*wsil/sig_px*8*(1 if fw is None else fw[t]))
    return np.concatenate(out) if out else np.zeros(0)
  return f

def stage_S(m,sil,xy,cf,contacts,th,passes=5,iters=12,log=print,boost=None,maxd=40):
  T=len(th)
  for k in range(passes):
    G=m.G(th);pairs=sil.associate(G,maxd=maxd*m.px,step=max(1,int(round(4*m.px))))
    fw=None
    if boost:
      sc0=sil.scores(G);fw=np.where(sc0.min(1)<boost[0],boost[1],1.0)
      log('  boosted frames',list(np.nonzero(fw>1)[0]))
    f=build_problem(m,T,xy,cf,contacts,extra=silhouette_term(m,pairs,T,sig_px=1.5*m.px,fw=fw),w=dict(kp=0.6))
    S=sparsity(m,T,f,th.ravel())
    r=least_squares(f,th.ravel(),jac_sparsity=S,method='trf',loss='soft_l1',f_scale=3.0,max_nfev=iters,x_scale='jac')
    th=r.x.reshape(T,m.D)
    sc=sil.scores(m.G(th));log(f'  pass {k+1}: front {sc[:,0].mean()*100:.1f}%  side {sc[:,1].mean()*100:.1f}%')
  return th

# ---------------- export: three.js AnimationClip JSON (same format as test 1's clips) ----------------
def to_clip(m,th,fps,name='fitted4'):
  from scipy.spatial.transform import Rotation
  T=len(th);times=(np.arange(T)/fps).round(6).tolist();tracks=[]
  R=np.broadcast_to(m.rig.restR,(T,)+m.rig.restR.shape).copy();d=th[:,3:].reshape(T,len(m.J),3)
  R[:,m.J]=R[:,m.J]@rotvec(d)
  for i,n in enumerate(m.rig.names):
    q=Rotation.from_matrix(R[:,i]).as_quat()
    for t in range(1,T):
      if np.dot(q[t],q[t-1])<0:q[t]=-q[t]
    tracks.append({'name':'mixamorig'+n+'.quaternion','type':'quaternion','times':times,'values':q.round(6).ravel().tolist()})
    if i==0:tracks.insert(0,{'name':'mixamorigHips.position','type':'vector','times':times,'values':(m.rig.restT[0]+th[:,:3]).round(5).ravel().tolist()})
  return {'name':name,'duration':round((T-1)/fps,6),'tracks':tracks}

def main():
  rigp,trk,alp,camp,out=sys.argv[1:6];cfg=json.load(open(sys.argv[6])) if len(sys.argv)>6 else {}
  os.makedirs(out,exist_ok=True);logf=open(os.path.join(out,'log.txt'),'a')
  def log(*a):
    s=' '.join(map(str,a));print(s,flush=True);logf.write(s+'\n');logf.flush()
  cams=json.load(open(camp));m=Model(rigp,cams,cfg)
  if cfg.get('cape'):m.set_cape(np.load(cfg['cape']))
  setup_gear(m,cfg)
  xy,cf,fps=load_tracks(trk,cams);T=len(xy)
  m.off=calibrate_offsets(m,xy,cf)
  contacts=cfg.get('contacts') or contacts_auto(xy,cf,fps,cams)
  log('contacts',contacts)
  # cleanup: while a foot is planted, its tracked points that stray from the plant are tracker swaps, not motion
  FK={'Left':[15,17,18,19],'Right':[16,20,21,22]};nz=0
  for side,a,b in contacts:
    ki=[KPI.index(i) for i in FK[side]]
    for v,c in enumerate(cams):
      ref=np.median(xy[a:b+1,v][:,ki],axis=0);d=np.linalg.norm(xy[a:b+1,v][:,ki]-ref,axis=-1);bad=d>0.06*c['s']
      sub=cf[a:b+1,v];blk=sub[:,ki];nz+=int((bad&(blk>0)).sum());blk[bad]=0;sub[:,ki]=blk;cf[a:b+1,v]=sub
  log('planted-foot points ignored',nz)
  t0=time.time()
  if cfg.get('resume'):th=np.load(cfg['resume'])
  else:
    th=np.load(cfg['warm']) if cfg.get('warm') else solve_frames(m,T,xy,cf);np.save(os.path.join(out,'theta_warm.npy'),th);log('warm start',round(time.time()-t0,1),'s')
    th,r=stage_J(m,xy,cf,contacts,th,iters=cfg.get('j_iters',30));log('stage J',round(time.time()-t0,1),'s cost',round(r.cost,1))
  alpha=np.load(alp)['alpha'];sil=Silhouettes(m,alpha)
  sJ=sil.scores(m.G(th));np.save(os.path.join(out,'theta_J.npy'),th);np.save(os.path.join(out,'scores_J.npy'),sJ)
  log(f'joints only: front {sJ[:,0].mean()*100:.1f}%  side {sJ[:,1].mean()*100:.1f}%')
  th=stage_S(m,sil,xy,cf,contacts,th,passes=cfg.get('passes',5),log=log,boost=cfg.get('boost'),maxd=cfg.get('maxd',40))
  sS=sil.scores(m.G(th));np.save(os.path.join(out,'theta_S.npy'),th);np.save(os.path.join(out,'scores_S.npy'),sS)
  log(f'silhouettes: front {sS[:,0].mean()*100:.1f}%  side {sS[:,1].mean()*100:.1f}%  ({round(time.time()-t0)} s)')
  json.dump({'clip':to_clip(m,th,fps),'contacts':contacts,'fps':fps},open(os.path.join(out,'clip_raw.json'),'w'))
  np.save(os.path.join(out,'offsets.npy'),m.off)

if __name__=='__main__':main()
