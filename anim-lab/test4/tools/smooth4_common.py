"""Shared bits for the test 4 smoothing pass (option A): the saved Stage 2 fit, the rig with gear, twitch measures, blade direction."""
import sys,os,json,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from solve4 import *
import os
T4=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','')
cfg={'start':T4+'ref_studio/start.json','gear':T4+'ref_studio/gear.json','cape_alpha':T4+'../page/tex2/cape.png'}
def model():
  m=Model(T4+'model/rig/knight_studio_rigged.glb',json.load(open(T4+'stage2/cams.json')),{});setup_gear(m,cfg);return m
TH=np.load(T4+'stage2/theta_final.npy')
CONTACTS=json.load(open(T4+'stage2/contacts.json'))
def blade(m,G):
  ids=np.array(m.gear_ids['sword']);P0=m.rig.V[ids]
  return ids
def jitter(m,th,skip=None):
  """world-space jitter: residual after a 5-frame robust smoothing, per end point, mm RMS; excludes frame 58 (dropped)"""
  from scipy.ndimage import gaussian_filter1d
  G=m.G(th);out={}
  for n in ('Head','LeftHand','RightHand','LeftFoot','RightFoot','LeftToeBase','RightToeBase'):
    p=G[:,m.rig.idx[n],:3,3]
    acc=np.linalg.norm(np.diff(p,2,axis=0),axis=1)  # per frame 2nd diff (m)
    out[n]=round(float(np.sqrt((acc**2).mean())*1000),2)
  return out
from scipy.spatial.transform import Rotation as Rot
KEEP=np.array([i for i in range(121) if i!=58])   # what plays: frame 58 dropped
TIMES=KEEP/24.0
def localR(m,th):
  T=len(th);R=np.broadcast_to(m.rig.restR,(T,)+m.rig.restR.shape).copy();d=th[:,3:].reshape(T,len(m.J),3)
  R[:,m.J]=R[:,m.J]@rotvec(d);return R
def ang_jit(Rs,t):
  """Rs [T,3,3] world or local; t times. angular acceleration magnitude per interior frame, deg/frame^2 normalised to 24fps steps"""
  w=[];dt=np.diff(t)*24
  for i in range(len(Rs)-1):w.append(Rot.from_matrix(Rs[i].T@Rs[i+1]).as_rotvec()/dt[i])
  w=np.array(w);return np.degrees(np.linalg.norm(np.diff(w,axis=0),axis=1))
def pos_jit(p,t):
  dt=np.diff(t)*24;v=np.diff(p,axis=0)/dt[:,None];return np.linalg.norm(np.diff(v,axis=0),axis=1)*1000
CALM=lambda n:np.r_[0:36,70:n]  # interior-frame indices outside the strike (wind-up top ~42, hit ~60 in source frames)
def blade_dirs(m,G):
  ids=np.array(m.gear_ids['sword']);b=m.rig.idx['RightHand']
  P=m.rig.skin(G[:1],ids)[0];h=G[0,b,:3,3];d=np.linalg.norm(P-h,axis=1)
  tip=ids[np.argmax(d)]
  # hilt: sword vertex nearest the hand
  hilt=ids[np.argmin(d)]
  Pt=m.rig.skin(G,np.array([tip,hilt]))
  v=Pt[:,0]-Pt[:,1];return v/np.linalg.norm(v,axis=1,keepdims=True)
