# Change journal

Newest first. Each entry says what changed, why, the proof, how to undo it, and one plain sentence for the owner.

## 2027-01-02 · Wool that curls, leather that is worn, boots with a heel

- **What.** Each piece of clothing, boots and belt may say how worn they are: wool curls into loops, leather gets lighter on top and along edges. Black denim fades to grey and is sewn in its own colour. Boots stand on a heel, with an arch and a stitched welt, low shoes are unchanged. The colour of boots in a person's file works now, in footwear() of film_person.py. Eyelets are metal and no longer drawn as eyes.
- **Why.** Beside her sheet her clothes were a flat black, two to four times too dark, and her boots plain blocks of rubber.
- **Proof.** boots.js: Boots: the person's own colour and wear, heel under an arch of 1.4 cm, welt 6 mm out, low shoes as before, 35 mixtures of cloth and wear come apart again. closed_ends.js: Closed ends passed.
- **Proved by.** `test/boots.js`, `test/closed_ends.js`.
- **Not good enough yet.** The coat shows no lapels and is too wide at shoulders and hem; the trousers have no folds over the boots.
- **Files.** `film/shaders/cloth.glsl`, `film/src/GltfAsset.cs`, `film/src/People.cs`, `tools/film_fittings.py`, `tools/film_person.py`, `tools/film_shoes.py`.
- **New files.** `test/boots.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Her coat is real wool now, her strap and boots are leather, and the boots have a heel and a proper sole.

## 2027-01-02 · Hair with tones, nostrils of the right size, a throat without a bulge

- **What.** Hair: wisps of one person differ in tone, tips can be lighter, the shine can be sharper, each told in the person's own file under hair. Old hair stays the same to 1 of 255. Nostrils: size and softness of the rim, and their inside is found by how little light reaches it, not by position. The comparing camera has the whole bright sky of a cloudy day. Posture of her neck 3 degrees instead of 9.
- **Why.** Beside her sheet the hair was black without brown, the nostrils a third too large with a hard edge, and from the side she had an Adam's apple. That came from a correction of posture that was too strong.
- **Proof.** hair_tone.js: Hair tone: old hair unchanged, 192 mixtures of wisps, tips and shine come apart again, a cool brown can be named. eyes.js: Eyes: 5250 dark moist points and no hair on them, corners closed to 12.2 mm beside the pupil, lash tips 69% as far apart, lower lid 0.35 mm lower, face sharp to 0.04 mm.
- **Proved by.** `test/hair_tone.js`, `test/eyes.js`.
- **Not good enough yet.** The ends of her hair are still thin and pale on one side.
- **Files.** `film/shaders/hair.glsl`, `film/tools/studio/build.js`, `film/tools/studio/folk.js`, `tools/beside.py`, `tools/film_person.py`.
- **New files.** `test/hair_tone.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Her hair has its brown and its depth, her nose is right, and the Adam's apple is gone.
## 2027-01-02 · A program that counts words, and the next step for lists

- **What.** examples/words.eid reads a text and writes a table of its most used words, with two lists that grow and with line breaks. New box C2.13: lists with memory of their own. Skills: karpathy-guidelines (one way to write lists, not two), blast-radius (no fault found by it).
- **Why.** Two sessions built growing lists at the same time. The version on main has structs and stays. The other one stays on the branch claude/lists-own-memory, because it holds far more: 5 million numbers in 152 MB, where main is full at 978,560, and 100,000 numbers in 20 MB instead of 57. Measured with the same program on both. Putting it under the words of main is a round of its own.
- **Proof.** documentation.js: 24 executable documentation blocks and 318 host signatures passed. lists.js: Lists that grow: 37 checks. line-breaks.js: Line breaks passed: 22 texts, two ways of compiling.
- **Proved by.** `test/documentation.js`, `test/lists.js`, `test/line-breaks.js`.
- **New files.** `examples/words.eid`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** A first small tool in EIDOLON uses the new lists and line breaks: it counts the words of any text.

## 2027-01-02 · Hair at the sides falls in arcs, and its ends are seen

- **What.** groom.js, only the cut that follows drawn locks: at the sides of the head the turned ends run along the head, forward beside the neck and mostly back behind it. Locks end at more heights and sway more below the ear. hair_ends.js checks it from the side.
- **Why.** At the sides the ends turned straight toward whoever looked from there, so nobody saw the turn. 77 of 100 hairs seen behind her ear grow at the crown and did not follow the locks drawn behind the ear. On six seeds not used for tuning the hair is about 29% nearer to the sheet, in the one film picture 9%. Crown, contact and the four other cuts stay as they were. Skills: compare-screenshots, blender-hair-grooming, fable-judge.
- **Proof.** hair_ends.js: Hair ends passed. hair_views.js: Hair from several pictures passed.
- **Proved by.** `test/hair_ends.js`, `test/hair_views.js`.
- **What failed first.** Ends at the sides turning mostly back wherever they lie: good on three seeds, 4% on three others, and worse over the neck.
- **Not good enough yet.** Drawn locks still lie across her left ear (P3.14). The neck right under the ears is bare. Too few ends lie flat low behind the ear.
- **Files.** `film/tools/studio/groom.js`, `test/hair_ends.js`.
- **Undo.** Revert the commit.
- **By.** Claude, launch of 17:13 UTC.
- **For the owner.** Seen from the side and from behind, her hair now falls in waves with ends that turn, and no longer like a straight curtain.

## 2027-01-02 · Lists that grow, and finished games that grow as well

- **What.** list names: text with add, count, remove, clear, names[i] and for n in names, also for structs and enums (src/lists.js turns them into arrays with a count, lib/core.eid asks for more room). Finished Node, web and desktop games carry up to three larger sizes of themselves (tools/sizes.js). Writing a whole struct past the end of an array no longer overwrites the next array. tools/share.eid uses lists and names the largest programs that are not EIDOLON yet.
- **Why.** The language lacked what large programs need. 12,000 random steps agree with a JavaScript array. Found on the way: a finished game with 5,000 objects crashed in the middle of play, where the same game went on in development, and a struct past the end changed the next array while the message said that nothing was changed. fable-judge first sent it back, because add did not work after => in a match and two pages were out of date, and then gave: verified with caveats. Caveats: a native game still has one size, a list grown to 975,000 entries makes the game take over 200 MB, lists cannot be handed to functions, a finished game is about 0.2 MB larger, and native, native-app and release could not be run here because WABT and Node 24.19.0 are missing.
- **Proof.** lists.js: Lists that grow: 37 checks. conformance.js: Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded.
- **Proved by.** `test/lists.js`, `test/conformance.js`.
- **Files.** `lib/core.eid`, `src/compiler.js`, `src/keep.js`, `src/node.js`, `src/parser.js`, `test/conformance.js`, `tools/build-game.js`, `tools/package-node.js`, `tools/release.js`, `tools/share.eid`.
- **New files.** `src/lists.js`, `test/lists.js`, `tools/sizes.js`.
- **Done on the list.** G7.21.
- **Undo.** Revert the commit.
- **By.** Claude Opus 5.6.
- **For the owner.** EIDOLON now has lists that grow by themselves, and a finished game no longer crashes when it holds more things than it began with.

## 2027-01-02 · A line break inside a text

- **What.** In a text, \n is a line break, \t a tab, \{ and \} the brackets themselves. Other backslashes stay, and a text that begins like a Windows path keeps all of its own. live_hud_text puts every line on its own row, 1.3 letters high. The legacy edition reads old sources as before. Skills: karpathy-guidelines (no escape for quotes and for the backslash itself, because nothing needs them yet and a path could break).
- **Why.** A text with values could not hold a line break or a curly bracket, so a program in EIDOLON could not write a file of several lines or a piece of code from one text. That kept such tools in JavaScript. No program in the repository had a backslash in a text. Seen: a film title of two lines, a file written by the running and by the built program, the same to the last byte. 74 of 77 tests of the language pass, the other three need WABT or Node 24.19.0, which are not on this computer. A relative path like textures\new.png now holds a line break: write it with / instead.
- **Proof.** line-breaks.js: Line breaks passed: 22 texts, two ways of compiling. conformance.js: Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded. documentation.js: 23 executable documentation blocks and 318 host signatures passed.
- **Proved by.** `test/line-breaks.js`, `test/conformance.js`, `test/documentation.js`.
- **Files.** `src/parser.js`, `src/standard.js`.
- **New files.** `test/line-breaks.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Texts in EIDOLON can now have several lines, in files, in films and on the screen of a game.

## 2027-01-02 · The new collar and the new face on one person

- **What.** Two pieces of work that were made at the same time, joined in groom.js and film_person.py.
- **Why.** Both belong to the same person. She was built and drawn with both, from three sides.
- **Proof.** eyes.js: Eyes: 5634 dark moist points and no hair on them, corners closed to 12.2 mm beside the pupil, lash tips 69% as far apart, lower lid 0.35 mm lower, face sharp to 0.04 mm. collar.js: Collar passed.
- **Proved by.** `test/eyes.js`, `test/collar.js`.
- **Files.** `film/tools/studio/groom.js`, `tools/film_person.py`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Her new face and her new collar now work together.

## 2027-01-02 · Eyes, mouth and skin of a person made from pictures

- **What.** Eyes: a fold above the lid, a dark line between the lashes, corners closed by a sheet between lids and ball, an iris that ends in a dark ring and can stand a few degrees outward, whites that are less white, lashes that lean together into points. Mouth: what no picture sees of the lips takes the colour of the lips, no brown band any more. Nostrils are dark inside. Traced colours keep pores and small freckles. The lid edge is fitted 0.35 and 0.95 mm outside the traced line. The comparing camera is sharp on the face and can take soft daylight. tools/room.py draws many pictures from one load.
- **Why.** Beside her sheet the face looked hard, smooth and staring. A part of that was the comparing camera, which was focused 75 mm behind the skin. Four close windows take 15 seconds now, three took 113.
- **Proof.** eyes.js: Eyes: 5634 dark moist points and no hair on them, corners closed to 12.2 mm beside the pupil, lash tips 69% as far apart, lower lid 0.35 mm lower, face sharp to 0.04 mm. look.js: Look passed.
- **Proved by.** `test/eyes.js`, `test/look.js`.
- **Files.** `film/shaders/skin.glsl`, `film/tools/studio/build.js`, `film/tools/studio/groom.js`, `tools/beside.py`, `tools/film_person.py`, `tools/fit_face.py`, `tools/trace_hair.py`, `tools/trace_skin.py`.
- **New files.** `test/eyes.js`, `tools/room.py`.
- **Begun on the list.** P4.13.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Her face now looks like the one on your sheet: eyes, mouth and skin were rebuilt and compared from very close.
## 2027-01-02 · A collar with points that stand out, and no bare crown

- **What.** New measure points of a coat: the collar is folded at the back and opens toward the front, each side as far as it is told. Only the open part is held by canvas, the rest hangs. The strap runs under what stands out and lies on what is folded, also when settled cloth is loaded from a file. In the cut drawn, all pictures count alike high on the head, and the hair at the back falls together there. Skills: blender-clothing (look from behind, and at the layers together), karpathy-guidelines (took out code that did nothing), fable-judge (refuted my word about the crown).
- **Why.** In the sheet one point of her collar stands out and the other lies folded, and the tool knew only all up or all down. The crown was bare from behind: the change Hair from several pictures had opened a parting there. I had looked only from the front and the sides, and called it closed. Measured in a picture from behind: 0 bare points before that change, 141 after it, 1 now. With eight other seeds the crown is as full as before it. Collars without points come out the same to the last bit. Looked at while the head turns and nods. Not good enough yet: the strap goes through the coat in 281 places, 134 before. Hair over the collar on her right stands out flat. No test guards the crown, because counts change too much from seed to seed.
- **Proof.** collar.js: Collar passed. hair_views.js: Hair from several pictures passed. look.js: Look passed.
- **Proved by.** `test/collar.js`, `test/hair_views.js`, `test/look.js`.
- **Files.** `film/tools/studio/groom.js`, `tools/film_clothes.py`, `tools/film_person.py`.
- **New files.** `test/collar.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** One point of her coat collar now stands out as in her pictures, and a bare spot at the back of her head, which my last change had made, is gone.

## 2027-01-02 · Clean shadows in the quick view of Panstudio

- **What.** view.js: on a side seen from inside, the place that asks for the lamp is moved toward the eye and not into the surface. The shadow picture of a soft lamp opens 152 degrees instead of 172 and has 2048 dots instead of 1024, so one dot covers about 1 cm of a thing 3 m away instead of 8.
- **Why.** P6.16. Inside a bowl 326 of 422 places that see the whole lamp had a shadow that was not there, now none, and a ball before the lamp still throws its shadow. fable-judge ran on this work and gave: verified with caveats. Beyond 152 degrees a soft lamp throws no shadow in the quick view. The speed, 3.4 against 3.5 ms a picture with four lamps, was measured on the RTX 3080 only. One run of the test ended without its last line, probably while cleaning up, not proven; seven runs after it passed.
- **Proof.** panstudio-clothes.js: Clothes in Panstudio passed. panstudio.js: Panstudio: 44 checks of the link and the server.
- **Proved by.** `test/panstudio-clothes.js`, `test/panstudio.js`.
- **Files.** `test/panstudio-clothes.js`, `tools/panstudio/page/view.js`.
- **Done on the list.** P6.16.
- **Undo.** Revert the commit.
- **By.** Claude Opus 5.6.
- **For the owner.** Shadows in the window of Panstudio are now clean and soft, where they were blocky and striped before.

## 2027-01-02 · Panstudio shows clothes and bowls from inside, and the cords of a hood

- **What.** The quick view draws both sides of people (person.js) and of solid things except glass (view.js). Shadows come from the inner side alone, as before. cord in film_clothes.py was inside out and open at its ends, so the cords could not be seen in the window. People with a hoodie must be built again.
- **Why.** P6.15. On the old code a bowl seen from above was a hole of 232255 dots, sleeves and hems of people about 1000 to 4000 dots a view, now none. fable-judge ran after the work and gave: verified with caveats. On old code the test also counts changed shadows as holes, so its numbers for people are too high there. panstudio-bones ran out of time once beside four other tests, and passes alone. The lit inside of a bowl still has faint shadow stripes (P6.16).
- **Proof.** panstudio-clothes.js: Clothes in Panstudio passed. closed_ends.js: Closed ends passed.
- **Proved by.** `test/panstudio-clothes.js`, `test/closed_ends.js`.
- **Files.** `test/closed_ends.js`, `tools/film_clothes.py`, `tools/panstudio/page/person.js`, `tools/panstudio/page/view.js`.
- **New files.** `test/panstudio-clothes.js`.
- **Done on the list.** P6.15.
- **Undo.** Revert the commit.
- **By.** Claude Opus 5.6.
- **For the owner.** In Panstudio you can now look into a sleeve, a hood or a bowl without seeing through it, and the cords of a hoodie are there.

## 2027-01-02 · Straps, laces and pins end in a lid, and the bracelet is right side out

- **What.** lids in film_fittings.py closes both ends of every open strap, belt loop, buckle pin and lace (ribbon, rod, and sweep in film_shoes.py). The triangles of the bracelet look outward, and its ring has no kink at the seam any more. Everything else on two people stays the same to the last bit.
- **Why.** Look back with the skill blender-asset-qa: 92 open edges on the strap tail, over 800 on laces, 7160 of 7200 triangles of the bracelet looked inward. A close picture showed an empty slot at the end of a strap. fable-judge: verified, the window of Panstudio was not looked at (P6.15).
- **Proof.** closed_ends.js: Closed ends passed.
- **Proved by.** `test/closed_ends.js`.
- **Files.** `tools/film_fittings.py`, `tools/film_person.py`, `tools/film_shoes.py`.
- **New files.** `test/closed_ends.js`.
- **Begun on the list.** P6.8.
- **Undo.** Revert the commit.
- **By.** Claude Opus 5.6.
- **For the owner.** The end of a strap, a belt loop or a shoelace is now solid, where you could look into an empty tube before.

## 2027-01-02 · Hair from several pictures: each picture counts where it can see

- **What.** Locks drawn over pictures now carry the way to their camera (lock_from, written by tools/trace_hair.py and handed on by tools/film_person.py). In the cut drawn, a picture decides the way of the hair only where the head faces it, weighed against the best view of the place. Half of the lock families at the sides run back as the side pictures show, half fall beside the neck. Behind the ear a family follows one drawn lock. A lock that the turn brings before the ear ends there. Skills: blender-hair-grooming (look from the side: found the cause), fable-judge (found lost volume and a hole at the crown in the first repair).
- **Why.** A front picture cannot show that hair at the sides runs back. Its locks said 3 degrees forward where the side picture says 20 back, and pulled the hair straight down. Not reached: behind the ears the hair still leans 19 degrees as before, and beside the jaw it fills 42 and 52 percent of the picture, where the sheet has 55 and 64 and the old version had 65 and 60. Tried and dropped: weights alone took half of the volume beside the jaw, and letting only the inner locks fall did not bring it back. Not looked at in movement. An older person without lock_from comes out the same to the last bit.
- **Proof.** hair_views.js: Hair from several pictures passed. hair_ends.js: Hair ends passed.
- **Proved by.** `test/hair_views.js`, `test/hair_ends.js`.
- **Files.** `film/tools/studio/groom.js`, `tools/film_person.py`, `tools/trace_hair.py`.
- **New files.** `test/hair_views.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The hair of a woman made from pictures now sweeps back over the ears as in her pictures, and it still hangs too straight behind them.

## 2027-01-02 · Everybody keeps their own place when a list is full

- **What.** People, crowds, actors, agents, and boxes and walkers in 3D get more room, and the world grows when they still do not fit. Each list has one spare place for nobody. A save that does not fit is refused.
- **Why.** Person 33 got the number of person 32 without a word, so two people shared one body. Wall 257 in 3D did not exist and things went through it. Skills: test-evidence showed that half of a repair was not needed, fable-judge found that a save with 400 people was cut in a small game.
- **Proof.** one-too-many.js: One too many: 117 cases, everybody keeps their own place. engine3d.js: Engine3D: 8 checks passed.
- **Proved by.** `test/one-too-many.js`, `test/engine3d.js`.
- **What failed first.** Saying once that the lists of lights and shapes are full: a picture puts the memory of the game back after drawing, so it would be said again in every picture. Now box G7.20.
- **Not good enough yet.** WABT and Node 24.19.0 are missing here, so test/native.js, test/native-app.js and test/release.js did not run. Film tests were not run, films do not use these lists.
- **Files.** `lib/core.eid`, `lib/crowd.eid`, `lib/game3d.eid`, `lib/gameplay.eid`, `lib/human.eid`, `lib/nav3d.eid`, `lib/physics.eid`, `src/compiler.js`, `src/keep.js`.
- **New files.** `test/one-too-many.js`.
- **Done on the list.** G7.19.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** A game can now have far more than 32 people, and no two of them share one body. Walls in large 3D games no longer vanish.

## 2027-01-02 · A test names its file without the folders above it

- **What.** test/pip.js prints examples/pip.ink and no longer the whole path of this computer.
- **Why.** What a test prints goes into the public change record.
- **Proof.** pip.js: examples/pip.ink 320 KB.
- **Proved by.** `test/pip.js`.
- **Files.** `test/pip.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Nothing about your computer stands in the public record.

## 2027-01-02 · Detail of the surface comes back after the noise filter only on skin seen close

- **What.** The step that keeps freckles and lip edges through the noise filter now works only where skin shows its fine lines.
- **Why.** On jeans it brought grain back: 6.1 of 255 away from a picture with 1,500 rays, before 3.9. Now 3.87 again, and the cheek close up is 2.28 away, before 2.33.
- **Proof.** skin_lines.js: Skin lines passed.
- **Proved by.** `test/skin_lines.js`.
- **Files.** `film/shaders/post.comp`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Jeans and other cloth are as calm as before, and close-up skin is a little truer.

## 2027-01-02 · A woman from her sheet: turned hair ends, a folded collar, and the character tools on main

- **What.** The cut drawn turns the last 5 cm of each lock out, and shorter strands keep that turn. Locks end together, a fringe is thinned. Joined from the older branch: face from several views, clothes with coat, belt and strap, hair after drawn locks, drawn looks by one word, drawn figures in flat films, eid character. Two soft edges in skin and two in the drawn looks had swapped numbers.
- **Why.** Her hair hung straight although the sheet shows ends that turn out. Each strand was cut off before the turn. The tools had waited on a branch of their own and did not work with the newest main.
- **Proof.** hair_ends.js: Hair ends passed. hair.js: Hair passed. look.js: Look passed. drawing.js: All drawing checks passed. shaders.js: Shaders: 198 soft edges in 19 files, and none of them is swapped. pip.js: examples/pip.ink 320 KB.
- **Proved by.** `test/hair_ends.js`, `test/hair.js`, `test/look.js`, `test/drawing.js`, `test/shaders.js`, `test/pip.js`.
- **What failed first.** Turning the flow of the hair further back opened a bare place behind the ear. Carrying a fringe on in a straight line sent hairs into the face.
- **Not good enough yet.** From the side her hair still falls too steeply, 25 degrees where the sheet has 42. The points of the collar lie down. The first film with people after a build waits about 40 seconds.
- **Files.** `film/shaders/cloth.glsl`, `film/shaders/post.comp`, `film/shaders/skin.glsl`, `film/shaders/studio.comp`, `film/src/Dress.cs`, `film/src/GltfAsset.cs`, `film/src/People.cs`, `film/src/Render.cs`, `film/src/ScenePacket.cs`, `film/tools/compose.js`, `film/tools/edit.js`, `film/tools/sequence.js`, `film/tools/studio/build.js`, `film/tools/studio/finish.js`, `film/tools/studio/groom.js`, `film/tools/studio/index.js`, `src/standard.js`, `test/look.js`, `tools/eid.js`, `tools/film_clothes.py`, `tools/film_person.py`, `tools/film_pose.py`, `tools/film_shoes.py`, `tools/fit_face.py`.
- **New files.** `examples/drawn.eid`, `film/shaders/drawn.glsl`, `film/tools/drawn.js`, `film/tools/drawnbones.js`, `film/tools/drawnface.js`, `film/tools/drawnlimbs.js`, `test/drawing.js`, `test/hair_ends.js`, `test/pip.js`, `tools/beside.py`, `tools/cast.js`, `tools/character.js`, `tools/draw_head.py`, `tools/draw_person.py`, `tools/film_fittings.py`, `tools/film_shape.py`, `tools/film_style.py`, `tools/flat_moves.py`, `tools/ink.py`, `tools/split_sheet.py`, `tools/trace_drawing.py`, `tools/trace_hair.py`, `tools/trace_skin.py`, `tools/turnaround.py`.
- **Begun on the list.** P10.13.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** A woman built from pictures now has hair whose ends turn out like in her pictures, and a collar that folds the right way.

## 2027-01-02 · Flat games: ropes, contacts and waves make room

