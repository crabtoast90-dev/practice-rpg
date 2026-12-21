"""Cape vertices of the knight: light, unsaturated texture AND far from every bone, smoothed over the mesh.
python capesel4.py rig.glb out.npy"""
import sys,os,io,numpy as np;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rig4 import *;from PIL import Image
from scipy.sparse import coo_matrix
r=Rig(sys.argv[1],clothfix=False);j=r.j
t=j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]
im=j['images'][t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))]
bv=j['bufferViews'][im['bufferView']];tex=np.array(Image.open(io.BytesIO(r.bin[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB'))
h,w=tex.shape[:2];c=tex[(r.UV[:,1]*(h-1)).astype(int).clip(0,h-1),(r.UV[:,0]*(w-1)).astype(int).clip(0,w-1)].astype(float)
light=np.clip((c.mean(1)-150)/40,0,1)*(c.max(1)-c.min(1)<30)
G=r.rest();P=r.skin(G);d=np.full(len(P),9.)
for i in range(r.N):
  if r.parent[i]<0 or any(k in r.names[i] for k in ('End','front','Middle4')):continue
  a,b=G[r.parent[i],:3,3],G[i,:3,3];ab=b-a;tt=np.clip(((P-a)@ab)/max(ab@ab,1e-9),0,1);d=np.minimum(d,np.linalg.norm(a+tt[:,None]*ab-P,axis=1))
x=light*np.clip((d-0.07)/0.07,0,1)
F=r.F;i=np.r_[F[:,0],F[:,1],F[:,2],F[:,1],F[:,2],F[:,0]];jj=np.r_[F[:,1],F[:,2],F[:,0],F[:,0],F[:,1],F[:,2]]
A=coo_matrix((np.ones(len(i)),(i,jj)),shape=(len(P),)*2).tocsr();deg=np.asarray(A.sum(1)).ravel()+1
for _ in range(25):x=(A@x+x)/deg
# also weld: same position different UV seam
w=np.clip((x-0.35)/0.3,0,1)
np.save(sys.argv[2],w);print('cape vertices',int((w>0.5).sum()),'of',len(P))
