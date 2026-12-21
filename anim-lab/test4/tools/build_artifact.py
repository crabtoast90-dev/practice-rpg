# Builds the publishable copy of page/knight4.html into the folder given (models wrapped as JS modules, as tests 1-3 did).
import base64, os, shutil, sys
src = os.path.join(os.path.dirname(__file__), '..', '..', 'page'); out = sys.argv[1]
os.makedirs(out + '/tex2', exist_ok=True); os.makedirs(out + '/clips', exist_ok=True)
for f in ['gear2.js', 'clothfix.js', 'tex2/cape.png', 'tex2/skirt.jpg', 'tex2/ribbon.jpg', 'clips/fitted.json', 'clips/test4_stage1.json', 'clips/test4_fitted.json', 'clips/test4_smooth_moderate.json', 'clips/test4_smooth_strong.json', 'clips/test4_reference.mp4']:
    shutil.copy(f'{src}/{f}', f'{out}/{f}')
for g in ['knight2', 'sword2', 'knight', 'knight4']:
    open(f'{out}/{g}_glb.js', 'w').write('export default "' + base64.b64encode(open(f'{src}/{g}.glb', 'rb').read()).decode() + '";\n')
h = open(f'{src}/knight4.html').read()
old = "const [g2,sw,g1,g4,...cj]=await Promise.all([L.loadAsync('knight2.glb'),L.loadAsync('sword2.glb'),L.loadAsync('knight.glb'),L.loadAsync('knight4.glb'),"
assert old in h
h = h.replace(old, "const glb=n=>import(`./${n}_glb.js`).then(m=>{const b=Uint8Array.from(atob(m.default),c=>c.charCodeAt(0));return L.parseAsync(b.buffer,'')});\nconst [g2,sw,g1,g4,...cj]=await Promise.all([glb('knight2'),glb('sword2'),glb('knight'),glb('knight4'),")
h = h.replace(' <a href="index.html">Test 1</a> · <a href="knight2.html">Test 2</a>', '')
open(f'{out}/index.html', 'w').write(h)
print('built', out)
