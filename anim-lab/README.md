# Anim lab: video-to-rig test (2026-12-21)

One custom attack on the Practice 4 hero (the knight), made from one AI reference video in two ways, shown next to a stock clip. Not part of the game build.

- `page/`: the comparison page (three.js 0.186.1). Serve the folder and open `index.html`. Test hook: `window.__lab.seek(t)`, `window.__lab.view('front'|'side'|'q')`.
- `tools/`: fal helpers, the final Kling prompt, Motion Lab configs (`right_side.json`, `refine.json`), Method B key poses (`methodB_keys.json`), contact finder, trim.
- `render/`: headless render pages used for the checks (view, author, transfer, measure, cloth fix, rig posing).
- `shots/`: the two-panel reference image, each method against the video at 11 moments, and page screenshots.

## Pipeline
1. Knight image (`practice-presentation-lab/hero/heroknight.png`, cropped) → fal Meshy 7.1 image-to-3D, textured, auto-rigged (Mixamo-style, 28 joints) and with the stock "Right Hand Sword Slash" clip. One try.
2. Front + right-side render, two panels, grey backdrop → fal Kling 4.5 image-to-video, 5 s, 24 fps. Four 480p drafts (three rejected: weak strike, side panel spinning to face camera), then a 1080p final of draft 4: an overhead right-fist chop with a forward step.
3. **Method A (fitted):** Motion Lab `fit/from_video.py --cols 2 --rig mira`, side camera yaw −90, explicit foot contacts; motion transferred to our rig (world-delta for torso, aimed arm bones, leg IK), planted feet pinned.
4. **Method B (authored):** 15 key poses written directly on our rig from a key-frame sheet of the same video, leg IK with a fixed foot plant.
5. Both trimmed to frames 14–96, eased back to the start pose over the last 8 frames, hit marked.
6. Cloth fix (all three clips): dress and cape vertices far from the legs re-weighted to the hips, so the skirt stops folding with the shins.

## Results
| | Stock | A · Fitted | B · Authored |
|---|---|---|---|
| Hit frame | 0.72 s | 1.35 s | 1.32 s |
| Foot slide (planted) | left 18.6 cm, right 3.9 cm | left 0, right 4.8 cm | left 3.3 cm, right 0.1 cm |
| Side-view silhouette match to video | – | 61.3% (Motion Lab example ≈ 90%) | not measured (hand-matched) |

- **Stock:** the motion itself is a plausible slash (checked on the bare skeleton); the bad poses come from the Meshy cloth skinning, which tears and folds in wide stances.
- **A:** step, overhead raise and return to rest are right. Body stays turned about 30° to her left; the chop lands as an upright chest-height punch instead of a bent-over downward chop; arms read stiff.
- **B:** matches the video's key moments front and side; strong, readable chop. The black skirt still tears between the shins in the lunge; timing was matched by eye.

Cost: about $3.52 of the $50 fal budget (Meshy $1.52, four drafts $1.00, 1080p final ≈ $1.00).

## Verdict (user look scores 1-5)
Stock 2.9, A fitted 1.7, B authored 1.8: "These are all pretty far off." Neither video method beat the stock library clip. Of the two, B is the one to keep; but at this quality the cheaper path is the stock library plus a cloth fix, and custom attacks need a hand animator or a better rig than an auto-rig with skinned cloth.
