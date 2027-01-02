# Characters: one person, many looks

The owner's two orders stand word for word in [CHARACTER_ORDER.md](CHARACTER_ORDER.md). This page says what the research found, how it is built, what works and what does not yet. Nothing is called done here because a program exists for it. It has to be seen on a character that EIDOLON has drawn.

## The idea

A character is made of layers that can be swapped one by one:

| Layer | What it holds | Where it is now |
| --- | --- | --- |
| Identity of the face | How this face differs from the average face | `warp`, `eye_size`, `ears` in the person's file |
| Build | Posture, lengths of bones, widths, girths | `body`, by [film_shape.py](../tools/film_shape.py) |
| Skin | Melanin, blood, oil, freckles, and the person's own traced colours | `tint`, `draw.skin` |
| Hair, brows, lashes | The cut and its numbers | `draw.groom`, `brows`, `lashes` |
| Clothes and what is worn | Patterns, colours, belt, strap, chain, earring, boots | `clothes`, `wears`, `feet` |
| Performance | Joints over time, made without any person | a take, 120 times a second |
| Style | How the picture is drawn | Drawn figures in flat films: `drawn` in an `edit` block, see below. One word for a style on a 3D person: `draw.style`, half done |

**Identity is the difference from the average.** People who draw caricatures have always worked that way, and studies show that a face stays recognisable when this difference is kept and even grows more so when it is enlarged a little ([Brennan's formula and later work](https://www.frontiersin.org/articles/10.3389/frvir.2021.785104/full)). So the same difference can be laid on another average: a realistic head, an anime head, a chibi head. One number says how strongly.

## Your own character, step by step

There are three ways. All of them run on this computer, and nothing is sent anywhere. Times were measured on a computer with 12 cores and an RTX 3080.

| You have | You get | Handwork | Time |
| --- | --- | --- | --- |
| One sheet with all sides on a plain background | A drawn figure | none | 82 s for a sheet with 10 pictures |
| Single drawings, also whole movements | A drawn figure that moves | none | 2 to 3 minutes for 19 painted drawings |
| Photos or painted pictures of a face | A realistic person in 3D | about 10 minutes for the lines of the face, and the locks of hair | about 3 minutes of computing |

Running a command a second time takes less than a second. Only what changed is done again: one new drawing among 19 took 45 s.

### A drawn character from a sheet

```powershell
node tools/eid.js character sheet.png --name hero
node tools/eid.js make hero.eid
```

The first command makes these files beside the sheet:

- `hero.ink`, the figure. Films show it with `drawn("hero.ink", ...)`.
- `hero-check.jpg`, your drawings above and the copies below. Look at it first.
- `hero.eid`, a film of four seconds to start from. A file of that name that exists already is left alone.
- `hero-parts`, every single picture of the sheet with a clear background. You may repair one by hand. The next run sees that and traces only this one.

What the sheet needs: one even background colour behind everything, best a light grey, and some room between the figures. A soft shadow on the ground is fine, it goes away. Figures are named from left to right: four are front, three, side and back, three are front, side and back. Is a name wrong, then say so: `--names front,side,three,back`. Head pictures get `head_` in front, and everything else becomes `detail_a`, `detail_b`.

On white paper the gap between an arm and the body stays white, because eyes and shirts are white too. If nothing in the figure is white, add `--holes yes`.

### A drawn character from single drawings

```powershell
node tools/eid.js character drawings --name hero
```

`drawings` is a folder with one picture per file. The background is clear or one even colour. The names of the files decide: `hero-front.png` becomes "front", and `hero-walk_0.png`, `hero-walk_1.png` and so on become one movement "walk". What all names have in common is left out. All drawings of one movement need the same size and the same place for the ground.

The command sees by itself whether the drawings have flat colours or are painted. `--flat yes` or `--flat no` decides it for you. A cartoon with flat colours comes back almost exactly: a test drawing was off by 1 of 255 in its colours and by 0.02 points at its outline. In a painting the soft shading turns into flat areas, and that can be seen: about 8 of 255.

Under 300 points in height fine lines become rough, and the command says so. Drawings over 1100 points are traced at 900, because a line wider than five points no longer counts as a line.

### Eyes that blink, a mouth that speaks, arms that bend

Nobody can guess from a picture where an eyelid ends, so this part is marked by hand, in one file:

```powershell
node tools/eid.js character drawings --name hero --touch hand.json
```

Places are points in the pictures of `hero-parts`, counted from the upper left corner.

```json
{ "front": { "face": {
  "eyes": [ { "top": [[60,82],[66,75],[74,72],[82,75],[88,82]], "low": [[88,84],[82,78],[74,75],[66,78],[60,84]],
              "lid": [[60,84],[66,92],[74,95],[82,92],[88,84]], "iris": [74,84,8,10], "shine": [[77,80,2.5,2.5]] } ],
  "brows": [ { "d": [[62,64],[74,60],[86,64]], "w": [1,2.4,1] } ],
  "mouth": { "d": [[90,120],[98,124],[106,120]], "w": [1,2.4,1] } } } }
```

`top` is the upper side of the lashes from left to right, `low` their lower side from right to left, and `lid` the lower edge of the eye from left to right. `iris` and `shine` are ovals: middle, half the width, half the height. Without this file the figure stands, moves and walks, but `blink`, `mood` and `say` change nothing.

Bones are marked in the same file under `"rigs"`: the parts that one drawing is cut into, and for each bone where it begins and ends. With bones a figure can walk, run, sit and reach without a drawing for each step. This is the longest handwork. [test/pip.js](../test/pip.js) shows a small complete figure with bones, and [examples/drawn.eid](../examples/drawn.eid) lets it walk.

### A realistic person from photos

There is no single command for this yet. `node tools/eid.js character photos --name hero --photos` prints these steps with your file names.


Here a name like `person.json` stands for your own. Times are from the second character onward.

| Step | Tool | Time |
| --- | --- | --- |
| 1. Trace the lines: lids, lips, brows, sides of the nose, jaw, profile | by eye on enlarged pictures, into `marks.json` | the only handwork, about 10 minutes |
| 2. Find the cameras and the face | `python tools/fit_face.py film/people female marks.json person.json` | 15 s |
| 3. Build head, body and clothes, and let the clothes settle | `python tools/film_person.py film/people female person.glb --look person.json --drape person.npy` | 70 s, later 30 s |
| 4. Trace the colours of the skin from the pictures | `python tools/trace_skin.py person.glb person.json marks.json tint.png`, then step 3 again | 30 s |
| 5. Comb the hair along locks that were drawn over the pictures | `python tools/trace_hair.py person.glb person.json locks.json`, then step 3 again with the cut `"drawn"` | 20 s, and handwork for the locks |
| 6. Check against the pictures, same camera, same base line | `python tools/beside.py person.glb person.json marks.json check.png` | 25 s a view |
| 7. Judge eyes, mouth and nose from close by | `tools/room.py` keeps the renderer open: many close windows from one load | 15 s for four |
| 8. All sides beside the sheet | `python tools/turnaround.py person.glb person.json sheet.png` | 25 s a side |

What the first character taught, so that nobody learns it twice:

- **All views of one sheet stand on one base line.** Same height, same size, same level: `"baseline": true`. Without it every view got its own nod, and the face was pulled by up to 13 mm to make up for it. The owner saw that, not the numbers.
- **One smooth change of the whole head, not many small pulls.** Single pulls tore the eye corners and gave a second chin.
- **Trace lines, not points.** 25 points left most of the face to guessing. About 130 points along traced lines brought the middle error in the front view to 0.4 mm.
- **Be sharp on the face, not behind it.** The comparing camera was focused on the middle of the head, 75 mm behind the skin, and the longer its lens, the more it blurred. We called the skin too smooth and the camera was it. Now a point on the face is drawn 0.04 mm wide.
- **Give her the light of her picture.** `"light": "day"` in the marks takes soft daylight. A hard lamp from the side makes any face look harder. Hold cheeks, nose and chin against the picture in numbers: when red, green and blue are off by the same share, it is the light and not the skin.
- **The lid has a thickness.** The lines of an eye are traced where the white ends. The front edge of the lid lies further out, 0.35 mm above and 0.95 mm below: `"rims": [0.35, 0.95]` in the marks. Without it the lid covers a millimetre of the eye.
- **Eyes, in this order:** the fold above the lid (`"fold": {"above": 2.9, "deep": 0.45, "dark": 0.8}`, in millimetres), the dark line between the roots of the lashes (`"lash_line": 0.9`), lashes that lean together into 15 to 25 points, few of them below (`"lashes": {"join": 1, "points": 22, "low": 0.5}`), the size of the iris, and where it stands. An iris stands about 2 to 4 degrees further out than the line of sight, `"gaze": [3, 1.5]`, or she squints.
- **Hair colour last, and by numbers.** First the light of the picture, because hair shows its brown only under a bright sky. Then compare dark, middle and bright places, and how much red there is against green and blue. Pigment alone goes from black over gold to copper. A cool brown has to be named: `"hair": {"colour": [0.0052, 0.0016, 0.0007], "vary": 0.6, "tips": 0.04, "along": 0.16, "around": 0.22}`. `vary` lets wisps differ in tone, `tips` makes the ends lighter (0.1 already shows pink at the thin ends, 0.3 looks bleached), and smaller `along` and `around` sharpen the shine.
- **Nostrils and throat.** `"nostrils": {"size": 0.74, "soft": 0.8}` makes the openings smaller and their rim round. The base woman's throat leans 26 degrees. Every degree of `posture` for the neck takes more than one from that, and 9 folded it into an Adam's apple. Look at the throat from the side after each change of posture.
- **Cloth and leather have an age.** `"wear"` from 0 to 1, for each piece of clothing, for `"boots"` and for the belt: wool curls up into loops, leather gets lighter on top and along its edges. `"weave": 2` with a dark grey gives black denim. `"boots": {"colour": [0.024, 0.021, 0.019, 0.46], "wear": 0.9, "sole": [0.04, 0.032, 0.026, 0.6]}` gives a leather sole with a welt. Measure dark cloth against the picture: ours was two to four times too dark, and the eye had taken it for black.
- **Draw through the same camera as the picture.** A face seen from 0.7 m and drawn from 1.35 m looks like somebody else.
- **The middle of the face takes its colours from the front picture, the cheeks from the sides.** Two pictures never agree to the millimetre, and a nostril then shows twice.
- **Posture is part of a person.** The base body holds its head far forward. `"posture": {"neck": 9, "chest": 5}` brought the line of the throat to that of the pictures.
- **Research first, then build.** The owner had to say so.

### What did not work, and why

- **Joints that mix two positions.** Where a point belongs half to the upper arm and half to the forearm, the middle of both lies inside the arm, and the elbow gets thin. Now every point turns around the joint, and sleeves and trouser legs are drawn fresh in each pose.
- **Tracing small pictures.** At 390 points in height a picture from a generator has more noise than line. The copy keeps it: ragged shadows, spots, double edges. Cleaning in the tracer took away a part of it, not all.
- **Playing drawn walking pictures as they are.** The 16 pictures of one walk had steps of 40 points and then of 1, so the figure lurched. A walk now takes its distance from the foot on the ground, or its angles from a table of how people walk.
- **Drawing a whole figure from typed coordinates.** It came out stiff. The owner turned it down. Simple things like the robot in the example work that way, a person does not.
- **Taking the darkest colour close by for the figure** when its edge is cut from the paper. A pale cheek beside dark lashes was eaten. The cut now looks straight inwards, and only a loose hair takes the colour of its lock.
- **Seeing each light place inside the outline as a gap.** That punched holes into eyes and toenails. Now a closed gap counts only close to the outline of a head.

What the numbers do **not** say: a small error on a picture is no proof of a right shape in depth. `fit_face.py` therefore tells how much of the face was measured (5% to 1.5 mm from three pictures) and how much is a smooth guess (about 74%), and `--check` leaves each view out in turn. A side view that the fit never saw was off by 1.4 and 1.8 mm in the middle, against 3.6 and 2.6 mm with the base head. Without the front view nothing is won: 3.5 mm before and after.

## What the research found

Searched on 2 January 2027. Licence texts marked "read" were opened at their source, not taken from a summary.

| What | Use for EIDOLON | Licence |
| --- | --- | --- |
| [Google GNM Head](https://github.com/google/GNM) | The best base for real variety: a head with skin, eyes, teeth and tongue, 253 numbers for who it is and 383 for the expression, learned from about 150,000 scans of about 5,000 people. NumPy is enough to run it. It also answers what three pictures leave open | Apache 2.0, read. Needs a download, so the owner decides |
| Google GNM Body (same repository) | Bodies with separate numbers for the skeleton (61) and the soft surface (291). Proportions vary together as in real people | Apache 2.0, read. A first version |
| [NAVER Anny](https://github.com/naver/anny) | Bodies from babies to old people, built on MakeHuman shapes | Code Apache 2.0, shapes CC0, both read. **Leave out the `smplx` add-on: non-commercial** |
| [ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit), light model | Faces and expressions | MIT, read. The full model has other terms |
| FLAME 2023 Open | A head model | CC BY 4.0 with credit, from its site. All other FLAME versions are non-commercial |
| SMPL, SKEL, Basel Face Model | Not for us | Research only |
| [GarmentCode](https://github.com/maria-korosteleva/GarmentCode) | How a pattern maker thinks in parts. We sew with our own code | MIT, read |
| [Dense landmarks](https://arxiv.org/abs/2204.02776) (Wood and others, 2022) | Enough lines on a face give its shape without comparing colours. Our tracing rests on the same idea | A paper |
| Gaussian process models of shape (Lüthi and others, 2018) | The smooth change of the head, and how unsure it is | A paper |

For drawn styles:

- A 3D head turned like a real one does not look drawn. Cheek, nose and mouth have to change with the view ([Rademacher 1999, and newer 2.5D work](https://arxiv.org/abs/2103.15472)). So a style needs its own correction for front, three-quarter and side.
- Games that look like anime avoid everything that looks 3D: the face keeps its own light, shadows have shapes that an artist chose, lines come from a hull turned inside out with a thickness per point, and the movement holds its poses instead of flowing ([interviews with the makers of Guilty Gear](https://www.unrealengine.com/en-US/developer-interviews/how-guilty-gear--strive--hits-an-ultra-combo-with-groundbreaking-visuals-and-gameplay)). We learn the method and never copy a character or a logo.
- Hatching, paper and paint have to do three things that fight each other: look flat, move with the thing, and not flicker ([Bénard, Bousseau and Thollot, 2011](https://diglib.eg.org/handle/10.1111/v30i8pp2367-2386)). Patterns fixed to the thing at a size fixed on the screen are the known way out.
- For drawings between drawings, matching points along strokes keeps lines whole where pictures would melt into each other ([AnimeInbet, 2023](https://github.com/lisiyao21/AnimeInbet), licence not checked, method only).
- Keeping hands and feet where they touch matters more than keeping every angle when a movement goes to another body ([ReConForM, 2025](https://arxiv.org/abs/2502.21207)).

## What works, what does not

Seen on a character: face and profile from three pictures, traced skin, posture, a coat with lapels that settles on shirt and trousers, a strap that presses on the coat, belt, buttons, chain, earring, boots, a layered haircut.

Half done: bone lengths and widths (written, not yet shown on a line-up), a doubt for every place (computed, not yet shown).

Not begun: everything else in the two orders. The next steps, in this order:

1. One performance for any person: the recorded take moves a person made here, whatever their proportions.
2. One word for a style, in the one renderer, for every scene: cel, ink, screen dots, pencil, watercolour, pixels.
3. A head that changes with the view, and the difference from the average laid on a drawn head.
4. GNM as the base for variety, when the owner allows the download.
5. Expressions and speech.

## Real people

A real person's face needs their consent. A person's file says who allowed it and for what, in `"allowed"`. Pictures, measures and finished people of anyone real, and of characters the owner keeps private, stay in `private/`, which git ignores. Nothing is sent anywhere.
