# People in films, and on their way into games

![A woman and a man from the film light, and the same woman shifting her weight](../media/people.jpg)

Films can show a whole person: skin that lets light in, wet eyes, grown hair that swings, hands, shoes, and clothes that are sewn from a pattern and fold by themselves. **Games cannot draw these people yet.** The small game version of each person is built and looks the same, but a game does not load it. This page says how to make and use the people, what is wrong with them, and how the rest is meant to be built.

Veins on hands and arms come from [film_veins.py](../tools/film_veins.py): the paths follow anatomy, each arm has its own luck. Build the models and the light again after a pull, or nothing of it shows.

People are always shown dressed. Under the clothes the packed bodies hold only a smooth dressmaker's form.

## Make the people

The finished models are too large for the repository. Build them once. It takes about 45 seconds each and needs Python 3.11 or newer with NumPy and SciPy.

```powershell
python tools/film_person.py film/people female film/people/woman.glb --fine .95 --drape film/people/drape_female.npy
python tools/film_person.py film/people male film/people/man.glb --fine .95 --drape film/people/drape_male.npy
python tools/live_person.py film/people female film/people/live_woman.glb --drape film/people/drape_female.npy
python tools/live_person.py film/people male film/people/live_man.glb --drape film/people/drape_male.npy
```

