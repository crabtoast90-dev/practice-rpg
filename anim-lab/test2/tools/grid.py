import sys,json,subprocess
from PIL import Image,ImageDraw
# grid.py name cols "clip:t,clip:t,..." "view,view" [script]
name,specs,views=sys.argv[1],sys.argv[2].split(','),sys.argv[3].split(',')
plan=[]
for sp in specs:
  c,t=sp.split(':')
  for v in views: plan.append({'name':f'{c}_{t}_{v}','clip':c if c in('idle','walk','run','slash') else None,'script':None if c in('idle','walk','run','slash') else c,'t':float(t),'view':v})
json.dump(plan,open(f'pg_{name}.json','w'))
r=subprocess.run(['node','conv/k2shot.mjs',f'pg_{name}.json',f'g_{name}','1200','640'],capture_output=True,text=True);print(r.stdout[-800:],r.stderr[-800:])
w,h=420,560;S=Image.new('RGB',(w*len(views),h*len(specs)))
for i,sp in enumerate(specs):
  for j,v in enumerate(views):
    c,t=sp.split(':');im=Image.open(f'g_{name}/{c}_{t}_{v}.png')
    # main viewport is the left 68%; crop around centre
    W1=int(im.width*0.68);im=im.crop((W1//2-w//2-0,40,W1//2+w//2,40+h)) if v!='close' else im.crop((W1//2-w//2,40,W1//2+w//2,40+h))
    ImageDraw.Draw(im).text((6,6),f'{c} {t}s {v}',fill=(255,255,0));S.paste(im,(j*w,i*h))
S.save(f'grid_{name}.jpg',quality=85);print(S.size)