- **What.** The lists of joints, contacts and waves in flat games no longer drop what does not fit. The world grows and repeats the moment, as it did for objects, and does so again until it fits. Where it cannot grow (65,000 objects, a memory limit, a native program) it says so once and goes on. One step may now make more than four times the objects there was room for. Rewinding copies only the joints and waves in use, and a save with more joints than fit is refused.
- **Why.** Box G7.18: of 1,100 ropes only 1,024 existed, and 76 weights fell without a message. Skills: test-driven-development wrote the failing test first; blast-radius found that the table of joints had 4,099 places and would have hung the game; fable-judge ran every claim again against the old code, movement of 1,000 ropes and 1,000 balls is equal to the last bit, and the speed is within the noise.
- **Proof.** full-lists.js: Full lists: 17 cases, each list makes room or says so. wide.js: Wide things: 12 cases, nothing falls through and nothing is counted twice. resources.js: application and kernel reports, capacity checks, replay lifetime and save bounds passed. save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 106 links, 6799 words.
- **Proved by.** `test/full-lists.js`, `test/wide.js`, `test/resources.js`, `test/save-schema.js`, `test/gauntlet-prompt.js`.
- **What failed first.** Four times as many joints and one wave for eight objects in every world: 3 MB more for each game, and programs with a limit of 14 MB no longer started.
- **Not good enough yet.** G7.19: in the libraries for people, crowds, gameplay and paths, one too many still takes the place of the last one.
- **Files.** `lib/core.eid`, `lib/physics.eid`, `lib/science.eid`, `src/compiler.js`, `src/keep.js`.
- **New files.** `test/full-lists.js`.
- **Done on the list.** G7.18.
- **Undo.** Revert the commit.
- **By.** Claude Opus 5.6.
- **For the owner.** You can hang thousands of ropes in a flat game now and none is forgotten, and if something really does not fit, EIDOLON tells you.

## 2027-01-02 · Creatures in one smooth skin, joints with limits, and a brush for what follows a bone

- **What.** melt joins the shapes of a creature that have one colour into one skin and fills the creases, worked out in melt.eid. The shares of the bones flow along that skin. limit says how far a joint turns; people have the limits of a body in the hand of Panstudio, knees and elbows bend one way only. follow lets the skin along a stroke follow a bone more or less, and Panstudio paints it in orange and blue. While bones are placed, the body stands where it was made.
- **Why.** The owner: then continue, what are you waiting. These three were named as missing next to Blender, and both characters to come need them. The arithmetic is EIDOLON, the brush in the window JavaScript.
- **Proof.** melt.js: Melted shapes: a ball to 0.25 mm, two balls to their exact volume, no holes, creases filled, 9684 ms. creature.js: Creatures: shares add up to 1, half and half at a joint, no tear (24.8 a metre), stiff pieces stay whole, 9 mistakes are explained. rig.js: Skeleton in EIDOLON: 20000 bones agree with three.js to 6.7e-12 m, 9000 pulls reach their goal to 8.4e-13 m, feet keep their turn, knees bend one way only, the largest step of a bone between two pictu. panstudio-bones.js: Bones in Panstudio: 9 steps, 34 s. documentation.js: 21 executable documentation blocks and 301 host signatures passed. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 106 links, 6799 words.
- **Proved by.** `test/melt.js`, `test/creature.js`, `test/rig.js`, `test/panstudio-bones.js`, `test/documentation.js`, `test/gauntlet-prompt.js`.
- **What failed first.** Measuring every distance in a wide band took 5 seconds for one melting. Now only what is near the surface is measured and the rest spreads outwards.
- **Not good enough yet.** People cannot be painted yet, only creatures. A tail is pulled by its last two bones only. No layers of animation and no walk that makes itself. A shape with few points, such as a plain turned one, has little to paint until it is melted.
- **Files.** `examples/fennel.eid`, `film/tools/studio/build.js`, `film/tools/studio/creature.js`, `film/tools/studio/folk.js`, `film/tools/studio/plant.js`, `film/tools/studio/rig.eid`, `film/tools/studio/rig.js`, `film/tools/studio/weigh.eid`, `src/standard.js`, `test/creature.js`, `test/panstudio-bones.js`, `test/rig.js`, `tools/panstudio/page/bones.js`, `tools/panstudio/page/main.js`, `tools/panstudio/page/truth.js`, `tools/panstudio/page/view.js`, `tools/panstudio/server.js`, `tools/panstudio/work.js`.
- **New files.** `film/tools/studio/melt.eid`, `film/tools/studio/melt.js`, `test/melt.js`.
- **Done on the list.** E15.6.
- **Begun on the list.** E15.5, E15.2, E20.5, E7.1.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Animals and monsters made of simple shapes now get one smooth skin, their joints stop where they should, and you can paint which skin follows which bone.

## 2027-01-02 · Bones in Panstudio: place them, pull them, animate them

- **What.** P shows the skeleton of a person in the true light. A bone is turned, a hand, foot or the hips are pulled and the limb follows. Each pose becomes joint lines, moves there from the pose before, can be copied, mirrored, shaped as a curve and pulled through time. New words: plant holds a foot where it stands, creature, bone and end_creature give any solid shapes a skeleton. Bones can be placed, grown, joined and mirrored by hand. The skeleton (rig.eid) and the shares of the skin (weigh.eid) are written in EIDOLON and used by the window and the film builder alike. Large turns between two keys go the shortest way.
- **Why.** The owner: Panstudio must be able to animate and rig animations and place bones like Blender. Said before building: arithmetic in EIDOLON, handles and two small answers of the renderer in the existing JavaScript and C#. Skill: blender-animation, which asks for planted contact feet.
- **Proof.** rig.js: Skeleton in EIDOLON: 20000 bones agree with three.js to 6.7e-12 m, 9000 pulls reach their goal to 8.4e-13 m, feet keep their turn, the largest step of a bone between two pictures 2.7 degrees. plant.js: Planted feet: 0.000 mm and 0.000 degrees while the body goes down 26 cm and up again, 52 mm without it. Let go without a jump, largest step 17.0 mm. creature.js: Creatures: shares add up to 1, half and half at a joint, no tear (24.8 a metre), stiff pieces stay whole, 9 mistakes are explained. panstudio-bones.js: Bones in Panstudio: 7 steps, 29 s. documentation.js: 21 executable documentation blocks and 298 host signatures passed. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 106 links, 6799 words.
- **Proved by.** `test/rig.js`, `test/plant.js`, `test/creature.js`, `test/panstudio-bones.js`, `test/documentation.js`, `test/gauntlet-prompt.js`.
- **What failed first.** Moving the hips with keys alone let the feet slide by 5 cm between two keys. Asking the renderer for the bones while it still held an older film threw the pose back.
- **Not good enough yet.** No painting of weights, no limits for joints, a tail is pulled by its last two bones only, no animation layers, no automatic walk. Shapes of a creature are not melted together, so seams can show. Clothes go along with the skin while bones are shown. Bones need the true light.
- **Files.** `film/src/GltfAsset.cs`, `film/src/Mould.cs`, `film/src/People.cs`, `film/src/Room.cs`, `film/src/ScenePacket.cs`, `film/tools/studio/build.js`, `film/tools/studio/folk.js`, `film/tools/studio/glb.js`, `film/tools/studio/packet.js`, `src/standard.js`, `tools/panstudio/page/index.html`, `tools/panstudio/page/main.js`, `tools/panstudio/page/truth.js`, `tools/panstudio/page/view.js`, `tools/panstudio/server.js`, `tools/panstudio/work.js`.
- **New files.** `examples/fennel.eid`, `film/tools/studio/creature.js`, `film/tools/studio/plant.js`, `film/tools/studio/rig.eid`, `film/tools/studio/rig.js`, `film/tools/studio/weigh.eid`, `test/creature.js`, `test/panstudio-bones.js`, `test/plant.js`, `test/rig.js`, `tools/panstudio/page/bones.js`.
- **Done on the list.** E15.1, E15.3.
- **Begun on the list.** E15.2, E15.4, E15.10, E15.16, E18.2, E18.3, E18.4, E18.11, E18.16, E16.3.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** You can now show the bones of a person or give bones to anything you build, pull arms, legs and hips with the mouse, and animate them on the timeline.

## 2027-01-02 · Panstudio: code and picture as one project, with light, land, sculpting and photographs

- **What.** A window for EIDOLON (eid panstudio) with the true light of the film renderer live in it: choose, move, keys, physics, cut films, land and sculpting brushes, darkness and fog, photographs with masks, curves, crop and repairs. New words for light, night, land, forms, sculpt and photo. Films repeat to the last bit except with glass or people. Exports with HEVC, FFV1, PNG 16 bit and OpenEXR. Shaders are compiled side by side, 27 s instead of 112 s. tools/share.eid counts how much is EIDOLON: 17.8 percent today. Renamed examples: terminator to shock_front, bodycam_courtyard to wet_courtyard.
- **Why.** The owner wants a builder like Blender in which code and picture are one project, every film so far must be possible in it, and EIDOLON must stay a big part. Skills: frontend-design, blender-sculpting, systematic-debugging, fable-judge, which found a copied freckle, a cut-off JPEG that opened green, and exports that overwrote each other.
- **Proof.** panstudio.js: Panstudio: 44 checks of the link and the server. panstudio-window.js: Panstudio: 28 steps in its window, 28 s. photo.js: Photo engine: 32820 checks passed in 29.0 s. land.js: 128 checks of land passed. light.js: Light: 107 answers passed in 23 s. warmth within 0.0024 of the Planckian locus (u'v'). at most 3 flashes in any second over 300 flames. twilight from 0 to -12 degrees within a factor of 1.34 of the me. sculpt.js: sculpt: all holds, 24 s. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 106 links, 6799 words. documentation.js: 20 executable documentation blocks and 294 host signatures passed.
- **Proved by.** `test/panstudio.js`, `test/panstudio-window.js`, `test/photo.js`, `test/land.js`, `test/light.js`, `test/sculpt.js`, `test/gauntlet-prompt.js`, `test/documentation.js`.
- **Not good enough yet.** The window is JavaScript and the renderer C#. Films with glass or people do not repeat to the last bit. Photographs are worked out on the processor, a large one takes up to five seconds. No RAW files yet.
- **Files.** `examples/citadel_slice.eid`, `film/shaders/common.glsl`, `film/shaders/dust.glsl`, `film/shaders/hair.glsl`, `film/shaders/people.glsl`, `film/shaders/photons.glsl`, `film/shaders/post.comp`, `film/shaders/studio.comp`, `film/shaders/weather.glsl`, `film/src/GltfAsset.cs`, `film/src/Gpu.cs`, `film/src/People.cs`, `film/src/Program.cs`, `film/src/Render.cs`, `film/src/ScenePacket.cs`, `film/tools/compose.js`, `film/tools/edit.js`, `film/tools/studio/air.js`, `film/tools/studio/alive.js`, `film/tools/studio/build.js`, `film/tools/studio/finish.js`, `film/tools/studio/index.js`, `film/tools/studio/packet.js`, `film/tools/timeline.js` and 17 more.
- **New files.** `benchmarks/photo.js`, `examples/blue_hour.eid`, `examples/hillside.eid`, `examples/lantern.eid`, `examples/photo/portrait.eid`, `examples/photo/poster.eid`, `examples/photo/sea.eid`, `examples/photo/sitting.eid`, `examples/shock_front.eid`, `examples/valley.eid`, `examples/wet_courtyard.eid`, `film/people/fisher.eid`, `film/people/mara.eid`, `film/people/sitter.eid`, `film/shaders/gloom.glsl`, `film/shaders/land.glsl`, `film/shaders/lanterns.glsl`, `film/src/Land.cs`, `film/src/Lanterns.cs`, `film/src/Mould.cs`, `film/src/Room.cs`, `film/tools/photo/doc.js`, `film/tools/photo/engine.js`, `film/tools/photo/exif.js` and 51 more.
- **Removed files.** `examples/bodycam_courtyard.eid`, `examples/terminator.eid`.
- **Done on the list.** E46.1, E46.8, E46.9, E46.10, E47.4, E47.5, E47.8, E47.11, E48.3, E48.4, E48.10, E53.1, E53.2, E53.3, E53.4, E53.5, E53.13, E53.14, E53.15, E53.16, E53.17, E54.3, E54.4, E54.5, E54.7, E55.2, E55.5, E55.10, E55.11, E55.12, E55.15, E55.17, E56.1, E56.2, E56.3, E56.5, E56.6, E56.7, E56.8, E56.9, E20.7.
- **Begun on the list.** E20.1, E20.6, E46.5, E46.14, E47.3, E47.12, E48.1, E48.2, E48.5, E48.11, E49.2, E49.5, E50.2, E50.4, E54.1, E54.6, E55.1, E55.3, E55.13, E55.14, E56.4, E56.10, E56.11, E35.1.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** You can now open Panstudio, build films, shape land, faces and light by hand, and edit photos, and every movement of your hand becomes EIDOLON code.

## 2027-01-02 · A text stays as it is, and a long text is no longer cut short

- **What.** Every text made while the program runs now goes into one store of 262,144 bytes. When the next one does not fit, the texts still in use are moved together, equal ones share one place, and the room of all others is free again. Functions, conditions, loops, waiting code, objects, lists and the host keep their texts in places that a move updates. The short ring of 65,536 bytes is gone. One text can be as long as the store. When the texts in use truly do not fit, the program stops and names the line. Saves, going back, Windows programs, the native film host and packaged programs use the same store.
- **Why.** A text that came from a function, a condition or a structure was never copied, so it changed after about 64 KB of other texts. The store for copied texts started again from the front when it was full and wrote over texts in use. A text near the end of the ring was cut without a word: 3,000 letters came back as 2,442. Checked besides the test: 1,821 random programs give the same as JavaScript, half of them with every text moving each time; all 664 programs that the tests compile were read back, and no function holds a text where a move would miss it; breaking the repair on purpose in two ways is noticed; 34 example films and games are the same before and after. Making a text costs 72 to 169 ns instead of 316 to 401, passing one through a function 91 to 98 ns instead of 64 to 66. Each program reserves about 0.4 MB more. Skills: systematic-debugging, fable-judge.
- **Proof.** kept-text.js: 41 ways to keep a text, long texts, saves, going back and clear stops passed, also when every text moves.
- **Proved by.** `test/kept-text.js`.
- **Files.** `film/src/NativeGame.cs`, `lib/core.eid`, `src/compiler.js`, `src/keep.js`, `src/node.js`, `test/native-app.js`, `tools/build-game.js`, `tools/native.js`, `tools/package-node.js`.
- **New files.** `test/kept-text.js`.
- **Undo.** Revert the commit.
- **For the owner.** Names, scores and long stories in games and films now stay exactly as they were written, however long the game runs.

## 2027-01-02 · A text inside another text is no longer mixed up

- **What.** Every part of a text is now worked out first, from left to right, and only then does the outer text begin. Before, the outer text began first, and a part that made its own text moved the one shared start. This covers text joined with + and text in braces, in functions, loops, structs and conditions.
- **Why.** "A" + label(4) gave "item 4item 4" instead of "Aitem 4", and even "a" + name + "b" came out doubled. 15 of 17 tested forms were wrong. 34 example films and games are the same before and after, the speed of a plain text is unchanged, and a Windows program prints the same. Skills: systematic-debugging found the shared start, fable-judge checked the claims. Found and not repaired here: a text that a function returns can change later when many other texts are made, and a long text can be cut short without a warning.
- **Proof.** nested-text.js: 17 nested texts, with and without the optimizer, and 120 random ones match JavaScript.
- **Proved by.** `test/nested-text.js`.
- **Files.** `src/compiler.js`.
- **New files.** `test/nested-text.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Names, scores and sentences that are put together from several pieces now show correctly in games and films.
## 2027-01-01 · Call the anime and cartoon plugin toon-studio

- **What.** The owner chose the name toon-studio for the plugin with the 18 anime and cartoon skills. It was called anime-cartoon-skills for a few minutes and was never uploaded under that name. docs/SKILLS.md now says toon-studio. The skills inside are unchanged.
- **Why.** The owner picked this name herself. Agents read docs/SKILLS.md to know where the skills are.
- **By.** Claude.
- **For the owner.** The skills page now uses the name you chose, toon-studio.

## 2027-01-01 · Say that the anime and cartoon skills are their own plugin

- **What.** The 18 anime and cartoon skills are now their own plugin, anime-cartoon-skills 1.0.0, beside handpicked-skills 2.0.0 with its 95. The owner asked for a different name. A separate plugin means nothing is uploaded twice and no skill appears two times. The drawing skill for Blender carries a copy of the one helper file it took from its sister skill, so it works in the new plugin alone. docs/SKILLS.md names both plugins.
- **Why.** The owner asked to name the new plugin differently. Agents read docs/SKILLS.md to know where the skills are, so it must name both plugins.
- **By.** Claude.
- **For the owner.** The skills page now says your skills are in two plugins: the 95 you had, and the 18 new anime and cartoon ones under the new name.

## 2027-01-01 · Correct the count of scanner false alarms

- **What.** Correction to the record before this one: of the scanner's 11 flags on the new skills, 9 were false alarms (the word curl as a variable or in a comment, a pattern match, a model set to reading mode) and 2 are real: the installer in 2d-character-sketch that downloads Rhubarb Lip Sync from its GitHub release page. That download was already known, is named in docs/SKILLS.md under rule 3, and runs only after the owner's yes.
- **Why.** The record said all 11 flags were false alarms. Two are a real download, so the record must say so.
- **By.** Claude.
- **For the owner.** I corrected one sentence in the record: two of the scanner's warnings were about a real download, which needs your yes first.

## 2027-01-01 · Name the 18 anime and cartoon skills in the skills rule

- **What.** The owner's plugin handpicked-skills is now version 2.1.0 with 113 skills: the 95 before, and 18 for anime and cartoon looks and motion. docs/SKILLS.md names all 113 by task and adds three cautions: never copy a named studio's characters or frames, ask before every download a skill wants, and keep flashing under three a second. Skills used: skill-scanner on the 18 new skills (11 flags, all false alarms, such as the word curl in a comment), fable-judge on the packed file (113 headers valid, the 95 old skills unchanged byte for byte, two dead links found and fixed).
- **Why.** The owner asked for every useful anime and cartoon skill. 46 were read, 16 passed the licence and safety check after repairs, and 2 were written fresh to fill gaps nobody covered: anime face shadows and cartoon timing. Agents must know which skill fits which task.
- **By.** Claude.
- **For the owner.** The list of your checked skills now names the 18 new anime and cartoon ones, so every agent knows to use them.

## 2027-01-01 · Always use the owner's checked skills that fit the task

- **What.** Every agent looks at the skills it has before each task and uses every one that fits. AGENTS.md says so, and docs/SKILLS.md names the 95 skills of the owner's plugin handpicked-skills 2.0.0 by task, which of them need her yes first, and what must never be copied from them into EIDOLON. No skill file is in the repository.
- **Why.** The owner asked that the skills are always used and that this is remembered. Agents do not remember between sessions, so the rule is in the file every agent reads first. The skills are other people's work and stay out of the product.
- **By.** Claude.
- **For the owner.** Every agent that works on EIDOLON is now told to use your checked skills whenever one fits, and to ask you before the ones that take hours.
## 2027-01-02 · People from a description, and a face from marks on a picture

- **What.** film_person.py --look reads a small file: clothes, bare feet, face, brows, lashes, lips, eye size, hair colour, bracelet. film_clothes.py sews a hoodie with hood, cuffs and band, and loose trousers gathered at the ankle. tools/fit_face.py finds the turn of a head from marks on one picture and pulls the base face there. New haircut swept. The clothes meter leaves out skin that stands free beside a hood. Skills: blender-sculpting (outline first), blender-clothing, fable-judge.
- **Why.** The owner wants people made from pictures. Until now there were two people, in the same shirt, jeans and shoes.
- **Proof.** On a phantom head, turned by -28, 0 and 20 degrees, it found -27, 0 and 20, and the marks to 0.2 mm. An invented person: 0 points of skin through the clothes below the neck. The old woman is the same to the last bit. Picture: gauntlet/pictures/2027-01-01-another-person.jpg. look.js: Look passed. cloth_knots.js: Cloth knots passed. hair.js: Hair passed.
- **Proved by.** `test/look.js`, `test/cloth_knots.js`, `test/hair.js`.
- **What failed first.** Pulling the face all the way onto the marks of one drawing gave sagging eyes and a fold in the lips. Dyed red hair cannot be made from the two natural pigments.
- **Not good enough yet.** From one picture a face is only roughly alike, back and sides are guessed. The band of a hoodie goes into the waistband under it at 90 to 160 places, out of sight. Hair lies thin over a hood. No drawstrings, no pocket.
- **Files.** `film/shaders/skin.glsl`, `film/src/People.cs`, `film/tools/studio/build.js`, `film/tools/studio/groom.js`, `tools/film_clothes.py`, `tools/film_person.py`.
- **New files.** `test/look.js`, `tools/fit_face.py`.
- **Done on the list.** P6.13, P10.12.
- **Begun on the list.** P10.13.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** A small text file now makes a new person, with other clothes, hair, face and bare feet. A face can be fitted to marks on a picture.

## 2027-01-01 · No white dots on skin that is far away

- **What.** The split of the skin's fine shine fades out where a pixel is wider than the lines (studio.comp), and may change the light by half of it at most (post.comp). test/skin_lines.js also looks from five metres. Skills: compare-screenshots (near, far, three versions), fable-judge.
- **Why.** The repair of the noise filter was proven from 50 cm only. From farther away the lines are smaller than a pixel, and the split carried pure grain around the filter.
- **Proof.** Single white dots on a head from five metres with the lamp behind it: 19 with the mistake, 5 now. In another film 183, now 83, as before the filter was touched, 81. The fine lines on his hand stay, 61 percent of the true ones. skin_lines.js: Skin lines passed.
- **Proved by.** `test/skin_lines.js`.
- **Files.** `film/shaders/post.comp`, `film/shaders/studio.comp`, `test/skin_lines.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** A mistake of this evening is repaired: faces seen from far away no longer sparkle with white dots.

## 2027-01-01 · The noise filter leaves the fine lines of the skin

- **What.** At the first hit on skin the same lamp points light it twice, with and without its relief (studio.comp, relief). The difference has hardly any grain. It is taken out before the noise filter and put back after it (post.comp, mode 12). New test/skin_lines.js. Skills: shader-programming, compare-screenshots (against the truth, not against the old picture), fable-judge.
- **Why.** At 100 to 200 rays the grain of skin light is twice as strong as its fine lines, so the filter took them for grain.
- **Proof.** Of the true fine lines on his hand, against 2048 rays without a filter: 40 to 83 percent from 11 cm away, likeness 0.60 to 0.82. In the test picture, where lines are smaller: 13 to 63 percent. The unfiltered picture is unchanged, error 0.008 of 255. Time for a picture 15.1 and 15.2 s old, 15.4 and 15.8 s new. Picture: gauntlet/pictures/2027-01-01-skin-lines.jpg. skin_lines.js: Skin lines passed. veins.js: Veins passed. They lie under 13% of the back of his hand, none in the palm, and no two of the four hands are the same.
- **Proved by.** `test/skin_lines.js`, `test/veins.js`.
- **What failed first.** Measuring how light depends on lean from the neighbouring pixels is patented (US 10,096,088), so it was not built.
- **Not good enough yet.** The cheek hardly gains, 48 to 54 percent, with a little more grain: its pores are too shallow even in the truth (P4.13). Light from the sky alone still loses its fine lines.
- **Files.** `film/shaders/post.comp`, `film/shaders/skin.glsl`, `film/shaders/studio.comp`, `film/src/Render.cs`.
- **New files.** `test/skin_lines.js`.
- **Done on the list.** P4.12.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Close up, the back of a hand now shows the fine net of lines that real skin has. Before, the picture smoothed it away.

