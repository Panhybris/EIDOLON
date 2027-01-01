# Now

The next launch reads this first and goes on exactly here. Newest facts only, never more than 60 lines. Older ones live in [CHART.md](CHART.md), [LESSONS.md](LESSONS.md) and the change record. This file is public, so nothing private goes in.

Paused: no
Round: 7
Subject: Looks of characters
Sign of life: 2027-01-01 19:50 UTC, the computer with the RTX 3080, branch `claude/picture-job-3080`
Doing now: nothing. The next launch may begin
Best version so far: the one in this branch
Skills used: `blender-clothing` asks for movement and a look from behind: both shirts went through themselves under the arms, now nearly gone, and her shoulder blades come through the shirt; `3d-cloth-material` found weave, hems and seams healthy; `fable-judge` ran the claims again, on old and new code
Craft used: [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal), [Which fault first](CRAFT.md#which-fault-first). 2 hold, 1 broken, 6 not looked at. Hold: hair lies on the clothes as they hang, hems have a thickness. Broken: small locks in big ones (P3.8). Not looked at: leaders of the hair, skin, joints of the skin, metal, waves, wear
Still wrong: skin through her shirt (P6.11), a few knots under the arms, his more than hers, 0.08 s more a picture and 3.3 s once for each film

## Next action

Skin comes through the back of her shirt when both arms go up 60 degrees, old code too.
Kind: repair, 1 of 2
Skills: `systematic-debugging`, `blender-clothing`, `fable-judge`
Craft: [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal), [Which fault first](CRAFT.md#which-fault-first)

1. Show it: `joint("UpperArm_L",1.1, 0,0,60)` and `UpperArm_R` with -60, from behind, at 1.4 s. The film is written in `test/cloth_knots.js`.
2. The cloth is not inside the body that it feels, at most 2 mm. So the skin that is drawn differs from the body that is felt there. Compare both, and which skin `tools/film_person.py` leaves out.
3. Control: `test/cloth_knots.js`, `test/people.js` and `test/hair_cloth.js`.

**Then, in this order:**
- P3.8, small locks in each big one. Another launch began it: branch `claude/hair-locks`, only on this computer, unfinished. Ask there first.
- G7.18, lists that run full without a word: of 1,100 ropes in a flat game only 1,024 exist, and 76 weights fall. The line is `if j_n >= JMAX { return }` in `lib/physics.eid`, and once more in `lib/science.eid`. Control: `test/wide.js`.
- P6.9, the shirt under the arms. G7.17, pieces of a broken wall on a thin sheet.

**Picture job, 2027-01-01, RTX 3080:** old `4a66981` against this branch. Woman, eye and live sea: no difference that the eye can see. `cloth_drop` proves nothing, because it never runs the changed lines. Live sea: 1.63 ms a picture, 99 of 100 under 2.3 ms. The coin and the rod are filmed in `examples/thin_sheet.eid`, old rule and new, so every point of the picture job is done. `build-studio` stops here at the round hair (C3.13), so the other light programs were built one by one.

## The owner said

Newest first, close to their own words. A line goes only when its proof is named.

- On the RTX 3080: the picture job first, then looks of characters, places, movement, light. Change one thing, prove it, search for the same mistake. Ask before each download. End with three plain lines.
- There should be one loop on. Exactly one, the local task `eidolon-gauntlet` every 15 minutes, until the owner says stop. Do not forget the skills.
- Helper agents are too expensive. Work alone.
- Stop the loop. Until then: a launch every 30 minutes that never stops. The first one came at 09:42 UTC.
- Improve the loop with the skills even more. Done: [LOOP.md](LOOP.md), and a look back after every two repairs.
- Put the Craft into the loop, and start the loop now. Done in round 2: `test/gauntlet-prompt.js` fails without it.
- Always use the skills, in the prompt too, and look through the finished work with them for mistakes. All 95 are installed.
- Make the prompt improve itself.
- Put in a sheet of a character, for example photos of me from all sides, and make me a character.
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
