# The craft

What good hands in each craft already know, in our own words. Read the part for your job before you plan. Each line is a check: at the end of the round it holds, it is broken, or nobody looked. The numbers are starting values: begin with them, then let the fresh picture and the [jury](JURY.md) decide. Where one of them meets a limit in [PROMPT.md](PROMPT.md), the limit wins.

When a skill or a round teaches you something better, write it here in one line.

## Which fault first

Repair from top to bottom. Fine detail on a floating chair is wasted work.

1. Something is missing, floats, or passes through something else
2. Wrong size
3. Wrong outline
4. Light and dark in the wrong places
5. Flicker, sliding, unsteadiness
6. Fine detail

## Places

- **Order for a room.** One saved view at eye height. The bare room in true size, walked on foot. One lamp you can see, with the patch it lights. Edges that catch light. Wear where people touch. Dirt where water and dust collect. Air comes last, and the room must already look right without it.
- **Two steps sideways** show four faults at once: a flat backdrop, a floating thing, a reflection that slides along the wall, fog painted onto the camera.
- **One rain** for sky, streaks, splashes, soil, cloth, leaves, run-off, fog and sound. Under a roof it stays dry, and everything dries late and unevenly.
- **One wind** for plants, hair, cloth and smoke. Branches answer later than leaves, and the shadows move with them.
- **Grain and scratches** follow the way a thing grew, was made and is held.
- **A game level is measured in the player's own jump.** Find out how high and how far they really jump, build every gap in that unit, and build it in grey boxes before you dress it.
- **Teach where failing costs nothing,** then test under pressure. A rest comes before each peak.

## Movement

Drawn figures:

- Nothing jumps from one place to another. It passes through the places between.
- Nothing stands still like a photograph. Breath moves the chest by 1 or 2 units every 3 to 5 seconds, the head tilts by 3 to 6 degrees, plants sway by 1.5 to 4 degrees in 3 to 6 seconds.
- Hair, ears, coats and tails follow 60 to 150 ms later, with a third to two thirds of the strength.
- Ten equal things need ten different beats, from a fixed seed.
- One main action, and two or three quiet ones beside it.
- Turning a flat head: the pupils go first. The nose travels about 13% of the width of the head, eyes and mouth about 10%, ears and the hair behind about 9% the other way.
- Landing squashes by 15 to 20%. A round body at 80% of its height is 12% wider, a flat sheet 25%.
- Left and right are never mirror images. Feet in the air hang. The shadow on the ground changes with the height.
- A thing enters already moving, and the eyes follow it. A hit lands in the middle of the swing.
- A movement shorter than about 100 ms is not seen at 30 pictures a second.
- A figure seen from above is a different drawing.

Deep figures:

- First only key poses, each held, with no movement between them. Smooth them late, body first, face and fingers last. Movement that the computer fills in by itself is what looks floaty.
- A snap takes 2 or 3 pictures after a hold. A landing keeps its speed until the moment of contact.
- Speech: the jaw first, wide open only on the stressed word. Lips are closed for m, b and p for at least 2 pictures, and before the sound.
- Watch a full stride, a turn and an interrupted action from the player's distance. Stop at the first contact and see which foot carries the weight.
- Set a pose in this order: pelvis, the feet that carry, chest, leading hand, helping hand. Then clothes, hair, shadows, and the points that make sound and dust.
- Repair at the root. A wrong walking speed slides the feet, and a longer coat only hides it from one side.

| You see | Test this first |
| --- | --- |
| Feet slide | The path of each sole on the ground, for two strides |
| Toes sink only on stairs | Heel, ball and tip of the foot, each with its own support |
| A handle crosses the palm | The lines of palm and handle through the whole grip, turning included |
| An elbow twists | The rest pose, before any movement |
| A blow hurts before it arrives | Path of the tip, place of the hit and moment of the damage, three pictures side by side |
| A second figure freezes with the first | Two copies at different moments of the same movement |

## Light and finish