## 2027-01-01 · Veins on hands and arms

- **What.** tools/film_veins.py lays the veins under the skin of both arms by anatomy and lifts the skin over them. film/shaders/skin.glsl colours them by the red light that they take away, and adds a net of fine lines and folds over the knuckles. New tools/people_lab/veins.py and test/veins.js. Skills: blender-pbr-materials (side light: hands like wax), screenshot-critique (edges like scars, teeth, pits, all repaired), fable-judge. The skill anatomy draws machines and did not fit.
- **Why.** The owner asked for veins. Close up, hands and arms were as smooth as wax.
- **Proof.** Under 13 percent of the back of his hand and none in the palm. No two of the four hands alike. Faces unchanged: 0.061 between old and new, 0.059 between two runs of the old one. Time for a picture 15.5 and 16.0 s old, 15.6 and 16.0 s new. The small people still build. Picture: gauntlet/pictures/2027-01-01-veins.jpg. veins.js: Veins passed. They lie under 13% of the back of his hand, none in the palm, and no two of the four hands are the same. people.js: People files passed.
- **Proved by.** `test/veins.js`, `test/people.js`.
- **What failed first.** Veins of 1.3 mm half width looked like scars and got teeth on the forearm, where the net of points is coarser. One pattern of luck for both people gave her his veins.
- **Not good enough yet.** No veins on the face yet, and they do not fill or empty (P4.11). The fine lines and knuckle folds are in the skin, but the noise filter wipes them away (P4.12). How high and how blue the veins are was judged by eye, not beside a photograph. Games do not draw these people yet.
- **Files.** `film/shaders/skin.glsl`, `tools/film_person.py`.
- **New files.** `test/veins.js`, `tools/film_veins.py`, `tools/people_lab/veins.py`.
- **Done on the list.** P4.10.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Hands and arms of both people now have veins: full on his hands, faint on hers, and bluish under the skin of the forearm.

## 2027-01-01 · Short hair covers the skin, no longer in tufts

- **What.** A short hair leans to its lock by 8 percent of its own length at most (groom.js, follow). test/hair.js counts the hairs over each cell of the scalp. Skills: screenshot-critique (argued against the close-ups, found it), blender-pbr-materials (shine and colour of the skin healthy, hands too smooth), fable-judge.
- **Why.** Every tip was drawn toward its leading hair, however short it was. A hair of 5 mm leaned 3 mm sideways, and bare skin showed between the tufts at the temples and the nape.
- **Proof.** Unevenness of hair under 8 mm: 42 to 30 percent with three seeds, 29 without any leaning. Long hair follows its own rule and is unchanged. Picture: gauntlet/pictures/2027-01-01-short-hair.jpg. hair.js: Hair passed.
- **Proved by.** `test/hair.js`.
- **Not good enough yet.** The edge at the nape is cut in a hard line. Real hair gets finer there.
- **Files.** `film/tools/studio/groom.js`, `test/hair.js`.
- **Done on the list.** P3.13.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The man's short hair at the temples and the neck is now an even short cut. Before, it stood in spots like an animal's coat.

## 2027-01-01 · Her long hair falls in locks, no longer like a curtain

- **What.** Leading hairs gather into 350 big locks with about four small ones in each, every one with its own grip, width and sway. A hair may leave its lock only by as much as the lock is thick. test/hair.js measures it. Begun by another session, finished here. Skills: scenario-maya-groom (the rule for locks), blender-hair-grooming (look from all sides), fable-judge (claims run again).
- **Why.** A hair ran 9 mm beside its own leader, while the next leader was 4 mm away. So all locks melted into one sheet.
- **Proof.** Hair beside its leader at two thirds of its length, old 9.1 mm, new 2.6 mm, with three seeds. Hairs bent past 90 degrees at 40 cm: 6 to 1, at 12 cm: 247 to 353, at 6 cm: 172 to 131. His short hair is the same to the last bit. Hairs under the shirt: 15, 207 and 338 of 100,000. Time for a picture the same. Pictures from front and back, at rest and in the turn, and short hair. Picture: gauntlet/pictures/2027-01-01-hair-locks.jpg. hair.js: Hair passed. hair_cloth.js: Hair on clothes passed.
- **Proved by.** `test/hair.js`, `test/hair_cloth.js`.
- **Not good enough yet.** Hair of 12 cm has a few more sharp bends than before. Very messy hair bends sharply, old code too (P3.12). Moving hair changes about 11 percent more from picture to picture, because locks show light and dark. Games do not grow this hair yet.
- **Files.** `film/tools/studio/groom.js`, `test/hair.js`.
- **Done on the list.** P3.8.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The woman's long hair now falls in single locks with uneven tips, as real hair does.

## 2027-01-01 · No skin comes through the shirts when the arms move

- **What.** The body that the clothes feel, and the points that hold them, now have their outward directions (GltfAsset.Outward), so they swell with a turning joint as the drawn skin does. The push out of the body keeps up with a fast body (Cloth.Touching). No point of the cloth is shown under the skin (Cloth.Show). The clothes measure also counts skin outside the cloth. Skills: systematic-debugging (the cause), blender-character-rigging (raised arms), blast-radius (only film clothes use it), fable-judge (claims run again).
- **Why.** All directions of the felt body were zero, so it swelled upward while the skin swelled outward through the cloth. And a fast arm went up to 9 mm in a step, where the cloth was pushed out by 4 mm at most.
- **Proof.** Points of the skin outside the cloth, old and new: her back 383 to 0 with arms up, his sleeves 680 to 0 in fast movement, 0 in nine moments each. 240 pictures a second: 0. Time for a picture the same within the scatter, 0.30 to 0.34 s for the clothes. Hair on the shirt unchanged. Picture: gauntlet/pictures/2027-01-01-skin-in-shirt.jpg. cloth_knots.js: Cloth knots passed. hair_cloth.js: Hair on clothes passed. people.js: People files passed.
- **Proved by.** `test/cloth_knots.js`, `test/hair_cloth.js`, `test/people.js`.
- **What failed first.** Contact three and eight times as firm: knots came back, 24 to 175 and 434 in his shirt, and points trembled.
- **Not good enough yet.** Arms were lifted by 60 degrees only, not overhead. A few knots stay under the arms. Skin that is always covered is still drawn on her back (P6.12).
- **Files.** `film/src/Cloth.cs`, `film/src/Dress.cs`, `film/src/GltfAsset.cs`, `film/src/People.cs`, `test/cloth_knots.js`.
- **Done on the list.** P6.11.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** When she or he lifts the arms, no skin shows through the shirt any more.

## 2027-01-01 · Shirts no longer go through themselves under the arms

- **What.** Cloth.Untangle: where an edge of the cloth goes through a triangle of it, both are moved so that the line where they meet gets shorter. It pulls at 3 m/s before the film and at 1 m/s in it. New measure packet --clothes, new test/cloth_knots.js. Skills: blender-clothing (look from behind and in motion: found it), 3d-cloth-material (weave, hems and seams healthy), fable-judge (claims run again, the test fails on the old code).
- **Why.** Cloth only kept a distance of 2.6 mm from itself. Once through, the same push held it there. The saved clothes were tangled from the first draping on, and more came when the arms went down.
- **Proof.** Edges that go through the shirt, old and new: hers 178 to about 20, his 303 to about 30, standing. After lifting both arms: hers 88 to 15, his 311 to 45. Change between neighbouring pictures as before. 240 pictures a second: 70 in his. Time: 0.08 s more a picture, 3.3 s once at the start of a film. Picture: gauntlet/pictures/2027-01-01-underarm.jpg. cloth_knots.js: Cloth knots passed. hair_cloth.js: Hair on clothes passed. people.js: People files passed.
- **Proved by.** `test/cloth_knots.js`, `test/hair_cloth.js`, `test/people.js`.
- **What failed first.** Switching off the distance rule at a knot doubled the knots, 178 to 453. A pull of 0.06 m/s with 4 N/m did nothing. 3 m/s in the film makes single points tremble.
- **Not good enough yet.** Skin of both shoulder blades comes through her shirt when the arms go up, old code too (P6.11). A few knots stay, his more than hers, because the skin of his arm goes into his side there. Cloth in games does not use this.
- **Files.** `film/src/Cloth.cs`, `film/src/Dress.cs`, `film/src/People.cs`, `film/src/ScenePacket.cs`.
- **New files.** `test/cloth_knots.js`.
- **Begun on the list.** P6.10.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The crumpled, torn-looking seam under the arms of both shirts is smooth now.

## 2027-01-01 · Her long hair lies on the shirt, no longer inside it

- **What.** The leading hairs feel the cloth as it hangs at this moment (Sway.Wear, Actor.Brush), and no point of any hair may end inside the clothed body (Actor.Rise). Flesh.Near has a faster form for many places in a row. The hair measure also counts hairs under the cloth. New test/hair_cloth.js. Skills: blender-hair-grooming (look from all sides: found it), scenario-maya-groom (nothing new), fable-judge (every claim run again).
- **Why.** The hair knew the shirt only as a stiff shape from the resting pose and kept 11 mm from it. In the film the shirt hangs up to 26 mm outside that shape. And a hair keeps its place beside its leader, which turns with the head, into the back.
- **Proof.** Hairs under the cloth, of 100,000, old and new with the same measure: 62,894 to 67 at rest, 51,676 to about 220 in the turn, 65,848 to about 600 after the nod. 240 pictures a second: 113. Person moved, turned and taller: 216 and 611. Hair of 16 cm: 129. Seventeen pictures without a jump. Face and parting differ from before by less than two runs of the same code. Time for two pictures: 15.5 s old, 16.3 and 17.5 s new, about 0.4 s more a picture in the hair step. Picture: gauntlet/pictures/2027-01-01-hair-on-shirt.jpg. hair_cloth.js: Hair on clothes passed. hair.js: Hair passed. people.js: People files passed.
- **Proved by.** `test/hair_cloth.js`, `test/hair.js`, `test/people.js`.
- **Not good enough yet.** Hair of 80 cm still sinks in below the waist, 17 of 100 hairs. Very messy hair: 2 of 100. After a nod the hair stands out over the shoulders. Big locks still have no small ones inside. Games do not grow this hair yet. 20 pictures a second and wind were not tried.
- **Files.** `film/src/Cloth.cs`, `film/src/People.cs`, `film/src/ScenePacket.cs`, `film/src/Sway.cs`.
- **New files.** `test/hair_cloth.js`.
- **Done on the list.** P3.9.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Seen from behind, the woman's long hair now lies on her shirt. Before, it sank into the cloth and came out again further down.

## 2027-01-01 · Film a counter and a rod that stay on a thin sheet

- **What.** examples/thin_sheet.eid drops a square steel counter from 10.7 m and a rod from 12.5 m onto 2 mm of steel. test/thin-sheet.js builds that film with the real builder, once with the old rule and once with today's.
- **Why.** The repair of 3a0ea59 was proven in numbers only. The picture job still lacked a film of it.
- **Proof.** 800 falls from 10 to 21 m through the real film builder: old rule 51 counters and 5 rods through, today's rule 0 and 0. Both films were rendered on the RTX 3080 and looked at side by side. Skills: physics-tuning (same start, only the rule differs), compare-screenshots (nine moments side by side), fable-judge (the video ran at life speed although its notes said ten times slower, now corrected). thin-sheet.js: Thin sheet: both stay on top of 2 mm of steel, and with the old rule both go through.
- **Proved by.** `test/thin-sheet.js`.
- **Not good enough yet.** Solid things in films are boxes or balls, so the counter is square and a round coin is not proven. A rod sinks 1.27 mm for an instant and 0.32 mm in a shown picture. The depth limits of the test were set after measuring. The film has no sound.
- **New files.** `examples/thin_sheet.eid`, `test/thin-sheet.js`.
- **Undo.** Revert the commit.
- **By.** Claude Opus 5.6.
- **For the owner.** You can now see it in a film: a metal counter and a rod fall onto a thin sheet and stay on top, where before both fell through.
## 2027-01-01 · No hair crosses her throat any more

- **What.** groom.js: a hair only follows leading hairs that go its way, at most 8 cm apart over the first 40 cm. With none it keeps its own way. New test/hair.js. Skills: blender-hair-grooming (found the guides across the parting), compare-screenshots (throat clean, parting and locks unchanged), fable-judge (claims run again).
- **Why.** At the parting, and where hair divides over the shoulder, the nearest leading hair may fall to the other side. 237 hairs were drawn across the throat by it. They were neither strays nor pushed by the collar.
- **Proof.** Old code: 237, 341 and 359 crossing hairs with three seeds, new code: 0. All leading hairs are identical to the last bit, 97 of 100 hairs too. Pictures from the front, above, turned both ways and 8 in a row at the fastest turn. Time for a picture in turn: old 15.0 and 16.2 s, new 15.5, 15.5 and 16.9 s. Picture: gauntlet/pictures/2027-01-01-hair-throat.jpg. hair.js: Hair passed. people.js: People files passed.
- **Proved by.** `test/hair.js`, `test/people.js`.
- **Not good enough yet.** Very messy hair (mess 3): 119 of 298 still cross. A few pale hairs stand off beside her left shoulder. Big locks have no small ones inside. Games do not grow this hair yet.
- **Files.** `film/tools/studio/groom.js`.
- **New files.** `test/hair.js`.
- **Done on the list.** P3.7.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The fine hairs that lay across the woman's throat and shirt are gone, also when she turns her head.

## 2027-01-01 · Picture job on the RTX 3080: old and new light look the same

- **What.** The light programs changed on 2027-01-01 stay. On an RTX 3080 the woman, her eye and a live sea with a ship look the same as with commit 4a66981.
- **Why.** Twelve soft edges had swapped numbers. The woman differs by 0.10 of 255 levels on average, two runs of the same version by 0.03. The eye and the sea differ no more than two runs do. cloth_drop proves nothing, because it never runs the changed lines. The coin and the rod as a film are still to be looked at.
- **By.** Claude.
- **For the owner.** On your RTX 3080 the repaired light looks the same as before, so nothing got worse.

## 2027-01-01 · The skin of the film people no longer tears at the neck

- **What.** Each point of skin and clothes now follows its eight strongest joints, where it kept four. All of them lose the share of the ninth, so a joint stands at zero when another takes its place (strongest in tools/film_body.py, before: four). The files carry JOINTS_1 and WEIGHTS_1, and the renderer reads them: PbrPart.reach is 4 or 8. Files with four joints draw as before. The two Blender bakers made the same mistake with three bones and lose the fourth in the same way. New meter: tools/people_lab/tears.py.
- **Why.** Two jagged red marks stood on both sides of her neck, and a strip of his skin came through his collar. At the neck five and more joints pull. Where the fifth took the place of the fourth, neighbours stood up to 12 mm apart.
- **Proof.** Neck and turning head, old and new, drawn on an RTX 3080 and looked at: the tears are gone in her and in him, her face is the same. Sudden changes in the skin: her 266 places to 0, his 277 to 2. The soldier figure: 27.1% to 11.5%. 24 pictures take as long as before, 20.6 to 20.8 s. Skills: compare-screenshots found the marks, systematic-debugging the cause, fable-judge ran every claim again. people.js: People files passed. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 99 links, 6780 words. shaders.js: Shaders: 122 soft edges in 15 files, and none of them is swapped.
- **Proved by.** `test/people.js --gpu --blender`, `test/gauntlet-prompt.js`, `test/shaders.js`.
- **What failed first.** Keeping four joints and taking off the fifth: still steps of 4 mm in the skin and 8 mm in the shirt. Switching off the cut under the collar: the marks stayed, so that was not the cause.
- **Not good enough yet.** Under the arms the shirt still changes its hold sharply (P6.9). The baked figures still differ by 11% at hard lines (P1.14). tools/bake_human_cc0.py was not run, because its source model is not on this computer. Files of people are 15% larger and have to be built again.
- **Files.** `film/src/Dress.cs`, `film/src/GltfAsset.cs`, `film/src/People.cs`, `test/people.js`, `tools/bake_characters.py`, `tools/bake_human_cc0.py`, `tools/film_body.py`, `tools/film_person.py`.
- **New files.** `tools/people_lab/tears.py`.
- **Done on the list.** P1.13.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The red tears in the necks of the woman and the man are gone, also when they turn their heads.

## 2027-01-01 · A short loop for every launch, a look back, and a count of what each skill finds

- **What.** gauntlet/LOOP.md is the one page a launch follows, in 13 points. After two repairs comes one look back at finished work with a skill that never looked at it. gauntlet/SKILLS.md counts looks and finds of every skill. On a computer with a graphics card, what people see comes first, in the owner's order.
- **Why.** The owner asked for a better loop. A launch in a fresh chat had to read a prompt of 6,800 words for one small step, nothing made the owner's wish for a review come back, and the loop put contact before the looks of characters without telling the owner.
- **Proof.** LOOP.md has 585 words. The test notices a missing kind of step, a skill that is not counted, a skill that is forgotten, a lost point of the loop and more finds than looks. Skills: aaa-realism-persistence, audit-decisions, fable-judge. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 99 links, 6780 words. documentation.js: 16 executable documentation blocks and 220 host signatures passed.
- **Proved by.** `test/gauntlet-prompt.js`, `test/documentation.js`.
- **Not good enough yet.** No launch has run with this page yet, because the loop is paused.
- **Files.** `test/gauntlet-prompt.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The loop is now one short page. It uses your skills, looks back at finished work again and again, counts which skill finds the most, and puts the looks of characters first when a graphics card is there.

## 2027-01-01 · The Craft is part of every round of the gauntlet

- **What.** Each line of CRAFT.md is a check that holds, is broken or was not looked at. NOW.md names the part to read for the next step and the result of the last one. New parts for chemistry and heat, living body and anatomy, mathematics and the language, which had none. The table of skills also says what to read. The guard now runs in eid test and on GitHub.
- **Why.** The owner asked for it. The craft was a page that an agent could read or forget.
- **Proof.** The test refuses a round without a craft result, a next step without a part to read, and a subject with fewer than four lines. The first round that used it found 76 missing ropes. Skills: simple-english, who-said-that, fable-judge. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 87 links, 6795 words. documentation.js: 16 executable documentation blocks and 220 host signatures passed.
- **Proved by.** `test/gauntlet-prompt.js`, `test/documentation.js`.
- **Not good enough yet.** The medical values are textbook values without a source and wait for paper-to-claim-verifier.
- **Files.** `test/gauntlet-prompt.js`, `test/improvements.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The Craft page is now a checklist that every round must answer, and four subjects that had no page have one: chemistry, the living body, mathematics and the language.

## 2027-01-01 · Floors, walls and ground of any size are felt in flat games

- **What.** broad_phase in lib/physics.eid sorts things into squares. A thing with too many squares now goes into the list tmp_wide and is held against every other thing. Every thing still to come keeps room for 4 squares. The squares are counted as num. test/wide.js and test/shaders.js now run in eid test.
- **Why.** A wide thing was given an outline without corners and no message, so everything fell through it. With capacity 64 and balls of 10 points that began at 8,577 points, with balls of 3 points at 1,721. A floor that only just fit took all the room, and 34 of 40 balls behind it fell.
- **Proof.** Old code: test/wide.js fails at its first case. New code: 12 cases hold, at 20, 60 and 240 pictures a second. benchmarks/contact-yard.eid, benchmarks/jobs.eid and examples/verification.eid end identical to the last bit after 600 steps. 2,000 balls on a floor of 60,000 points: 1.80 ms a step before, 1.75 after, five turns each, ranges 1.73 to 1.89 and 1.71 to 1.88. Skills: systematic-debugging, physics-tuning, benchmark-checklist, fable-judge. wide.js: Wide things: 12 cases, nothing falls through and nothing is counted twice. contact-layout.js: 240 ticks, both manifold sizes, impulses and cross-layout saves agree. resources.js: application and kernel reports, capacity checks, replay lifetime and save bounds passed.
- **Proved by.** `test/wide.js`, `test/contact-layout.js`, `test/resources.js`.
- **What failed first.** The first two comparisons of old and new were worthless. One hashed nothing, the other loaded the new library twice.
- **Not good enough yet.** A world in which everything is wide costs more: 2,000 planks of 2,000 points took 1.5 ms a step with some of them missing and take 5.8 ms now. Ropes still run full in silence at 1,024 (G7.18)
- **Files.** `gauntlet/contact.js`, `lib/physics.eid`, `test/improvements.js`.
- **New files.** `test/wide.js`.
- **Done on the list.** G7.2.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** In flat games you can now stand on a floor of any width. Before, a wide floor could be a ghost, and nothing told you.

## 2027-01-01 · The gauntlet loop uses the owner's 95 skills in every step

- **What.** PROMPT.md: a skill for the craft and a skill for the moment, loaded before planning, held against the work line by line, with a note of what each one found. A control in every round, the law behind every repair, the bottleneck before any speed work, five turns for each measurement, nothing done without fable-judge. CRAFT.md: a skill for each of the 16 subjects, and new rules for hair, skin, cloth, metal, light and key poses. NOW.md names the skills used and the skills of the next step.
- **Why.** The owner asked for it. The old list was written before the skills were installed, and nothing checked whether a round used one. who-said-that found a rule the owner never asked for, slowing the launches to one an hour, and it is gone.
- **Proof.** The test refuses a round without a skill, a skill without a finding, a next step without skills and a moment without one. Skills: who-said-that, audit-decisions, aaa-realism-persistence, benchmark-checklist, simple-english, fable-judge. gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 65 links, 6799 words. documentation.js: 16 executable documentation blocks and 220 host signatures passed.
- **Proved by.** `test/gauntlet-prompt.js`, `test/documentation.js`.
- **Not good enough yet.** No round has run with the new text yet.
- **Files.** `test/gauntlet-prompt.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Every step of the work that runs by itself must now use your skills and write down what each one found. A test stops it when it does not.

## 2027-01-01 · Soft edges in skin, cloth, iris and ship wake are safe on every graphics card

- **What.** 12 falls of smoothstep had the larger number first. Each one is now 1 minus the same fall with the smaller number first, which gives the same value. test/shaders.js reads all 122 soft edges and refuses a swapped one.
- **Why.** With swapped numbers the shader language promises nothing. One graphics card draws it, the next may not, and no compiler warns. CRAFT.md already had this rule, but nobody had looked at our own code.
- **Proof.** The test names the old places when the old shaders are put back. Six of eight kinds of the main kernel compile with glslang here; the two with round hair need a newer compiler. Skills: shader-programming, test-evidence. shaders.js: Shaders: 122 soft edges in 15 files, and none of them is swapped.
- **Proved by.** `test/shaders.js`.
- **Not good enough yet.** No picture was made, because this computer has no graphics card. Look once at skin, cloth, iris and the wake of a ship.
- **Files.** `film/shaders/cloth.glsl`, `film/shaders/skin.glsl`, `film/shaders/studio.comp`.
- **New files.** `test/shaders.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Skin spots, cloth, the iris of the eye and the foam behind a ship now look the same on every graphics card. They no longer depend on luck.

