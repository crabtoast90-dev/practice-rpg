# Test 3 costs
Tripo API: budget $8 (1 credit = $0.01). Balance at start $20.00 (2000 credits), at end $17.30 (1730 credits).
fal: budget $1 for pictures.

| Step | Call | Tries | Credits | Dollars |
|---|---|---|---|---|
| 2 | Tripo H3.5 multiview (front + back), detailed geometry, detailed PBR texture, face limit 60k (kept, 57k triangles) | 1 | 65 | $0.65 |
| 3 | Rig check on the turned copy (said not riggable), then on Tripo's own file (riggable, biped) | 2 | 0 | $0 |
| 3 | Tripo rig v3.0, biped, Mixamo naming (kept) | 1 | 25 | $0.25 |
| 4 | Presets idle, walk, run, slash, hurt, fall, in place, one per call | 6 | 60 | $0.60 |
| 6 | Spider picture, Nano Banana 3 on fal (kept) | 1 | - | $0.07 |
| 6 | Tripo H3.5 image-to-model, detailed PBR texture, face limit 40k (kept) | 1 | 50 | $0.50 |
| 6 | Rig check (riggable, octopod) | 1 | 0 | $0 |
| 6 | Tripo rig v3.0, octopod (kept) + octopod walk preset | 2 | 35 | $0.35 |
| 6 | Tripo rig v2.5, octopod + walk preset, to see whether the older rig names the legs (it does not) | 2 | 35 | $0.35 |
| | **Total** | | **270** | **$2.77** ($2.70 Tripo + $0.07 fal) |

No call was over $2. Nothing re-made from test 2 (pictures, sword, cloth code, sword socket, page tools reused).
