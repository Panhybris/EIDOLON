# Now

The next launch reads this first and goes on exactly here. Newest facts only, never more than 60 lines. Older ones are in [CHART.md](CHART.md), [LESSONS.md](LESSONS.md) and the change record. This file is public, so nothing private goes in.

Paused: no
Round: 15
Subject: A character from a sheet (P10), realistic in 3D
Sign of life: 2027-01-02 15:57 UTC, the computer with the RTX 3080, branch `claude/woman-real`
Doing now: her hair from the side and the collar, by the launch of 14:41 UTC, in the worktree `woman`. Another launch takes another step
Best version so far: the one in this branch. Build renderer and window tools again after a pull with `node tools/build-studio.js`. The first film with people after that waits about 40 seconds, once
Skills used: `blender-hair-grooming` asks for the silhouette first, and the collar had pushed the hair away; `compare-screenshots` gave the meter, hair lines lean 39 degrees in the sheet and 17 in ours; `fable-judge` found hair in the face from my own repair, and grain on jeans from a filter of the older branch, both repaired
Craft used: [Character from a sheet](CRAFT.md#character-from-a-sheet), [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal). 3 hold, 2 broken, 7 not looked at. Hold: pulls stay small, known by hair and clothes first, hair lies on the clothes. Broken: about one hair in twenty strays, flow before locks
Still wrong: her hair behind the ears falls too steeply, 25 degrees where the sheet has 42; the back has no waves; the points of the collar lie down and should stand up; the face still looks a little hard and too smooth

## Next action

The invented woman again, from her sheet in `private/`, only on this computer. Her name stays out of every public file.
Kind: repair, 2 of 2
Skills: `blender-hair-grooming`, `blender-clothing`, `fable-judge`
Craft: [Character from a sheet](CRAFT.md#character-from-a-sheet), [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal)

1. Hair from the side: 25 degrees off upright must become about 40, without a bare place behind the ear. Turning the flow alone opened one. So give the locks that start behind the ear their own way first. Meter: `rag.py` and `collide.py` beside her files.
2. The collar: folded at the back, its two front points up. `up` in `tools/film_clothes.py` knows only the whole collar.
**Then, in this order:**
- The skin of her face: fine shine, pores and freckles against the sheet (P4.13). Then the same woman drawn in 2D. Then a gothic woman, a sailor, a monster from melted shapes (`creature`, `melt`), and real variety.
- The language learns what large work needs: lists that grow, maps, functions as values, more than 256 KB of text, a line break inside a text. One test first, and `test/conformance.js` keeps its answers. Then tools of the user in `.eid` for Panstudio (E35).
- Panstudio: longer chains for tails, layers of animation, a walk that makes itself (E15.4, E16.8, E18.12). People with different builds and ages, box P7.2. P3.11, hair after a nod. G7.20, lists of lights and shapes that run full in silence. G7.19 is done: everybody keeps their own place (`test/one-too-many.js`). P6.9, the shirt under the arms. After each round say the share of `tools/share.eid`. It should grow.

## The owner said

Newest first, close to their own words. A line goes only when its proof is named.

- Panstudio must animate, rig and place bones like Blender. Begun: bones of people and of creatures, `test/panstudio-bones.js`. Shapes melt into one skin, joints have limits, skin is painted. Open: longer chains, animation layers, a walk that makes itself, painting people.
- Continue what is best, but EIDOLON must stay a big part. Tell me when something is built in another language. Keep the loop. Just make this work.
- Panstudio: a builder like Blender, where code and picture are one project, for every style and every character, at the highest quality. Every film made so far must be possible in it. Photographs too.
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
- The owner: set the task `eidolon-gauntlet` to Auto. Launches from 10:27 to 12:44 UTC all stopped at a question.
- The owner: a licence for EIDOLON before it is sold.

## Decisions

- 2027-01-01, the owner: a launch every 15 minutes (first 30), without helper agents.
- 2027-01-01, the owner: the older files on the owner's computer stay private. Never push them.
- 2027-01-01: the cloud works on what needs no graphics card: contact, flat worlds, laws, language, memory, sound files.