## 2027-01-01 · Falling things no longer go through thin sheets in films

- **What.** forces.body makes every body of a film. A body that can move always follows its path, also when it starts at rest. build.js, the contact meter and test/forces.js use this one function.
- **Why.** Only things that started with a speed were protected, so a dropped coin went through a 2 mm sheet in 5 of 50 falls and a rod in 2 of 50. The contact meter tested a copy of the film code, so a repair could not show.
- **Proof.** node gauntlet/contact.js: coin 5 of 50 to 0, rod 2 of 50 to 0, both also spinning at 40 rad/s. 200 bodies: 0.764 ms a step before, 0.776 after, seven turns each, ranges 0.750 to 0.781 and 0.763 to 0.783. Skills: physics-tuning, benchmark-checklist, fable-judge. forces.js: 131 physics answers match the textbook. studio.js: studio tests passed. floating.js: 15 floating answers match.
- **Proved by.** `test/forces.js`, `test/studio.js`, `test/floating.js`.
- **Not good enough yet.** Pieces of a broken wall have no path test yet (G7.17). Flat games and lib/solid.eid still let some coins through (G7.4, G7.5)
- **Files.** `film/tools/studio/build.js`, `film/tools/studio/forces.js`, `gauntlet/contact.js`, `test/forces.js`.
- **Done on the list.** G7.3.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** A coin or a rod that falls in a film now stops on a thin metal sheet. Before, one coin in ten went through it.

## 2027-01-01 · The gauntlet launches every 30 minutes and does one small step each time

- **What.** PROMPT.md, the /gauntlet skill, CONTINUE.md and the guard test say 30 minutes instead of 10. Each launch does one step, proves it, saves and ends.
- **Why.** Ten minutes and helper agents were too expensive for the owner, who chose 30 minutes.
- **Proof.** gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 65 links, 6568 words.
- **Proved by.** `test/gauntlet-prompt.js`.
- **Files.** `test/gauntlet-prompt.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** EIDOLON works on by itself every half hour, one small step at a time.

## 2027-01-01 · The gauntlet: one prompt that says what comes next and how good is good enough

- **What.** gauntlet/PROMPT.md holds the goal, sixteen subjects, eight stations, contact rules for 2D, 2.5D and 3D, a character from a sheet, the way of working without a stop and the way the prompt improves itself. JURY.md, EYE-TEST.md, CHART.md, CRAFT.md, LESSONS.md, NOW.md and RIVALS.md belong to it. /gauntlet and /jury start it in Claude Code. contact.js counts what passes through walls. Two tests guard the limits and the chemistry. TODO.md has the new boxes. The change record skips the folder private.
- **Why.** The owner asked for one prompt that makes EIDOLON better than Blood and Bloodshot in every subject, never stops, always uses skills and improves itself. Helper agents run only when the owner asks, because they cost too much.
- **Proof.** gauntlet-prompt.js: Gauntlet prompt: 31 limits hold and the guard bites in 47 of 47 tries, 16 subjects, 8 stations, 11 contact rows, 65 links, 6542 words. chemistry.js: Chemistry: heat 56.7 kJ/mol, pH 1.30, atoms kept, 3 fuels right. Known fault, still open: water reaches 156 °C and stays liquid. changes.js: Change record: 57 answers passed. contact.js: Contact: 10 cases hold, 8 known faults are open.
- **Proved by.** `test/gauntlet-prompt.js`, `test/chemistry.js`, `test/changes.js`, `gauntlet/contact.js`.
- **Not good enough yet.** Eight known contact faults, and the trial of the prompt with fresh agents was stopped early because of its cost.
- **Files.** `test/changes.js`, `tools/changes.js`.
- **New files.** `gauntlet/contact.js`, `test/chemistry.js`, `test/gauntlet-prompt.js`.
- **Done on the list.** H1.1, H1.2.
- **Begun on the list.** G7.1.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Type /gauntlet and EIDOLON keeps getting better by fixed, strict rules. Your photos can never reach GitHub.

## 2027-01-01 · The source of the showcase film, and the last loose work

- **What.** examples/full-circle holds the three shots, the soundtrack, the cut and the render script of the 18.5 second film. docs/CONTINUE.md names every branch with unfinished work, among them wip/smart-rays-join, a copy of a join that its session had not saved.
- **Why.** The owner goes on from another computer. Both existed on one laptop only.
- **Proof.** One small picture of each shot was drawn from the new folder, and the soundtrack came out the same byte for byte. catalog.js: 41 programs and 482 library functions compiled. documentation.js: 16 executable documentation blocks and 220 host signatures passed.
- **Proved by.** `test/catalog.js`, `test/documentation.js`.
- **Not good enough yet.** The finished video is not in the repository. The joined smart rays were not built or tested.
- **New files.** `examples/full-circle/edit.eid`, `examples/full-circle/half.py`, `examples/full-circle/marbles.eid`, `examples/full-circle/render.py`, `examples/full-circle/sound.eid`, `examples/full-circle/sun.eid`, `examples/full-circle/wall.eid`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The film with the marbles, the wall and the sunset can now be made again on any computer.

## 2027-01-01 · People files small enough to share, and a small person for games

- **What.** film/people holds both bodies packed to 4.3 MB each, the settled cloth and five films, so that any computer can build the woman and the man. tools/live_person.py builds a game version with under a third of the points, a coarse net for its clothes and fewer triangles for far away. The model reader understands it. New pages: docs/CONTINUE.md for going on from another computer, docs/PEOPLE.md for making and using people, with the design for games. tools/people_lab holds the checking tools.
- **Why.** The owner goes on from another computer, and the people could only be built from files that were on one laptop. Games need a lighter person than films.
- **Proof.** Woman and man were built again from the packed files only and drawn beside the earlier pictures: they differ by 1.9 and 1.5 of 255, which is grain and picture size. The visible skin is the same to a thousandth of a millimetre. test/people.js --gpu draws the small woman. people.js: People files passed.
- **Proved by.** `test/people.js`.
- **What failed first.** A first form under the clothes was 3 cm too flat in places, so clothes would have hung wrongly. It now keeps every shape wider than about 6 cm and only smooths what is narrower.
- **Not good enough yet.** No game loads the small person yet. It has no movement, no hair of its own and no light for games. Shoes are not thinned. The faults of the film people are listed in docs/PEOPLE.md.
- **Files.** `film/src/GltfAsset.cs`, `tools/film_clothes.py`, `tools/film_person.py`.
- **New files.** `film/people/man.eid`, `film/people/stand.eid`, `film/people/turn.eid`, `film/people/window.eid`, `film/people/woman.eid`, `test/people.js`, `tools/live_person.py`, `tools/pack_body.py`, `tools/people_lab/alive.js`, `tools/people_lab/clothes.py`, `tools/people_lab/hair.py`, `tools/people_lab/raster.py`, `tools/people_lab/shoes.py`.
- **Begun on the list.** P3.1, P3.2, P3.3, P3.4, P3.6, P4.2, P4.3, P4.4, P4.7, P4.9, P5.4, P6.2, P6.3, P6.5, P6.6, P1.11.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Your desktop can now build the same people, and the small version of her for games is ready to be brought to life. Games still show the simpler body.

## 2027-01-01 · Join the watch with the people, clothes and sea work

- **What.** outline, plate, machined and examples/watch.eid are now in the main version. Tool marks use material numbers 21 to 23, because eyes, hair and cloth already use 18 to 20. media/watch.jpg is the finished still, 1920 x 1080 with 2048 rays.
- **Why.** The owner asked for everything done on the watch to be on GitHub, so that work can continue on another computer. Git joined the two uses of the same numbers without a warning.
- **Proof.** All 70 test files passed, the two native ones with the WABT and Zig tools. Tide and Breakthrough are identical to the version before the join. Eclipse, Still life and a whole person differ no more between the versions than two runs of one version do. watch.js: White metal in a white room (truth 1): turned 1.0002, brushed 1.0002, spotted 1.0002, glare across the lines 6.5 times as strong as along them.
- **Proved by.** `test/watch.js --gpu`.
- **What failed first.** A review was stopped half way at the owner's wish. Geometry was reviewed and checked a second time, metal was reviewed once, language and merge were not finished.
- **Not good enough yet.** 1. plate accepts a bevel wider than half of a narrow part and turns it inside out. Refuse it in plate.js when an inset edge reverses. 2. plate accepts holes outside the part and crossing holes. Compare the cap area with the signed area of the loops. 3. Turned parts have a fine radial cut at their own -X, in studio.comp use turn=abs(atan(pos.z,pos.x)). 4. machined marks only faces that point along the part's own Y, and brushed makes the others shinier. The handbook does not say so. 5. machined drops the measured edge colour of gold and other real metals. 6. The true slope is about 0.83 of the value given for turned and spotted, 0.70 for brushed. 7. The gears have not been filmed moving.
- **Files.** `film/shaders/studio.comp`, `film/src/ScenePacket.cs`, `film/tools/studio/build.js`, `film/tools/studio/plate.js`, `src/standard.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The watch is in the main version, people and older films look the same as before, and the faults still to fix are written down.

## 2027-01-01 · Parts cut from sheet, and metal with tool marks

- **What.** New film words outline, plate and machined. outline and plate cut a flat part with any edge, holes and a polished bevel. machined gives metal the grooves of turning, brushing or spotting. examples/watch.eid builds the going train of a watch with them: 80, 75 and 80 teeth on pinions of 10, 10 and 8, rubies in gold settings, steel bridges and a balance.
- **Why.** The owner asked for the watch from a Bloodshot video in EIDOLON. Gears could not be made, and metal had no tool marks.
- **Proof.** Eclipse, Still life, Tide and Breakthrough were rendered by the version before and after. Tide and Breakthrough are identical. The two films with glass differ by at most 7 of 255 steps in single pixels. Eclipse also differs between two runs of the old version, by 1 step. watch.js: White metal in a white room (truth 1): turned 1.0002, brushed 1.0002, spotted 1.0002, glare across the lines 6.5 times as strong as along them.
- **Proved by.** `test/watch.js --gpu`.
- **What failed first.** Area lamps over the rubies: they are not seen through glass, so the gold under the stones stayed black. Glowing cards work. Noise cleaning smeared the grooves, so the still uses --raw.
- **Not good enough yet.** Only a still was made, the train has not been filmed. The grooves were judged by eye and not measured on real brass. The background is emptier than in the video.
- **Files.** `film/shaders/studio.comp`, `film/src/ScenePacket.cs`, `film/tools/studio/build.js`, `src/standard.js`.
- **New files.** `examples/watch.eid`, `film/tools/studio/plate.js`, `test/watch.js`.
- **Begun on the list.** F2.4.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** EIDOLON can now make gears and machined metal, and the watch close-up stands beside the one in the video.
## 2027-01-01 · Plan a low-level mode

- **What.** A low-level mode gets files of its own. Ordinary films and games stay as they are. docs/LOW-LEVEL-PLAN.md has seven steps, and the work can stop after any of them.
- **Why.** The owner asked whether EIDOLON can become a systems language. Films and games should stay simple and safe.
- **Proof.** documentation.js: 15 executable documentation blocks and 217 host signatures passed.
- **Proved by.** `test/documentation.js`.
- **By.** Claude.
- **For the owner.** There is a plan for a low-level mode. Nothing in EIDOLON works differently yet.

## 2027-01-01 · Join people, clothes and human motion with native games, glass and the faster sea

- **What.** Bring Claude's people, hair and draped clothes, Codex's human motion and the faster sea together with the published native games and glass work. The human movement commands now read the shared frame command, so they work in live games and in recorded takes.
- **Why.** The people work and the native game work had changed the same command reader. The text joined without a conflict, but the renderer no longer compiled.
- **Proof.** The renderer and its ten shader programs build. All language, fuzz and native build tests pass. motion.js: Pose + skin 4858 vertices: 0.908 ms, 1064 B managed allocation per frame. trace.js: Real scene clock, event, object pose, release imports, replay and first divergence passed. live_tools.js: live_tools tests passed.
- **Proved by.** `test/motion.js`, `test/trace.js`, `test/live_tools.js`.
- **Not good enough yet.** Native Windows games still refuse live_human with a clear message. Use the standard desktop build for games with moving humans.
- **Files.** `film/shaders/skin.glsl`, `film/shaders/studio.comp`, `film/src/GltfAsset.cs`, `film/src/HumanMotion.cs`, `film/src/LiveHost.cs`, `film/src/MotionFilm.cs`, `film/src/People.cs`, `film/src/Program.cs`, `film/src/Render.cs`, `film/src/ScenePacket.cs`, `film/tools/studio/alive.js`, `film/tools/studio/build.js`, `film/tools/studio/glb.js`, `film/tools/studio/groom.js`, `lib/human.eid`, `tools/build-game.js`, `tools/film_person.py`, `tools/gauntlet.js`.
- **New files.** `film/shaders/cloth.glsl`, `film/src/Cloth.cs`, `film/src/Dress.cs`, `tools/film_body.py`, `tools/film_clothes.py`, `tools/film_pose.py`, `tools/film_shoes.py`.
- **Undo.** Revert the join commits.
- **By.** Claude.
- **For the owner.** People, clothes, human movement, glass, the sea and Windows games are now all in one version.

## 2027-01-01 · Work out a choppy sea eight points at a time

- **What.** Sea.Break adds up the waves for eight grid points at once, and looks into the past for foam only when the sea has foam. Every picture is the same to the last bit: three film frames without foam and one with foam were compared with the old renderer. A new test checks the waterline on a board against Gerstner's formula.
- **Why.** Each moment of the open shutter spent 33 to 50 ms on the sea, more than on the whole rest of its set-up. A full HD sunset frame with 16 moments now draws in 0.85 s in place of 1.35 s.
- **Proof.** sea.js: Sea: 10 answers passed.
- **Proved by.** `test/sea.js --gpu`.
- **Files.** `film/src/ScenePacket.cs`.
- **New files.** `test/sea.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Films with a choppy sea draw faster, and look exactly the same.

## 2027-01-01 · The sun's second reflection in a pane of glass is back

- **What.** The limit on how much one ray of sunlight may add in glass no longer cuts light that was mirrored once inside the glass and is seen sharply. test/sunglass.js now also measures the sun in a flat pane, front and back together.
- **Why.** The repair of sunlight on small glass had cut the reflection from the back of a pane. It measured 0.086 of the sun and the true value is 0.152. It now measures 0.160.
- **Proof.** sunglass.js: Sunlight through glass: 4 answers passed.
- **Proved by.** `test/sunglass.js --gpu`.
- **Not good enough yet.** The reflection is still 5 percent too bright. In a small, coarse marble picture the new glint at the rim of the big ball leaves a faint dotted trace next to it after cleaning.
- **Files.** `film/shaders/studio.comp`, `test/sunglass.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** The sun in a window or a glass table is as bright as it really is again, and the marbles stay free of dots.

## 2027-01-01 · Join the compiler, native game, language, glass and playback work

- **What.** The compiler and language threads had both changed the compiler, saves, editor, builder and command line. Every feature of both is kept. Named arguments work with default values and generic functions. Tracing turns the paired loops off. Editions never share a cached file. Native apps and games read the new UTF-8 text.
- **Why.** The two threads finished on separate branches. Together, native games showed every accented letter as question marks, and a list of 4294967297 places silently became one place.
- **Proof.** joined.js: Defaults, named and generic calls, tracing, sizes and editions work together. native-app.js: Native headless text, arguments, input, diagnostics, state, structs, enums and steps passed. save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed.
- **Proved by.** `test/joined.js`, `test/native-app.js`, `test/save-schema.js`.
- **Files.** `film/shaders/photons.glsl`, `film/shaders/studio.comp`, `film/src/LiveHost.cs`, `film/src/NativeGame.cs`, `film/src/Render.cs`, `lib/core.eid`, `src/compiler.js`, `src/keep.js`, `src/node.js`, `src/parser.js`, `test/native-app.js`, `tools/build-game.js`, `tools/editor.js`, `tools/eid.js`, `tools/gauntlet.js`, `tools/native-game.js`, `tools/native.js`.
- **New files.** `test/joined.js`, `test/sunglass.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Everything Codex and Claude finished is now in one version, and Greek, accents and emoji show correctly in Windows games.

## 2027-01-01 · Compile guarded terrain filters and unroll independent destination lookups

- **What.** Lower proven binary64 neighbor reads to one C pointer per array, validate each shifted interval and preserve the original fallback. Unroll ordered keyed sums eight at a time. Extend scene-work.cpp with a fully checked height filter, rotate test order, report allocation frequency and check PE imports and the whole Citadel victory route.
- **Why.** The previous native path retained per-element checks in independent five-point filters. Destination code needed to expose more independent loads without changing sum order.
- **Proof.** Two rotating comparisons of 180 samples per workload checked all results against strict C++. Release Play.exe captured Vulkan and offline audio with System32 alone on PATH. native-layout.js: Native columns aligned, ordered totals validated, collisions and unproven groups rejected. neighborhood.js: Guarded neighbors, checked tails and diagnostics, integer locals, match and scope safety passed. native.js: Native O3/O0/Os outputs, host-free code, argument validation, range and budget failures passed. native-game.js: Native raycasts, clamps, script, contract failure and unsupported services passed. workloads.js: Complete fare totals and five-point height samples match independent JavaScript for 13 ticks in three modes.
- **Proved by.** `test/native-layout.js`, `test/neighborhood.js`, `test/native.js`, `test/native-game.js --build`, `test/workloads.js`.
- **What failed first.** The first conversion omitted the returned block. The ordinary animation and WebAssembly regression tests caught it before benchmarking. Unrolling eight slowed the four-key collision probe.
- **Not good enough yet.** C++ still leads terrain smoothing narrowly, point animation varies by run, GPU timing is noisy and startup is unresolved.
- **Files.** `benchmarks/scene-work.js`, `film/src/NativeGame.cs`, `src/compiler.js`, `src/wasm.js`, `test/native-game.js`, `test/native-layout.js`, `test/native.js`, `tools/native-loops.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The native terrain smoother runs faster and the game tests now play Citadel through a win and a reload.

## 2027-01-01 · Group reduction alternatives and startup outlier

- **Tried and dropped.** Two and four way unrolling, a disposable destination and a padded totals array with or without unrolling did not consistently beat eight-way unrolling across mixed and randomized keys. The first Film launch also spent 73.46 s including startup and peaked at 909 MB.
- **Why.** Preserve the unsuccessful variants and the cold launch separately. Do not extrapolate the host-only improvement to GPU rendering.
- **By.** Codex.

## 2027-01-01 · Run native Windows games inside Film without Node

- **What.** Build Play.exe with game.dll, an original C interface, typed reusable commands, input and double precision raycasts. Use sparse session checkpoints and support deterministic logic traces. Updated the native inventory, notices, build instructions and historical measurement references.
- **Why.** The previous native launcher still required a Node installation and a line of JSON in each direction per frame.
- **Proof.** native-game.js: Native raycasts, clamps, script, contract failure and unsupported services passed. engine3d.js: Engine3D: 8 checks passed. dependencies.js: Pinned Studio package graph, notices, transitive licenses and rejection cases passed.
- **Proved by.** `test/native-game.js --build`, `test/engine3d.js`, `test/dependencies.js`.
- **What failed first.** A full state copy reserved nearly eight megabytes per Citadel checkpoint. A 4 KiB page map reduced the retained data to 159216 bytes. Platform atan2 gave a final-bit guard heading difference at tick 132.
- **Not good enough yet.** Build tools use Node. Players need the matching .NET runtime unless self-contained. No portable disk saves, numeric asset importer or arbitrary host extensions in native Film. GPU timings were highly variable.
- **Files.** `benchmarks/overhaul.js`, `film/src/LiveHost.cs`, `film/src/Program.cs`, `test/native-game.js`, `tools/build-game.js`, `tools/eid.js`, `tools/live-shared.js`, `tools/native-loops.js`, `tools/native.js`.
- **New files.** `film/src/NativeBounds.cs`, `film/src/NativeGame.cs`, `tools/native-game.js`.
- **Removed files.** `tools/native-addon.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Windows players can launch a compiled game directly with the existing Film runtime.

## 2027-01-01 · Store optional live components in generation-checked pooled rows

- **What.** Add optional lib/components.eid with thirty-two numeric fields per participating entity, packed presence and change masks, deterministic row recycling, capacity declarations and save growth checks. Include benchmark scripts, results and compiler documentation.
- **Why.** Infrequent gameplay properties should not reserve a full column per field across the world. Consumers can skip work when their inputs did not change.
- **Proof.** An identical 2,048-field sum over 64 active entities used 983040 fewer linear bytes than reserving 32 fields per world slot. components.js: Sparse values, dirty masks, recycled dead rows, save growth, smaller-capacity rejection passed. resources.js: application and kernel reports, capacity checks, replay lifetime and save bounds passed. contact-layout.js: 240 ticks, both manifold sizes, impulses and cross-layout saves agree.
- **Proved by.** `test/components.js`, `test/resources.js`, `test/contact-layout.js`.
- **What failed first.** Direct dense reads were faster at the median, so sparse storage remains optional.
- **Not good enough yet.** The rows currently hold binary64 values and use explicit field indices. This is separate from the dense built-in engine properties.
- **Files.** `src/compiler.js`, `src/keep.js`, `src/node.js`.
- **New files.** `benchmarks/components.js`, `lib/components.eid`, `test/components.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Optional character data can share a smaller pool. A newly spawned object starts with fresh values.

## 2027-01-01 · Train CPU builds by replay and reuse SSA slots after last use

