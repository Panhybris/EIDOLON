# Now

The next launch reads this first and goes on exactly here. Newest facts only, never more than 60 lines. Older ones are in [CHART.md](CHART.md), [LESSONS.md](LESSONS.md) and the change record. This file is public, so nothing private goes in.

Paused: no
Round: 19
Subject: A character from a sheet (P10), realistic in 3D
Sign of life: 2027-01-02 19:37 UTC, the computer with the RTX 3080, branch `claude/panstudio`, the chat with the owner
Doing now: lists with memory of their own (C2.13), branch `claude/language`, files `src/lists.js`, `src/compiler.js`, `src/keep.js`, `lib/core.eid`. Also the look back at her body and clothes as a net, branch `claude/clothes-inside`. Also locks around the ear (P3.14), branch `claude/woman-real`, file `film/tools/studio/groom.js`. Everything else is free. The next piece of her is the cut of her clothes
Best version so far: the one in this branch. Build renderer and window tools again after a pull with `node tools/build-studio.js`. The first film with people after that waits about 40 seconds, once
Skills used: `compare-screenshots` measured sheet and ours in the same way, and showed that the aim was wrong: her hair behind the ear does not lean more, it falls in arcs. `blender-hair-grooming` asked which hair is seen: 77 of 100 grow at the crown. `fable-judge` tried seeds I had not tuned on, and the first version failed there
Craft used: [Character from a sheet](CRAFT.md#character-from-a-sheet), [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal). 2 hold, 2 broken, 23 not looked at. Hold: each picture counts where it can see, ends make the cut. Broken: the neck under the ear is bare, drawn locks lie on the ear
Still wrong: over the collar on her right one lock stands out flat, and its ends break off downward at a right angle, best seen from behind; locks drawn on the front picture (numbers 15, 16, 17 and 32) lie across her left ear and earring; the neck right under the ears is bare where the sheet has hair; few ends lie flat low behind the ear, 12 of 100 where the sheet has 45 on her left; the hair in front of the ears is a straight fringe; the strap still goes through the coat in places; her coat shows no lapels, falls off at the shoulders and swings out too far behind, her trousers have no folds over the boots, her hands are too large

## Next action

Two repairs are done, so this is a look back: take something finished and lay a skill beside it that never looked at our work.
Kind: look back
Skills: `blender-retopology-uv`, `fable-judge`
Craft: [Hair, skin, cloth and metal](CRAFT.md#hair-skin-cloth-and-metal)

1. Her body and clothes as a net: stretched places, seams of the texture in sight, points wasted or missing where she bends. One real fault, or write down what is healthy.

After it, the next repair, 1 of 2: **drawn locks go around the ear** (P3.14). `path` in `groom.js` leads every other lock around it. The drawn ones are put down as they were drawn (`own.forEach` in `drawn`), and the front picture does not know how far back the ear is. Meter: `ear.js` in `r21` beside her files, 2,171 hairs over her left ear. Fast camera without the renderer: `try.py` and `many.sh` there, half a minute for three seeds. Judge on seeds that you did not tune on.
**Then, in this order:**
- The cut of her clothes: lapels with a notch, shoulders 8% narrower, hem 130 in place of 140 (`coat` in `film_clothes.py`), folds of the trousers over the boots, the instep of the boots. Then her skin from the side (P4.13). Then the same woman drawn in 2D. Then a gothic woman, a sailor, a monster from melted shapes (`creature`, `melt`), and real variety.
- The language learns what large work needs: maps (names to values), lists handed to functions, functions as values, more than 256 KB of text. Lists that grow are done (`test/lists.js`), line breaks too. Lists with memory of their own, C2.13, half built on a branch. One test first, and `test/conformance.js` keeps its answers. Then tools of the user in `.eid` for Panstudio (E35).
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