- **Three things first:** a grey card, a grey ball and a polished ball in the scene. If they look wrong, no surface will look right.
- **Colour by fields.** Divide our picture and the control into 4 by 4 fields and compare the mean brightness and colour strength of each. "Too grey" shows here before a judge says it.
- **Glow.** Switch the halo off. The floor and the wall beside the lamp must still catch its light.
- **Effects** are looked at in motion, before a light and before a dark background.
- **In shader code:** one space for all light, directions made unit length again in every pixel, `smoothstep` only with the smaller edge first. With swapped edges it works on one graphics card and fails on the next. `test/shaders.js` checks it.
- **Light the eye, not the room.** Take the colour away: the person must still stand out from what is behind. Is a window brighter than the face? Make the room darker before you make the face brighter. A large lamp shows the form of a face, a small one shows every pore.
- **Every lamp has a source** that could be in the scene. A bright rim comes from the side of the main lamp, or it looks like light from nowhere.

## Hair, skin, cloth and metal

- **Hair in this order:** flow, then locks, then single hairs. A lock is loose over the first seventh of its length, or bald lines show between the roots. Three to five small locks in each big one, no two alike. About one hair in twenty strays. Shorter hair below, two thirds as long, hides the scalp. At the hairline the hairs get finer, not only fewer.
- **The shorter a hair, the less it leans to its lock:** by 8% of its own length at most. Hair of 5 mm that leaned 3 mm stood in tufts, like a spotted coat. Locks begin to show at about 3 cm. `test/hair.js` measures it.
- **A hair only follows a leader that goes its way.** Where hair divides, at the parting and over the shoulder, the nearest leader may fall to the other side, and the hair is drawn across the throat. Our leaders differ by up to 6 cm inside a lock and by 10 cm and more across a fork, so 8 cm over the first 40 cm tells them apart. `test/hair.js` measures it.
- **A lock is seen only when its hairs stay closer to it than the eye can part.** Our hairs ran 9 mm beside their leader, with the next one 4 mm away, and all locks melted into a curtain. Now they run 2.6 mm beside it, and the 1,500 leaders gather into 350 big locks, about four small ones in each, every one with its own grip, width and sway. A leader that goes another way stays out. `test/hair.js` measures it.
- **A picture shows which way hair goes only where the head faces its camera.** From the front nobody sees that hair at the sides runs back. Each picture is weighed against the best view of a place. Where two pictures show two ways, half of the locks take each: the mean is a way that nobody has. `test/hair_views.js`.
- **The end of a lock makes the cut.** In a layered cut the last 5 cm turn out, by about 40 degrees. A shorter strand keeps that turn at its own tip, it is not cut off before it. Strands of one lock end within a tenth of its length, only a fringe is thinned more. A collar that stands too high presses all of it flat, so look at the collar first. `test/hair_ends.js` measures it.
- **At the side of the head a turned end must turn along the head.** "Away from the head" points at the one who looks from there, and the turn is not seen. Beside the neck it goes forward, behind it mostly back. Ends lie at every height, and a lock sways more once it is past the ear. Most of the hair seen behind an ear grows at the crown, 77 of 100, so locks drawn behind the ear change little. `test/hair_ends.js`.
- **Hair lies on the clothes as they hang, not as they were cut.** In a film our shirt hangs up to 26 mm outside the place where it lay at rest, and hair kept only 11 mm from that place: 63 of 100 hairs were under the cloth. The leading hairs must feel the cloth of this moment. The others keep their place beside a leader, and that place turns with the head, into the back. So each point is checked once more at the end. `test/hair_cloth.js` measures it.
- **A collar is two things.** At the back it is folded and hangs as cloth, at a point that stands out it holds its shape, because there is canvas in it. Seldom are both points alike. A strap runs under what stands out and lies on what is folded. `points` in the measures of a coat, her left and her right, `test/collar.js`.
- **Skin** carries a thin film of oil with its own shine, uneven from place to place. Light goes about 1 mm deep, red farthest. Wax means that it went too deep for the size of the head.
- **Veins:** three run on the back of the hand between the bones, fed from both sides of the fingers, and join in an uneven arch. The fullest lies most often between ring and little finger. On the forearm they lie deeper: wider, flatter, but still coloured. A vein takes red away, it is not painted blue. No two arms alike, hers half as high as his. A vein narrower than two points of the net gets teeth. `test/veins.js` measures it.
- **Black cloth is not black.** Black wool and denim send back 1 to 2% of the light, and what makes them cloth is the difference between a thread and the gap beside it. Worn leather is no camouflage: it changes softly, lighter where it looks up and along edges, and keeps its shine. `test/boots.js`.
- **No head of hair has one colour.** Wisps of a dozen hairs differ in tone, and the tips are a little lighter than the roots. With one pigment for all, locks melt into a helmet. Under a bright sky from all around hair shows its brown, under lamps from the front it looks black. `test/hair_tone.js`.
- **Look at skin once without the noise filter** (`--raw`, 1500 rays and more). What is there and then gone was eaten by the filter, what is not there is missing in the skin. Only the shine on top sees the fine relief. So light the skin twice with the same lamp point, with and without its lines, and carry the difference around the filter: 13% of the true lines became 63%, for 3% more time. `test/skin_lines.js` measures it against the truth.
- **Skin follows all its bones.** At the neck five and more pull at one point. Keep only four, and where the fifth takes the place of the fourth, neighbours step apart by 12 mm: a red tear. Keep eight, and take from each what the ninth has. Then a bone stands at zero when another replaces it. `test/people.js` measures it.
- **Keeping a distance does not undo a knot.** Once cloth has gone through itself, the same push holds it there. Our shirts were tangled under the arms from the first draping on: 178 edges in hers, over 300 in his. Shorten the line where cloth meets cloth, and keep the distance rule on, or the knots double. Pull fast (3 m/s) before the film and gently (1 m/s) in it. `test/cloth_knots.js` measures it.
- **What cloth feels must move exactly like what is drawn.** Our skin swells a little outward when a joint turns. The body that the shirt felt had no outward direction, swelled upward instead, and 383 points of her back came through by 2 mm. A fast arm also overtakes a push of 4 mm a step: add the movement of the body to that limit, and show no point of the cloth under the skin. Do not make the contact firmer, three times as firm brought the knots back. `test/cloth_knots.js` measures both.
- **Cloth** bends but never stretches: turn it by an angle along its length, never lift it by a height, or the weave swims on each fold. Every edge has a hem with a thickness. A cut edge without thickness is the first thing a close-up gives away. The valleys between folds are darker.
- **A strap, a lace or a wire ends in a lid.** Without one you look into an empty tube, and a light from the front shows a dark slot. The lid has its own points, so the edge stays sharp, and they follow the same cloth as the rim. Count the edges that belong to one triangle only: none may be left. `test/closed_ends.js`.
- **Metal is measured, not chosen.** `surface("gold")`, copper, silver, aluminium, iron and titanium use laboratory values. A colour picked by eye is mostly too dark. Roughness changes from place to place, where hands and dust were.
- **Waves** smaller than a pixel fade out, or the far sea boils. Where a wave reflects downwards, it still has to show sky.

