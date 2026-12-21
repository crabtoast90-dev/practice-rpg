// Write an uncompressed, dequantized copy of a meshopt-compressed glb (for the Python solver).
// node unpack.mjs in.glb out.glb   (run with NODE_PATH pointing at a folder with @gltf-transform and meshoptimizer)
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {dequantize} from '@gltf-transform/functions';
import {MeshoptDecoder} from 'meshoptimizer';
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const doc=await io.read(process.argv[2]);
for(const e of doc.getRoot().listExtensionsUsed()) if(/meshopt|quantiz/i.test(e.extensionName)) e.dispose();
await doc.transform(dequantize());
await io.write(process.argv[3],doc);console.log('ok');
