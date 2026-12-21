import json,sys,time,urllib.request,base64,os
def req(method,url,body=None):
    data=json.dumps(body).encode() if body is not None else None
    r=urllib.request.Request(url,data=data,method=method,headers={'Content-Type':'application/json','Authorization':'Key dummy'})
    with urllib.request.urlopen(r,timeout=120) as f: return json.load(f)
def datauri(p):
    mt='image/png' if p.endswith('png') else 'image/jpeg'
    return f'data:{mt};base64,'+base64.b64encode(open(p,'rb').read()).decode()
def run(app,body,poll=10):
    sub=req('POST',f'https://queue.fal.run/{app}',body)
    print('submitted',sub.get('request_id'),flush=True)
    while True:
        st=req('GET',sub['status_url'])
        if st['status']=='COMPLETED': break
        if st['status'] not in('IN_QUEUE','IN_PROGRESS'): print(st); break
        time.sleep(poll)
    return req('GET',sub['response_url'])
def get(url,out): urllib.request.urlretrieve(url,out)