## Forces and contact

- The laws run in fixed steps, and the picture is drawn between two of them. The same start ends in the same place after 2 seconds, at 30 and at 144 pictures a second.
- Compare the thinnest wall with the way of the fastest thing in one step. If the way is longer, follow the path and not only the places.
- Everything that moves follows its path, also what starts at rest: a falling coin is fast after one metre. For 200 bodies in films that costs nothing we could measure. Landing at 15 m/s, a rod still sinks 1.3 mm into the sheet for an instant, and 0.3 mm in a shown picture (`test/thin-sheet.js`).
- Never trust a switch called protection. One skill measured a ball of 4 pixels that still went through a wall of 4 pixels in Godot with the protection on. Shoot and count.
- No list of neighbours may run full in silence. Our flat worlds sort things into squares, and a floor with too many squares was simply forgotten. Now what does not fit is held against every other thing, one by one, and each small thing keeps its place.
- A bigger list costs every program, also those that never need it. Raising three limits for all added 3 MB, and programs with a memory limit of 14 MB stopped. Keep lists small in a normal world and let the world grow when one runs full (`test/full-lists.js`).
- A full list never hands out the number of its last one. It keeps one spare place that belongs to nobody, and says so (`test/one-too-many.js`).
- Look at both sides of a limit. A floor just too wide was a ghost. A floor just narrow enough took all the room, and 34 of 40 balls fell.
- After a stall do only a few steps to catch up, or the next picture is late too.
- A solver likes weights up to 1 to 10. Test 1 to 10,000 on purpose.

## Sound