Then draw one. [Build Studio](../README.md#build-studio-on-windows) first.

```powershell
node tools/eid.js studio frame film/people/woman.eid --frame 0 --size 400x600 --out woman.png
node tools/eid.js studio render film/people/stand.eid --out stand.mp4
```

| File | What it is |
| --- | --- |
| `film/people/female.body`, `male.body` | The bodies, packed by [pack_body.py](../tools/pack_body.py) from 58 MB to 4.3 MB each |
| `film/people/drape_*.npy` | Where the cloth came to rest. Delete one, or change a pattern, and the next build settles the cloth again, in two to four minutes, with the renderer |
| `woman.eid`, `man.eid` | One person in a dark studio |
| `stand.eid` | She shifts her weight and looks aside, 5 seconds |
| `turn.eid` | She looks left, right, and nods. The hair follows |
| `window.eid` | At a window, she looks up at a sound and back |

## Use a person in a film

```eid
film "portrait" 4s at 24 fps size 480x720 {
  sky(#15171a, exposure:1.35, bloom:0.03, spp:48, bounces:7)
  lens(0, 0.5,1.2,5.0, 0.0,0.90,0.0, 60,5.05,5.6)
  paint(#fff0de, .8, 0, 0, 34)
  box(0,0,0, 1.2,1.6,.01)
  key(0, -2.3,2.5,2.3, -18,135,0)
  actor("woman.glb",0,0,0,1.70,14)
  act("stand",5.7,1)
  look(1.5, -2.4,1.5,2.6)
  skin(.24,0,.25,0,1)
  eyes("#4f5a4a",3.4)
  groom("long",.38,.24,0)
}
```

| Word | What it does |
| --- | --- |
| `actor(file,x,y,z,height,heading)` | Puts a person there. The file is looked for beside the film |
| `act(clip,start,speed)` | Plays a movement of the model. Both models have `stand`, 16 seconds that repeat |
| `look(second,x,y,z[,hurry])` | Eyes, then head, then chest turn to a place, as people do |
| `alive(amount)` | Breath, blinks and small eye movements. 1 unless you say otherwise |
| `joint(name,second,pitch,yaw,roll)` | Turns one joint by hand, for example `"Head"` or `"Forearm_L"`. Between two keys, a large turn around several axes goes the shortest way |
| `plant(name,from,until)` | Keeps a foot or a hand where it stands at the first moment, until the last one, whatever the body does. `"Foot_L"`, `"Hand_R"`, and for a creature the tip of its last bone, such as `"Shin_L tip"` |
| `face(shape,second,weight)` | `blink_L`, `blink_R` and their halves. More shapes are still to be made |
| `skin(melanin,blood,oil,freckles,depth)` | 0 is the palest, 1 the darkest melanin |
| `eyes(iris,pupil)` | Iris colour, pupil in millimetres |
| `groom(cut,melanin,red,beard,length,mess,seed)` | Cuts are `short` and `long`. The beard is in millimetres |
| `breeze(speed,heading,gusts)` | Wind in metres a second, for hair and clothes |

The movement must stay calm. The owner saw an early version and found it too fast and not human. Turns start and end softly, and weight shifts take one to two seconds.

## Bones for anything else

`creature` makes one body out of shapes and gives it a skeleton of its own. Then `joint`, `key` and `plant` move it like a person.

```eid
film "Worm" 2s at 24 {
  lens(0, 1.5,1,2.6, 0,0.5,0, 36)
  area(-1.5,2.6,1.8, 0,0.4,0, 1.6,1.2, 46,42,37)
  creature("worm")
    section(0,0)  section(0.14,0.02)  section(0.1,0.9)  section(0,1)
    lathe(0,0,0, 64)
    bone("Low", 0,0,0, 0,0.5,0)
    bone("High", 0,0.5,0, 0,1,0, "Low")
    joint("High", 0, 0,0,0)
    joint("High", 1, 60,0,0)
  end_creature()
}
```

- `bone(name, x,y,z, toX,toY,toZ, parent)` goes from its head to its tip, in the places of the film. First the shapes, then the bones, then the movement, then `end_creature()`.
- A point of the skin follows the nearest bone. Around a joint the share goes over from one to the other smoothly. `creature("robot", "stiff")` gives each shape to one bone as a whole.
- Names that end in `_L` and `_R` are the two sides. `joint` turns around x, y and z of the film, as the body stands at rest.
- `melt(width)` after the shapes makes one skin out of all that have the same colour and reach each other. `width` says how far the creases between them are filled. Eyes and claws in another colour stay sharp.
- `follow("Bone", "x,y,z x,y,z", radius, amount)` lets the skin along a stroke follow a bone more, or less with an amount below 0. Panstudio writes it when you paint. It acts on the points a shape has, and a melted skin has many.
- `limit("Bone", degrees)` says how far a joint turns away from rest. The film keeps to it, and so does the hand in Panstudio.
- [fennel.eid](../examples/fennel.eid) is an animal made this way, with 14 bones and a trot. Its paws do not slide.
- A tail or a tentacle is pulled by its last two bones only.

## Make another person

A small file says what is different: clothes, feet, face, brows, lashes, hair colour, a bracelet. [example.json](../film/people/example.json) is one.

```powershell
python tools/film_person.py film/people female film/people/example.glb --fine 1.1 --look film/people/example.json
```

The haircut `swept` has a parting on the left, a fringe and waves: `groom("swept",.3,.5,0)`.

To give the face of a picture, write where the corners of eyes and mouth, nose, brows, lips and chin lie in it, in pixels. [fit_face.py](../tools/fit_face.py) finds the turn of the head and pulls the face there. It says how many millimetres are left. Pictures of real people and the persons made from them belong into `private/`, which never goes to GitHub.

## Known faults

- From one picture the face is only roughly alike. Depth, the back and the sides are guessed.
- Under a loose hoodie the band goes into the trousers at about 90 places. It cannot be seen from outside.

- The shirt has too few and too soft folds. Real cotton has more small ones.
- Lit hair still shimmers a little, and it is too yellow.
- A few pale hairs stand off beside her left shoulder while she turns. With `mess` 3 some hairs still cross the throat. Hair of 80 cm still sinks into the clothes below the waist. After a nod it stands out over the shoulders. A small dark triangle lies on his shoulder beside the collar.
- Under the arms the shirt holds on to the side in one place and to the arm 3 mm further on, so it can crease there sharply when an arm lifts.
- Jeans have no pockets, fly, belt loops or buttons. His forearms have no hair.
- The pores of the face are too shallow to be seen from 40 cm, also without the noise filter.
- Veins are on hands and arms only, not yet on the face. They do not fill or empty.
- Faces can only blink. No smile, speech, teeth or tear line yet.
- A small lump at the outer corner of her left eyelid. A star-shaped crease on the toes of the shoes.
- Light-skinned balls come out about 3% too bright in the skin light.
- Not tried: hair and cloth far from the camera, more than two people at once, rain or water on skin, and a picture beside a real photograph.

## Where the game version stands

| Stage | State |
| --- | --- |
| 1. Small people files | **Done.** About 207,000 points in place of 666,000, 15 MB in place of 90 MB. The film light draws them nearly the same. Shoes and socks are not thinned yet: they are 88,000 of those points |
| 2. Move them on the graphics card with the walk from [HUMAN_MOTION.md](HUMAN_MOTION.md) | Designed. The loader already reads the new files |
| 3. Fast light for skin, eyes and cloth | Designed |
| 4. Hair | Designed |
| 5. Clothes that move | The coarse net, its rest folds and its springs are in the files. The solver for games is not written |
| 6. A clean picture while they move | Designed |
| 7. Simple words, good defaults, native games, example, tests | Not begun |

The live view took 7.7 ms a picture on average and 9.2 ms at p95 before any of this, in `examples/human_bio_demo.eid` at 1280x720 with one sample on an RTX 5050 Laptop GPU. The film light is 30 to 50 times too slow for games, so games need the cheaper light below.

### What a small person file holds

Written by `tools/live_person.py` and read by `GltfAsset.Load(path,height,body:true)`.

- Skin with every second point of the finest body and the finest normals. `extras.far` on a part lists triangles with every fourth point, for people far away. `GltfPart.far` holds them.
- Normals as 16-bit numbers, weights as 16-bit shares, face shapes as sparse accessors. `extras.live` is 1.
- Clothes cut again at 1.15 cm from the same pattern and laid on the settled cloth, so folds stay where they were. Shading keeps the fine normals.
- A net of about 1,200 points for each garment. `bind` and `share` tie every drawn point to it. `skin` and `out` are the nearest place on the body and the way out of it, for contact. `hold` is how firmly a point keeps to the body, as the pace in hertz at which it would swing.
- No clips and no body under the clothes.

### Stage 2, movement on the card

- New `film/shaders/people_move.comp`, with buffer addresses in the push data. 32 bytes a point: rest place and packed normal (16), four weights (8), four joints (4; the files hold eight since 2027-01-01, and with only four the neck tears, so plan for eight), and an index into a table of face shapes (4). Modes for skin, cloth and hair. Two output buffers in turn, so that true motion is known.
- `Gpu.cs` needs an update mode for its acceleration structures, with one full rebuild in turn about every 30 pictures. Test first that hair made of swept spheres can be updated.
- New `film/src/LivePeople.cs`, behind `live_mesh_preset(...,"human",...)`. `HumanMotion.Tick` runs twice a picture, then `HumanRig.Solve`. Each joint turns by `R[bone]` times a fixed turn from my rest bone to the rig's. My own bone lengths, by forward movement, times `Anatomy.Scale`.
- Legs get their own two-bone solution to the rig's ankle places plus the sole (0.022 m), so that planted feet stay planted. Arms are kept outside the hips, as `film_pose.py` does with its `reach` table. `ForearmTwist` takes 0.55 to 0.6 of the hand's twist.
- Rig bones: pelvis 0, spine 1, chest 2, neck 3, head 4, tail 5. Side `i` starts at `6+24*i`, and `i=0` is the person's right: thigh, shin, foot, arm, forearm, palm, eye, pupil, brow, then 15 finger bones (index, middle, ring, little, thumb).

### Stage 3, light

- A new light program, used only when a game has such a person, so that other games stay as fast as they are. About 6 or 7 rays a pixel: first ray, sun shadow, one lamp shadow, one bounce with its shadow, one mirror ray. Aim for 5 to 7 ms at 1280x720.
- Skin: pick an offset from the spread of light in skin, find the surface there with one short probe ray, light that point, and multiply by the skin colour. Two shine lobes with pore normals. Eyes: lamps must be seen in the mirror ray of the cornea.
- The rules in `matter.glsl`, `skin.glsl` and `cloth.glsl` are shared with films.

### Stage 4, hair

- Grow it beforehand with `groom.js` on the small file: 22,000 to 25,000 hairs of 12 points, 1.8 times thicker, brows and lashes as they are.
- How deep each point lies in the hair is worked out at load on a grid of about 40 cells a side in 14 directions. One shadow ray for everything else. Light passed from hair to hair follows from that depth.
- About 250 leading hairs swing, two steps a picture. Near heads only. `VK_NV_ray_tracing_linear_swept_spheres` on RTX 50 cards, flat crossed strips elsewhere. Hair must never be able to freeze the computer: measure every picture and step down hairs first.

### Stage 5, clothes

- The drawn cloth is the settled film cloth carried by the body, plus the difference of the coarse net. The net rests in the folds and leaves them only when the body pulls, swings or leans.
- An implicit solver with 10 to 15 rounds on a worker thread, one picture behind. Springs to the carried place with stiffness `m(2πf)²`, `f` from `hold`. Contact against the plane from `skin` and `out`. No contact of cloth with itself. Off for people far away.

### Stage 6 and 7

- True motion for the history, a safety budget that steps down hair, cloth rounds and then picture size, and card time stamps for every pass.
- The same words as in films, good looks without asking, and the guide for agents in [AI_AGENT_QUICKREF.md](AI_AGENT_QUICKREF.md). Then an example game and `test/people.js --gpu`.

## Tools for checking people

Run from the repository root. Pictures go to `film/out/people/`. They need Pillow and Numba as well.

| Command | What it shows |
| --- | --- |
| `python tools/people_lab/clothes.py female` | The settled clothes from four sides in a quarter of a minute, and how deep they lie in the body |
| `python tools/people_lab/shoes.py female` | The left shoe from six sides |
| `node tools/people_lab/alive.js film/people/stand.eid 12` | How chest, neck, head, eyes and lids move through a film, and the fastest turn |
| `python tools/people_lab/tears.py female` | Whether the skin tears between two neighbours. It reads a finished `.glb` too |
| `python tools/people_lab/hair.py film/people/turn.eid 0 24 48` | The leading hairs of some frames, from the front and the side |

`EIDOLON_TIMES=1` prints how long the light takes. `EIDOLON_FLAT_HAIR=1` uses flat strips on a card that has round hair. `EIDOLON_PEOPLE=1` forces the light program with people in it.
