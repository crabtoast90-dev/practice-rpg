"""Rendered fitted frames beside the video, front and side, video outline in red over our render.
python compare4.py rig.glb video.mp4 alpha.npz cams.json theta.npy offsets.npy out.jpg frames(comma)"""
import sys,os,json,numpy as np,cv2;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from solve4 import *
rigp,vid,alp,camp,thp,offp,out,fr=sys.argv[1:9];frames=[int(x) for x in fr.split(',')]
cams=json.load(open(camp));m=Model(rigp,cams,{})
if len(sys.argv)>9 and sys.argv[9]!='-':
  a=sys.argv[9]
  if a.endswith('.json'):setup_gear(m,json.load(open(a)))
  else:m.set_cape(np.load(a))
G0=m.G0;th=np.load(thp);G=m.G(th);A=np.load(alp)['alpha']
cap=cv2.VideoCapture(vid);V=[]
while True:
  ok,f=cap.read()
  if not ok:break
  V.append(f)
c0=cams[0];pw,H=c0['panel'][2],c0['panel'][3];ras=Raster(pw,H);rows=[]
for t in frames:
  P=m.verts(G[t]);cells=[]
  for v,c in enumerate(cams):
    x,y,w,h=c['panel'];vf=V[t][y:y+h,x:x+w].copy()
    img=ras.render(P,m.rig.F,c,mode=1);a=img[...,3]>0
    r=np.full((H,pw,3),205,np.uint8);sh=(np.clip(img[...,0],0,1)*200+30).astype(np.uint8);r[a]=np.stack([sh,sh,sh],-1)[a]
    mk=(A[t,y:y+h,x:x+w]>127).astype(np.uint8);cn,_=cv2.findContours(mk,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(r,cn,-1,(40,40,230),1)
    io=(a&(mk>0)).sum()/max((a|(mk>0)).sum(),1)
    cv2.putText(vf,f'#{t}',(6,20),0,0.6,(0,0,0),2);cv2.putText(r,f'{io*100:.0f}%',(6,20),0,0.6,(0,0,0),2)
    cells+= [vf,r]
  rows.append(np.hstack(cells))
cv2.imwrite(out,np.vstack(rows),[cv2.IMWRITE_JPEG_QUALITY,88]);print(out)
