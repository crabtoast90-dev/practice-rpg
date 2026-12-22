# Contact sheet of consecutive frames: one row block per view, lane crop, frame numbers drawn.
import sys,glob,os
from PIL import Image,ImageDraw
out,lane,cols,views=sys.argv[1],sys.argv[2],int(sys.argv[3]),sys.argv[4].split()
idx={'A':0,'B':1,'S':2}
for v in views:
  a,d=v.split(':');fs=sorted(glob.glob(f'{out}/{a}_{d}_*.jpg'))
  if not fs: continue
  im0=Image.open(fs[0]);W,H=im0.size
  if lane=='all': box=(0,0,W,H)
  else: i=idx[lane];box=(i*W//3+W//24,0,(i+1)*W//3-W//24,H)
  tw,th=box[2]-box[0],box[3]-box[1]
  if lane=='all': tw,th=tw//2,th//2
  rows=(len(fs)+cols-1)//cols;S=Image.new('RGB',(tw*cols,th*rows),'black');dr=ImageDraw.Draw(S)
  for k,f in enumerate(fs):
    t=Image.open(f).crop(box)
    if lane=='all': t=t.resize((tw,th))
    S.paste(t,((k%cols)*tw,(k//cols)*th));dr.text(((k%cols)*tw+4,(k//cols)*th+4),str(k),fill='yellow')
  S.save(f'{out}/sheet_{lane}_{a}_{d}.jpg',quality=82);print(f'{out}/sheet_{lane}_{a}_{d}.jpg',S.size)
