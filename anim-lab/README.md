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

---

# Test 2: one character built "designed for the rig" (2026-12-21)

Same knight, rebuilt with Meng To's recipe (github.com/MengTo/Skills, game-development: character-turnaround-sheet, image-to-rigged-character, character-rig, video-to-animations): a body with no loose parts, gear and cloth as separate pieces, a standard skeleton with library clips, cloth that moves on its own.

- Page: `page/knight2.html` (linked from `page/index.html`). Clip buttons, orbit camera, front/side/back/close, cloth tests (run then stop, run then turn, lunge), test 1's stock slash alongside. Hooks for checks: `?test`, `window.__lab2.run(clip, seconds)`, `view()`, `frame()`, `step()`.
- Code: `page/gear2.js` (Verlet cloth with pinned roots, damping, length-from-pin limits, capsule contacts on hips, legs, torso, arms, plus a skirt shape for the cape and the blade for all cloth; sword socket measured from the hand bones each frame, finger curl and a wrist "carry" layer).
- Sources and tools: `test2/pics/` (pictures and prompts), `test2/model/` (every request and result; big files git-ignored, re-downloadable from the result URLs), `test2/tools/`, `test2/shots/`, `test2/COSTS.md`.

## Pipeline and tries
| Step | What | Tries | Cost |
|---|---|---|---|
| 1 Pictures | Nano Banana 3 Edit: body front (A-pose, hair tied up in a bun, bodysuit, armour, no skirt/cape/sword), body back, skirt with ribbons, cape, a new sword | front 2, others 1 | $0.43 |
| 2 Body | Tripo P2 image-to-3D, quads 25k (51k triangles), detailed PBR 4K, front view only (P2 takes one picture) | 1 | $1.20 |
| 3-4 Rig and clips | Meshy rigging on fal (Tripo's rig and presets are not on fal), 8 library clips in place | 2 (+1 refused, free) | $2.32 |
| 5 Sword | Tripo H3.5 image-to-3D from the sword picture, scaled to 1 m, grip at the origin | 1 | $0.40 |
| 5 Cloth | Skirt, two ribbons, cape built in code as simulated panels, textured from the pictures (no 3D generation) | - | $0 |
| | **Total so far** | | **$4.35** |

## Where the recipe had to bend
- **Rig:** Tripo's rig and preset clips are not offered on fal, so Meshy rigs and supplies the clips (allowed fallback). The Tripo FBX faces sideways; Meshy's first rig put the left arm bones down her midline (clips looked rubbery). Turning the body to face front and standing it at 1.7 m fixed it, and then Meshy also accepted the Mixamo skeleton with fingers (65 bones, `mixamorig:` names).
- **Cloth:** generated 3D cloth is a closed shell that can't hang or swing, so the skirt, ribbons and cape are particle panels in code, textured from the step 1 pictures.
- **Sword in walk/run:** the library walk and run are made for empty hands, so a small wrist layer points the blade forward, outward and down while moving (off for the stance and the slash). Fingers are curled round the grip by a pose layer.
- **Clips:** the combat stance arrives with its hips 44 cm to the side: all clips recentred to the plain idle's hips. Loops closed by repeating the first key.
- **Feet:** clips are in place; the floor scrolls at the speed measured from the planted foot (walk 0.75 m/s, run 2.31 m/s).

## Self-check (rendered frames)
- Face, hands, armpits and elbows in the run: clean, no tearing (the body has no loose parts left to tear).
- Feet: on the floor in the low view; slide per planted step 2-3 cm on average, 4.5 cm worst (test 1 stock: 18.6 cm).
- Cloth: hangs and swings through run-then-stop and the lunge without tearing; skirt opens at the slit in wide stances.
- First bad frames found and fixed: cloth flung up on a hard cut (speed cap), skirt waist like a shelf (hip contact too wide), skirt showing through the cape on a turn (skirt shape for the cape, more iterations), blade pushing the skirt into a box (blade carried outward).
- Still visible: for one or two frames of the 180° whip turn a few specks of skirt show through the cape; the library idle used is a fighting stance (the plain idle turns round to look behind her).

## Verdict (user look scores 1-5)
Model's raw look **2.8**, movement set and animation (library idle, walk, run and slash, with cloth) **2.2**: "definitely an improvement but still pretty far off". Pass needed 4.0 and the stop gate was 3.5, so the recipe did not transfer: the custom chop (step 7) was not made, and nothing more was spent.

- What improved over test 1: no torn cloth, clean hands and face, feet that hold the ground (2-3 cm slide against 18.6 cm), cloth that swings and settles.
- What the recipe can't fix: the motion is generic library motion (a boxer-like fighting stance, an empty-handed walk and run with a sword bolted on by a wrist layer); the auto-generated model and texture still read as "AI asset" close up; cloth in code is simple panels.
- Cost: $4.35 of the $46.48 left at the start ($42.13 left). About 40 Claude minutes.
- A second hero the same way: about $3 (pictures $0.45, body $1.20, rig and 5 clips $0.80, one prop $0.40), $4-5 with a retry; about 30-40 Claude minutes, since the cloth, sword socket, page and checks are reusable. Expect the same look scores.

## Playbook lines
- Model from a body-only A-pose picture (hair tied up, no skirt, cape or weapon); gear and cloth as separate pieces. This removed cloth tearing and cost little ($0.43 of pictures).
- Before any auto-rig, turn the mesh to face +Z, feet at y=0, real height. Tripo's FBX faces +X and Meshy rigs a side-facing mesh wrongly; facing front also unlocked Meshy's Mixamo skeleton with fingers.
- Tripo's rig and presets are not on fal; Meshy rigging/multi-animation is ($0.20 + $0.12 per clip, `_inplace` clip ids 600-696).
- Library locomotion is made for empty hands: a weapon needs its own carry layer or armed clips.
- Look ceiling with generated model + library clips + code cloth: about 2.8 for the model and 2.2 for motion. Getting to 4.0 needs a hand-made or hand-cleaned model and hand-authored or mocap motion, not a better auto pipeline.