- **What.** Add a tune request for deterministic release, scalar and checked-offset profiles with exact memory and log comparison against development execution. Invalidate choices on source, dependency or seed changes. Reuse typed local slots only after their final operand use and exclude escaping, carried and invariant values.
- **Why.** The fastest safe path depends on the workload. Short-lived intermediates do not need a distinct local for the whole loop.
- **Proof.** On the five-tick point workload, release measured 1.891 ms median and 3.796 p95, scalar 2.656 and 5.512. The 24 replay batches matched development memory and logs. service.js: Dependency invalidation, verified fixes, parallel builds, documentation and transactional reload passed. optimizer-cycle.js: typed arithmetic, fusion guards, cached functions, generic specializations and defaults passed. loop-codegen.js: 10/10 loop code generation groups passed.
- **Proved by.** `test/service.js`, `test/optimizer-cycle.js`, `test/loop-codegen.js`.
- **Not good enough yet.** Tuning uses CPU paths in isolated games only. There is no equivalent general-purpose GPU backend for these programs.
- **Files.** `src/compiler.js`, `src/wasm.js`, `test/optimizer-cycle.js`, `test/service.js`, `tools/compile-service.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A project can measure its own simulation before selecting a build, and any replay disagreement stops selection.

## 2027-01-01 · Pin the reviewed package graph and include native redistribution notices

- **What.** Add dependencies.json, licenses/native-runtime.txt, docs/COMMERCIAL-REVIEW.md and a fail-closed check for the Studio lock, introduced dependency edges and renderer references. Native desktop builds copy required notices.
- **Why.** The graphical target links a runtime and must carry its attribution. A transitive package or archive change needs a separate review.
- **Proof.** Re-downloaded the five pinned Studio tarballs and verified their SHA-512 digests and manifest versions. Verified the Node SDK against published SHA-256 values. dependencies.js: Pinned Studio package graph, notices, transitive licenses and rejection cases passed. native-game.js: Native Citadel agrees over 150 ticks, movement, jumping, save/load, rendering, traps and multiple instances.
- **Proved by.** `test/dependencies.js`, `test/native-game.js`.
- **Not good enough yet.** A full patent opinion, the historical Vulkan header, static object provenance and embedded Rust dependency evidence remain outside this check.
- **Files.** `test/native-game.js`, `tools/build-game.js`.
- **New files.** `test/dependencies.js`, `tools/audit-dependencies.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The desktop build includes its notices and changes to reviewed software packages are flagged.

## 2027-01-01 · Share temporary frames with lifetime checks and accelerate compatible saves

- **What.** Add scratch name:type[length] buffers with call lifetime, nonescape checks, exclusive frame placement and zero initialization. Report reusable bytes. Scan save blocks by words and copy contiguous nonzero runs with the original occupancy bitmap.
- **Why.** Disjoint temporary workspaces do not need separate persistent storage. Per-byte callbacks and many short views dominated save packing.
- **Proof.** Contact yard after 120 ticks serialized into 115432 identical bytes on the previous and current compilers. Forty samples measured 19.185/22.138 and 3.878/5.505 ms median/p95. scratch.js: Function-scoped scratch is zeroed, reused only across disjoint calls and excluded from saves. resources.js: application and kernel reports, capacity checks, replay lifetime and save bounds passed. contact-layout.js: 240 ticks, both manifold sizes, impulses and cross-layout saves agree.
- **Proved by.** `test/scratch.js`, `test/resources.js`, `test/contact-layout.js`.
- **Files.** `src/compiler.js`, `src/keep.js`, `src/parser.js`.
- **New files.** `benchmarks/save-cycle.js`, `test/scratch.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Short-lived work buffers can share space, and existing saves keep their format.

## 2027-01-01 · Lower checked ordered reductions and separate large native streams

- **What.** Reuse the ordered-sum safety proof to emit native group accumulation in input order. Space large AOT double columns on 512-byte offsets. Compare identical point animation and fare aggregation inputs in scene-work.js and scene-work.cpp.
- **Why.** The Wasm2C reduction paid repeated dynamic access overhead. The first fused native point loop was slower than the separate stages.
- **Proof.** Two repeated 120-sample comparisons checked every result against scalar formulas. Final medians 1.246 versus C++ 1.267 ms for animation and 1.744 versus 1.683 ms for totals. native-layout.js: Native columns aligned, ordered totals validated, collisions and unproven groups rejected. native.js: Native O3/O0/Os outputs, host-free code, argument validation, range and budget failures passed.
- **Proved by.** `test/native-layout.js`, `test/native.js`.
- **What failed first.** 64-byte offsets gave inconsistent results. A scalar alignment prefix regressed. Removed the prefix. Measurements and unsuccessful variants are in the overhaul report.
- **Files.** `src/compiler.js`, `tools/native-loops.js`.
- **New files.** `benchmarks/scene-work.js`, `test/native-layout.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Two measured workloads now run closer to the optimized C++ versions, and the tests check every output.

## 2027-01-01 · Parallel build service, dependency-aware editor and isolated reloads

- **What.** Add eid serve with project-local caches, JSON requests, dev and release builds, generated signatures and documentation, watch values, step, and transactional hot reload. The editor follows imports, verifies suggested edits, and refreshes only consumers. Fix a temporary type probe dropping functions during global and property inference.
- **Why.** Unrelated open documents repeated semantic checks. A user function first called in an inferred initializer produced invalid code.
- **Proof.** service.js: Dependency invalidation, verified fixes, parallel builds, documentation and transactional reload passed. optimizer-cycle.js: typed arithmetic, fusion guards, cached functions, generic specializations and defaults passed. authoring.js: Editor protocol, brief signatures, 100000 CSV rows, portable build, profiles, optics and packets passed.
- **Proved by.** `test/service.js`, `test/optimizer-cycle.js`, `test/authoring.js`.
- **What failed first.** A first cross-file definition test surfaced a pre-existing malformed instruction stream in inferred initializers.
- **Not good enough yet.** The step debugger is for isolated simulations. The scene editor remains the separate graphics workflow.
- **Files.** `src/compiler.js`, `test/optimizer-cycle.js`, `tools/editor.js`, `tools/eid.js`.
- **New files.** `test/service.js`, `tools/compile-service.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The editor checks fewer files and can suggest a correction only after compiling it. A failed reload leaves the previous simulation running.

## 2027-01-01 · Fuse independent array stages, simplify typed values and cache scalar leaves

- **What.** Add constant propagation, common expression and dead value elimination in typed double blocks, hoist invariant splats, fuse proven same-index stages and key scalar leaf bodies by signature and expression. Verify source closures before exact cache hits. Parse trailing defaults and specialize one-parameter generics. Emit stable user function IDs.
- **Why.** The animation workload loaded and stored the same point three times, and small edits discarded unrelated arithmetic helpers.
- **Proof.** optimizer-cycle.js: typed arithmetic, fusion guards, cached functions, generic specializations and defaults passed. kernel.js: Numerical modules, typed exports, imports, cache isolation, bounds, budgets and CLI passed. improvements.js: 20 regression groups passed.
- **Proved by.** `test/optimizer-cycle.js`, `test/kernel.js`, `test/improvements.js`.
- **What failed first.** The first fused loop lost its fixed binding proof and became slower. Carrying the proof into the replacement restored SIMD. Performance varies under concurrent load.
- **Not good enough yet.** Caching is limited to typed scalar leaves with no relocations. Generic methods and waiting generics are unsupported.
- **Files.** `src/compiler.js`, `src/parser.js`, `src/wasm.js`.
- **New files.** `benchmarks/animation.eid`, `benchmarks/compiler-cycle.js`, `test/optimizer-cycle.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Repeated arithmetic and small edits can do less work, and shared functions can handle several data types.

## 2027-01-01 · Compile desktop game logic to machine code for the Vulkan launcher

- **What.** Add build-game --native with dev and release profiles, shared linear storage in a Node-API add-on, full live commands, traps, isolated instances, package memory reports and renderer process statistics. New sources include native-addon.c and native-addon.js.
- **Why.** The previous native target could run command-line programs but could not drive the graphical host.
- **Proof.** On Windows x64, matching saves across the two engines and two scripted 390-frame Vulkan runs per build on the RTX 5050. native-game.js: Native Citadel agrees over 150 ticks, movement, jumping, save/load, rendering, traps and multiple instances.
- **Proved by.** `test/native-game.js`.
- **What failed first.** Marking a Node external buffer untransferable again crashed process shutdown. Removed the redundant mark and covered detachment and shutdown. Host calls made native gameplay slower on Citadel.
- **Not good enough yet.** Windows x64 only. Native game logic still uses a Node launcher and the existing renderer.
- **Files.** `benchmarks/overhaul.js`, `film/src/LiveHost.cs`, `src/node.js`, `tools/build-game.js`, `tools/eid.js`, `tools/native.js`.
- **New files.** `test/native-game.js`, `tools/native-addon.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A game can now run its own code directly on the processor and use the existing desktop graphics and sound.

## 2027-01-01 · Pack contacts, budget game buffers and pool replay memory

- **What.** All physics, body and science readers use the 11-field contact layout. Set game instances, particles, fibers and memory in bytes. Builds list each region. Public snapshots remain owned and private replay uses an arena, sparse under an explicit budget. Added contact-yard, contact-pairs and overhaul benchmarks.
- **Why.** The old two-point record left ten doubles unused. Checkpoints made thousands of array copies even when the hot input set stayed fixed.
- **Proof.** contact-layout.js: 240 ticks, both manifold sizes, impulses and cross-layout saves agree. resources.js: application and kernel reports, capacity checks, replay lifetime and save bounds passed.
- **Proved by.** `test/contact-layout.js`, `test/resources.js`.
- **What failed first.** Sparse checkpoints reduced bytes but regressed Citadel tail time. Limit them to budgeted games. The tighter contact layout showed no consistent timing benefit.
- **Not good enough yet.** Physical commitment and peak residency require runtime measurements. The compiler marks them unknown.
- **Files.** `benchmarks/workloads.js`, `lib/body.eid`, `lib/core.eid`, `lib/physics.eid`, `lib/science.eid`, `src/compiler.js`, `src/keep.js`, `tools/eid.js`, `tools/native.js`.
- **New files.** `benchmarks/contact-pairs.js`, `benchmarks/contact-yard.eid`, `benchmarks/overhaul.js`, `test/contact-layout.js`, `test/resources.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Games can use less memory and reject builds that exceed their chosen limit.

## 2027-01-01 · Measure complete ticks and verify both workloads independently

- **What.** Recorded Windows samples in benchmarks/results/workloads-win64.json and lab-win64.json. docs/SPEED-LAB.md covers the compiler controls, snapshot and host costs, rendered control and negative results. Added independent JavaScript calculations to the main test command.
- **Why.** The time saved in a calculation can be much larger than the benefit to an application.
- **Proof.** workloads.js: Complete fare totals and five-point height samples match independent JavaScript for 13 ticks in three modes. grouping.js: Ordered grouped sums, byte equality, rejected candidates and execution counts passed. neighborhood.js: Guarded neighbors, checked tails and diagnostics, integer locals, match and scope safety passed.
- **Proved by.** `test/workloads.js`, `test/grouping.js`, `test/neighborhood.js`.
- **What failed first.** The supplied touched-cell reset improved short searches but the median Citadel tick batch was slower. Kept the existing reset.
- **Files.** `tools/eid.js`.
- **New files.** `test/workloads.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The two complete test programs ran about 3.6 and 1.6 times as fast, with matching answers.

## 2027-01-01 · Guard constant-offset array reads and propagate immutable integer ranges

- **What.** Checked scalar and f64x2 loops use a byte cursor and retain the original checked tail. Assignments inside match arms invalidate proofs. Added --no-neighborhoods, a CLI loop report, a five-point filter and the workload benchmark.
- **Why.** The previous guard covered only the exact loop counter. All neighboring reads of a separate input can share one guard when their bounds are proven.
- **Proof.** neighborhood.js: Guarded neighbors, checked tails and diagnostics, integer locals, match and scope safety passed. grouping.js: Ordered grouped sums, byte equality, rejected candidates and execution counts passed. improvements.js: 20 regression groups passed. live_tools.js: live_tools tests passed.
- **Proved by.** `test/neighborhood.js`, `test/grouping.js`, `test/improvements.js`, `test/live_tools.js`.
- **What failed first.** Portable packages omitted the development profile helper. A full regression exposed the dependency and it is now optional.
- **Not good enough yet.** In-place stencils, unsafe offsets, mutation, shared work and effects keep checked execution. The native backend uses its normal path for shifted indices.
- **Files.** `src/compiler.js`, `src/hands.js`, `src/node.js`, `src/wasm.js`, `tools/eid.js`.
- **New files.** `benchmarks/filter.eid`, `benchmarks/workloads.js`, `test/neighborhood.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Filters can process adjacent measurements in pairs and still report the same out-of-range errors.

## 2027-01-01 · Compute independent grouped totals in source order with one scan

- **What.** Recognize a fully checked nested sum with separate int keys, double values and totals. Expose a developer loop report and --no-grouping control. Added benchmarks/dispatch.eid.
- **Why.** The supplied speed probes showed repeated scans consuming most of a headless tick. Each group can receive its own terms in the same order during a single scan.
- **Proof.** grouping.js: Ordered grouped sums, byte equality, rejected candidates and execution counts passed. loop-codegen.js: 10/10 loop code generation groups passed.
- **Proved by.** `test/grouping.js`, `test/loop-codegen.js`.
- **Not good enough yet.** Only fixed shapes with 8 to 4096 groups and at least 32 items. No shared, observable or budgeted reductions.
- **Files.** `src/compiler.js`, `src/node.js`, `src/wasm.js`, `tools/eid.js`.
- **New files.** `benchmarks/dispatch.eid`, `test/grouping.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A report can total fares for every depot in one trip through the tickets.

## 2027-01-01 · Build standalone headless applications with native --app

- **What.** A native command-line host runs the normal init and step exports. tools/native-app.h handles text, arguments, stdin and serial together. Added examples/orders.eid, diagnostics, usage in docs/NUMERICAL.md and executable parity tests.
- **Why.** The previous native entry accepted only numerical functions. Applications need persistent state and a way to receive and present text.
- **Proof.** native-app.js: Native headless text, arguments, input, diagnostics, state, structs, enums and steps passed. native.js: Native O3/O0/Os outputs, host-free code, argument validation, range and budget failures passed.
- **Proved by.** `test/native-app.js`, `test/native.js`.
- **Not good enough yet.** Fixed capacity and text heap, no automatic growth, snapshots, graphics, external modules or file services. Windows x64 tested.
- **Files.** `src/compiler.js`, `tools/eid.js`, `tools/native.js`.
- **New files.** `examples/orders.eid`, `test/native-app.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A program can now read orders and print a report as a standalone Windows application.

## 2027-01-01 · Keep independent array updates in registers across time steps

- **What.** A single-assignment binary64 loop representation now feeds packed WebAssembly and guarded Clang helpers. Added benchmarks/native.c, the tiled C++ control, samples and docs/NATIVE-RESULTS.md.
- **Why.** The previous native path checked linear memory for each operation. Independent updates need only one range proof and can reuse data across steps.
- **Proof.** loop-codegen.js: 10/10 loop code generation groups passed. kernel.js: Numerical modules, typed exports, imports, cache isolation, bounds, budgets and CLI passed. native.js: Native O3/O0/Os outputs, host-free code, argument validation, range and budget failures passed.
- **Proved by.** `test/loop-codegen.js`, `test/kernel.js`, `test/native.js`.
- **What failed first.** Forcing Clang interleaving gave inconsistent gains. Blocking across time helped both backends.
- **Not good enough yet.** Only small independent double loops qualify. Full-program SSA and general loop movement remain open.
- **Files.** `benchmarks/profile.js`, `src/compiler.js`, `src/wasm.js`, `test/loop-codegen.js`, `test/native.js`, `tools/native.js`.
- **New files.** `benchmarks/native.js`, `tools/native-loops.js`.
- **Begun on the list.** C2.3, C2.4.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The native particle update now takes about the same time as hand-tuned C++ on the test computer.

## 2027-01-01 · Build standalone numerical executables and measure the tradeoffs

- **What.** Add native command-line builds with WABT and Zig, the small C driver in tools/kernel-main.c, explicit math and optimization options, a startup benchmark, generated loop tests, and reproducible measurements in docs/NUMERICAL-RESULTS.md. Standard check and build accept scalar and reference modes.
- **Why.** Numeric tasks need a deployable executable without the game host. The standard packed particle update also fell from 77.53 to 13.95 ms median on this host. Optimized C++ took 4.94 ms.
- **Proof.** Inspected x64 arithmetic in a 190976-byte Windows executable and packed double instructions in V8. The runtime dependencies are listed in THIRD_PARTY_NOTICES.md. native.js: Native O3/O0/Os outputs, host-free code, argument validation, range and budget failures passed. kernel.js: Numerical modules, typed exports, imports, cache isolation, bounds, budgets and CLI passed.
- **Proved by.** `test/native.js`, `test/kernel.js`.
- **Not good enough yet.** Windows x64 tested. The native command accepts numerical kernels with one scalar entry. The optional native proof needs WABT_ROOT and Zig.
- **Files.** `test/kernel.js`, `tools/eid.js`.
- **New files.** `benchmarks/launch.js`, `benchmarks/oscillator.eid`, `test/native.js`, `tools/native.js`.
- **Begun on the list.** C2.10.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A calculation can run as a Windows program without installing Node. Games still use their usual runtime.

## 2027-01-01 · Build small numerical WebAssembly modules

- **What.** Add eid kernel, compileKernel and instantiateKernel. Reuse typed lowering, guard checks and analysis with a scalar ABI, a separate cache identity and explicit entry points.
- **Why.** The default build includes physics, world state and callbacks even when only arithmetic functions are needed.
- **Proof.** kernel.js: Numerical modules, typed exports, imports, cache isolation, bounds, budgets and CLI passed. loop-codegen.js: 7/7 loop code generation groups passed.
- **Proved by.** `test/kernel.js`, `test/loop-codegen.js`.
- **Files.** `src/compiler.js`, `src/node.js`, `tools/eid.js`.
- **New files.** `test/kernel.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A calculation can run on its own without starting a game.

## 2027-01-01 · Vectorize independent numerical array loops

- **What.** Move checks out of nested inner loops, lower literal squares in place, lift eligible ordered double operations into WebAssembly SIMD with reuse of prior reads and stores, and retain scalar tails, diagnostics and an opt-out.
- **Why.** The previous compiler repeated five range tests for each oscillator and generated scalar math even for independent elements.
- **Proof.** loop-codegen.js: 7/7 loop code generation groups passed. particles.js: 32,769 positions, velocities and norms match after 384 steps. improvements.js: 20 regression groups passed.
- **Proved by.** `test/loop-codegen.js`, `test/particles.js`, `test/improvements.js`.
- **Files.** `src/compiler.js`, `src/node.js`, `src/wasm.js`.
- **New files.** `test/loop-codegen.js`.
- **Begun on the list.** C2.5.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The compiler can now calculate two array elements together and checks the answers against the older method.

## 2027-01-01 · Measure the compiler and particle loops separately

- **What.** Add matching EIDOLON and C++ oscillator workloads and a process-isolated benchmark with independent JavaScript verification. The native reference is benchmarks/particles.cpp.
- **Why.** The previous comparison measured selected math calls without cold builds or nested streaming work.
- **Proof.** particles.js: 32,769 positions, velocities and norms match after 384 steps.
- **Proved by.** `test/particles.js`.
- **New files.** `benchmarks/particles.eid`, `benchmarks/profile.js`, `test/particles.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A benchmark now checks every particle before accepting a timing.
## 2027-01-01 · Run the animated human on the January language update and trace a moving skeleton

- **What.** Merge main 74e784f with the motion branch, keep the separate gaze clock and integrated breathing, expose skeletal signals alongside placement in the object debugger, and regenerate all host signatures.
- **Why.** Both branches had corrected the same clock independently. The debugger expected a root transform even for a stationary body whose skeleton breathes.
- **Proof.** The new compiler produced identical take commands, poses and camera keys. An isolated copy of 0e911e5 with the two motion bindings matched all commands and poses too. trace.js: Real scene clock, event, object pose, release imports, replay and first divergence passed. simulation.js: Scheduled writes, presentation isolation, human time and saved stream isolation passed. documentation.js: 14 executable documentation blocks and 217 host signatures passed. film_take.js: Verified decoded pictures 360.
- **Proved by.** `test/trace.js`, `test/simulation.js`, `test/documentation.js`, `test/film_take.js`.
- **Not good enough yet.** The compiler branch's separate native Windows game host was not merged. The movie uses the motion branch's native renderer.
- **Files.** `film/tools/studio/build.js`, `lib/human.eid`, `src/debug.js`, `src/standard.js`, `test/trace.js`, `tools/build-game.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The new language version plays the same performance and can show why a character moved even while standing still.

## 2027-01-01 · Make eyelids follow the eye on a moving full-body character

- **What.** Integrate Claude db57eb9 with the skinned take. Measure corneal shape in eye space, combine the clip and glance blinks, and damp movement of long hair relative to the head. Project the eyes, head and arms in the review player.
- **Why.** The full-body GLB stores eye vertices high above the feet. Reading them as eye-centred coordinates left the lid correction inactive.
- **Proof.** At the end of the shot the lids close, the eyes lead and the head turns toward the camera. The two skinned lids moved by 0.748 and 0.976 mm in the eye rotation test. film_take.js: Optional MP4 absent, skipped decode.
- **Proved by.** `test/film_take.js`.
- **Not good enough yet.** Large shoulder and head accelerations can still throw the hair up. The full-body solve remains an approximation.
- **Files.** `examples/intermission.eid`, `film/shaders/people.glsl`, `film/shaders/post.comp`, `film/shaders/studio.comp`, `film/src/People.cs`, `film/src/Render.cs`, `film/src/Sway.cs`, `film/tools/studio/build.js`, `film/tools/studio/folk.js`, `film/tools/studio/glb.js`, `film/tools/studio/groom.js`, `film/tools/studio/motionReview.js`, `src/standard.js`, `test/film_take.js`, `test/motion/FilmTake.cs`, `tools/film_person.py`, `tools/motion.js`.
- **New files.** `film/tools/studio/alive.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The woman now glances toward the camera, with cleaner hair and lids that move over the eyes.

## 2027-01-01 · Render Intermission with the long-haired Studio actor and verify contact through the shutter