- A sound belongs to the step in which the world changes. Look for the crossing between two steps. Then a lost picture still plays it, and never twice.
- Several versions of each sound, with small changes in pitch and loudness. It stops when the action is interrupted.
- One group each for music, effects, surroundings, screens and voice. Nothing sounds outside a group. Music goes down under a voice.
- Measure 2 to 5 minutes of real play: about -24 LUFS for a TV or speakers, about -18 for small devices, peaks at or below -1 dBTP.
- Listen with the music off, then on.

## Speed and feel

| Size of a hit | Shake, 0 to 1 | Freeze |
| --- | --- | --- |
| Small | 0.1 to 0.2 | None |
| Medium | 0.3 to 0.5 | 40 to 60 ms |
| Large | 0.7 to 1 | 100 to 150 ms |

- The visible shake is its value squared. A freeze never swallows a button.
- **At most three flashes in any second,** because more can [trigger seizures](https://www.w3.org/TR/WCAG22/#three-flashes-or-below-threshold). Strong red is the most dangerous, so we never flash it.
- With shake, flash and sound switched off it is still clear what happened.
- Two equal events within 30 ms count once. Everything comes back to rest.
- The camera is smoothed by time, not by picture. It has a calm middle, looks ahead, keeps the edge of its view inside the world, and cuts hard after a teleport.
- A button pressed a moment too early is kept and used. It counts in the game's own time, so a pause or a freeze does not eat it.
- A stick has one round dead zone, not one for each direction.
- An enemy begins to chase at 10 m and gives up at 14 m, never at one line. It keeps a choice for at least 0.3 s, looks for head and chest, needs 0.2 to 0.5 s to react, and goes to the place where it last saw you. Every blow is announced before it can hurt.
- Measure the worst scene three times. A difference smaller than the spread is noise. Find out which side is slow, then repair only the largest part.

## Film craft

- Begin exactly at the moment that matters.
- One hero in each shot. One strong colour.
- Hits, cuts and turns land on the spoken word or on the beat.
- After the opening, time runs only forward.
- Letters can be read in one second on a phone: at least 3% of the height of the picture.
- Invented facts, brands, quotes and numbers never look real.
- First one still for each line of the story, then a strip of pictures of each camera move, then a short clip, then the film. Never a long render before its stills are good.

## Play and screens

- Place things by edges, corners and rows, never by fixed numbers. Look at 1280x720, 2560x1080 and 1080x2340.
- Letters are at least 26 pixels high at 1080p on a TV and 18 on a computer, and can grow to [twice their size](https://www.w3.org/TR/WCAG22/#resize-text). [Contrast](https://www.w3.org/TR/WCAG22/#contrast-minimum) is at least 4.5 to 1, or 3 to 1 for large letters. German is often a third longer than English.
- Open screens are a pile, and only the top one listens. Each one opens with one thing already chosen, and gives the choice back when it closes.
- Keys are remembered by their place on the keyboard, not by their letter. One way back to the menu can never be taken away.
- A saved game has a version number from the first day. Write a new file, swap it in, keep the last good one. Old saves are brought up to date step by step, newer ones are refused with a message, and nothing inside a save is ever run.
- Cut a save in half: the game must load the copy before it. Keep one real save of every published version in the tests.

## Memory and low-level add-on

- First the plain version with its test. The fast version must give the same answers at length 0, 1, one less than its width, its width, one more, random lengths, overlapping lists and strange numbers.
- Test every fast way alone, with the others switched off.
- Beside every call to the outside stands who owns each block and who gives it back.
- Where a C header and its documentation differ, the header is right.

## Character from a sheet
- **One picture bends a face too much.** It says nothing about depth, and a drawing exaggerates. Pulls of more than about 3 mm made sagging eyes and folds in the lips. Keep them small, move each eye as a whole with its ball, and measure the edge of the cheek apart. `tools/fit_face.py` finds a known phantom to 1 degree and 0.2 mm, `test/look.js`.
- **People are known first by hair, brows, clothes and colours,** and only then by the shape of the face. Get those right first.

- **Eyes** give a made face away first. The corners are closed: at the nose a small red lump in a hollow, at the temple the white, never a dark hole. The white sends back about half of the light, not two thirds. The iris ends in a dark ring and stands 2 to 4 degrees outward. The rim of the upper lid is dark between the lashes. `test/eyes.js`.
- **Colours traced from a picture replace what the skin does by itself.** Lay the fine things, pores and small freckles, over them again, because they are finer than the picture.
- The best sheet shows front, three quarter, side and back in one size, the arms about 30 degrees away from the body, even light from the front, and nothing before the face.
- Follow one mark that exists on one side only, such as a mole or a parting, all the way round. It finds a mirrored picture.
- A grown person is about 7.5 heads high, a stylised figure about 5.
- Before building, someone fresh says READY or NOT READY, and why.

## Chemistry and heat

- Count atoms, electric charge and energy before and after. All three stay the same.
- Water that boils stays at its boiling point until the last drop is gone. The heat goes into the steam, about 2,257 kJ for each kilogram. Ice takes about 334 kJ to melt.
- Hot things start to glow at about 525 °C: dark red, then orange, yellow and white. Nothing glows at 300 °C.
- A flame needs fuel, air and heat, and dies when one of them is gone. Yellow is glowing soot, blue is a flame with enough air.
- Heat travels by touch, by moving air and as light. A fire in a picture shows all three: the scorched floor, the trembling air, the warm face.
- Reactions run about two to three times as fast for every 10 °C more. That holds near room temperature only.

## Living body and anatomy

- Calm breathing is 12 to 20 breaths a minute, and breathing out takes about twice as long as breathing in. Belly and lower ribs move. Shoulders that rise show effort or fear.
- The heart beats 60 to 100 times a minute at rest, a little faster while breathing in. After a run it slows down over minutes.
- People blink about 15 to 20 times a minute, less while they read or aim. The lid closes faster than it opens.
- A glance takes 20 to 200 ms, and the eye then rests for about 200 to 300 ms. In a large turn the eyes go first, then the head, then the chest.
- When an arm goes up, the shoulder blade turns about one degree for every two degrees of the upper arm. Without that the shoulder looks like a door hinge.
- Knees bend to about 140 degrees and elbows to about 145, and hardly at all the other way.
- A muscle keeps its volume. When it gets shorter, it gets thicker.
- Lost blood shows first where skin is thin: lips, inner eyelids, nails. Blue lips mean too little oxygen.

These are textbook values, written down without a source. `paper-to-claim-verifier` checks each one before it becomes a limit, and the medical verdict is the owner's.

## Mathematics

- Check a formula in four ways: the units, the edges (nothing and endless), one case with a known answer, and half the step. With half the step the error must fall as much as the method promises.
- Count large things as `num`. An `int` ends at 2,147,483,647, and a block of a million by a million points has more squares than that.
- Every question about a number that is none (NaN) gets the answer "no". Write the question so that "no" is the safe side.
- Fade with `exp(-k * dt)`, never by a fixed share for each picture. Otherwise 30 and 144 pictures a second end differently.
- Turn the short way round. Two sets of numbers can mean the same turn.
- Far from the middle, small distances get lost. Measure from the camera.

## The language

- A message says what happened, where, and what to do now. "Invalid" helps nobody.
- Nothing is left out without a word. When room runs out, EIDOLON makes room or says which number to raise.
- One way to write one thing, and a good value when nothing is said.
- Try each new word in a program of ten lines, spelled wrong too, in each world where it makes sense.
- An old program keeps running, or `eid changes fix` repairs it.

## The owner's skills, by job

Installed on 1 January 2027 as `handpicked-skills`, chosen by the owner. Every subject of the prompt has a row. Load the one that fits the job, then hold the thing against it line by line.

A few skills named in the prompt come from other packs of the owner: `deep-research`, `find-bugs`, `implementation-brief`, `security-review`, `skill-creator`, `systematic-debugging`, `true-memory-verify`, `simplify` and `humanizer`. Look for them by name, not under `handpicked-skills`.

| The job | Load | Read here |
| --- | --- | --- |
| Looks of characters | Hair: `scenario-maya-groom`, `blender-hair-grooming`. Skin, eyes, metal, glass: `scenario-maya-lookdev`, `blender-pbr-materials`. Clothes: `3d-cloth-material`, `blender-clothing`. Shape: `blender-sculpting`, `blender-retopology-uv`, `blender-asset-qa` | [Hair, skin, cloth and metal](#hair-skin-cloth-and-metal), [Which fault first](#which-fault-first) |
| Places | `3d-ultra-realistic-water`, `blender-weather-fx`, `cinematic-blender-shots`, `procedural-gen`, `level-design` | [Places](#places) |
| Movement | `scenario-blender-animation`, `blender-animation`, `blender-character-rigging`, `blender-facial-shapekeys` | [Movement](#movement) |
| Light and finish | `scenario-blender-lighting-rendering`, `game-visuals`, `shader-programming`, `shader-art-coding`, `scenario-video-color-grade` | [Light and finish](#light-and-finish) |
| Forces and breaking | `physics-tuning`, `blender-simulation` | [Forces and contact](#forces-and-contact) |
| Contact | `physics-tuning`, `blender-clothing` | [Forces and contact](#forces-and-contact) |
| Chemistry and heat | `paper-to-claim-verifier`, `scientific-critical-thinking` | [Chemistry and heat](#chemistry-and-heat) |
| Living body and anatomy | `paper-to-claim-verifier`, `medical-research-literature-reader-pro`, `scientific-critical-thinking`. The skill `anatomy` draws machines, not people | [Living body and anatomy](#living-body-and-anatomy) |
| Mathematics | `nature-paper-xray`, `scientific-critical-thinking` | [Mathematics](#mathematics) |
| Sound | `sound-studio`, `audio-design`, `author-game-foley` | [Sound](#sound) |
| Memory and low-level add-on | `csharp-unsafe-code`, `dotnet-pinvoke`, `vectorization` | [Memory and low-level add-on](#memory-and-low-level-add-on) |
| Speed and feel | `performance-optimization`, `analyzing-dotnet-performance`, `game-feel`, `camera-systems` | [Speed and feel](#speed-and-feel) |
| Film craft | `scenario-blender-previs-storyboard`, `control-camera-lenses`, `cinematic-film`. Story: `sw-premise-theme`, `sw-story-structure`, `sw-scene-craft`, `sw-character-conflict`, `sw-dialogue` | [Film craft](#film-craft) |
| Play and screens | `better-interface`, `better-accessibility`, `better-writing`, `build-wayfinder-hud`, `game-ai`, `dialogue-systems` | [Play and screens](#play-and-screens) |
| The language | `better-writing` for its messages, `simple-english` for its guide, `eli5` | [The language](#the-language) |
| Character from a sheet | `compare-screenshots`, `blender-character-rigging`, `blender-facial-shapekeys`, `scenario-maya-groom` | [Character from a sheet](#character-from-a-sheet) |

Before EIDOLON is sold in Europe: `cra-readiness` for the law on safe software, `eu-ai-act` for pictures an AI made.

Skills can be wrong. Hair came out more than ten times too thin in one, and linen like sacking in another. A third gives titanium a darker colour than our measured one, because it follows another laboratory sample. Ours stays, with its source beside it. Measure against a photograph or a source before a number becomes a limit.

## Where this comes from

Read on 1 January 2027, most of it picked by the owner. Ideas and numbers only, in our own words, no code.

| What we learned | Source | Licence |
| --- | --- | --- |
| Working without a stop, judges, the owner's score as the true one | [leonxlnx/cook](https://github.com/leonxlnx/cook) at `5e321f1` | MIT |
| Which fault first, rooms, rain and wind, sound at the moment of contact, sheets, poses, fights | [mengto/skills](https://github.com/mengto/skills) at `e822e1e` | MIT |
| Cloth that bends and never stretches, hems, far waves | the same | MIT |
| Locks of hair, oil on skin, measured metals, lamps with a reason, key poses first, speech | [scenario-labs/skills](https://github.com/scenario-labs/skills) at `e873613` | MIT |
| Drawn figures that stay alive | [rossark0/rossark-motion-skill](https://github.com/rossark0/rossark-motion-skill) at `dc7bd50` | MIT |
| Feel, camera, forces, speed, loudness, enemies, levels, screens, controls, saving, shaders | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) at `1963ef1` | Apache-2.0 |
| Film lines, one hero, readable letters | [moh4696/cinematic-skill](https://github.com/moh4696/cinematic-skill) at `bf43556` | MIT |
| Fast number code and calls to C | [dotnet/skills](https://github.com/dotnet/skills) at `33c0c74` | MIT |
| Small, exact changes with a proof | [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) at `2c60614` | MIT, says its own page |
| Flashes, contrast, size of letters | [W3C, WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Cited |
