"""Matte for a flat light-grey studio backdrop: colour distance from the backdrop, holes filled, one body per panel.
python matte4.py video.mp4 out.npz [cols=2] [thr=10]"""
import sys,numpy as np,cv2
src,out=sys.argv[1:3];cols=int(sys.argv[3]) if len(sys.argv)>3 else 2;thr=float(sys.argv[4]) if len(sys.argv)>4 else 10
cap=cv2.VideoCapture(src);A=[]
while True:
  ok,f=cap.read()
  if not ok:break
  f=cv2.GaussianBlur(f,(3,3),0).astype(np.float32)
  H,W=f.shape[:2];m=np.zeros((H,W),np.uint8);pw=W//cols
  for c in range(cols):
    p=f[:,c*pw:(c+1)*pw]
    border=np.concatenate([p[:6].reshape(-1,3),p[:,:6].reshape(-1,3),p[:,-6:].reshape(-1,3)])
    bg=np.median(border,0)
    d=np.abs(p-bg).max(-1)
    a=(d>thr).astype(np.uint8)
    a=cv2.morphologyEx(a,cv2.MORPH_OPEN,np.ones((2,2),np.uint8))
    a=cv2.morphologyEx(a,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
    n,lab,st,_=cv2.connectedComponentsWithStats(a)
    if n>1:
      k=1+np.argmax(st[1:,4]);keep=(lab==k)
      for j in range(1,n):  # keep big pieces near the body (a detached hand or hem)
        if j!=k and st[j,4]>H*0.02*H*0.02: keep|=lab==j
      a=keep.astype(np.uint8)
    # fill holes
    ff=a.copy();cv2.floodFill(ff,np.zeros((H+2,pw+2),np.uint8),(0,0),1)
    a=a|(1-ff)
    m[:,c*pw:(c+1)*pw]=a*255
  A.append(m)
np.savez_compressed(out,alpha=np.array(A))
print(out,np.array(A).shape)