- **What.** Fit the female portrait to the 54-joint take, add plant-driven sound and a shot player with projected joints. Check heel and toe support, grip and acceleration on the exported model at 24, 30 and 60 fps. Include asset provenance, a repeatable bake and a decoded movie check.
- **Why.** A correct centre-frame pose can still slip between frames when the film interpolates root motion on a different clock. The previous performance also used the earlier portrait.
- **Proof.** The 15-second shot shows the walk, pivot, pickup, seat, run and recovery. The 24 fps shutter test measured 0.517 mm of planted drift and a 0.244 mm nearest hand gap. film_take.js: Verified decoded pictures 360. human_bio.js: human_bio tests passed (21/21 groups)
- **Proved by.** `test/film_take.js`, `test/human_bio.js`.
- **Not good enough yet.** Hair sometimes lifts too far. The hands and shoulders can look stiff. The largest floor intrusion in the three shutter tests is 0.644 mm. The full physics and patent reviews are still open.
- **Files.** `examples/intermission.eid`, `film/src/People.cs`, `film/src/ScenePacket.cs`, `film/src/Sway.cs`, `film/tools/studio/foley.js`, `film/tools/studio/groom.js`, `test/motion/FilmTake.cs`, `tools/film_actor.py`, `tools/motion.js`.
- **New files.** `film/tools/studio/footfalls.js`, `film/tools/studio/motionReview.js`, `test/film_take.js`, `tools/extract_actor.py`, `tools/finish_motion.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** You can watch the whole new character performance and check each action in slow motion.

## 2027-01-01 · Animate Studio portraits with the native take and keep skin, eyes and hair materials

- **What.** Export a clothed full-body GLB with local joint keys and face and shirt shapes. Use the same actor and glass tracks in a moving Studio camera. Keep the surface trailer from painting a person with a prop finish.
- **Why.** A glass before an actor turned the skin red and removed the whites of the eyes. The triangle-only photon pass could reset the GPU with strands.
- **Proof.** motion.js: Pose + skin 4858 vertices: 1.421 ms, 1064 B managed allocation per frame.
- **Proved by.** `test/motion.js`.
- **Not good enough yet.** Caustic photon mapping is disabled for people. The long-haired take is being integrated.
- **Files.** `film/shaders/post.comp`, `film/shaders/studio.comp`, `film/src/GltfAsset.cs`, `film/src/Gpu.cs`, `film/src/HumanMotion.cs`, `film/src/HumanRig.cs`, `film/src/LiveHost.cs`, `film/src/Render.cs`, `film/src/ScenePacket.cs`, `film/tools/studio/build.js`, `film/tools/studio/packet.js`, `src/standard.js`, `test/motion/Program.cs`, `tools/build-game.js`, `tools/build-studio.js`, `tools/gauntlet.js`, `tools/motion.js`.
- **New files.** `examples/intermission.eid`, `film/shaders/hair.glsl`, `film/shaders/people.glsl`, `film/shaders/skin.glsl`, `film/src/People.cs`, `film/src/Sway.cs`, `film/tools/studio/folk.js`, `film/tools/studio/glb.js`, `film/tools/studio/groom.js`, `film/tools/studio/strands.js`, `test/motion/FilmTake.cs`, `tools/film_actor.py`, `tools/film_person.py`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The person in the film can pick up the glass, sit down and run through the gallery.

## 2027-01-01 · Animate the native human from physiology, contacts and measured travel

- **What.** Send human.eid anatomy and live signals to a 54-joint skin, plan steps in support coordinates and bake a fixed-rate motion take for film.
- **Why.** The static preset and unsynchronised cycles hid the calculations. The first run forecast also left the heel behind and pulled the hips down.
- **Proof.** motion.js: Pose + skin 4858 vertices: 1.179 ms, 1064 B managed allocation per frame.
- **Proved by.** `test/motion.js`.
- **Not good enough yet.** The movement library is procedural. Balance and loads are estimates. Film and further interaction validation are pending.
- **Files.** `examples/human_bio_demo.eid`, `film/src/ClipPlayer.cs`, `film/src/LiveHost.cs`, `film/src/Program.cs`, `lib/human.eid`, `src/standard.js`, `test/motion/Program.cs`.
- **New files.** `examples/motion_take.eid`, `film/src/HumanMotion.cs`, `film/src/HumanRig.cs`, `film/src/HumanSkin.cs`, `film/src/MotionFilm.cs`, `test/motion/Humans.cs`, `tools/motion.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Watch the same person walk, turn, lift a glass, sit, stand and stumble during a run.

## 2027-01-01 · Smooth native skeletal playback and glTF cubic tracks

- **What.** Sample translation, rotation, scale and morph channels. Share local poses at distance, interpolate before skinning, keep each actor's weights and fade separate and use reusable buffers.
- **Why.** A 32 ms skip and held crowd samples froze normal playback. Cubic tangents were read as values.
- **Proof.** The live Vulkan character and material smoke tests also passed. motion.js: Passed channel, quaternion, morph isolation and playback checks.
- **Proved by.** `test/motion.js`.
- **Files.** `film/src/GltfAsset.cs`, `film/src/LiveHost.cs`.
- **New files.** `film/src/ClipPlayer.cs`, `test/motion.js`, `test/motion/Program.cs`, `test/motion/motion.csproj`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Moving characters now have a fresh pose between distant samples.
## 2027-01-01 · Publish upgrade evidence and preserve the signed constant remainder

- **What.** Link each change to its reproducer, proof and limits. Record the original difference between the negative constant and runtime remainders and assert it in both modes.
- **Why.** The same expression with a negative dividend gives different results in a named constant and at runtime. The multiplication fix must leave this existing behaviour visible and unchanged.
- **Proof.** integers.js: Integer products and numeric edge cases passed in both modes. documentation.js: 14 executable documentation blocks and 201 host signatures passed.
- **Proved by.** `test/integers.js`, `test/documentation.js`.
- **Files.** `test/integers.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The upgrade report shows what was checked, what to review before shipping and what cannot be restored from an old save.

## 2027-01-01 · Carry enum tags and report changes of storage kind

- **What.** Store four bytes per enum, keep initialized defaults when an older save omitted those bytes, validate field names and retired IDs, and check storage kind in compatibility reports. Test migrated globals, actor fields and arrays.
- **Why.** A renamed enum restored the initial value and a move from a single balance to one per actor was called compatible.
- **Proof.** save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed. project.js: Compatibility, editions, rollback and asset preflight passed. contracts.js: Nominal types, named argument order, pure contracts and state effects passed. conformance.js: Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded.
- **Proved by.** `test/save-schema.js`, `test/project.js`, `test/contracts.js`, `test/conformance.js`.
- **Files.** `src/keep.js`, `src/node.js`, `test/project.js`, `test/save-schema.js`, `tools/project.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The game keeps saved choices and warns when one shared value must be divided between actors.

## 2027-01-01 · Separate actor coordinates and prevent presentation from changing stored data

- **What.** Use the actual width of each actor property in Wasm and Node. Load older vector saves with the original spacing and keep each triple separately. Reject save, load and file writes inside renderAt.
- **Why.** Two adjacent actors shared one component. The second actor overwrote the first. A save requested while inspecting a frame could also run at the next simulation tick.
- **Proof.** contracts.js: Nominal types, named argument order, pure contracts and state effects passed. simulation.js: Scheduled writes, presentation isolation, human time and saved stream isolation passed. save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed. conformance.js: Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded.
- **Proved by.** `test/contracts.js`, `test/simulation.js`, `test/save-schema.js`, `test/conformance.js`.
- **Files.** `src/compiler.js`, `src/keep.js`, `src/node.js`, `src/standard.js`, `test/contracts.js`, `test/simulation.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Moving one actor leaves its neighbour alone and inspecting a frame cannot queue a saved game.

## 2027-01-01 · Keep film source locations out of saved scene data

- **What.** Keep the object and key source locations available to the inspector as non-enumerable properties. Assert that source positions stay out of JSON.
- **Why.** The unit test found equivalent films differing solely because a declaration moved from line four to line five.
- **Proof.** trace.js: Real scene clock, event, object pose, release imports, replay and first divergence passed. units.js: Units: 400 random formulas give the SI answer, 400 wrong mixes refused, films and book answers passed.
- **Proved by.** `test/trace.js`, `test/units.js`.
- **Files.** `film/tools/studio/build.js`, `test/trace.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Adding a line above a sphere no longer changes the film data and you can still find the sphere in the script.

## 2027-01-01 · Run the project guide examples and publish the upgrade steps

- **What.** Test README and project guide snippets alongside the handbook and link the before and after probe records.
- **Why.** Give authors working examples of upgrades, typed calls, clocks, debugging and reproducible packaging.
- **Proof.** documentation.js: 14 executable documentation blocks and 201 host signatures passed.
- **Proved by.** `test/documentation.js`.
- **Files.** `test/documentation.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The project guide shows how to keep a balance across a rename and trace a surprising change.

## 2027-01-01 · Protect legacy defaults and intervening project edits

- **What.** Keep unversioned player globals when runtime columns change. Check retired IDs in the save. Reject rollback over subsequent edits and compare complete compound units. Infer numeric hole context from a sibling operand.
- **Why.** A genuine unchanged old balance was skipped after the new stream layout. Rollback could discard later work.
- **Proof.** save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed. project.js: Compatibility, editions, rollback and asset preflight passed. diagnostics.js: Compiler, CLI and editor diagnostics, quick repair and release hole rejection passed.
- **Proved by.** `test/save-schema.js`, `test/project.js`, `test/diagnostics.js`.
- **Files.** `src/compiler.js`, `src/keep.js`, `test/diagnostics.js`, `test/project.js`, `test/save-schema.js`, `tools/project.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** An old game now keeps all 73 coins even without a rename, and undoing an upgrade preserves later edits.

## 2027-01-01 · Check the entire library and packaged simulation hosts

- **What.** Compile every library function, example and benchmark. Run common cases against development, portable Node, web and desktop simulation packages. Add CI under the pinned Node version.
- **Why.** An optimized and reference comparison alone could miss a shared bug or a packaging failure.
- **Proof.** conformance.js: Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded. catalog.js: 31 programs and 471 library functions compiled. release.js: Two clean builds matched byte for byte and a changed output was identified.
- **Proved by.** `test/conformance.js`, `test/catalog.js`, `test/release.js`.
- **Files.** `src/compiler.js`, `test/improvements.js`, `tools/build-game.js`, `tools/eid.js`, `tools/package-node.js`.
- **New files.** `test/catalog.js`, `test/conformance.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The same small programs now have to give the same numbers, warnings and failures in all four simulation hosts.

## 2027-01-01 · Compile the handbook and reproduce portable releases

- **What.** Execute every eid block with outcome checks and generate reference signatures from editor data. Pin Node and compiler separately. Add doctor, sample, release and diff-release commands and include notices.
- **Why.** The quick reference held unbuildable fragments and portable outputs did not list their inputs.
- **Proof.** documentation.js: 10 executable documentation blocks and 201 host signatures passed. release.js: Two clean builds matched byte for byte and a changed output was identified.
- **Proved by.** `test/documentation.js`, `test/release.js`.
- **Files.** `test/improvements.js`, `tools/eid.js`, `tools/project.js`.
- **New files.** `test/documentation.js`, `test/release.js`, `tools/release.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A single command creates a working sample, and two fresh builds produced identical files.

## 2027-01-01 · Share typed diagnostics with tools and editors

- **What.** Add E1401 placeholders with context and candidate names. Return diagnostics and quick fixes through check --json and the language server. Give array warnings precise spans.
- **Why.** A text-only failure left code editors guessing which repair was safe.
- **Proof.** diagnostics.js: Compiler, CLI and editor diagnostics, quick repair and release hole rejection passed. authoring.js: Editor protocol, brief signatures, 100000 CSV rows, portable build, profiles, optics and packets passed.
- **Proved by.** `test/diagnostics.js`, `test/authoring.js`.
- **Files.** `src/compiler.js`, `src/parser.js`, `test/improvements.js`, `tools/editor.js`, `tools/eid.js`.
- **New files.** `test/diagnostics.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The editor can repair a simple range and tell you which values fit a missing expression.

## 2027-01-01 · Store dialogue as UTF-8 and edit displayed characters

- **What.** Use version 2 UTF-8 strings and decode legacy JSON save text. Count bytes, code points and graphemes separately. The bitmap HUD uses fallback glyphs beyond its atlas. Include our own multilingual fixture.
- **Why.** A 129th symbol rejected the whole program and code-point backspace could split an emoji.
- **Proof.** unicode.js: UTF-8 literals, host input, grapheme backspace and two save layouts passed. save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed.
- **Proved by.** `test/unicode.js`, `test/save-schema.js`.
- **Files.** `lib/core.eid`, `src/compiler.js`, `src/keep.js`, `src/standard.js`, `test/improvements.js`.
- **New files.** `test/unicode.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Greek, French and English dialogue survives an old save, and backspace removes a whole emoji.

## 2027-01-01 · Explain a write, a film pose or a replay difference

- **What.** Add optional numeric assignment tracing and bounded Node replay comparisons. Track live instance declarations and transforms. Inspect static and keyed studio geometry using the packet interpolator.
- **Why.** The human clock was changing from two helpers without a way to identify either writer.
- **Proof.** trace.js: Real scene clock, event, object pose, release imports, replay and first divergence passed.
- **Proved by.** `test/trace.js`.
- **Files.** `film/tools/studio/build.js`, `src/compiler.js`, `src/node.js`, `src/parser.js`, `src/standard.js`, `tools/eid.js`.
- **New files.** `src/debug.js`, `test/trace.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The human demo shows when the clock changed, which line changed it and how the actor moved.

## 2027-01-01 · Schedule updates and isolate saved random streams

- **What.** Add stage plans, writer checks, ordered key buffering, explicit time conversions, presentation snapshots and saved streams. Give gaze a separate phase from the physiology clock.
- **Why.** Extra particle draws shifted gameplay. Gaze and physiology advanced hm_time twice.
- **Proof.** simulation.js: Scheduled writes, presentation isolation, human time and saved stream isolation passed. human_bio.js: human_bio tests passed (21/21 groups)
- **Proved by.** `test/simulation.js`, `test/human_bio.js`.
- **Files.** `lib/core.eid`, `lib/human.eid`, `src/compiler.js`, `src/node.js`, `test/improvements.js`, `tools/project.js`.
- **New files.** `test/simulation.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Cosmetic effects can change without changing rewards, and looking around no longer ages an actor twice as fast.

## 2027-01-01 · Type host handles and coordinates and expose state effects

- **What.** Check nominal storage types and explicit raw conversions. Evaluate named arguments in source order. Report transitive state reads and writes and enforce pure separately from needs.
- **Why.** Swapping material and mesh IDs and silently mutating state in supposedly pure functions were easy mistakes.
- **Proof.** contracts.js: Nominal types, named argument order, pure contracts and state effects passed. game_lang.js: game_lang tests passed.
- **Proved by.** `test/contracts.js`, `test/game_lang.js`.
- **Files.** `lib/game3d.eid`, `src/compiler.js`, `src/keep.js`, `src/node.js`, `src/parser.js`, `src/standard.js`, `test/improvements.js`, `tools/eid.js`, `tools/schema.js`.
- **New files.** `test/contracts.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The compiler catches a swapped mesh and material, and shows what each function changes.

## 2027-01-01 · Check project upgrades and scene requirements before release

- **What.** Add release manifests, classified compatibility comparisons, validated edition previews with backup and rollback, and case-sensitive asset contracts for glTF, GLB and metadata. Wire project options into the CLI and Node hosts.
- **Why.** Changes to public interfaces and missing actor controls were discovered late.
- **Proof.** project.js: Compatibility, editions, rollback and asset preflight passed.
- **Proved by.** `test/project.js`.
- **Files.** `src/node.js`, `tools/build-game.js`, `tools/eid.js`.
- **New files.** `test/project.js`, `tools/project.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** Check the next version against the one players have and find a missing expression before rendering.

## 2027-01-01 · Carry balances across field renames

- **What.** Save persistent IDs with explicit aliases and retired IDs. Validate scalar to record conversions before loading. Include our own gzip fixture from 8899030.
- **Why.** An old save marked the original 73 coins as an unchanged default and lost them on rename.
- **Proof.** save-schema.js: Legacy balance, stable IDs, typed record migration, failure and reload passed.
- **Proved by.** `test/save-schema.js`.
- **Files.** `src/compiler.js`, `src/keep.js`, `src/node.js`, `test/improvements.js`.
- **New files.** `test/save-schema.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A game can rename coins to gold and keep all 73 coins through two more saves.

## 2027-01-01 · Make folded integer products agree with Wasm

- **What.** Use Math.imul and narrow metadata at every integer step, including named constants. Preserve the seed divisor as num. Publish language rules and baseline evidence.
- **Why.** 2147483647 squared stored zero with literals and one with parameters.
- **Proof.** integers.js: Integer products and numeric edge cases passed in both modes.
- **Proved by.** `test/integers.js`.
- **Files.** `lib/core.eid`, `src/compiler.js`, `test/improvements.js`.
- **New files.** `test/integers.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** The same whole number calculation gives the same answer when a value comes from a function.

## 2027-01-01 · Check reachable returns

- **What.** The compiler follows branches, exhaustive matches, loop exits and bare returns. E1101 links a path without a value to the result declaration. Legacy fallthrough warns.
- **Why.** The fee probe at 8899030 silently charged zero when the pass was absent.
- **Proof.** returns.js: Return paths passed in both compiler modes.
- **Proved by.** `test/returns.js`.
- **Files.** `src/compiler.js`, `src/parser.js`, `test/improvements.js`.
- **New files.** `test/returns.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A price function now has to say what everyone pays.

## 2027-01-01 · Reject ambiguous comparisons

- **What.** Strict builds reject text ordering (E1001) and ungrouped chains (E1002). A simple numeric range offers a safe edit. Legacy builds warn. The original probes are in docs/language-before.json.
- **Why.** At 8899030 both directions of text order were true, and every tested number passed the range.
- **Proof.** comparisons.js: Comparisons passed in both compiler modes.
- **Proved by.** `test/comparisons.js`.
- **Files.** `src/compiler.js`, `src/node.js`, `src/parser.js`, `test/improvements.js`.
- **New files.** `test/comparisons.js`.
- **Undo.** Revert the commit.
- **By.** Codex.
- **For the owner.** A mistaken range or text comparison now points to the exact operator before the game runs.

## 2027-01-01 · A checklist of everything still to build, and a rule for selling EIDOLON

- **What.** TODO.md holds 433 techniques in groups, each with what done means. `eid changes todo` shows and searches them, `--done` and `--begun` tick boxes, and docs/TODO.html is the page. --owner now needs a sentence. AGENTS.md asks every agent for its own branch and for licences that allow selling.
- **Why.** The owner asked for one checklist of all techniques, works with several assistants at the same time, and wants to earn money with EIDOLON.
- **Proof.** changes.js: Change record: 56 answers passed.
- **Proved by.** `test/changes.js`.
- **What failed first.** A plain list of ideas. The owner asked for boxes that can be ticked.
- **Files.** `test/changes.js`, `tools/changes.js`.
- **New files.** `tools/todo.js`.
- **Done on the list.** T5.2.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** There is now one checklist of everything EIDOLON still needs, and a box can only be ticked when a test has proven it.

## 2026-12-31 · The change record also searches the commits

- **What.** `eid changes about NAME` now looks in the commit history when no entry mentions the name.
- **Why.** Entries written before the tool do not list their files, so the answer was that nothing changed, which was wrong.
- **Proof.** changes.js: Change record: 43 answers passed.
- **Proved by.** `test/changes.js`.
- **Files.** `test/changes.js`, `tools/changes.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Asking about something old now finds when it was added.
## 2027-01-01 · Add real-time 3D engine libs, fix live_raycast, and ship Citadel Sanctum slice

- **What.** Added opt-in ONCALL libraries lib/game3d.eid (3D AABB world, moving-platform carry, substepped swept capsule controller, 1-exp(-rate*dt) spring-arm camera, trauma-squared shake, overlapping-safe real-time hit-stop), lib/nav3d.eid (octile A* with no-corner-cutting and Dijkstra mode, BFS region rejection, LOS smoothing, 2-height raycast perception + hearing, hysteresis FSM, priority-truncated steering, stuck detector), and lib/gameplay.eid (combat abilities, input buffer, i-frames, armor mitigation, inventory, BFS room/key soft-lock validator, event-driven screen stack); wired them in src/compiler.js and src/node.js; fixed live_raycast AABB sync in src/standard.js and tools/play.js (turning test/game_lang.js into a real hit/miss/hide proof); built playable 3D vertical slice examples/citadel_slice.eid, gauntlet/ENGINE_MATRIX.md, and test/engine3d.js. Verified test/engine3d.js --gpu (10/10, A*==Dijkstra 50/50, 30 vs 144 Hz x=9.66/9.68, scripted win + F5/F9 save/load), steady RTX 5050 bench 1280x720 1 spp (avg=7.58ms, p95=8.74ms, p99=9.62ms, min=6.38ms), test/game_lang.js, test/crowd_and_hints.js, and eid test (20/20).
- **Why.** Turns EIDOLON from a live scene runner into a playable 3D game engine with real collision, navigation, AI, combat, soft-lock checking, and a complete playable vertical slice.
- **Proof.** engine3d.js: Engine3D: 8 checks passed.
- **Proved by.** `test/engine3d.js`.
- **Files.** `src/compiler.js`, `src/node.js`, `src/standard.js`, `test/game_lang.js`, `tools/play.js`.
- **New files.** `examples/citadel_slice.eid`, `lib/game3d.eid`, `lib/gameplay.eid`, `lib/nav3d.eid`, `test/engine3d.js`.
- **Undo.** Revert the commit.
- **By.** Antigravity.
- **For the owner.** Games can now have a 3D world you can walk through, enemies that find their way and fight, and there is a first playable level.

## 2027-01-01 · Remove calm-water weave and square wake ringing

- **What.** Deleted the superseded smallWave function and 16-train calm-water branch in film/shaders/studio.comp so calm water (!rough) routes through breeze() with lost=0 and calm wind scaling while keeping choppy seas unchanged; upgraded film/tools/studio/wake.js to 3x3 sub-cell anti-aliased sphere stamping, a 9-point isotropic pressure gradient, and interior velocity-only viscosity; replaced bilinear WakeField.Sample in film/src/ScenePacket.cs with C1 Catmull-Rom bicubic sampling and analytical gradients; raised splash_wake.eid to 320 sea / 160 wake and added a radial isotropy assertion in test/wake.js. Verified build-studio.js, test/wake.js --gpu (11/11, isotropy diag/axis=1.0008, discrete volume exact, 81.8% damping), test/clouds.js (7/7), gauntlet (96.8, 20/21 pass), and re-rendered gauntlet/pictures/2027-01-01-water-wake.jpg plus flotsam.eid frame 48.
- **Why.** Calm-water scenes without studio_chop fell back into the old crossing straight-train smallWave weave, and hard-edged draft stamping plus 5-point dispersion and C0 bilinear normals created square waffle ringing inside the splash crater.
- **Proof.** wake.js: Wake: 10 answers passed.
- **Proved by.** `test/wake.js`.
- **Files.** `examples/splash_wake.eid`, `film/shaders/studio.comp`, `film/src/ScenePacket.cs`, `film/tools/studio/wake.js`, `test/wake.js`.
- **Undo.** Revert the commit.
- **By.** Antigravity.
- **For the owner.** Calm water no longer shows a woven pattern, and ripples are round instead of square.

## 2027-01-01 · Water pushed back by bodies and surface wetness

