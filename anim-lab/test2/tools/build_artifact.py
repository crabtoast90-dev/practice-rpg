# Builds the publishable copy of page/knight2.html into the folder given (models wrapped as JS modules, as test 1 did).
import base64, os, shutil, sys
src = os.path.join(os.path.dirname(__file__), '..', '..', 'page'); out = sys.argv[1]
os.makedirs(out + '/tex2', exist_ok=True); os.makedirs(out + '/clips', exist_ok=True)
for f in ['gear2.js', 'clothfix.js', 'clips/stock.json', 'tex2/cape.png', 'tex2/skirt.jpg', 'tex2/ribbon.jpg']: shutil.copy(f'{src}/{f}', f'{out}/{f}')
for g in ['knight2', 'sword2', 'knight']:
    open(f'{out}/{g}_glb.js', 'w').write('export default "' + base64.b64encode(open(f'{src}/{g}.glb', 'rb').read()).decode() + '";\n')
h = open(f'{src}/knight2.html').read()
h = h.replace("const [g2,sw,g1,stockJ]=await Promise.all([L.loadAsync('knight2.glb'),L.loadAsync('sword2.glb'),L.loadAsync('knight.glb'),",
 "const glb=n=>import(`./${n}_glb.js`).then(m=>{const b=Uint8Array.from(atob(m.default),c=>c.charCodeAt(0));return L.parseAsync(b.buffer,'')});\nconst [g2,sw,g1,stockJ]=await Promise.all([glb('knight2'),glb('sword2'),glb('knight'),")
h = h.replace(' <a href="index.html">Test 1 page</a>', '')
assert "glb('knight2')" in h
open(f'{out}/index.html', 'w').write(h)
print('built', out)
