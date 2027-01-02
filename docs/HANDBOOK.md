# EIDOLON handbook

## Make your first film

Use PowerShell from the repository root. Start with the [Windows setup](../README.md#build-studio-on-windows) to install the rendering tools. Node alone runs the compiler and math examples. On systems without the Windows launcher use `node tools/eid.js` in place of `.\eid` for language commands.

```powershell
.\eid new light mylight.eid
.\eid check mylight.eid
.\eid still mylight.eid 45
.\eid make mylight.eid
```

Open `mylight.mp4`. Look at the reflection on the right. Move the second light a little to the left in the code and run `.\eid make mylight.eid --out second.mp4`. The two files are now easy to compare. The default names are protected from accidental overwrites. An explicit `--out` selects the exact destination and can overwrite an existing file.

## Start with a shot you like

Each starter gives you editable EIDOLON source. Pick a fresh filename. No cloud account is used.

| Command | You get | A useful first edit |
|---|---|---|
| `.\eid new eclipse` | [Eclipse](../examples/eclipse.eid), a 4K brass orrery | Try `--set angle=30` |
| `.\eid new desk` | [A glass bead, wood, paper and a dish](../examples/still_life.eid) | Change the glass index or move an area light |
| `.\eid new light` | [A glazed ball lit from two angles](../examples/first_light.eid) | Change the hex color |
| `.\eid new tide` | [Tide clock](../examples/tide.eid) | Change the heading of a wave |
| `.\eid new planet` | [A meteor and a breaking planet](../examples/faultline.eid) | Adjust the ejection speed |
| `.\eid new bike` | [Two bikes and a wet road](../examples/sundown.eid) | Replace one paint color |
| `.\eid new wall` | [A sphere and a wall](../examples/breakthrough.eid) | Try `--set speed=7` |
| `.\eid new cut` | [Timeline animation](../examples/first_cut.eid) | Change the title and end position |
| `.\eid new math` | [Scientific calculations and tests](../examples/lab.eid) | Use `.\eid run math.eid` |

```powershell
.\eid new eclipse
.\eid board eclipse.eid --size 640x360 --picks 0,75,132,239 --cols 2
.\eid still eclipse.eid 132 --size 1920x1080 --spp 48
```

Look for the `film` block near the end of the file. The four camera keys pull back as the moon crosses its light source. Move the first key forward or adjust the focal length. For a closer look at how the mechanism works, see [Inside Eclipse](ECLIPSE.md).

## Reading the code

Save the following as `pearl.eid`.

```eid
film "Pearl" 2s {
  sky(#273344)
  camera(0, -0.5, 1, 4)
  camera(2,  0.5, 1, 3.5)
  lamp(-2,3,2)
  paint(#5fa88e, roughness:0.23, clearcoat:0.6)
  ball(0,0,0,0.65)
}
```

- A `film` block opens a 3D scene. The quoted text is the title, and `2s` is the duration. Default output is 1920 × 1080 at 60 fps. Write `film "Pearl" 2s at 30 size 960x540` to change it. Durations must cover whole frames.
- X goes right, Y goes up, and the camera here looks toward the origin from positive Z. A plain number is a length in metres. You can also write `45cm`, `2m` or `30deg`. See [Units](#units). Times are seconds. See `.\eid help camera` for the order of the values.
- `paint` affects the shapes built after it. Use `#abc`, `#aabbcc` or six hex digits in quotes. A `surface` or `glass` setting applies to that paint until the next material is selected.
- Name optional values with a colon. Put positional values first. Named arguments are evaluated in the order shown by help. Use a `let` first if an expression changes state.
- Inside the block, `ball` means `studio_ball`. Outside it, helper functions still use full names. New film words have local scope. Existing `on start` programs keep their original syntax. Use a single film or edit block as your project's entry point.

Look up what you need in the terminal.

```powershell
.\eid help film
.\eid help edit
.\eid help paint
.\eid help key
.\eid help math
```

The compiler checks argument names, types and duplicate options before rendering. Help displays default values with an equals sign. In source, pass a named option as `roughness:0.4`.

## Lighting and materials

Try `starburst(1.04,13)` inside a film block. The strength runs from 0 to 3 and the second number rotates the six rays in degrees. The defaults are 1 and 12. The effect requires bloom above zero and a bright source. To compare frames, render one with `--starburst 0` and a second with `--starburst 1 --rotation 30`. Both files retain the normal bloom. This post-processing approximation operates on displays of at least 128 pixels along the shorter dimension. Linear radiance exports are unaffected.

For a bigger reflection, increase the area light's width or height. To show curvature, place a narrower source behind the subject and keep part of the object in shade. See [the two soft light sources](../examples/first_light.eid).

| Call within a film | Meaning |
|---|---|
| `area(-2,3,1, 0,0,0, 1,2, 18,15,12)` | Aim a 1 by 2 metre rectangular emitter at the origin |
| `paint(#a5683b,0.4)` then `surface("wood")` | A sawn surface with axial grain along the object's X direction |
| `surface("timber")` | Another cut with fine grain fitted to a different wood scan |
| `horizon("dusk",-28,3.65)` | Rotate the linear environment by −28 degrees and scale its light. Your sky colour acts as a tint. |
| `surface("paper")` | Fine fibres, soft light through a single sheet and damp edges on a floating hull |
| `surface("plaster")` | Matte lime render with mineral grain and vertical weathering |
| `surface("ceramic")` | Small irregularities in glaze and clay |
| `surface("basalt")` | Rough stone with a damp region close to world height zero |
| `surface("pigment")` | A red absorbing film with variable gloss. Choose a red base paint. |
| `surface("water")` | Dark reflective interface with filtered ripples. Use a dark blue base. |
| `paint(#d9f7fc,0.06)` then `glass(1.52,0.25)` | Smooth glass with color specified over 25 cm of travel. Use a closed mesh and enough bounces. Lamps and the sun shine through it and gather behind it. [See the pool](../examples/pool.eid) |
| `iridescence(410,1.77)` | A 410 nm thin layer with an angle-dependent color response |
| `facet(0,0,0, 1,0,0, 0,1,0)` | A triangle with three distinct, non-collinear points |
| `outline(0.1,0)` then `plate(0,0,0,0.004,0.0005)` | Cut a flat part from sheet. Give the points of its edge in the part's own X and Z. A third value from 1 up starts a hole. The last value of `plate` is the polished bevel |
| `linear(0.88,0.61,0.25,0.2,1,0,0)` then `machined("turned",0.0012,0.075)` | Metal with tool marks. `turned` runs in circles around the part, `brushed` runs along its X, `spotted` overlaps small discs. Then the groove pitch in metres and its steepness. [See the watch](../examples/watch.eid) |

Each of the specialized surface treatments replaces the previous one. The plain, wool, skin, steel and leather presets support the older wear controls. Keep the samples high when evaluating bright reflections and defocus. A higher number of pixels alone does not remove noise. Use `--raw` when you want to inspect noise before coverage reconstruction and denoising. Display mapping and bloom still apply. For linear values use the [plate workflow](ECLIPSE.md#linear-output).

## Light and darkness

A whole scene with a moon, a candle, a lamp in fog and a place where no light comes out:

```eid
film "Courtyard" 4s at 24 size 1280x720 {
  night(24, 20, phase:0.42)
  lens(0, 2.4,1.5,5, 0,0.8,0, 32,5.4,4)
  paint(#8a8378, 0.7)
  box(0,-0.05,0, 14,0.1,14)
  box(-1.2,0.6,-1, 1,1.2,1)
  tag("crate")
  spot(-3,3.4,1, 0.6,0,0, widthDeg:36, soft:0.5)
  kelvin(3200)
  lights("not","crate")
  fog(0,1.2,0, 8,2.6,6, 0.12)
  candle(0.8,0,1.6)
  darkness(2.4,0.9,-1.6, 1.3, 0.999)
}
```

| Call within a film | Meaning |
|---|---|
| `spot(-3,3,1, 0,0,0, 40,0.4, 30,27,22)` | A spotlight that aims at a point. `widthDeg` is the whole opening of the cone. `soft` is 0 for a hard edge and 1 for one that fades from the middle. The light is measured as in `lamp`. The last value is the size of the lens, which softens shadows |
| `kelvin(2700)` | Gives the light before it the colour of a glowing body and keeps its brightness. 1900 is a candle, 2700 a bulb, 5600 daylight, 10000 a blue sky. White is daylight |
| `flicker(0.35,2,7)` | The light or glowing object before it lives like a flame. Amount from 0 to 1, flickers a second up to 2.4, and a number that picks the pattern. It never flashes more than three times a second |
| `candle(0.8,0,1.6, 1, 7)` | A candle of 10 cm on that spot, with a flame and its flickering light. `key` after it carries the candle with its light. `fade`, `flicker` and `lights` after it act on the light |
| `day(-6,20)` | Twilight. The sun may stand down to 18 degrees under the horizon. -4 to -8 is the blue hour. From -5 on the first stars come out |
| `night(24,20, 0.42, 8000, 1)` | A clear night: how high the moon stands and where, its phase (0 new, 0.25 half, 0.5 full, 0.75 half again), how many stars, and the strength. A moon under the horizon leaves starlight only |
| `flag(0,2,0, 0,3,1, 1,0.7)` | A black board that faces a target and takes light away. The camera and mirrors do not show it |
| `unseen("camera")` | The thing before it is not seen by the camera. It keeps its shadow and its mirror image. `unseen("shadow")` leaves only the shadow |
| `darkness(2.4,0.9,-1.6, 1.3, 0.98)` | A ball of darkness. Light on its way through dies, for the camera and for every lamp. Of light that goes straight through the middle the amount 0.98 takes 98 parts of 100. The border is soft. Use several at once |
| `fog(0,1.2,0, 8,2.6,6, 0.12, #dfe6ee)` | A bank of fog in one place: middle, width, height, depth, density for each metre, colour. It catches lamp light, so a beam shows in it. Black fog swallows light |
| `tag("crate")` then `lights("not","crate")` | `tag` gives the thing before it a name. `lights` after a light says that it falls on everything but that, or with `"only"` on nothing else. Several things may share a name, and a light may have several names |

- `fade(2,0)` after `darkness` or `fog` changes how thick it is over time.
- With a night or a twilight the sky has its own colours. The colour in `sky()` is not used. Its exposure, bloom and samples are.
- The full moon is about 400 000 times weaker than the sun. So the camera opens up in the dark: strength 1 is always a picture that a photographer would take. To make it darker use a lower strength or exposure. `day(-7,16)` and `night(11,27)` together give a moon in the twilight.
- A film may have up to 1024 lights. With more than 24, each ray picks the lamps that matter most at its place, by power, distance and direction.
- A glowing object cannot be given to chosen things only, and `lights` changes light that comes straight from the lamp. Light that bounces off a wall still reaches everything.
- The disc of the moon and a candle flame are shown as bright as a film can hold. True ones would be white holes.

See [Lantern](../examples/lantern.eid), a boat that comes out of the dark, and [Blue hour](../examples/blue_hour.eid).

### Teach EIDOLON a surface

Use an evenly lit, front-facing photo of one surface you own or can use. Crop out shadows, writing, borders and other objects. Supply a non-interlaced 8-bit PNG at least 1024 pixels wide and tall. For wood with vertical grain add `--turn` so it runs along local X. The physical width belongs to the entire image. A separate matching roughness map is optional.

```powershell
.\eid learn wood board.png --metres 0.4 --turn --roughness finish.png --out oak.eidmat
```

The command prints the measured paint colour and roughness, then reports validation error. Keep `oak.eidmat` beside your film. Type `paint(#9f795a,0.53)` followed by `surface("oak.eidmat")` before drawing the board. Change the paint colour to stain it. Use the same approach with paper, plain, ceramic, wool, leather, steel, skin, basalt or pigment. The fit models small-scale appearance. It cannot infer an index of refraction, surface tension, or a full reflectance function from one view. When no roughness map is supplied, choose the roughness yourself. The example emitted in that case uses 0.55.

The fitter uses three 512 × 512 corners and keeps the lower-right corner separate. Its two numeric errors compare the generated texture to that held-out patch. Lower is better for that material and image. The test only measures local contrast statistics. The original photograph stays on your computer. Reusing an existing output filename is blocked to protect your earlier fit.

To supply your own lighting, put a linear half-float RGB or RGBA equirectangular OpenEXR at 2048 × 1024 beside the film. Use `horizon("studio.exr",0,1)`. The upper hemisphere supplies the visible sky and the light seen by secondary rays. Filenames for custom materials and skies use letters, digits, hyphens and underscores before the extension. See [measurements and source credits](../THIRD_PARTY_NOTICES.md).

## Motion, waves and sound

This entire program makes a floating marker. The water grid is stationary in world space while each wave changes its height and normals.

```eid
film "Buoy" 3s {
  sky(#304562)
  camera(0,0,0.58,2.1)
  lamp(-1,2,-1)
  lamp(2,1,1, red:4, green:2, blue:1)
  paint(#0c2836,0.12)
  surface("water")
  wave(0.055,2.1)
  wave(0.022,1.3,53,75)
  sea(0,0,0,12,12)
  tide(8)
  paint(#ef812c)
  ball(0,0,0,0.16)
  buoy(0.28,0.28)
}
```

Use `surface("water")` and `tide()` together for moving fine ripples. Omit `tide()` to freeze the surface texture. A nearby buoyant paper facet bends the reflection where the sheet overhangs the surface. [See the wave functions](../examples/tide.eid).

Each wave takes amplitude, wavelength, heading in degrees and phase in degrees. The last two default to zero. `tide` takes water depth and gravity. Place it directly after a sea with wave components. `buoy` takes the contact length, beam and optional response time. A larger response time makes motion settle more slowly. Author horizontal travel with keys. Vertical position becomes the offset above the sampled water. The calculation uses small-amplitude wave theory and a damped support model. It does not compute breaking waves, pressure around the hull or a two-way wake.

`key(0.6,1,0,0)` places the most recent object at X = 1 after 0.6 seconds. Keys are absolute and times increase. Specify both start and end. Use `body(1)` instead of keys to simulate a supported box or sphere. Use `knock(0.6,1,0,0,670,0.13,0.3)` to excite a damped sound at contact. Its values are time, position, frequency, decay time and gain. An ocean with tide or a knock adds stereo effects to a render. This is a procedural approximation. Room acoustics and contact timing still need author input.

### Storms, lighthouses and a soundtrack

[paper_boat.eid](../examples/paper_boat.eid) is a 15-second film in three shots. Render one with `--set shot=1`, `2` or `3`. It uses these functions:

| Function | What it does |
| --- | --- |
| `studio_horizon("storm", turn, strength)` or `"clearing"` | `storm` is thick cloud, brightest overhead. `clearing` is a night sky with clouds |
| `studio_day(sunHeight, heading, haze, strength)` | A clear sky and its sun, worked out from air, ozone and haze. The camera sees the sun's disc. Sun height from -18 to 90 degrees. Under 1 degree it is [twilight](#light-and-darkness). Haze 0.05 is very clear, 0.3 is milky |
| `studio_clouds(cover, base, wind, heading, seed)` | Fair-weather clouds with volume, after `studio_day`. Cover from 0.02 to 0.95. Base in metres, wind in metres per second. They throw shadows. [See them](../examples/fair_weather.eid) |
| `studio_rain(amount)` | Rain from 0 to 1, with rings on the water |
| `studio_chop(sharpness, foam)` | Pointed waves and white crests, after `studio_tide` |
| `studio_afloat(clearance)` | The camera rides the swell |
| `studio_crag(x, y, z, radius, seed)` | A rough boulder |
| `studio_bolt(x, y, z, x2, y2, z2, width, seed)` | A branching stroke of lightning |
| `studio_beam(heading, degreesPerSecond, pitch, width)` | Turns the lamp just before it into a beam |
| `studio_mist(color)` | Colour of the haze |
| `studio_fade(second, level, target)` | Brightens or dims the last light or glowing object. `target` can also be `"sky"`, `"rain"` or `"exposure"` |
| `studio_sound(kind, second, length, hertz, gain, pan)` | `rain`, `wind`, `sea`, `thunder`, `strings`, `choir`, `bell` or `creak` |

With 192 samples or more, sparkles on the water stay sharp instead of being smoothed as noise.

### Photographed places as Gaussian splats

`studio_splat("garden.ply", x, y, z, rotateX, rotateY, rotateZ, scale)` places a captured scene beside your film file. It reads the common binary `.ply` layout with up to one million blobs. The light is already in the photographs, so a splat glows with its own colours, hides what is behind it and casts a soft shadow. Lamps do not relight it. Check the licence of a capture before you use it.

### Lamps in a live game

Lamps in the live view cast real shadows by default. The method is called SiHTIR: each lamp remembers how far its light reaches, and every pixel checks that memory with one real shadow ray. `eid play game.eid --lamps 4` uses four plain shadow rays instead, and `--lamps 0` brings back lamps without shadows.

### Detail around the subject

`studio_detail(1)` strengthens local contrast and edges where the picture is in focus. Use 0 to 2. It changes brightness only, never colour, and leaves strong edges free of halos. The default is 0.

### Land

`land` makes a ground, and each line after it changes the ground once more, in the order of the text. Three or four lines are enough for a landscape.

```eid
film "Hills" 4s at 24 {
  day(18, 60, 0.12)
  sky(#ffffff, 8, 0.05)
  land(0,0,0, 60,60)
  hill(-8,-10, 22,13)
  rough(7, 22)
  erode(0.5)
  cover("alps")
  brush("dig", 2.5, 0.8, "-20 24 -4 16 6 20 24 12")
  paint(#6d4a30, 0.7)
  surface("wood")
  box(12,1,14, 3,2,2)
  stand(0.1)
  lens(0, 2,ground(2,28)+3,28, 0,ground(0,0)+2,0, 30,30,8)
}
```

| Word | What it does |
| --- | --- |
| `land(x, y, z, width, depth, divisions)` | A level ground at height y. The cells are square. `divisions` counts them along the longer side, up to 1024, normally 256 |
| `hill(x, z, radius, height, shape)` | A hill, or a hollow if the height is below 0. Shape -1 is flat on top, 0 round, 1 pointed |
| `ridge(x1, z1, x2, z2, width, height, shape)` | A straight chain, or with a height below 0 a ditch. For one that bends, use a brush |
| `level(x, z, radius, height, soft)` | A level place for a house. Its height is the one that `ground` tells. `soft` is how far the edge runs out, as a part of the radius |
| `rough(height, size, seed, sharp)` | Natural unevenness. Height and size of the largest forms in metres. `sharp` goes from 0, rolling, to 1, sharp crests |
| `terrace(step, sharp)` | Level steps, as in a rice field or a quarry |
| `erode(amount, seed)` | Rain. Streams cut valleys that branch, steep slopes slide, and earth settles below. 0 to 1, always the same from the same seed |
| `brush(kind, radius, strength, points)` | One stroke by hand along the points "x z x z". `raise`, `dig` and `rough` take metres. `smooth` and `level` take 0 to 1, and `level` keeps the height where the stroke begins. `grass`, `soil`, `rock`, `sand` and `snow` paint what lies there, and a strength below 0 takes it away |
| `cover(kind, snowLine, greenLine, layers, stones)` | What lies on the land: `alps`, `meadow`, `desert`, `beach`, `moon` or `snow`. Snow lies above the snow line, grass grows below the green line, on a beach above it. Both are heights in the world, and 0 lets the land decide. A beach takes y = 0 for the sea. Layers in the rock and loose stones go from 0 to 1 |
| `blades(count, height, reach)` | Real blades of grass where grass lies, within `reach` metres of the camera. They stand still |
| `ground(x, z)` | A number for formulas: the height of the land so far. Put a camera or a wall on it |
| `stand(sink)` | The object just before it stands on the finished land. Its y and the y of all its keys count from the ground below it, so it goes along when you change the land later |

Without `cover`, a land takes the paint before it, like any other object. A land does not move. Up to 8 lands fit in one film, and where two overlap, `ground` tells the higher one.

A body from `studio_body` lands on the slope and rolls down. A wall from `masonry` stands on a level footing of stone that goes down to the lowest ground below it, and with `stand()` its lowest row lies on the highest ground below it. The grass does not bend under a body. [valley.eid](../examples/valley.eid) is a whole mountain valley, and [hillside.eid](../examples/hillside.eid) shows rolling balls and a wall.

In the picture the air takes its share of distant mountains from the haze of `day`. Water, clouds, fur and lamps work together with land. A land of 1024 divisions with `erode` takes about five seconds to make. Strokes after it take milliseconds.

### Water that pushes

| Function | What it does |
| --- | --- |
| `studio_float(drag)` | Put it after `studio_body`. The body floats, tilts or sinks by water pressure on its real shape. Needs a sea with `studio_tide` |
| `studio_spray(amount, windX, windZ)` | Put it after `studio_chop`. Breaking crests and hulls throw drops that fly, slow down and break up |

A body moves with the waves but does not make new ones, so it bobs longer in calm water than a real one. [See the crates](../examples/flotsam.eid).

### Walls that break

`studio_masonry(x, y, z, width, height, depth, brickLength, brickHeight, material)` builds a wall whose joints carry stress. When a blow or a fall loads a joint beyond its strength, it opens, and loose parts become bodies with their true mass. Materials: `brick`, `mortar`, `concrete`, `glass`, `oak`, `steel`. The bottom row is fixed to the ground. Use up to 1200 bricks. Brick, mortar, concrete and glass blocks also snap, split and crumble into irregular pieces when a blow is hard enough. A slow push cracks the wall into panels and a fast one punches through, because every brick has weight. [See the wall](../examples/breach.eid) and [a hard blow](../examples/rubble.eid).

Brick walls have mortar in the joints. Cracks in brick and concrete throw dust that drifts with the air, settles and casts shadows. `studio_dust(amount)` changes how much: 1 is normal, 0 is none, 20 is the most.

### Falling, sliding and stacking

Bodies made with `studio_body` are advanced 1920 times a second. `node test/forces.js` compares falls, bounces, slides, rolls, collisions and stacks with textbook answers.

To put a whole person in a film, with skin, hair and clothes, see [People](PEOPLE.md).

## Edit, test and export

Use `edit` for a 2D timeline. Here coordinates are pixels starting at the top left. The renderer draws later layers on top. The following program animates a title.

```eid
edit "Opening" 2s at 30 size 1280x720 {
  card(#152031,0,2,0,0,1280,720)
  title("Eclipse",0,2,90,320,64,#f2e7cb)
  move(135,320)
  fade(0.3,0.4)
}
```

`.\eid make` detects the block and selects the 3D or editing tools. For footage, sound mixing, sequencing and export formats, see [Editing](EDITING.md). For exact rendering controls try `.\eid studio --help`. To regenerate the final desk comparison use `.\eid make examples/still_life.eid --spp 96 --samples 6 --out desk.mp4`.

## Units

Write a unit right after a number: `2m`, `45cm`, `70kg`, `3m/s`, `9.81m/s²`, `5N`, `9J`, `101kPa`, `1000kg/m³`, `37°C`, `2m²`. EIDOLON follows the units through the whole formula, refuses a wrong mix and converts a right one.

```eid
fn fall(height: m) -> s {
  return sqrt(2 * height / 9.81m/s²)
}

on start {
  let energy: J = 0.5 * 2kg * sq(3m/s)
  log energy            // 9
  log fall(20m) / 1s    // 2.02
  // let wrong = energy + 1N   You can't add an energy and a force
}
```

- After `:` a unit works like a type for `let`, function values and lists. A plain number given there takes that unit, so `fall(20)` means 20 m.
- To read a value in a unit, divide by it: `speed / 1m/s`.
- `5m²` is five square metres. `m` may be a variable, so write `20N / 1m` for newtons per metre.
- A game keeps lengths in points, 16 to a metre unless `metre` says otherwise. A film keeps them in metres.
- A variable that starts without a unit is not checked. Write `let total: m = 0` to have it checked.

## Write ordinary programs

Use `let` for a variable, `fn` for a function, `on start` for the entry point, and `test` for a repeatable check. The upper limit of `0..4` is excluded. Make a folder and save these two files inside it.

**units.eid**

```eid
fn travel(metres: num, speed: num) -> num needs {} {
  return metres / speed
}
```

**main.eid**

```eid
use "units"
on start {
  for i in 1..4 {
    log travel(i*343,343)
  }
}
test "one second" {
  assert travel(343,343) == 1
}
```

```powershell
.\eid check main.eid
.\eid run main.eid
.\eid test main.eid
.\eid build main.eid app.cjs
node app.cjs
```

A list that grows begins with `list` at the top of the file and the type of what it holds. Nobody has to say how much it will ever hold.

```eid
list names: text
on start {
  push(names, "Ada")
  push(names, "Bo")
  names[1] = "Ben"
  for name in names { log name }
  remove(names, 0)
  log "{count(names)} left, the last is {pop(names)}"
}
```

`push` puts a value behind all others. `pop` takes the last one away and gives it back. `remove` takes one out and closes the gap. `clear` empties the list and `count` says how many there are. The first place is 0. A place that does not exist gives a message, and nothing is changed. A loop over a list goes as far as the list was long when it began, so take nothing away inside it. Saves keep these lists. They cannot hold a struct yet, a function cannot take one as a value, and native builds refuse them. For a fixed number of places, `array marks: num[20]` is there as before. [A program that counts words](../examples/words.eid) uses two of them.

Inside a text, `{value}` puts a value in, `\n` begins a new line, `\t` is a tab, and `\{` and `\}` are the brackets themselves. Every other backslash stays as it is, and a Windows path like `"C:\new\{name}.csv"` keeps all of them. Between `"""` and `"""` a text runs over several lines just as it is written, without values.

```eid
on start {
  let hits = 3
  log "Hits: {hits}\nfn empty() \{ \}"
}
```

A `use` declaration loads a local module. Keep modules inside the project's folder. A pure helper declares `needs {}`. The compiler checks effects. See [Development](DEVELOPMENT.md) for CSV files, typed inputs, command arguments, reusable builds, packages and external WebAssembly modules.

## Calculations

The batch functions accept JSON text so that one call can carry an entire problem. They calculate in JavaScript double precision and return JSON text, preserving that precision for the next call. EIDOLON scalar `num` also uses 64-bit floating point. A store to an `f32` array rounds the value. Use tolerances for tests.

```eid
on start {
  let a = "[[1,0],[1,1],[1,2],[1,3]]"
  let y = "[2,5,8,11]"
  log math_solve(a,y)
  log math_product("[[1,2]]","[[3],[4]]")
  log math_stats(y)
  let bins = math_fft("[1,0,-1,0]")
  log math_ifft(bins)
}
```

The best-fit line has intercept 2 and slope 3. The matrix product is 11. The inverse transform returns real and imaginary pairs.

| Function | What it computes |
|---|---|
| `math_solve(A,b)` | A square solve or full-rank least-squares fit by column-pivoted Householder QR. Singular or underdetermined systems report an error. |
| `math_product(A,B)` | Matrix multiplication with a shape check |
| `math_stats(x)` | Count, bounds, compensated sum, mean and population variance |
| `math_fft(x)`, `math_ifft(x)` | Forward and inverse complex transforms. Input length must be a power of two. Use numbers or pairs of numbers. |
| `math_wave(2.8,8,9.81)` | Angular frequency in radians per second for a gravity wave |
| `math_fresnel(1,1,1.5)` | Unpolarized reflected fraction at normal incidence, about 0.04 |
| `math_vibration(t,440,0.12)` | Damped sinusoid at time t |
| `math_delay(3.43,343)` | Sound travel time, about 0.01 seconds |

These routines use finite precision and bounded memory. Check the residual of an important solve. Very ill-conditioned data can lose accuracy even when a solution exists. JSON must fit the host text pool, and matrix calls cap their work estimate at 128 million terms. Use compiled loops, mapped data or a dedicated numerical library for very large arrays. The built-in functions are also available in packaged Node programs.

## Get help while coding

Start the editor server with `node tools/eid.js lsp` using an editor that supports a custom language server over standard input and output. It supplies errors, local symbols, completion, hover help and same-document definition lookup. Find matching functions and example files with `.\eid brief studio "brass orrery"` or `.\eid brief code "CSV table"`. See [the Eclipse shot brief](ECLIPSE.md#shot-brief).

