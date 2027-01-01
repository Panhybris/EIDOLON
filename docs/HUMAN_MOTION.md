# Intermission

This 15-second shot starts with a walk and a stop. The actor turns, picks up a glass, puts it back, sits down, stands and runs. A stumble breaks the run before the last close-up. The camera travels continuously. There are no camera cuts, external clips or interpolated video frames.

## How to reproduce it

From the repository root, use the normal Studio prerequisites including the Vulkan shader compiler and .NET SDK, Blender with Python 3.11 or newer, Python with NumPy, FFmpeg with libx264 and ffprobe. The example uses the reviewed [CC0 bundle](../THIRD_PARTY_NOTICES.md#intermission-and-human-movement). Extract the blend file and give its local path to Blender. Use an empty frame directory for a new render.

```powershell
npm ci --prefix film/tools/studio --ignore-scripts --no-audit --no-fund
node tools/build-studio.js
node tools/motion.js
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/extract_actor.py -- human_base_meshes_bundle.blend film/out/take
python -B tools/film_actor.py
node tools/motion.js --stage
node test/motion.js film/out/take
node tools/eid.js studio bake film/out/take/intermission.eid --size 1280x720 --spp 10 --out film/out/intermission.eid3
film/build/bin/eidolon-film.exe packet --in film/out/intermission.eid3 --out film/out/frames --shutter 130 --samples 2 --profile film/out/intermission-timing.json
node tools/finish_motion.js
node test/film_take.js film/out
node test/human_bio.js
```

The generated scene is beside the GLB in `film/out/take`. The stage command inserts the actor, glass and lens tracks into [the lighting and set template](../examples/intermission.eid). The baked packet references that local model. Re-bake if it moves. The finished movie, review board, measurements and source frames are local build outputs under `film/out`. This workstation retains the earlier 12-sample version in that directory. The revised 10-sample edition is under `film/out/second`, using the same poses. Its final 30 frames were rendered first. The strand solver uses a finite warm-up on seeks, so rendering in strict order can change fine hair detail.

Open `film/out/Intermission.html` to play the same MP4 with frame stepping, action markers, scopes and a toggle for joint and glass centres. The points are projected from the 3D take at the frame centre. They stay visible through intervening objects. The MP4 has no markers baked into its pixels.

## What drives the picture

[The playable take](../examples/motion_take.eid) calls the human library and sends the live actor, contact and movement commands through the same stream used by the native player. The offline recorder steps at 120 Hz, retaining the final endpoint. The 54-joint rig solves the limbs in actor space, including articulated fingers. Each foot stores its support-relative location during a plant. Speed, turn rate and the current support phase choose among a small set of original stride profiles. The solver predicts landing, rolls about the heel and toe and dampens changes in posture. A forward disturbance drives a recovery step and an upper-body brace.

The mesh comes from the Studio portrait work in commits `db70129` and `ac09374`. The head and eyes retain the original geometry after a fixed translation into bind space. The exporter fits and weights the rest of the clothed body, writes joint-local rotations and translations and attaches lid, expression, breathing and shirt shapes. The 120 Hz local animation is evaluated inside the shutter. The global transform, glass and lens come from the same clock. Strand guides integrate independently. Two samples across a 130-degree shutter share 12 rays per pixel. The finish suppresses isolated bright samples, applies a mild grade and encodes H.264 with 48 kHz stereo. Foot plants, hand contact, glass placement and seating drive synthesized effects.

The revised take incorporates Claude's `db57eb9` layer for hair, dynamic eyelids and a final gaze cue at 14.03 s. It uses 10 rays per pixel across the same two shutter samples. The cornea radius is measured in eye space using the inverse bind transform. The renderer combines the authored blink with the gaze cue on each eye and damps relative movement between the head and the free lengths of hair. In the review player, the eye, head and arm markers follow the extra rotations from the staged gaze cue.

## Checks and boundaries

- `node test/motion.js` covers glTF sampler semantics, morph weight isolation, interpolated crowd playback, bone lengths, elbow and knee limits, acceleration, transitions, static and turning platforms, pose cost and allocation. It compares skinned samples at common times at 24, 30 and 60 fps.
- With the local GLB, the test also skins the shoe vertices at 1,801 simulation instants. It tracks the planted heel or toe projected to one common support point, so normal foot roll is allowed. Across 2,616 planted samples the worst drift rounded to 0.000 mm. The greatest nearest-vertex gap on the gripping hand was 0.084 mm against the tapered outer glass wall. This measures nearest contact, not every finger pad.
- The second pass samples the same local animation at both shutter instants with interpolated actor and glass placement. These three rates were checked on the skinned mesh. The movie is 24 fps.

| Output rate | Peak planted drift | Floor intrusion | Worst nearest grip gap | Hand intrusion |
| --- | ---: | ---: | ---: | ---: |
| 24 fps | 0.517 mm | 0.634 mm | 0.244 mm | 0.139 mm |
| 30 fps | 0.594 mm | 0.644 mm | 0.176 mm | 0.070 mm |
| 60 fps | 0.521 mm | 0.447 mm | 0.093 mm | 0.000 mm |

- `node test/film_take.js` exercises the staging and sound code with a fixture and detects optional local outputs. The movie check decodes every picture, checks timestamps and hashes, and reports the largest changes in downsampled luminance. Different pictures alone cannot detect a frozen pose under a moving camera, so the joint and mesh tests run separately.
- The walking reference was the [Louis Le Prince sequence](https://commons.wikimedia.org/wiki/File:Man_Walking_Around_A_Corner.gif). In the 19-frame copy, frames 11–12 show the legs apart, followed by the feet passing around 14–16. The projected separation in the wider step is roughly 0.37 of standing height. Frames 19–29 of the render show the same ordering and opposing arm swing, with about 0.33 of standing height at frame 19. Perspective, damaged frames and uncertain playback speed preclude reliable timing or force estimates. This is a visual walking comparison only. No reference material is distributed.
- The model uses approximate segment masses, forces and a controlled recovery. A fully simulated active ragdoll, general manipulation of articulated props, full anatomical validation and calibrated comparisons for the other actions remain open. Shoulder and hand poses can look stiff, loose hair can swing high, and two shutter samples can show separate contours on fast limbs. The triangle-only caustic photon pass is disabled with people. Glass still refracts and reflects.

## Compiler comparison

The published [language update](https://github.com/Panhybris/EIDOLON/commit/74e784f64eeb6a73e2bc796c0dae6cd7c5c51f8f) and the separate [compiler branch](https://github.com/Panhybris/EIDOLON/commit/0e911e5b8fb4f4e76182aac460a9ceb330ebb0b3) both predate publication of the motion bindings. Running the shot directly in either clean checkout reported an unknown `human_drive`.

The motion branch incorporates the language update. We kept its `hm_gaze_time` alongside the integrated breath phase and removed the duplicate eye timer. Replaying all 1,801 instants after the merge gave byte-identical commands, poses and staged scene to the render inputs. The object debugger now reports the root placement and the 16 physiological signals separately, including the source line for each. The trace test exercises both quiet breathing and displacement.

An isolated copy of the compiler branch with only `lib/human.eid` and `src/standard.js` from motion commit `964337a` produced an identical WebAssembly command stream and identical poses with the motion branch's native solver. That check covers WebAssembly playback. The compiler branch's separate native Windows game host was not merged or tested as a host for this scene.

## Source and release review

The previously locked Studio packages used here are Three 0.180.0, opentype.js 1.3.4, tiny-inflate 1.0.3 and string.prototype.codepointat 0.2.1 (MIT) and @dimforge/rapier3d-compat 0.19.3 (Apache 2.0). External local tools included Blender 5.2.2, Python 3.11, NumPy 2.4.6 and FFmpeg 9.0.2. The source extractor checks both the bundle digest and collection metadata. See [the notices](../THIRD_PARTY_NOTICES.md#intermission-and-human-movement).

A preliminary search located [WO2021262376A1](https://patents.google.com/patent/WO2021262376A1/en) on VR motion matching, [US20180096510A1](https://patents.google.com/patent/US20180096510A1/en) on virtual entity animation and [CN121509726A](https://patents.google.com/patent/CN121509726A/en) on animation playback. This implementation selects parametric stride profiles from simulated motion and uses joint matrices for skinning. The search does not establish freedom to operate. Claim scope, territorial coverage and status, the full dependency chain and codec distribution rights still need review before commercial release.
