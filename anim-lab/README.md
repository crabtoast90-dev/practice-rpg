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

---

# Test 3: the Tripo route, end to end (2026-12-21)

Same knight, now with Tripo for the model, the skeleton and the clips (Meng To's recipe as written; test 2 could not, because Tripo's rig is not on fal). Plus a creature check: an eight-legged spider on Tripo's creature rig.

- Page: `page/knight3.html` (shared as a private artifact). Left: test 3 knight. Middle: test 2's knight. Right: the spider. Same clip buttons, orbit camera, front/side/back/close, cloth tests; spider buttons switch between Tripo's walk preset, a walk in code, and standing. Hooks for checks: `?test`, `window.__lab3.run(clip, seconds, {script, spider})`, `view()`, `frame()`.
- Code: `page/spider3.js` (the spider walk in code), `page/knight3.html` (two knights from one builder, sword and cloth from `page/gear2.js` unchanged).
- Files: `test3/model/` (every request and result; big files git-ignored, re-downloadable with `tripo task get <id> --download`), `test3/pics/` (spider picture and prompt), `test3/tools/` (merge, measure, shots, artifact build), `test3/shots/`, `test3/COSTS.md`.
- Tool: the Tripo CLI (`npm i -g tripo-cli`), signed in with a key saved locally.

