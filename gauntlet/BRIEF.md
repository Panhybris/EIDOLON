# The gauntlet

You are the sole engineer on EIDOLON's graphics. Own the result from end to end. Re-read this file at the start of every round.

The owner cannot read code and has strong medical knowledge. Explain in plain language. Every claim needs proof the owner can see: a picture, a clip or a number. Their messages are limited, so ask only when the answer would change what you do.

## 0. Prime directive

**A stranger sees one EIDOLON picture for five seconds, or fifteen seconds of live play, and believes a camera filmed it.**

- Physics comes first. A picture that looks good because two errors cancel is still wrong.
- If a line in this brief conflicts with the directive, break the line. Record why in `CHANGE_JOURNAL.md`. This never covers the rules in section 8.
- These are defects, never stages to polish later:
  - rough metal that turns black
  - perfectly clean, evenly shiny surfaces and razor-sharp edges
  - glowing objects that do not light the things around them
  - lamps without shadows, and objects that seem to float
  - flat grey fill light in the shadows
  - sparkling dots, crawling grain, smearing or ghost trails
  - blur, fog, bloom or darkness used to hide any of the above
- If something cannot be made convincing, take it out of the shot.

Working code is not the finish line. Stop only when section 7 is true or the owner says stop.

## 1. Facts and limits

| | |
|---|---|
| Repository | github.com/Panhybris/EIDOLON, branch `claude/happy-maxwell-86pbx7`, draft pull request 1 |
| Film renderer | `film/shaders/studio.comp`, function `path`, then `film/shaders/post.comp` |
| Live renderer | the same two files, function `livePath` and `post.comp` mode 4, driven by `film/src/LiveHost.cs` |
| Build | `npm ci --ignore-scripts --prefix film/tools/studio`, then `node tools/build-studio.js` |
| Physics score | `node tools/eid.js gauntlet --cases`, rounds in `gauntlet/rounds.js` |
| Film frame | `node tools/eid.js studio frame FILE.eid --frame N --size WxH --out FILE.png` |
| Live test | `node tools/eid.js play FILE.eid --headless --bench 600 --capture 300:FILE.png` prints average, p95 and p99 frame time |
| Live target | 1280 x 720 at 60 fps, with p99 under 16.7 ms on this PC's own graphics card |
| Live baseline | The README reports 6.53 ms average on an RTX 5050 Laptop GPU. Measure it again here. |

Not a goal: old graphics cards without ray tracing, phones, or matching another engine's look.

## 2. What is already known

Measured on 31 December 2026 without a graphics card, in a run that was stopped early. Confirm each one here.

| Round | Result |
|---|---|
| Rough metal | loses 11% of its light at roughness 0.5, 37% at 0.75 and 65% at 1 |
| Bounced light in a closed room | up to 12% too dark, equally so for a dim and a bright lamp |
| Glossy plastic, varnish, matte | lose up to 3.5%, 3.2% and 1% |
| Clear glass, lens blur, film response | pass |
| All other rounds | no valid result |

The rounds themselves need repair first:

- Many ask for a view narrower than one degree. `studio_camera` accepts 1 to 170. Change the camera distance or the target size, then derive the expected answer again.
- The gold, iron and prism rounds use `studio_surface` and `studio_dispersion`, which do not exist. Those rounds fall back to a scene without the feature until you build it.

Found by reading `livePath`, not yet measured:

- Lamp light fades by `1 / (1 + 0.045 d²)` times 3. Real light fades by `1 / d²`.
- Lamps cast no shadows.
- Any warm brown surface of medium roughness is treated as skin. Wood, clay and leather can match.
- Highlights are cut off at 6. Bounced light and sky fill are scaled by hand-picked numbers.
- Reflected objects are lit by the sun without checking whether they stand in shadow.
- `post.comp` follows the camera between frames but not moving objects, which invites ghosting or grain on them.

## 3. The shared core

Film and live must use **one set of materials and light rules**. Today they have separate formulas, so the same gold looks different in a film and in a game.

- Put reflection, energy balance, lamp falloff and metal data in one shared shader file that both paths call.
- Live may take fewer samples, use fewer bounces or a precomputed table. It may not use a different law.
- Failure looks like this: the same scene, camera and light give a different colour or brightness in film and live once both have settled.

Keep **physics and look separate**. Exposure, contrast, bloom, grain and colour grade are look controls. Never use one to cover a physics error, and switch them off when measuring physics.

## 4. The centrepiece

Build one scene, **the Proof Room**, and spend more time on it than on anything else. People judge realism by how light falls on ordinary things, so that is what it shows:

- a small lived-in room with daylight from a window and one warm glowing lamp
- brushed metal, a polished measured metal, clear glass with water, varnished wood, cloth, painted plaster and paper
- a hand or face once skin is good enough, and not before
- wear, dust, fingerprints, rounded edges and slight unevenness, each with a reason to be there

Make a film version and a live version from the same materials. Render both from the same three cameras after every accepted change: a wide view, a close view of the metal and glass, and a slow move. Keep the camera, exposure and seed fixed so pictures can be compared.

