# Now

The next launch reads this first and goes on exactly here. Newest facts only, never more than 60 lines. Older ones live in [CHART.md](CHART.md), [LESSONS.md](LESSONS.md) and the change record. This file is public, so nothing private goes in.

Paused: no
Round: 12
Subject: A character from pictures (P10), the owner's wish
Sign of life: 2027-01-01 22:15 UTC, the computer with the RTX 3080, branch `claude/picture-job-3080`
Doing now: an invented woman from drawings, then a man in a wheelchair, both only in `private/`, by the session of 18:14 UTC. Another launch takes the next action below, in its own worktree
Best version so far: the one in this branch. Build people and light again after a pull
Skills used: `shader-programming` led to light that is split before the noise filter; `compare-screenshots` measured against the truth: 40% of the fine lines kept before, 83% now; `fable-judge` showed that the face is smooth for another reason
Craft used: [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal), [Light and finish](CRAFT.md#light-and-finish). 4 hold, 1 broken, 7 not looked at. Hold: fine lines reach the picture, veins by anatomy, oil and shine uneven, light goes 1 mm deep. Broken: pores of the face too shallow (P4.13)
Still wrong: the face is too smooth close up (P4.13), no veins on the face (P4.11), some knots under the arms (P6.10)

## Next action

The pores of the face are too shallow to be seen from 40 cm, even in a picture without the noise filter.
Kind: repair, 2 of 2
Skills: `blender-pbr-materials`, `compare-screenshots`, `fable-judge`
Craft: [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal), [Light and finish](CRAFT.md#light-and-finish)

1. Show it: a cheek in side light from 50 cm with a lens of 110, `--raw` with 2048 rays.
2. The depth stands in `film/shaders/skin.glsl`, `skinHeight`. Look for measured depths of pores and cheek relief, and name the source.
3. Control: `test/skin_lines.js`, `test/veins.js`, and no glitter on a face that moves. `GLSLC` lies in the Android tools: `Android/Sdk/ndk/27.1.12297006/shader-tools`.

**Then, in this order:**
- P3.11, after a nod the hair falls back from the shoulders. The body that the hair feels still holds its arms as in the resting pose, which may be the cause. Not proven.
- G7.18, lists that run full without a word: of 1,100 ropes in a flat game only 1,024 exist, and 76 weights fall. The line is `if j_n >= JMAX { return }` in `lib/physics.eid`, and once more in `lib/science.eid`. Control: `test/wide.js`.
- P6.9, the shirt under the arms. G7.17, pieces of a broken wall on a thin sheet.

**Picture job, 2027-01-01, RTX 3080:** old `4a66981` against this branch. Woman, eye and live sea: no difference that the eye can see. `cloth_drop` proves nothing, because it never runs the changed lines. Live sea: 1.63 ms a picture, 99 of 100 under 2.3 ms. The coin and the rod are filmed in `examples/thin_sheet.eid`, old rule and new, so every point of the picture job is done. `build-studio` stops here at the round hair (C3.13), so the other light programs were built one by one.

## The owner said

Newest first, close to their own words. A line goes only when its proof is named.

- Make a woman from the drawings of an invented character, and a man in a wheelchair, to see how well pictures become people. Later the same from photos of me.
- On the RTX 3080: the picture job first, then looks of characters, places, movement, light. Change one thing, prove it, search for the same mistake. Ask before each download. End with three plain lines.
- Do not forget veins and the like. Hands and arms have them, `test/veins.js`. Open: the face (P4.11).
- There should be one loop on. Exactly one, the local task `eidolon-gauntlet` every 15 minutes, until the owner says stop. Do not forget the skills.
- Helper agents are too expensive. Work alone.
- Improve the loop with the skills even more. Done: [LOOP.md](LOOP.md), and a look back after every two repairs.
- Put the Craft into the loop, and start the loop now. Done in round 2: `test/gauntlet-prompt.js` fails without it.
- Always use the skills, in the prompt too, and look through the finished work with them for mistakes. All 95 are installed.
- Make the prompt improve itself.
- 2D, 2.5D and 3D, films and games: everything must get better in all of them.
- Nothing passes through anything.
- The very first wish, in this order: looks of characters, places, movement of people, light, physics, chemistry, anatomy, mathematics, breaking, sound, memory.

## Waiting for

- The owner: yes or no to two downloads on the RTX 3080, a newer `glslc` (Vulkan SDK) and Node 24.19.0.
- The owner's computer: look into the older EIDOLON folder for `likeness`, `marks`, `scene`, `drop`, `hair`, `mend` and a flat player. Read only, it stays private.
- The owner: a licence for EIDOLON before it is sold.

## Decisions

- 2027-01-01, the owner: a launch every 15 minutes (first 30), without helper agents.
- 2027-01-01, the owner: the older files on the owner's computer stay private. Never push them.
- 2027-01-01: the cloud works on what needs no graphics card: contact, flat worlds, laws, language, memory, sound files.