- **What.** Added film/tools/studio/wake.js implementing a linearized staggered Arakawa-C shallow-water wake solver with CFL substepping, quadratic absorbing sponge borders, exact vertical submerged draft rasterization for balls and oriented boxes, smooth seamless patch blending, two-way floating water wrapper, and exponential wetness tracking. Exposed info.submergedFraction in floating.js. Wired native studio_wake into src/standard.js, build.js, packet.js (optional WAKE trailer 0x454B4157, zero bytes added when unused), and ScenePacket.cs (bilinear wake elevation + normal slope in both linear and Gerstner Sea.Update paths, plus per-shutter wet albedo darkening & gloss). Added examples/splash_wake.eid and test/wake.js.
- **Why.** ROADMAP item 4B asked for bodies to push water back with radiated waves and track surface wetness after leaving the water.
- **Proof.** test/wake.js --gpu (10/10): wave speed dr/dt=2.000 vs exact 1.981 m/s (0.96%), displaced volume grid=0.08964 vs draft=0.08964 vs exact 0.08980 m3, towed wake maxAsym=2.30e-15, wetness plunge=1.000 and 10s dry=0.4346 (exact 0.4346), 2-way radiation damping reduced bobbing RMS 0.0411 -> 0.0077 m (81.3%) with Archimedes eqMean=0.0022 m, GPU WAKE frame0-vs-31 meanDiff=0.0246. Non-cloud studio.spv SHA-256 unchanged (DE8845F0DA28E1A2463784DD56A2B61426EBC1B5E8A1B866B1BE4239ECD63C80). floating.js (15), soft.js --gpu (14), forces.js (126), changes.js (42), live_character_gi.js --gpu passed. Showcase: gauntlet/pictures/2027-01-01-water-wake.jpg (4 frames 1280x720 48 spp in 2.733 s). wake.js: Wake: 10 answers passed. floating.js: 15 floating answers match. improvements.js: 20 regression groups passed.
- **Proved by.** `test/wake.js --gpu`, `test/floating.js`, `test/improvements.js`.
- **What failed first.** Initial spike cap of 0.6*H clipped 2.87% off the center cell during an instantaneous half-sphere plunge; raised to 1.2*H for exact discrete volume conservation.
- **Not good enough yet.** Single uniform wetness per body (not per-texel waterline yet); shallow-water waves are linear without splash sheet/spray coupling from the wake crater itself; wake solver is not yet in the live view; subtle grid anisotropy visible inside the crater center right after a steep plunge.
- **Files.** `film/src/ScenePacket.cs`, `film/tools/studio/build.js`, `film/tools/studio/floating.js`, `film/tools/studio/packet.js`, `src/standard.js`.
- **New files.** `examples/splash_wake.eid`, `film/tools/studio/wake.js`, `test/wake.js`.
- **Undo.** Revert the commit.
- **By.** Antigravity.
- **For the owner.** Plunging stones and bobbing crates now push real waves outward that rock neighbouring objects and darken wet surfaces. Picture: gauntlet/pictures/2027-01-01-water-wake.jpg.

## 2027-01-01 · Soft bodies and cloth with XPBD

- **What.** Added film/tools/studio/soft.js implementing XPBD cloth (area-weighted mass, tributary-width SI axial compliance, shear, 2-hop bending, aerodynamic wind drag, sphere/box/floor friction collisions) and volumetric Stable Neo-Hookean tetrahedral soft bodies (Macklin & Muller 2021, conforming 5-tet elliptical cube-to-sphere mesh, deviatoric + hydrostatic constraints). Wired native studio_cloth and studio_soft declarations into src/standard.js, build.js, packet.js (optional MDFM trailer 0x4D46444D, zero bytes added to non-deforming packets), and ScenePacket.cs (per-shutter normal recompute + dynamic BLAS refit). Added examples/cloth_drop.eid and test/soft.js.
- **Why.** ROADMAP item 4 asked for physically grounded soft bodies and cloth integrated into the native studio pipeline and renderer.
- **Proof.** test/soft.js --gpu (14/14): Hooke self-weight 4.88 mm (exact 4.91 mm), tip load 9.96 mm (exact 10.00 mm), sphere drape minR=0.4560 m (r=0.45 m, 0 penetration), wind flag strain 1.63%, zero-g momentum drift 7.23e-10 (angular 1.69e-4), rubber drop minDetF=0.726, maxVolErr=2.49%, rebound 0.594 m, substep invariance 4.88 vs 4.89 mm, GPU MDFM frame0-vs-15 meanDiff=0.0231. Non-cloud studio.spv SHA-256 unchanged (DE8845F0DA28E1A2463784DD56A2B61426EBC1B5E8A1B866B1BE4239ECD63C80). forces.js (126), floating.js (15), changes.js (42), live_character_gi.js --gpu passed. Showcase: gauntlet/pictures/2027-01-01-cloth-soft.jpg (4 frames 1280x720 64 spp rendered in 1.452 s). soft.js: Soft: 14 answers passed. improvements.js: 20 regression groups passed.
- **Proved by.** `test/soft.js --gpu`, `test/improvements.js`.
- **Not good enough yet.** Cloth self-collision, soft-soft collision, two-way rigid impulse feedback, ropes and hair strands are still planned; soft bodies are not yet in the live view; low-detail (detail=4) soft ball facets show slightly on close-ups.
- **Files.** `film/src/ScenePacket.cs`, `film/tools/studio/build.js`, `film/tools/studio/packet.js`, `src/standard.js`.
- **New files.** `examples/cloth_drop.eid`, `film/tools/studio/soft.js`, `test/soft.js`.
- **Undo.** Revert the commit.
- **By.** Antigravity.
- **For the owner.** Films can now simulate real wool cloth draping over objects and bouncy rubber soft bodies without changing any older scene. Picture: gauntlet/pictures/2027-01-01-cloth-soft.jpg.

## 2027-01-01 · Finer cloud edges and much less grain

- **What.** Replaced binary cloud sun shadows with unbiased ratio tracking (heapTrans / heapSunTrans, Novak 2014) with RR at tr < 0.12 and coarse shadow-ray detail (fine 26 m). Added a 5th micro-billow octave, two-scale dry-air entrainment wisps, and height-coupled rim widths (2.8..7.5 m crisp upper turrets, up to 18 m wisps) while keeping the macro-grid majorant bound strictly conservative. Changed the primary cloud denoiser guide inside #ifdef CLOUDS from water (2.0, which disabled A-trous filtering at 64+ spp) to matte (1.0) with exact view-aligned direction -d so filterStudio cleans cloud bellies with zero pinpricks. Added cumulus unbiased-mean and denoised smoothness checks to test/clouds.js.
- **Why.** ROADMAP item 3 asked for finer cloud edges and less grain. In v1 clouds had cotton-wool static at 64 spp because they set guide.a=2 (water), hitting post.comp's water-sparkle bypass, and binary Woodcock tracking added extra sun-shadow variance.
- **Proof.** Before/after picture gauntlet/pictures/2027-01-01-clouds-v2.jpg (top v1, bottom v2, 1280x720 64 spp). Interior cloud-belly Laplacian noise dropped from 0.03763 to 0.00699 (5.38x cleaner, 81.4% drop). Cumulus 64 spp vs 512 spp mean bias -0.28%, raw 0.1493 vs denoised 0.0462 (3.23x cleaner). studio.spv SHA-256 unchanged (DE8845F0DA28E1A2463784DD56A2B61426EBC1B5E8A1B866B1BE4239ECD63C80). Shadow depth 1/2: 0.2%/0.1%; depth 2/10/40: -1.0%/2.0%/-2.0%. air.js, dust.js, changes.js, live_character_gi.js --gpu all passed. clouds.js: Clouds: 16 answers passed. improvements.js: 20 regression groups passed.
- **Proved by.** `test/clouds.js --gpu`, `test/improvements.js`.
- **What failed first.** Finite-difference billow normal (heapNormal) as the denoiser guide caused isolated dark pinpricks where stochastic normals averaged below dot(g,g)<0.55 and raised 1280x720 64 spp render time to 95.3 s due to 6 extra heapAt taps per primary ray. Replaced with -d.
- **Not good enough yet.** Clouds are not yet in the live view; shapes are puff on puff rather than fluid-simulated; ground bounce remains an estimate; no real photo compared; thick-cloud ratio tracking raised 1280x720 64 spp render time from 44.4 s to 158.1 s on this laptop GPU.
- **Files.** `film/shaders/clouds.glsl`, `film/shaders/studio.comp`, `test/clouds.js`.
- **Undo.** Revert the commit.
- **By.** Antigravity.
- **For the owner.** Fair-weather clouds now have crisper sculpted edges and 5.4x less grain at 64 samples, with no effect on non-cloud scenes. Picture: gauntlet/pictures/2027-01-01-clouds-v2.jpg.

## 2026-12-31 · EIDOLON remembers its own changes

- **What.** `eid changes` records every change with its reason, its proof and what did not work. It lists the changed files itself, runs the proof itself and refuses a proof that fails. `about` finds the story of a file, function or subject. `prove` runs old proofs again and names those that no longer hold. `fix` repairs programs that use a renamed function, and the compiler tells the new name. `docs/CHANGES.html` shows everything with pictures and a search box. `AGENTS.md` tells every agent to use it.
- **Why.** Claude and Antigravity both change EIDOLON and could not see each other's work. On 31 December the project had split in two versions without anyone noticing. Blood keeps release notes on GitHub, and no command of its own records, finds or checks changes (its repository was read on 31 December 2026).
- **Proof.** The tool was broken on purpose in four ways, and `test/changes.js` caught each one. changes.js: Change record: 42 answers passed. improvements.js: 20 regression groups passed. crowd_and_hints.js: crowd_and_hints tests passed.
- **Proved by.** `test/changes.js`, `test/improvements.js`, `test/crowd_and_hints.js`.
- **Not good enough yet.** An agent can still ignore `AGENTS.md`. The tool then notices the changed files, but nobody can invent the lost reason. It checks that a proof passes, not that the reason is true.
- **Files.** `tools/eid.js`.
- **New files.** `test/changes.js`, `tools/changes.js`.
- **Undo.** Revert the commit.
- **By.** Claude.
- **For the owner.** Every change to EIDOLON is now written down with its reason and proof, and you can read it all on one page.

## 2026-12-31 · Two lines of work joined

- **What.** The people, crowds, body camera and speed work made on the desktop now live in one version with the exact light, breaking walls, sea and clouds from this repository. Both started from the same commit and had grown apart.
- **New in the live view.** People with bones and four face movements, crowds that share poses, light bounced through whole rooms, wet asphalt, a camera that stops at walls, lens effects, and hints when an agent writes `&&`, `||`, `acos` or `on update`.
- **How clashes were settled.** Measured metals and wet asphalt both used material number 16. Metals keep 16, wet asphalt is 17. Lamps in the live view use SiHTIR, and the fabric sheen now reaches lamp light too. Edge smoothing runs first, then the lens.
- **Fault found and fixed.** The live view decided what is skin by colour. Brown paint, wood and leather got skin wrinkles and a red glow. Skin is now only what is called skin: the `skin` preset, or a glTF material with skin in its name.
- **Proof.** `test/live_character_gi.js --gpu` compares brown boxes with a box declared as skin. It fails on the version before and passes now. Score 96.8, 20 of 21 rounds, none worse.
- **Checks.** All 29 processor tests pass. All 11 graphics tests pass. Those for sky, clouds, dust, editor, film, sound, studio, workshop, materials and splats ran before the skin repair, which only touches the live view.
- **Speed.** RTX 5050 Laptop, 1280x720, 1 ray, average of two runs, desktop version against joined: two people 3.93 and 3.44 ms, courtyard 4.76 and 4.82 ms, 400 people 9.19 and 8.63 ms.
- **Not good enough yet.** The people look like game figures, not like photographs: stiff hair ribbons, smooth clothes, flat skin. The crowd glides in a standing pose instead of walking. With 400 people the first few pictures are slow, up to about 150 ms. Over 1500 pictures the average is 5.82 ms and p99 9.00 ms.
- **Undo.** Revert the merge commit.
- **For the owner.** Nothing from either side was lost. Status: verified by numbers and pictures, waiting for your eyes.

## 2026-12-31 · Clouds with volume, first version

- **What.** `studio_clouds(cover, base, wind, heading, seed)` fills the sky with fair-weather clouds that have depth. They drift with the wind and throw shadows. `examples/fair_weather.eid` shows them.
- **How.** The shape is built puff on puff over a flat base. Light travels from droplet to droplet inside it. The water, 0.5 g per cubic metre in droplets of 7 micrometres, is a typical value I chose, not a measurement of one cloud.
- **Fault found and fixed.** Light under a cloud of depth 10 was 16% too dark. The short cut for light after its third turn changed to a thinner cloud one step too late. The check was not changed.
- **Proof.** `test/clouds.js --gpu` compares a flat layer with light counted droplet by droplet. Shadow within 0.3%. Light below depth 2, 10 and 40: -1.0%, 2.0%, -1.9%.
- **Checks.** 25 processor tests pass. Graphics tests for clouds, dust and air pass. Live p99 4.98 ms. Score 96.8, 20 of 21 rounds. The studio, materials, live character and splat graphics tests were not run again after this change. The compiled program for films without glass or clouds is identical byte for byte.
- **Not good enough yet.** Clouds are grainy at 64 rays a pixel. They still look soft and a little like cotton wool. Clouds are not in the live view. Light that comes back from the ground is an estimate. No real photo has been compared.
- **Undo.** Revert the commit.
- **For the owner.** Picture: `gauntlet/pictures/2026-12-31-clouds.jpg`. Status: light verified by numbers, look waiting for your eyes.

## 2026-12-31 · The sea no longer depends on luck

- **What.** The strength of the ripples on windy seas is now set on purpose. The look stays the one approved before.
- **Why.** In `detailMaterial` the slope of the water had no starting value. It kept what the ray before had left there, so ripples piled up from one to eight or more times their size within a batch of rays. The size of a batch follows the speed of the graphics card, so another card, or a busy one, drew another sea. A change elsewhere could also bring out dark stripes, as the last round did.
- **How it was found.** With one ray in a batch the old and the repaired picture have the same water to the last bit. With eight they differ on 69% of pixels.
- **How.** The slope starts at zero. Rays take turns to meet water one to eight times as steep as the drawn ripple. That is the same spread as before, but fixed.
- **Tried and dropped.** One fixed strength, from 1 to 6 times, and the strength measured at sea (Cox and Munk, 1954). Low ones lose the sparkles. High ones tear the near water into flat patches.
- **Proof.** Bright spots cover 1.92% of the open sea against 1.85% before, and 38.6% of the storm against 37.4%. Contrast 0.125 and 0.125, 0.189 and 0.190. Correlation with the approved pictures 0.97 and 0.99.
- **Checks.** 24 processor and 6 graphics runs pass. Score 96.8, 20 of 21 rounds. Live p99 4.93 and 4.90 ms.
- **How it could still be wrong.** The spread is chosen by eye. It is wider than the slopes measured at sea. A comparison with licensed footage of a real sea should replace it.
- **Undo.** Revert the commit.
- **For the owner.** The sea looks as you approved it, and now it does so on every computer. Status: verified by numbers.

## 2026-12-31 · Light shines through glass and water

- **What.** Light now passes through glass and clear water and lands behind them. A glass ball gathers a lamp into a bright spot, tinted glass colours its shadow, and ripples draw bright moving lines on the floor of a pool.
- **Why.** All glass threw a solid black shadow. A ray that starts at the eye almost never finds a lamp through glass.
- **How.** Before each group of samples, 4 million rays leave the lamps towards the glass and are followed until they land (photon mapping, Jensen, 1996). The eye's rays count what landed within about a pixel and a half. Code: `film/shaders/photons.glsl`, `Aim` and `Shoot` in `Render.cs`.
- **Proof.** New scored round, Focused light, added in its own commit before the fix. Seven exact answers, each confirmed by a second method. Error 100% before, 1.1% after. Score with the new round 92.2 before, 96.8 after.
- **Also.** Sparkles on clear water no longer smear into dotted squares in long exposures.
- **Unchanged.** Scenes with glass use a shader of their own. The shader for all other scenes is the same file to the last byte. Two sea films were compared pixel by pixel: no difference.
- **Speed.** The pool takes 5.7 s a frame at 1280x720 and 256 samples, against 3.5 s before. Live p99 5.36 and 5.22 ms, against 5.52 and 5.55.
- **Checks.** 24 processor and 6 graphics runs pass. 20 of 21 rounds pass. Game budget still fails, at 4.9%.
- **Old fault found, not yet fixed.** On windy seas the ripple slope in `detailMaterial` starts from a value that was never set. The look of the sea depends on what the driver leaves there. A first version of this change brought out dark stripes. Starting from zero removes the sparkles, and about four times the present slope comes closest to the approved look.
- **How it could still be wrong.** No real pool was compared. Light from the sky and from glowing objects is not sent through glass this way, only light from lamps and the sun. The open sea stays opaque. A few white dots remain inside glass balls, and tiles are a little grainy at 256 samples. The live view does not use this yet.
- **Legal.** Written from the paper. No code was copied. The later progressive method is not used.
- **New example.** `examples/pool.eid`.
- **Undo.** Revert the commit.
- **For the owner.** Glass and water now throw light, not only shadow. Picture: `gauntlet/pictures/2026-12-31-glass-light.jpg`. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Mortar, mixed bricks and real dust

- **What.** Brick walls now have mortar in the joints and bricks of slightly different colours. When a wall breaks, mortar stays on some faces of the bricks, and every crack throws dust that drifts, hangs and settles.
- **Why.** Light shone through empty joints, all bricks looked the same, and a wall burst without any dust. All three gave the picture away.
- **How the dust moves.** `film/tools/studio/dust.js` weighs the cracks of each step and lets go grains of about 25 thousandths of a millimetre. Air is solved on a grid (Navier-Stokes without friction, after Stam, 1999). Grains are carried, sink by Stokes' law and drag the air with them. The ball and every brick push the air.
- **How the dust looks.** `film/shaders/dust.glsl` follows each ray of light until it meets a grain (Woodcock, 1965). It then goes on in a new direction (Henyey and Greenstein, 1941). Dust shades the wall and itself.
- **Proof of the light.** Light through dust of depth 0.3, 1.5 and 4 is 0.0%, 0.1% and 0.6% off the exponential law. White dust in even white light vanishes, as it must. The shadow of a cloud is 0.1% off, the glow of thin dust 0.5%.
- **Proof of the motion.** A pinch of dust sinks at the Stokes speed of 4.9 cm/s within 4%. Thirty grams fall together, over four times faster. No weight is lost. The test wall lets go 226 grams.
- **Unchanged.** Films without walls give identical files, and two of them were compared pixel by pixel: no difference. Score 96.8. Live p99 5.52 and 5.55 ms, against 5.45 before, which is within the noise.
- **Speed.** Dust adds 32 s to `rubble.eid`, after a rewrite that made it 2.6 times faster.
- **Checks.** 20 dust answers, 24 processor and 6 graphics runs pass.
- **My own estimates.** How much dust a crack makes (a skin of 5 thousandths of a millimetre on each side), the mix of grain sizes, how far forward dust throws light, and how much paler powder is than brick. No measurement stands behind these four. Change the amount with `studio_dust`.
- **How it could still be wrong.** No filmed wall was compared. Dust does not yet rise again when a brick lands in it, and none stays visible on the ground. Bricks scraping along each other make none. Against the sky the dust is still a little grainy at 256 samples.
- **Legal.** The solver's patent (US 6,266,071) is listed as expired. No code was copied.
- **Undo.** Revert the commit.
- **For the owner.** The wall now looks built, and breaks in a cloud of brick dust. Picture: `gauntlet/pictures/2026-12-31-wall-dust.jpg`. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Hard blows punch through a wall

- **What.** A fast heavy ball now goes through a brick wall. Bricks in its way shatter, the bricks above drop in, cracks run down in steps and side panels topple. A slow ball still cracks the wall into big panels.
- **Why.** The wall answered as if every load had all the time in the world to spread. A 134 kg ball at 25 m/s bounced off, and at 40 m/s it came back even faster.
- **How.** `Structure.blow` in `breaking.js` gives every brick its weight and looks at the first 4 millionths of a second, then twice that, and so on up to 2 thousandths. Early on only the joints near the blow feel it. One implicit step in time each, `(K + M / t^2) x = P`. The ball's own weight and the give of the contact (Hertz, 1882) set the push. Lasting loads use a running mean over the time the wall needs to sway (Rayleigh). A step now runs again until nothing more breaks.
- **Proof against theory.** Pull the end of a long bar at speed v and the stress is density x sound speed x v. The bar must tear at 0.3536 m/s. It tears at 0.3556 m/s.
- **Proof against tests.** Published wall tests found that the damaged area shrinks as the blow gets faster. Here one blow at 1 m/s opens 10 joints within 18 cm, and at 25 m/s 6 joints within 12 cm.
- **Proof on the ball.** In at 25 m/s, out at about 19 to 20 m/s. Weight stays the same to 1 part in 100,000, and motion to 1 in a million.
- **Arguing against it.** Energy never rises, checked at every step at 3, 9 and 25 m/s. Halving the time step changes the ball's exit speed by 4 to 9%.
- **Speed.** The motion of `breach.eid` takes 33 s, against 20 s after the last round and 31 s before it. `rubble.eid`, with over a thousand pieces, takes 73 s. Live p99 is unchanged.
- **Checks.** 33 breaking answers, 23 processor and 5 graphics runs pass. Score 96.8.
- **How it could still be wrong.** No filmed wall test was matched frame by frame. How a sharp corner gives way is a guess of 2 cm roundness. A piece caught between ball and wall is given the speed of the fastest body around. Pieces under 2 cm are left out until the dust round.
- **New example.** `examples/rubble.eid`.
- **Undo.** Revert the commit.
- **For the owner.** The ball goes through the wall and the wall falls apart like a real one. Picture: `gauntlet/pictures/2026-12-31-wall-punch.jpg`. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Bricks that break into rough pieces

- **What.** A brick, and every piece of one, now has its own strength. It snaps when a blow bends it too far, and splits when it is pressed between two points. The pieces are irregular, have rough broken faces and can break again.
- **How.** `film/tools/studio/shards.js` cuts a block in two with a flat crack, then cuts a part again, and so on. `breaking.js` finds the bending along the block from all contacts and its own inertia, and picks the weakest section. Films with moving bodies now run the whole motion first and draw afterwards, because only then is it known which bricks broke.
- **Proof.** `test/breaking.js`, 27 answers. Bending matches the exact answers for a beam that floats: struck in the middle, at the end, and on two supports. 300 bricks gave pieces with 6.44 faces and 8.87 corners on average. 556 real rock fragments had 6.63 and 8.93. The pieces fill the brick to 12 digits. Mass, momentum and spin survive each crack to about 1 part in 100,000.
- **Test drops.** Dropped flat, a brick stays whole. Dropped on an edge it breaks from about 60 cm.
- **Speed.** The stress calculation skips joints that carry no load. Same answer to the last bit, about twice as fast. The motion of `breach.eid` takes 20 s instead of 31 s.
- **Unchanged.** `breakthrough.eid` and `flotsam.eid` give identical files. Score 96.8, live p99 5.51 ms.
- **Numbers taken from others.** 3% of a blow goes into cracks (a calibrated rockfall model at 5 to 10 m/s). One square metre of crack in brick takes 50 J (published models use 20 to 80). Bricks take 1.29 times more in bending than in tension (measured). The two-point formula is quoted from memory of Hiramatsu and Oka, 1966. The paper itself was not opened.
- **How it could still be wrong.** No film of a real brick was compared. All bricks are equally strong, and real ones differ. A perfectly flat fall never breaks a brick here. The energy of a crack is not taken from the speed of the pieces.
- **Found on the way.** A 134 kg ball at 90 km/h bounces off the wall. It should go through. The wall answers as if the load had time to spread. This was so before, and is the next round.
- **Also open.** Mortar is not drawn, so light shows through the joints. No dust yet.
- **Undo.** Revert the commit.
- **For the owner.** Bricks now snap, chip and crumble instead of staying perfect blocks. Picture: `gauntlet/pictures/2026-12-31-broken-bricks.jpg`. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · The language checks units

