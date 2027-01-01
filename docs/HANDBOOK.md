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

Each of the specialized surface treatments replaces the previous one. The plain, wool, skin, steel and leather presets support the older wear controls. Keep the samples high when evaluating bright reflections and defocus. A higher number of pixels alone does not remove noise. Use `--raw` when you want to inspect noise before coverage reconstruction and denoising. Display mapping and bloom still apply. For linear values use the [plate workflow](ECLIPSE.md#linear-output).

Add `--smart` to a final render to send the rays where the grain is. The renderer looks at the whole picture with a quarter of the rays, then gives glass, blur and soft shadow more and plain sky fewer. It stops when the picture holds no more grain than `spp` rays in every pixel would leave. With the same grain, a sunset at sea took about 15 percent less time in 4K with 64 samples, and about 30 percent less in full HD with 256. Marbles in the sun took about 13 percent less and a dusty wall 6 percent less, both in full HD with 256. Small or quick pictures gain nothing, and neither do films with clouds or people, or films with glass and fewer than 16 samples for each moment of the shutter. There the option does nothing.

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
| `studio_day(sunHeight, heading, haze, strength)` | A clear sky and its sun, worked out from air, ozone and haze. The camera sees the sun's disc. Sun height from 1 to 90 degrees. Haze 0.05 is very clear, 0.3 is milky |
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

