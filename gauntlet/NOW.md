# Now

The next launch reads this first and goes on exactly here. Newest facts only, never more than 60 lines. Older ones live in [CHART.md](CHART.md), [LESSONS.md](LESSONS.md) and the change record. This file is public, so nothing private goes in.

Paused: no
Round: 13
Subject: A character from pictures (P10), and drawn styles (D2)
Sign of life: 2027-01-01 23:10 UTC, the computer with the RTX 3080, branch `claude/picture-job-3080`
Doing now: nothing. The next launch may begin
Best version so far: the one in this branch. Build people, renderer and light again after a pull
Skills used: `blender-sculpting` asks for the outline first, and her cheeks were 3 to 7 mm too wide; `blender-clothing` led to a hoodie and loose trousers from patterns; `fable-judge` found white dots that my own repair had put on far faces, repaired
Craft used: [Character from a sheet](CRAFT.md#character-from-a-sheet), [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal). 3 hold, 2 broken, 6 not looked at. Hold: pulls stay small, known by hair and clothes first, hems have a thickness. Broken: back and sides are guessed, hair lies thin over a hood
Still wrong: the face is only roughly alike, hair has too little volume, no drawstrings or pocket (P6.14), pores of the face (P4.13)

## Next action

People with different builds and ages. Everyone comes from the same two scanned bodies, so only hair, face and clothes differ today.
Kind: repair, 1 of 2
Skills: `blender-sculpting`, `blender-character-rigging`, `fable-judge`
Craft: [Character from a sheet](CRAFT.md#character-from-a-sheet), [Living body and anatomy](CRAFT.md#living-body-and-anatomy)

1. Show it: five people side by side in the same light, from `--look` files. Measure height, girths and outline: how far apart are they?
2. Box P7.2: height, weight, muscle, width of shoulders and hips, length of legs, age, in the description. Change `p0`, `p2` and `p3` in `tools/film_person.py` before joints and clothes are made, and give the tailor the new measures.
3. Control: `test/look.js`, `test/cloth_knots.js`, `test/veins.js`, and the two old people stay the same to the last bit.

**Then, in this order:**
- The invented woman again, from her sheet with four sides, `private/melinoe/gen/sheet.png`, only on this computer: front and side fitted together (P10.13), fuller hair, drawstrings and pocket (P6.14). Then a style by one word (D2.11), then a man in a wheelchair, in `private/`, then animals, plants and monsters (P8, W2.6, T1.4).
- P3.11, after a nod the hair falls back from the shoulders. The body that the hair feels still holds its arms as in the resting pose, which may be the cause. Not proven.
- G7.18, lists that run full without a word: of 1,100 ropes in a flat game only 1,024 exist, and 76 weights fall. The line is `if j_n >= JMAX { return }` in `lib/physics.eid`, and once more in `lib/science.eid`. Control: `test/wide.js`.
- P6.9, the shirt under the arms. G7.17, pieces of a broken wall on a thin sheet.

**Picture job, 2027-01-01, RTX 3080:** old `4a66981` against this branch. Woman, eye and live sea: no difference that the eye can see. `cloth_drop` proves nothing, because it never runs the changed lines. Live sea: 1.63 ms a picture, 99 of 100 under 2.3 ms. The coin and the rod are filmed in `examples/thin_sheet.eid`, old rule and new, so every point of the picture job is done. `build-studio` stops here at the round hair (C3.13), so the other light programs were built one by one.

## The owner said

Newest first, close to their own words. A line goes only when its proof is named.

- People are different. Everyone made so far looks like the others. The language must be able to make everything: other builds and ages, animals, monsters, plants, buildings. And in every style, cartoon and anime too, not only photorealistic.
- Make a woman from the drawings of an invented character, and a man in a wheelchair, to see how well pictures become people. Later the same from photos of me.
- On the RTX 3080: the picture job first, then looks of characters, places, movement, light. Change one thing, prove it, search for the same mistake. Ask before each download. End with three plain lines.
- Do not forget veins and the like. Hands and arms have them, `test/veins.js`. Open: the face (P4.11).
- There should be one loop on. Exactly one, the local task `eidolon-gauntlet` every 15 minutes, until the owner says stop. Work alone, helper agents are too expensive. Do not forget the skills.
- Improve the loop with the skills even more. Done: [LOOP.md](LOOP.md), and a look back after every two repairs.
- Put the Craft into the loop, and start the loop now. Done in round 2: `test/gauntlet-prompt.js` fails without it.
- Always use the skills, in the prompt too, and look through the finished work with them for mistakes. The prompt improves itself.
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