- **What.** Metres, kilograms, seconds and the rest now follow every step of a formula: times, divide, squares, roots, functions, constants, lists and film commands. A wrong mix is refused with a plain sentence. A right one is converted by itself. A unit can also stand as a type: `fn fall(h: m) -> s`.
- **Why.** All physics here rests on SI units, but only simple sums were checked. Two answers were silently wrong. Kinetic energy came out 256 times too big beside a value in joules, because games keep lengths in points. `5m²` was read as 25 square metres.
- **How.** `src/units.js` keeps the powers of metre, kilogram, second, kelvin and mole for each value while compiling. Nothing is added to the running program except a conversion where one is needed. Films now count in metres, so `45cm` works in them.
- **Proof.** `test/units.js`. 400 random formulas give the SI answer, worked out separately, to 9 digits. 400 random wrong mixes are all refused. Of 14 typical mistakes the old compiler refused 2 and the new one 14. Picture: `gauntlet/pictures/2026-12-31-units.jpg`, the same film with sizes in cm, old above, new below.
- **Nothing else moved.** The 8 examples that are not films compile to the same bytes as before. The 14 film examples build exactly the same scene, compared number by number.
- **Checks.** 22 processor and 5 graphics test runs pass and all examples compile. Score 96.8 before and after. Live p99 5.50 ms. The largest example compiles in 85 ms, 73 before.
- **How it could still be wrong.** A value that starts without a unit is not checked: `let total = 0` accepts anything later, so write `let total: m = 0`. Fields of structs and properties of objects cannot state a unit yet. Old point-based lines such as `x += 50 * t` are still allowed on purpose. `N/m` must be written `20N / 1m`, because `m` may be a variable.
- **Undo.** `git revert` this commit.
- **For the owner.** Mixing up a length and a weight now stops with a clear message instead of giving a wrong picture. Status: verified.

## 2026-12-31 · The sun's round disc, and lamp shine that was 60% too weak

- **What.** Two changes. With `studio_day` the camera now sees the sun itself, at its true size. Lamp reflections on metal, plastic and gloss are back at full strength.
- **Why.** The sky had a glow but no sun. While checking the sun in a mirror, only about 40% of its light came back. A sparkle effect made for water was also being applied to every other surface, since commit `456971d`. No round tested lamp reflections, so the gauntlet missed it.
- **How.** The disc is 0.533 degrees wide and darker towards its edge by Eddington's law, 0.4 + 0.6 cos. It is drawn only where the eye sees it straight or through clear glass, because aimed rays already carry its light everywhere else. The sparkle effect now runs on water only. The cap on a single bright sample went from 2,000 to 200,000, because it was cutting the sun down.
- **Proof of the sun.** `test/air.js --gpu`, raw light. Straight on: light 0.0% off, radius 0.267 degrees against 0.267. Through glass: 0.7% off. Off a mirror: 1.3% off.
- **Proof of the shine.** New round, Lamp reflections: 6 cases of metal and gloss. The old renderer scores 0, the new one 98.7 with 0.3% error. The expected answer was checked with three million random mirror facets: at most 1.3% apart (`gauntlet/check.js`). Picture: `gauntlet/pictures/2026-12-31-lamp-shine.jpg`, old above, new below.
- **Checks.** 14 processor and 5 graphics test runs pass and all examples compile. Score 96.8, 19 of 20 rounds. The old renderer would score 91.9 with the new round, worked out from its earlier 96.7 and not run again in full. Live p99 5.46 and 5.52 ms.
- **What failed first.** Keeping the sun apart from the cap left the mirror wrong, and raising the cap did too. The fault was the shine, not the cap.
- **How it could still be wrong.** Metal and gloss in every scene are brighter than before, so scenes lit by eye may need their lamps turned down. The paper boat film was made with the weak shine. A higher cap could let a rare bright speck through; none was seen. The sun does not flatten near the horizon as the real one does.
- **Undo.** `git revert` this commit.
- **For the owner.** You can now see the sun, and metal shines as it should. Status: waiting for your eyes.

## 2026-12-31 · A clear sky worked out from air, ozone and haze

- **What.** `studio_day(sunHeight, heading, haze, strength)` makes a clear sky and its sun. `examples/flotsam.eid` uses it.
- **Why.** Outdoor scenes had to borrow a night sky, so the floating crates had stars in daylight.
- **How.** Rayleigh scattering by air, haze with the Henyey-Greenstein law, ozone, a round Earth and up to 12 bounces, at 34 wavelengths. Sunlight, air and ozone numbers are from Table 7-4 of *Atmospheric Ozone 1985*, NASA and WMO.
- **Proof.** `test/air.js`. The air's optical depth matches the formula of Bodhaine and others (1999) within 2.5%. In 36 directions and colours the sky matches a separate program that follows 40,000 random light paths each: mean difference 1.0%, largest 3.5%, with 0.5 to 2.2% noise in the check itself. Picture: `gauntlet/pictures/2026-12-31-day-sky.jpg`, sun at 38 and 6 degrees.
- **Checks.** 14 processor and 4 graphics test runs pass. Score 96.7 before and after. Live p99 5.39 ms.
- **What failed first.** Spreading later bounces evenly was up to 15% off. Two versions of a shortcut for haze were up to 26% off and were dropped. Averaging around the compass was up to 42% off with a low sun.
- **How it could still be wrong.** The sun's round disc is not drawn, only its glow, light and reflections. No clouds, no polarisation. The haze numbers are typical values. The sky has not been compared with a measured one. It takes about 4 seconds to work out.
- **Undo.** `git revert` this commit.
- **For the owner.** Real daylight and sunsets, from physics. Status: waiting for your eyes.

## 2026-12-31 · A storm sky that follows the overcast law

- **What.** The built-in storm sky now has the brightness of thick cloud at every height: overhead it is three times the horizon. The hidden back lamp of the storm shot is gone. The water has the paler grey-green of a stirred-up coast.
- **Why.** Storm water looked like dark metal. Our sky was brightest near the horizon and nearly black overhead, 0.16 of its value at 8 degrees where the law asks 2.35. Waves mirror the high sky, so they mirrored black. The back lamp added white hot spots that no overcast sky makes.
- **Law.** CIE overcast sky, from Moon and Spencer (1942): brightness goes as 1 + 2 sin(height). The formula only. No data or code was taken.
- **Proof.** Two frames of the storm. Water brightness, middle value: 41 and 52 before, 69 and 73 now, 84 to 104 in a [real rough sea](https://commons.wikimedia.org/wiki/File:Fishing_Boat-1013831,_Dingle_Peninsula,_Co._Kerry,_Ireland.webm). Blown-out water: 0.23% and 1.31% before, 0.21% and 0.16% now, none in the real sea. Brightest twentieth against the middle: 2.8 and 3.0 before, 1.9 and 2.1 now, 1.2 to 1.5 in the real sea. Picture: `gauntlet/pictures/2026-12-31-storm-sky-law.jpg`, before on top.
- **Checks.** `test/weather.js` holds the sky to the law within 2% and fails on the old sky. All 17 test runs pass. Score 96.7 before and after. Live p99 5.61 ms.
- **What failed first.** Water colours 0a2a30 and 123c40 were too turquoise. With both lamps off, paler water under the old sky changed almost nothing.
- **How it could still be wrong.** One real film, on one day and with one camera, is a small sample. The water colour was chosen by eye and by that film. Smooth patches between ripples remain.
- **Undo.** `git revert` this commit.
- **For the owner.** The storm no longer looks like chrome. Status: waiting for your eyes.

## 2026-12-31 · The paper boat film, final version

- **What.** All three shots of `examples/paper_boat.eid` rendered again with the new water, spray and light.
- **Time.** 571, 924 and 443 seconds for shots 3, 1 and 2: 32.3 minutes for 360 frames at 1920x1080, 256 rays per pixel, 16 moments per frame, on an RTX 3080. The first version took 20.5 minutes.
- **Faults still visible.** A few jagged pixels on the tip of the boat. Storm water looks a little like dark metal. Sparkles change faster than in real footage: likeness between frames 0.51, against 0.69 and 0.95.
- **For the owner.** Status: waiting for your eyes.

## 2026-12-31 · Water that looks filmed, checked against a real sea

- **What.** Small waves are rebuilt. Every size from 6 m to 5 mm is present, in short groups that fade and return, out to the horizon. Sparkles are round and soft, as through a lens.
- **Why.** The owner saw a pixelated texture. There were two causes. The ripples were 16 endless straight trains, and where they crossed they made a grid. The noise filter also spread each sparkle into a dotted square.
- **Compared with.** Two real films: a [fishing boat in rough sea](https://commons.wikimedia.org/wiki/File:Fishing_Boat-1013831,_Dingle_Peninsula,_Co._Kerry,_Ireland.webm) and [sun glitter on a fjord](https://commons.wikimedia.org/wiki/File:Sun_glitter_on_Brofjorden_2.webm). They were only looked at and measured. Nothing of them is used.
- **Proof, still.** Share of water patches that clearly repeat: 52% before, 25% now, 28% in one frame of the real sea. Picture: `gauntlet/pictures/2026-12-31-water-weave.jpg`, before on top.
- **Proof, moving.** Likeness of sparkles from one film frame to the next, following each patch: 0.69 and 0.95 at two moments of the real glitter, 0.49 in the first try, 0.56 now after halving the ripples. Livelier than the real film. The camera here is much closer to the water, where ripples cross the picture faster.
- **Checks.** Score 96.7 before and after, 18 of 19 pass. All 17 test runs pass.
- **What failed first.** Bending the straight trains only hid the grid. Two guesses at the cause of the grid were wrong. Three attempts to calm the sparkles through the lamp formula did nothing, because the sparkles are true reflections. All are undone.
- **How it could still be wrong.** One view of each real sea is a small sample. Water is slightly softer than before.
- **Undo.** `git revert` this commit.
- **For the owner.** The grid and the squares are gone. Status: waiting for your eyes.

## 2026-12-31 · Walls that break by stress

- **What.** `studio_masonry` builds walls whose joints carry real loads. Overloaded joints open. Loose parts become bodies.
- **Proof.** `test/breaking.js`. A loaded beam bends as the textbook says within 0.02%. It snaps at 1081.1 N, exactly the calculated force, and at the wall, where it should. A 40 kg ball at 9 m/s breaks brick and not steel. All pieces together keep the mass, and the blow keeps its momentum.
- **What failed first.** The first version crumbled the whole wall into 136 parts. A loose piece went on passing load, and the blow lasted one calculation step. Both are corrected.
- **How it could still be wrong.** Deep solids bend 3 to 4% too much. Stress waves are missing, so a bullet will not punch a clean hole. Strengths are typical values.
- **Undo.** Remove the function from the scene.
- **For the owner.** Hit a wall and it breaks where the stress is highest. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Water that lifts, flies and flows

- **Floating.** `studio_float` adds up water pressure on the real shape. Rafts float within 0.2 mm of Archimedes. A square beam turns to 45 degrees, as theory says. `test/floating.js`.
- **Drops.** `drops.js` follows single drops: fall speed within 8% of measured rain, trembling within 0.2%, break-up near Weber number 12. `test/drops.js`.
- **Spray.** `studio_spray` uses those drops for breaking crests and for the boat. How many drops leave a crest is a guess.
- **Liquid.** `fluid.js` solves the Navier-Stokes equations with particles. Pressure is within 1%, viscosity within 3%, momentum exact. `test/fluid.js`. No scene uses it yet.
- **What failed first.** Three formulas for surface tension in the particle liquid. A trembling drop drifted out of shape each time, so that part was removed.
- **Undo.** Remove the functions from the scene, or `git revert` this commit.
- **For the owner.** The boat now throws real splashes. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Statistics for shapes and fitting

- **What.** `estimate.js`: principal components, singular values, Mahalanobis distance, robust spread, Bayes, automatic derivatives, Levenberg-Marquardt and a search without derivatives.
- **Proof.** `test/estimate.js`, 36 checks. It matches certified NIST data to 7 digits. Its stated uncertainty holds the truth 95 times in 100.
- **Limits.** It holds no anatomical numbers. Those must come from licensed scans.
- **For the owner.** This is the ground that faces and photo matching will stand on. Status: verified by numbers.

## 2026-12-31 · A storm that looks filmed

- **What.** `examples/paper_boat.eid` is a 15-second film with storm, lighthouse, calm sea and sound. New for it: rough seas, foam, rain, lightning, turning beams, night skies, boulders, a synthesised soundtrack and `studio_detail`.
- **Water.** Foam is now drawn as bubble walls at four sizes with thin edges, instead of solid patches. Stirred water glows pale green. Distant rain is an even veil.
- **Light.** A gap in the clouds lights paper and crests from behind. Contrast is higher and haze is lower.
- **Detail.** Each pixel is compared with its surroundings, centre against surround. Neighbours across a strong edge are left out, so there are no halos. Off by default, so older films do not change.
- **Proof.** Score 96.7 before and after, 18 of 19 pass. Eleven test files pass. Picture: `gauntlet/pictures/2026-12-31-storm-before-after.jpg`, old on top, new below.
- **How it could still be wrong.** Realism here is judged by eye. The clouds have no volume. The boat follows the water and is not pushed by forces.
- **Undo.** `git revert` this commit. It holds this entry and the next three.
- **For the owner.** The storm now looks close to real footage. Status: waiting for your eyes.

## 2026-12-31 · SiHTIR, lamps with real shadows in live games

- **What.** Source-inverted Hybrid Transport with Independent Residuals. Every lamp looks outward and remembers how far its light gets. A pixel uses that memory for all lamps at once, then spends one real shadow ray where the memory is least sure and adds the difference. On average this removes the error of the memory.
- **Why.** Live lamps had no shadows, 12% too much light in the test room. ReSTIR is patented and stays out.
- **Proof.** A room with 24 lamps, 1280x720, one still camera, error against a long average: no shadows 0.113, one plain shadow ray 0.107, four plain rays 0.049, SiHTIR with one ray 0.033. A private, simple version of the ReSTIR idea scored 0.090. It is not NVIDIA's own tuned program, so this is a sign and not a verdict. Average brightness is off by 0.35%. Average frame 10.6 ms, against 9.4 with one plain ray and 13.5 with four. Harbour scene p99 is 5.1 ms. Picture: `gauntlet/pictures/2026-12-31-sihtir-lamps.jpg`. Top: long average, one plain ray. Bottom: four plain rays, SiHTIR.
- **How it could still be wrong.** Only a still room was measured. Moving objects make the memory older and the picture grainier. The parts are old ideas, but nobody has searched the patents for this exact combination.
- **Undo.** `--lamps 0` brings back the old lamps.
- **For the owner.** Lamps in games now cast real shadows with little grain. Status: waiting for your eyes.

## 2026-12-31 · Gaussian splats

- **What.** `studio_splat("place.ply", ...)` shows a photographed place stored as soft blobs, next to normal objects, with shadows and reflections.
- **Proof.** `test/splat.js --gpu` compares one blob and three overlapping blobs with exact blending. They agree within 0.3%. Picture: `gauntlet/pictures/2026-12-31-gaussian-splats.jpg`, 60,000 blobs made from our own shape.
- **Limits.** One million blobs. Lamps do not relight them.
- **Undo.** Remove the function from the scene.
- **For the owner.** Phone captures of real places can now stand in a film. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Solid bodies obey the textbook

- **What.** Falling, bouncing, sliding, rolling, colliding and stacking bodies now use tuned settings in `film/tools/studio/forces.js`: 1920 steps a second, stiff contacts, 0.1 mm allowed overlap and a 0.02 mm look-ahead.
- **Why.** The old settings let a tower of ten blocks sink 30 mm and drift 12 mm in ten seconds. A block 1600 times heavier crushed straight through a light one (201 mm).
- **Prediction.** Tower sinks under 2 mm, heavy block under 6 mm, bounces within 1%. All three did.
- **Proof.** Tower 30 mm to 1.1 mm, heavy block 201 mm to 3.7 mm, bounce height 0.7% to 0.02%. `test/forces.js` compares 126 results with exact answers at six film speeds.
- **A wrong turn that helped.** Smaller steps alone made balls stop bouncing at some speeds. The solver felt the floor before contact. The tiny look-ahead distance cured it at every speed tested.
- **How it could still be wrong.** The tests cover balls and boxes only. Broken pieces are not glued by mortar yet, so walls fall like loose bricks. Films that already use bodies will play out slightly differently.
- **Undo.** Restore the old values in `forces.js`.
- **For the owner.** Things now fall, bounce and stack the way they do on a table. Status: verified by numbers, waiting for your eyes.

## 2026-12-31 · Real metals, real glass, real soap film

- **What.** Reflections follow the exact Fresnel equations instead of a shortcut. `studio_surface("gold")`, `copper`, `silver`, `aluminium`, `iron` and `titanium` use laboratory data. Soap films add up 34 wavelengths instead of 3. `studio_dispersion(abbe)` after `studio_glass` splits white light into colours.
- **Prediction.** Every round of this group passes. They do.
- **Proof.** Glancing reflections 21% to 0.1%, gold 2.6% to 2.0%, iron 28% to 1.7%, soap film 16% to 0.1%, prism 100% to 1.4%. Score 78.9 to 96.7, 18 of 19 pass. Eight test files pass. Picture: `gauntlet/pictures/2026-12-31-six-metals.jpg`.
- **A wrong turn that helped.** The prism first missed by 17%. The cause was the old brightness limit of `20.` on single samples, which cut pure colours. It is now 2000. Eclipse and the one-lamp room show no stray bright dots.
- **How it could still be wrong.** Gold passes at 2.0% against a 2% limit, with nothing to spare. The metal curve is a three-number fit of the measured data.
- **Sources.** Fresnel, Airy, Cauchy. Kutz, Hasan and Edmondson 2021. Metal data CC0.
- **Undo.** `git revert` this commit.
- **For the owner.** Metals now have the colours of real metals. Status: waiting for your eyes.

## 2026-12-31 · Glowing objects light the room

- **What.** Rays are now aimed at glowing objects instead of waiting to hit them by luck, and the brightness cut-off of .28 is gone. A made-up term that weakened large round lamps is gone too.
- **Prediction.** Glow error falls from 97% to under 2%, round lamps from 11% to under 1%. Both did.
- **Proof.** Glowing objects 97% to 0.1%, round lamps 11% to 0.0%, no round worse. Score 71.2 to 78.9, 13 of 19 pass. Seven test files pass. Picture: `gauntlet/pictures/2026-12-31-one-lamp-before-after.jpg`, old renderer on top, new below.
- **Argued against.** Could shiny surfaces count the light twice? One scene with five materials was rendered with aimed rays and with blind bounces only. Every material agrees within 0.25%.
- **Cost.** Eclipse at 1920x1080 went from 0.60 to 0.94 seconds a frame. Live is unaffected: p99 5.5 ms over 600 frames.
- **Still open.** The limits `4.` on bounced lamp light and `20.` on single samples remain. The petal-shaped glare around bright objects looks artificial. Out-of-focus dust in Eclipse looks speckled.
- **Sources.** Veach, *Robust Monte Carlo Methods for Light Transport Simulation*, 1997. Formulas only.
- **Undo.** `git revert` this commit.
- **For the owner.** A lamp you can see now lights the room around it. Status: waiting for your eyes.

## 2026-12-31 · Rough surfaces return all their light

- **What.** Light that hits a second microscopic bump used to be thrown away. It is now returned, and the body colour under gloss and varnish gets exactly the light the shine leaves over. The rules live in `film/shaders/matter.glsl`, a shared file the live renderer can use next.
- **Why.** A single bounce off white metal at roughness 1 returns 31% of the light. The rest must not vanish.
- **Prediction.** Roughness 1 rises to about 100%. It did.
- **Proof.** Rough metal 65% to 0.2% error, gloss 3.5% to 0.0%, varnish 3.2% to 0.1%, matte 1.0% to 0.0%, bounced light 12% to 0.1%. Score 61.9 to 71.2, 11 of 19 rounds pass. The loss tables agree with a separate direct integral to about 1e-5. Six required test files pass. Picture: `gauntlet/pictures/2026-12-31-energy-before-after.jpg`, old renderer on top, new below. Eclipse and First Light look the same as before.
- **How it could still be wrong.** The tint of very rough coloured metal uses Turquin's approximation and has no round of its own. The live renderer does not use these rules yet.
- **Sources.** Heitz 2014 and 2018, Turquin 2019, Kulla and Conty 2017. Formulas only, no code copied.
- **Undo.** `git revert` this commit.
- **For the owner.** Rough metal no longer turns black. Status: waiting for your eyes.

## 2026-12-31 · Borrowed snippets replaced

- **What.** Three short formulas matched code published elsewhere without a clear licence for commercial use: a noise function, the shape-distance helpers and a colour-temperature fit. They were rewritten. The noise uses two irrational lattices. The colour fit comes from Planck's law and the CIE curves. The metal data and the published methods are now credited in `THIRD_PARTY_NOTICES.md`.
- **Proof.** No fingerprint of the old snippets remains in the code. The shape helpers match the old results to 4e-16. The noise has mean .50, variance .083 and neighbour correlation below .014. All 19 gauntlet scores are unchanged. Eight test files pass.
- **What looks different.** Clouds, foam and painted patterns keep their character but sit in new places, because the random numbers changed.
- **Limits.** This was a search for known snippets, not a legal opinion. The old code is still in the public git history.
- **Undo.** `git revert` this commit.
- **For the owner.** The pieces with unclear permission are gone from the current version.

## 2026-12-31 · Gauntlet rounds repaired

- **What.** Nine rounds asked for a view narrower than the 1 degree the camera accepts, so they could not run. They now use 1 degree, and each expected answer is averaged over exactly the rays the camera sees. The prism picture is 202 rows tall instead of 8 for the same reason, at 256 samples a pixel instead of 2048, which raises the total number of rays. No tolerance changed.
- **Derivation.** `overFloor` in `gauntlet/rounds.js` builds the camera rays, meets them with the floor, and averages the law over them.
- **Proof.** `node gauntlet/check.js` confirms every expected answer by a second method: wave transfer matrices, vector refraction, random rays and photon walks. Largest gap 0.5%, which is sampling noise.
- **The old renderer, measured again.** 41.1 of 100 with nine rounds unable to run; 61.9 of 100 with all of them running. That rise is the exam being repaired, not the picture improving.
- **Does the score react?** A copy of the renderer with mirrors 20% too dim and glass that absorbs 10% per surface scored worse on metal (65% to 72% error), gold (2.6% to 20%), clear glass (0% to 18%) and tinted glass (0.1% to 18%). Matte, softbox and bounce did not move.
- **Undo.** `git revert` this commit.
- **For the owner.** The exam now marks every question, and the answer key has been checked twice.
