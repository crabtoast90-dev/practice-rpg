# Builds the publishable copy of page/knight3.html into the folder given (models wrapped as JS modules, as tests 1-2 did).
import base64, os, shutil, sys
src = os.path.join(os.path.dirname(__file__), '..', '..', 'page'); out = sys.argv[1]
os.makedirs(out + '/tex2', exist_ok=True)
for f in ['gear2.js', 'spider3.js', 'tex2/cape.png', 'tex2/skirt.jpg', 'tex2/ribbon.jpg']: shutil.copy(f'{src}/{f}', f'{out}/{f}')
for g in ['knight3', 'knight2', 'sword2', 'spider3']:
    open(f'{out}/{g}_glb.js', 'w').write('export default "' + base64.b64encode(open(f'{src}/{g}.glb', 'rb').read()).decode() + '";\n')
h = open(f'{src}/knight3.html').read()
old = "const [g3,g2,sw,gs]=await Promise.all(['knight3.glb','knight2.glb','sword2.glb','spider3.glb'].map(f=>L.loadAsync(f)));"
assert old in h
h = h.replace(old, "const glb=n=>import(`./${n}_glb.js`).then(m=>{const b=Uint8Array.from(atob(m.default),c=>c.charCodeAt(0));return L.parseAsync(b.buffer,'')});\nconst [g3,g2,sw,gs]=await Promise.all(['knight3','knight2','sword2','spider3'].map(glb));")
h = h.replace(' <a href="knight2.html">Test 2 page</a> · <a href="index.html">Test 1 page</a>', '')
open(f'{out}/index.html', 'w').write(h)
print('built', out)
