import sys,json; sys.path.insert(0,'/tmp/claude-0/s/758638794996/scratchpad'); import fal
tag=sys.argv[1]; prompt=open(sys.argv[2]).read().strip(); endframe=len(sys.argv)>3 and sys.argv[3]=='end'
img=fal.datauri('/tmp/claude-0/s/758638794996/scratchpad/shots/panel/two_panel.jpg')
body={'start_image_url':img,'prompt':prompt,'duration':5,'resolution':'480p'}
if endframe: body['end_image_url']=img
r=fal.run('kling/v4.5-preview/image-to-video',body,poll=5)
json.dump(r,open(f'kling_{tag}.json','w'),indent=1); print(json.dumps(r)[:800])
v=r.get('video') or {}
if v.get('url'): fal.get(v['url'],f'kling_{tag}.mp4')
