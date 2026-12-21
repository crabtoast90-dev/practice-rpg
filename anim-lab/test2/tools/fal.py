# One paid fal call through the queue: submit, wait, save the JSON result and any media it returns.
#   python3 -I tools/fal.py <endpoint> <input.json> <out-prefix>
# Images in the input can be local paths written as "file:<path>"; they are sent inline as data URIs.
# FAL_KEY is injected by the cloud proxy; elsewhere export it.
import base64, json, mimetypes, os, sys, time, urllib.request

ep, inp, out = sys.argv[1:4]
auth = {'Authorization': f'Key {os.environ["FAL_KEY"]}'} if os.environ.get('FAL_KEY') else {}


def inline(v):
    if isinstance(v, str) and v.startswith('file:'):
        p = v[5:]
        return f'data:{(mimetypes.guess_type(p)[0] or ('model/gltf-binary' if p.endswith('.glb') else 'application/octet-stream'))};base64,' + base64.b64encode(open(p, 'rb').read()).decode()
    if isinstance(v, list):
        return [inline(x) for x in v]
    if isinstance(v, dict):
        return {k: inline(x) for k, x in v.items()}
    return v


def call(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', **auth}, method='POST' if body is not None else 'GET')
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


body = inline(json.load(open(inp)))
sub = call(f'https://queue.fal.run/{ep}', body)
print('submitted', sub.get('request_id'), flush=True)
t0 = time.time()
while True:
    s = call(sub['status_url']).get('status')
    if s == 'COMPLETED':
        break
    if time.time() - t0 > 1800:
        sys.exit('timed out after 30 min; request ' + sub.get('request_id', ''))
    time.sleep(8)
try:
    res = call(sub['response_url'])
except urllib.error.HTTPError as e:
    sys.exit(f'failed: {e.code} {e.read().decode()[:800]}')
json.dump(res, open(out + '.result.json', 'w'), indent=1)
print(f'done in {time.time() - t0:.0f} s', flush=True)
media = []
if isinstance(res.get('video'), dict):
    media.append(res['video'])
media += [x for x in res.get('images', []) if isinstance(x, dict)]
for i, m in enumerate(media):
    ext = os.path.splitext(m['url'].split('?')[0])[1] or '.bin'
    path = f'{out}{"" if len(media) == 1 else f"-{i + 1}"}{ext}'
    urllib.request.urlretrieve(m['url'], path)
    print('saved', path)
