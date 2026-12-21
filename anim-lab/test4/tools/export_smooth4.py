"""theta (121 frames) -> page clip exactly as the current test 4 clip was made: frame 58 dropped, last 8 frames eased into the start pose, hit 2.50 s.
python export4.py theta.npy out.json name"""
from smooth4_common import *
import sys,math,subprocess,os
th=np.load(sys.argv[1]) if sys.argv[1]!='orig' else TH;m=model();c=to_clip(m,th,24,sys.argv[3])
for tr in c['tracks']:
  n=len(tr['values'])//len(tr['times']);tr['times']=[x for i,x in enumerate(tr['times']) if i!=58];tr['values']=[v for i in range(121) if i!=58 for v in tr['values'][i*n:(i+1)*n]]
tmp=sys.argv[2]+'.raw.json';json.dump({'clip':c},open(tmp,'w'))
subprocess.run(['python3',os.path.join(T4,'..','tools','trim.py'),tmp,sys.argv[2],'0','120','24','2.5'],check=True);os.remove(tmp)