## Pipeline and tries
| Step | What | Tries | Cost |
|---|---|---|---|
| 2 Body | Tripo H3.5 from the front AND back pictures (test 2's P2 took the front only), detailed geometry, detailed PBR, 57k triangles: under the rig's limit, so no retopology | 1 | $0.65 |
| 3 Rig | Rig check, then Tripo rig v3.0 in Mixamo naming: 65 bones with fingers, the same names as test 2, so the cloth and sword code fit unchanged | 1 (+1 free check) | $0.25 |
| 4 Clips | Tripo presets in place, one per call: idle, walk, run, slash, hurt, fall; merged into one file | 6 | $0.60 |
| 5 Gear | Test 2's sword, skirt, ribbons and cape on the new rig; one fix: the cape is held behind the chest | - | $0 |
| 6 Spider | One picture, H3.5 model, rig check (octopod), Tripo rig v3.0 + walk; again on rig v2.5 + walk | 1 / 1 / 2 / 2 | $1.27 |
| | **Total** | | **$2.77** |

## What differed from test 2, and why
- **Skeleton naming:** Mixamo naming works with Tripo's presets (Meng To uses it too), so nothing in the cloth/sword code changed.
- **Facing:** test 2 had to turn the model to face front before rigging (Meshy rigged a sideways model wrongly). Tripo is the opposite: the turned copy failed Tripo's rig check ("not riggable"); Tripo's own sideways file passed. So with Tripo, rig the file as Tripo made it and turn and scale it in the page (face +z, 1.70 m).
- **Clips:** Tripo's six are longer and less "boxer" than Meshy's: a relaxed idle (15 s), a natural walk (1.13 m/s) and a fast run (about 3.9 m/s). "Slash" is a two-handed overhead chop with a deep forward bend; "hurt" is a 14-second injured-on-the-ground loop (sits, holds the knee), not a flinch; "fall" is a fall forward to lying. Run arrives parked 1 m forward and idle 20 cm sideways: re-centred in the page.
- **Cloth in the slash:** the deep bend threw the cape over her head and left it caught at her side; fixed by holding the cape behind the chest. It still flares up at the bottom of the chop.
- **Feet:** walk slides about 3 cm per planted step (worst 5.5 cm), run about 2.4 cm: the same as test 2.
- **Skirt:** test 2's skirt was sized for test 2's body; on this one it flares a little off her left hip in the walk.

## Preset moves available
- Newest rig (v2.5/v3.0), biped: 11: idle, walk, run, dive, climb, jump, slash, shoot, hurt, fall, turn. One attack.
- Old rig (v1.0), biped only: 90+, including box 1-3, front kick 1-2, slash, shoot, cast a spell, five hit reactions, chop, dance, emotes. Not tried (older skeleton).
- Creatures: one walk each for four-, six- and eight-legged rigs; one "march" for snake and fish; none for birds.

## Creature check
- Tripo's eight-leg rig finds the eight legs (six bones each) but names only 7-9 of 62-66 bones, and calls one leg the "spine". Its walk preset therefore moves the body and one leg only and stands the abdomen straight up. Same on rig v2.5.
- So a natural spider does not come from Tripo's preset. Meng To's notes describe his gait as code (feet planted on their own anchors, two alternating leg groups, curved lift). The page adds that walk in code on Tripo's rig (`page/spider3.js`): every foot stays planted while down, legs step in two groups.

## Self-check (rendered frames)
- Body front, side and back: faces front, feet on the floor, 1.70 m; back armour and bun match the back picture.
- Close: face clean, eyes and mouth readable.
- Clips: all six play; hands and elbows clean in the run; no tearing on the body.
- Cloth: run-then-stop, run-then-turn and slash checked; cape flare in the turn and the slash.
- Laptop and phone: no console errors; three views side by side on laptop, knights over spider on phone.

## Verdict (user look scores 1-5)
Model **3.2** ("the texture looks pretty bad"), movement set **3.3** ("some of them are fine like running, but the more complex motions look pretty far off"), spider **3.7** ("walk looks ok, though the motion of the ends of the legs/feet is a bit weird"). Pass needed 4.0 and the gate for the custom chop was 3.5, so the chop was not made.

- Best scores of the three tests on every count (model 2.8 → 3.2, movement 2.2 → 3.3). Tripo's simple locomotion (run, walk) holds up; its complex moves (slash, hurt, fall) do not.
- The spider scored highest, and its walk is code on Tripo's rig, not Tripo's preset (which is broken for eight legs). Next fix there: the foot tips (they are the IK end points; Meng To's notes add a short settle, an outward pole per leg and foot locks with 1-2 cm entry / 3-5 cm exit).
- Texture: H3.5's detailed PBR texture is the weak part of the model; the geometry is good.
- Cost: $2.77. A second hero this way: about $2.50-3 ($4 with a retry), about 30 Claude minutes now that the page and tools exist.

## Playbook lines
- Tripo end to end beats Tripo body + Meshy rig (model 3.2 vs 2.8, movement 3.3 vs 2.2) for about the same money; still under 4.0.
- With Tripo, rig the model as Tripo made it (a turned copy fails its rig check); turn and scale it in the game.
- Tripo rig v3.0 with `spec: mixamo` works with its presets and with Mixamo-ready code; fetch one preset per call, in place.
- Tripo's newest rig has 11 biped presets with one attack ("hurt" is a sit-down loop, not a flinch); rig v1.0 has 90+.
- Use multiview (front + back pictures) on H3.5: better back than front-only.
- Tripo's creature presets are broken for spiders (one leg named "spine", most bones unnamed); multi-legged walks are code on Tripo's rig.
- Generated motion is good enough for simple locomotion; attacks and reactions need hand-authored or mocap motion to reach 4.0.

# Test 4: the video fitted straight onto our own rig (2026-12-21)
Motion Lab's approach (track 2D joints in a two-view AI video, then match the body's outline), rebuilt to pose **our** skeleton directly: no template body, no retargeting. Page: `page/knight4.html`, shared as a private artifact (build: `test4/tools/build_artifact.py`) (Test 4 fitted · test 2's library slash · test 1's fitted clip · Stage 1 fit · the reference video; replay buttons, orbit camera, Close view, slow ¼×). Costs: `test4/COSTS.md` (**$3.95** of $6). Tools: `test4/tools/`; results: `test4/stage1/`, `test4/stage2/` (Tripo Studio knight), `test4/stage2_test2body/` (first run on test 2's body); videos: `test4/video/`.

## Pipeline
1. **Reference video:** Kling 4.5 image-to-video, 5 s, from a two-panel picture of the knight (front | side, flat light grey, full body, locked level cameras), a two-handed overhead chop where the body doesn't turn. 480p drafts (about $0.25 each), pick the one whose panels agree, then one 1080p final ($1).
2. **Tracking:** Motion Lab's tracker only (MIT, cloned to scratch; none of its characters or clips used): 133 points per panel per frame (body, feet, hands).
3. **Matte:** our own (flat backdrop minus background); Motion Lab's cut off the cape hem and feet.
4. **Cameras:** found automatically by matching frame 0's outline to the model's start pose (front and side within 1-3° of the prompt's).
5. **Solve on our skeleton:** 22 joints, bone lengths fixed, knees hinge one way, limited twist, planted feet pinned to their spot and the floor, smooth over time. First the 2D joints from both panels, then the outline from both panels (each pass re-renders the model and pulls its edge onto the video's edge).
6. **Cloth in the fit:** a cape or skirt that swings with the skeleton made the fit wrong (the solver bent the body to move the cape). The solver uses a hanging approximation instead (cloth keeps only the heading and travel of what it hangs from). The page then runs the real cloth.
7. **Cleanup:** ignore tracker glitches (a point >8 cm from its neighbours in time), ignore foot points that wander off a planted foot, rebuild a leg where a planted foot drifts >5 cm, extra weight on the worst frames. Trim, ease back to the start pose (last 8 frames), mark the hit (hands' peak downward speed falling away).
8. **Self-check:** fitted frames rendered beside the video frames, front and side, with the video's outline drawn over.

## Results
| | Video | Body | Joints only (front / side) | After outline match | After cleanup |
|---|---|---|---|---|---|
| Stage 1 (gate) | test 1's picture, re-made at 480p | test 1's knight | 87.3% / 82.0% | 90.1% / 85.2% | **93.7% / 90.5%** |
| Stage 2 (result) | Tripo Studio knight with test 2's sword and cloth, 1080p | Tripo Studio knight (`test4/model/`), Meshy rig, + test 2's gear | 86.5% / 67.7% | 90.3% / 73.8% | **91.2% / 75.3%** |
| Stage 2, first run (missed the Tripo Studio model) | test 2's knight with sword and cloth, 1080p | test 2's knight + gear | 87.5% / 68.2% | 92.4% / 78.4% | 92.4% / 78.4% |

- **Gate passed** at Stage 1: side 90.5% (≥85%), and the rendered frames read as a downward strike (fists overhead, chop to below the belt with a forward bend).
- **Stage 2 on the Tripo Studio knight** (the brief's body; the model reached `main` minutes after this session's copy was taken, so Stage 2 was first run on test 2's body, then redone): rigged with Meshy (Mixamo skeleton with fingers, $0.20); she faces front as delivered, so no turn was needed. Hit at frame 60 (2.50 s); hands from 1.77 m to 0.82 m. The sword follows the video (back over her head in the wind-up, forward-down after the hit) thanks to two knuckle points per hand.
- **Why side overlap stays near 75%:** in the video her cape flies out horizontally behind her after the chop (worst frames 57-63 and 91-93, about 63%); our hanging cape can't. The cape also has cut-outs at its hem where the video's is solid. The body itself lines up: front 91%.
- **Cleanup on Stage 2:** two extra outline passes with weight on the worst frames (side 73.8 → 75.3%), then the foot fix rebuilt the right leg on frames 61-68 (slide 7.2 → 5.8 cm). One bad frame (58, the blade flipped mid-swing) was dropped so playback blends from 57 to 59. Final foot slide: left 4.1 cm, right 0.7 / 5.8 / 0.5 cm per plant.
- **Known flaw:** for about 3 frames around the hit the blade hangs nearly straight down instead of angling forward as in the video.
- On test 2's body the same steps gave 92.4% / 78.4% (`stage2_test2body/`): there, two extra passes made the feet worse (left 3.1 → 9.0 cm) and were dropped. Check feet after each pass.
- **Compute:** Stage 1 (480p) about 7 min for joints plus 2 min per outline pass; Stage 2 (1080p) about 10 min for joints plus 7-8 min per pass. About an hour of machine time for one attack at 1080p, start to finish (tracking 2.5 min).

## How much was clip-specific
- **Reusable as is:** tracker, matte, camera finder, solver, cleanup, hit finder, trim, compare renders, page. Cloth approximation and gear export: once per character.
- **Per clip:** the prompt and picking a draft; the planted-foot windows (read off the video, 2 minutes); choosing which cleanup passes to keep.
- **Per character:** a reference render of the character with gear (the same page that shows them), its cameras, and which parts are cloth.

## Cost of the next one (estimate)
- **A second attack, same hero:** 2-4 drafts plus a final ($1.50-2.00), about an hour of machine time and about 20 min of hands-on time (pick the draft, set the foot windows, check the frames).
- **A second hero:** a rig ($0.20 with Meshy, 2 minutes) and about 30-60 min once: render their two-panel picture with gear, check cameras and cloth parts. This test's swap to the Tripo Studio knight took about 1 hour of hands-on work plus an hour of machine time, all tools unchanged. If their cloth flies a lot, expect the side overlap to stay near 80% unless the fit gets a real cloth simulation.

## Playbook lines
- Fit AI video straight onto the game rig (no template, no retarget): 2D joints from both panels, then outline match, fixed bone lengths, pinned feet.
- In the fit, treat capes and skirts as hanging cloth, not as skinned mesh; let the game's cloth do the rest.
- For a held weapon, track two knuckles per hand, or the wrist roll (and the blade) is a guess.
- Reject drafts whose two panels disagree or whose body turns; an AI video's panels can drift 2-3 frames apart in fast swings.
- The 1080p final is a new take, not the 480p draft upscaled: check it again before fitting. (Kling on fal returns a draft id that may allow finishing the same take; not tried.)
- Hold the side camera at a true profile when refining it: a free side camera turns to cover a flying cape.
- More outline passes can trade foot slide for a little overlap: check feet after each pass.

## Verdict (user look score 1-5, fitted attack viewed close)
**3.1**, under the 4.0 pass. "The actual attack motion itself does look more natural and fluid, but there are several other aspects that look quite off and unsettling."
- Better: the attack motion reads natural and fluid, the best motion of the four tests.
- Worse: the Tripo Studio model's texture is poor; the cape moves oddly and clips; some limbs and extremities wiggle with small unnatural movements (frame-to-frame jitter from the fit).
- Shippable only small or zoomed out, where the attack silhouette carries and the model detail and small movements don't show.
- Next fixes, if pursued: smooth hands, feet and head harder (the jitter; done as option A below); a cape that collides with the body and flies out; a better-textured model.

# Test 4, option A: smoothing the twitch (2026-12-21)
Same Stage 2 fit of the Tripo Studio knight, same model, cape and texture; no new video, no new fit, no paid calls. Only the cleanup was re-run: the hands, head and feet are smoothed, and the sword's wrist is turned to follow the video. Page: `page/knight4.html`, two new knights beside the scored one (top row: fitted, smoothed moderate, smoothed strong). Tools: `test4/tools/smooth4.py` (+ `smooth4_common.py`, `export_smooth4.py`, `eval_smooth4.py`); results and self-check pictures: `test4/stage2_smooth/`; clips: `page/clips/test4_smooth_moderate.json`, `test4_smooth_strong.json`.

## What was done
1. **Blade fix.** The known flaw was larger than 3 frames: from the hit (frame 59) to frame 97 the fit held the blade about 40° out to her side, and waved it back and forth on frames 90-104, where the video holds it straight in front of her, pointing forward-down at about 35-45°. Frame 57 also had the blade already pointing down while the video still has it up. The blade angle was read off the video at 13 frames (57-100) and the right wrist turned to match, blending back into the fit by frame 104. Wrist only: arm and hand positions are the fit's.
2. **Flips removed.** Single-frame flips (a joint jumping and coming back) on the arms, head and feet are replaced from their neighbours (one found: right forearm, frame 107).
3. **Smoothing.** Upper arms and forearms in their own space; hands, head and feet by the direction they point in the world, so a twitch further up the body no longer shakes them. Smoothing is cut to 2% from frame 46 to 66 (the downswing and the hit). The right leg is smoothed only while it is off the floor (frames 50-58 and 92-102).
4. **Planted feet.** On each plant, the foot turns so its toe stays on the plant's own spot.
5. Two strengths: **moderate** and **strong** (about four times harder).
- Fingers: the fit never moved them frame to frame (they hold the grip from the start pose), so they had nothing to smooth; their twitch came from the wrist.
- Not touched: hips, spine, legs while planted, cape, sword model, texture. The left hand still comes off the grip after the hit (that is the body fit, not the wrist).

## Results (`test4/stage2_smooth/eval.txt`)
| | Before | Moderate | Strong |
|---|---|---|---|
| Right hand twitch, position (calm frames) | 58 mm | 20 mm | 20 mm |
| Right wrist twitch, turning | 26° | 4.6° | 3.3° |
| Blade twitch, turning | 27° | 4.6° | 3.4° |
| Head twitch, turning | 2.9° | 0.5° | 0.2° |
| Left hand twitch, turning | 3.6° | 1.5° | 1.1° |
| Right foot twitch, position | 14 mm | 10 mm | 10 mm |
| Blade angle off the video (13 frames read) | 66° average, 150° worst | 0° | 0° |
| Hit frame / hands top and at hit | 60 / 1.77 m / 0.82 m | 60 / 1.77 / 0.82 | 60 / 1.77 / 0.82 |
| Downswing, fastest | 6.8 m/s | 6.6 (-2%) | 6.3 (-7%) |
| Planted toe drift, worst | 8.1 cm | 1.2 cm | 1.2 cm |
| Planted ankle slide, worst | 5.8 cm | 5.8 cm | 5.8 cm |
| Outline overlap front / side | 91.3% / 75.4% | 91.2% / 74.2% | 91.0% / 74.2% |
(Twitch = how much the movement changes direction from one frame to the next, averaged over the frames outside the strike; lower is steadier. Measured on the 120 frames that play.)
- Head position barely moves (7 mm before and after): what remains comes from the hips and spine, which were left alone. Its turning, which reads as nodding, is down 6-12×.
- Side overlap drops about 1 point because the blade now points forward as in the video, through a stretch of the video's outline the fit doesn't cover.
- **Side effect seen on the page:** in the headless check the current clip and the moderate one fling the cape over her head around 2.9-3.3 s; the strong one keeps it down. The cape simulation was not changed; it reacts to the motion, and it may differ in real-time playback.
- **Time:** 16 min in all: about 8 min of my working time and about 8 min of machine waiting (installing the offline renderer about 2 min, page renders about 3 min, measuring about 3 min). The smoothing itself takes 2 s per version.

## Note: faster fits next time (not done)
- The outline passes are most of the fit's hour: each re-renders the model and compares outlines at the full 960×1080 per panel. Running them at half size (480×540), and only the last pass at full size, should cut each pass about 3-4×. Joint tracking can stay at 1080p.
- The joints stage re-measures which numbers affect which frames every pass (a fixed cost per pass); that can be computed once and reused.
- The per-frame warm start (about 4 min) can be skipped by starting from the previous clip's fit when re-running the same video.
- Doing this smoothing pass and the blade check as part of cleanup costs seconds, not minutes.

## Playbook lines
- After any video fit, smooth hands, head and feet by where they point in the world, not by joint angle; keep smoothing near zero through the strike so the downswing and hit stay sharp.
- Check the held weapon's angle against the video in both views on a dozen frames; fix it by turning the wrist only. A fit can track the hands well and still hold the blade wrong.
- Pin planted feet by the toe, not by the foot's angle.
- The twitch that reads worst is in the weapon hand: measure the right wrist and the blade first.

## Verdict (user look score 1-5, smoothed attack viewed close)
**3.1, same as before.** "It is not meaningfully different from the original Test 4 - fitted. The motion is good, but the hand is constantly flittering around extremely unnaturally, there is extremely clipping, and the blade is not positioned properly in her hand. All these problems remain."
- Answer to this run's question: none of the 3.1 came back from this smoothing. The measured drop in wrist and head turning did not show on screen.
- What still reads wrong: the hand still flutters (the arm's position shake was only lightly smoothed and is still about 20 mm per frame), heavy clipping, and the blade sits wrong in her hand (the page places the sword from the knuckles, and the left hand leaves the grip).
- Lesson: numbers that track joint turning were not a good stand-in for what the eye sees; check twitch on the page in slow motion before asking for a score.

# Test 5: idle, walk and one attack on two bodies, cleaned by hand and physics (2026-12-22)
Page: `page/knight5.html`, also as a private artifact (https://claude.ai/artifact/9CcWjADGiHABRnmwvW88Uo, published straight from the page folder) (three lanes side by side: **A** the test 4 knight, **B** the KayKit Knight, **Stock** KayKit's own clips on the same KayKit Knight; moves All / Idle / Walk / Attack; speed 1×, ½×, ¼×, ⅒×, pause and step; Battlefield and Close-up cameras; ¾, Front and Side angles; the reference video beside them). No spend, no new video, no new fit. Code: `page/rig5.js` (rig, IK, retarget, skin smoothing), `page/moves5.js` (attack, idle, walk), `page/cloth5.js` (cloth). Tools: `test5/tools/` (headless frame strips from front and side, contact sheets, a 60 Hz jitter and foot-slide probe).

## What was done
- **Attack, rebuilt from the test 4 fit as 25 key poses** instead of 119 noisy frames: each key is an average of the frames around it (tight through the downswing so the strike stays sharp, wide elsewhere), joined by smooth curves. One frame where the fit flipped the blade sideways is skipped. The last key is the first, so the attack ends in idle.
- **Blade angle authored by hand** from the reference video's side view (up, back over the head, down through the strike, held, then raised and lowered back to rest), so the cut stays in one vertical plane.
- **Legs replaced**: the fit's legs float 50-70 cm through the strike. Both feet are now planted by IK on authored footholds; the right foot steps into a lunge 40 cm forward and back.
- **Left hand placed on the grip** by IK while both hands are on the sword, with its wrist angle taken from the fit frame where it was closest.
- **Idle** made from the attack's start pose plus breathing, sway and slow drift, feet locked, arms brought in from the splayed A-stance. The attack keeps breathing underneath so overhead holds are never dead.
- **Walk** generated from footsteps: heel strike, toe roll from the rig's real toe and heel, hip bob, sway and twist, counter-twist in the spine, arm swing, ease in and out of idle.
- **Joint tearing**: skin weights smoothed at the shoulders, upper arms, hips and thighs (about 32,000 vertices); `?rawskin` shows the original.
- **Cloth replaced**: skirt, two ribbons and cape now run as real cloth simulation (fixed 240 steps a second, air drag, bending stiffness, collision with body, legs, arms, head and blade capsules, friction, floor). The cape slides over the skirt. After the critique it was pinned to the upper chest only, which removed a stiff box fold at the shoulders when the arm rose.
- **Body B** gets the same moves by retargeting from A, then its own foot IK, wrist match and left-hand IK.

## Results (60 Hz probe, attack)
| | test 5 first pass | test 5 final |
|---|---|---|
| Sword tip peak acceleration | 1,940 m/s² (one-frame flip) | 182 m/s² |
| Left hand peak | 424 | 84 |
| Right hand: direction flips a second | - | 0.5 |
| Planted left / right toe slide (attack) | - | 0.3 / 2.1 cm |
| Walk planted toe slide | - | 1.9 / 1.0 cm (B: 2.8 / 3.0 cm) |

## Critique (fresh subagent as a picky game animator, then one more full pass)
First scores out of 5: A attack 2, A walk 2, A idle 1.5, B attack 1.5, B walk 1.5, stock attack 3, stock walk 3. Worst: a one-frame sideways pop at the strike, cut on the wrong plane. Fixed after: blade plane, left elbow, cloth missing on frame 0, splayed idle arms, sword wag in the walk, ribbon weight, skirt spikes, cape fold, dead overhead hold, B's close-up framing.

## Still weak
- The arm crosses the face at the top of the wind-up (it does in the video too, but it reads badly on this body).
- The recovery raises the sword to level again before lowering it (the video does this; it reads muddy).
- The cape is now calm rather than flying out like the video's.
- B: the chibi head hides the overhead and the helmet clips the arm; short legs make the walk look like small steps.
- A's texture problems are in the model, not the motion.

## Motion or model?
A: the **motion** source is the limit for the upper body (a fitted video still has the video's odd choices), and the **model's** texture and A-pose skinning limit the close-up. B: the **model** is the limit; its proportions can't show a big overhead chop however it is animated.

## Verdict (user look score 1-5)
**3.2.** "This is still far off, some of the uncanny movement has been reduced, but it's still like a 3.2." Summary for the design room (scores across all tests, motion vs model, options): https://claude.ai/artifact/NqeqfJccpNKanQfKMV2ujQ