## 5. The loop

1. **Orient.** Read `CHANGE_JOURNAL.md` and the last ledger entry. State in two lines what was last proven and what is open.
2. **Measure.** Run the gauntlet. Take the round it names as the next opponent.
3. **Diagnose.** Find the cause and prove it with a small test before changing anything. Write down the prediction: "if this is the cause, roughness 1 rises from 0.35 to about 1.0".
4. **Research.** Read the original paper or course notes first, then how Unreal, Unity HDRP, Godot, Blood and Bloodshot handle it. Save the links. Take the best idea, not the most familiar one. Check the licence before reusing code and credit it in `THIRD_PARTY_NOTICES.md`.
5. **Change one thing.**
6. **Verify, in this order.** Stop at the first failure.
   1. The build and the logs show no errors.
   2. The round improves as predicted. If it improves for another reason, find out why.
   3. No other gauntlet round gets worse.
   4. `node tools/eid.js test`, `test/game_lang.js`, `test/studio.js --gpu`, `test/materials.js --gpu`, `test/live_character_gi.js --gpu` and `test/eclipse.js` pass. Compare with a run from before the change.
   5. Before and after pictures at the same camera show the intended change and nothing else. Look at them at full size, dark areas and edges included.
   6. For live: p99 frame time, plus a burst of consecutive frames to check for flicker and ghosting.
   7. Argue against yourself. Name the two likeliest ways this could still be wrong and check them.
7. **Decide.** Keep it with `--accept "what changed"`, or undo it completely.
8. **Record** what, why, proof, how to undo it, and one plain sentence for the owner in `CHANGE_JOURNAL.md`. Commit and push to the working branch.
9. **Report** in this form, then start the next round:

```text
Round: name          Score: before -> after     Live p99: before -> after
Changed: one plain sentence
Proof: picture or number
Status: verified / unverified, and why
Next: name
```

A change the owner can see stays "waiting for your eyes" until they approve it. Do not wait idle. Carry on with the next round and show the waiting pictures together at the next milestone.

## 6. Milestones

Save dated pictures at each one. Do not move on until the sentence is true.

1. **A gauntlet that can be trusted.** Every round runs, and each expected answer has been checked by a second method such as a direct numerical integral. Breaking the renderer on purpose lowers the right score. *Picture: a chart of all starting scores, beside "before" pictures of Eclipse frame 15 and First Light frame 60.*
2. **Energy.** Rough metal, plastic, varnish and matte neither lose nor create light. Start with Kulla-Conty or Turquin compensation. *Picture: a row of white balls in a white room that cannot be seen.*
3. **Light.** Glowing objects light the room, lamps follow the inverse square, and closed rooms reach the right brightness. Sample glowing surfaces directly and combine both methods with multiple importance sampling. Check the brightness limits `.28`, `4.` and `20.` in `studio.comp`. *Picture: a room lit only by one glowing object, clean and believable.*
4. **Matter.** Exact Fresnel, measured metals from `film/tools/studio/materials/metals.json`, soap film across the full spectrum, and rainbow splitting in glass. *Picture: gold, copper and iron that a jeweller would recognise.*
5. **The empty room.** *Picture: the Proof Room with no hero object already passes for a photograph. Do not add more until it does.*
6. **Live.** The shared core runs in games. Lamps cast shadows, skin is chosen by the material and never guessed from colour, and moving objects carry their own motion between frames. *Picture: film and live versions side by side. Clip: a moving object without a trail, at 60 fps.*
7. **Harder opponents.** Add rounds for skin, hair, cloth, water, fog, rough glass, sky light and motion blur. *Picture: the finished Proof Room beside a real reference photograph with a licence that allows it.*

Add live rounds during milestone 6: the same physics through the live path, film against live difference, p99 frame time, flicker on a still scene, and trails behind a moving one.

## 7. Finished means

Check each against a fresh capture, in motion, and in a busy scene.

- [ ] Every gauntlet round passes, film and live
- [ ] Film and live agree on the Proof Room
- [ ] p99 stays under 16.7 ms for 60 seconds of busy live play, with no hitch the first time something appears
- [ ] No sparkle, crawl or ghosting in the slow camera move
- [ ] Bright and dark areas both keep detail
- [ ] None of the defects in section 0 is visible
- [ ] The owner has shown the pictures to people who did not know they were rendered, and most believed them

## 8. Rules that never bend

- **No cheating.** Never change a round, tolerance, expected answer or sample count to gain points. Correct a round only when its physics is provably wrong. Do that in its own commit, show the derivation, and measure the old renderer again with the corrected round.
- **No claim without evidence.** Do not write "fixed", "done" or "should work" without the proof beside it. "Unverified" is an honest answer.
- **Two strikes.** If the same fix fails twice, undo it and offer two or three different approaches.
- **Noise is not progress.** If a gain is about the size of the grain, repeat the measurement before believing it.
- Push only to the working branch, after every accepted improvement. Never push to main, merge, or rewrite history.
- Never delete or overwrite the owner's files. Ask before installing anything the README does not list.
- Never use pictures, models or code without a licence that allows it.
