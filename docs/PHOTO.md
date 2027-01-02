# Photographs, retouching and posters

![The same portrait before and after: a brighter face, another colour for the jacket, a mark and some dust gone](../media/photo.jpg)

A photo in EIDOLON is a short text. Each line is one edit. The original picture is never changed: EIDOLON reads it, works the edits out, and writes new files. Delete a line and the edit is gone. Move a number and the picture follows.

```eid
photo "Portrait" {
  open("portrait.jpg")
  remove("607,622", 15)
  mask_ellipse("face", 740,540, 480,640, feather: 90)
  mask_color("face", #b98a79, how: "intersect")
  exposure(0.4, mask: "face")
  mask_color("jacket", #c9a050, sample: 5)
  recolor(#c9a050, #3a819c, mask: "jacket")
  export("screen.jpg", width: 1080, sharpen: 35)
  export("print.tif", profile: "a98-rgb", dpi: 300, sharpen: 60)
}
```

This is the first release. The engine, the words and the command line are here. The window for it is not. [What is missing](#what-is-missing) stands at the end.

## Look and export

```powershell
node tools/eid.js photo render examples/photo/portrait.eid
node tools/eid.js photo render FILE.eid --export portrait-print --out FOLDER --set stops=0.6
node tools/eid.js photo frame FILE.eid --size 1600 --out view.png
node tools/eid.js photo frame FILE.eid --rect 400,300,500,500 --size 1000 --out part.png
node tools/eid.js photo frame FILE.eid --until open.1 --out before.png
node tools/eid.js photo pixel FILE.eid --at 740,540
node tools/eid.js photo mask FILE.eid --name jacket --out mask.png
node tools/eid.js photo inspect FILE.eid
```

| Command | What it gives |
| --- | --- |
| `render` | Every `export` of the photo, or one of them by name. It says how many points lay outside the colour profile and how many were cut at white |
| `frame` | A view of any part at any size. `--until` stops after an edit, by number or by name, so that before and after can be compared |
| `pixel` | One point before and after every edit, how far each mask covers it, the numbers in the file, and the line in the code |
| `inspect` | Every edit with its name, line, place in the text, values, mask and colour space, and the histogram, as JSON |
| `mask` | A mask alone |

`node tools/eid.js help photo` lists all words with their usual values. `make` and `still` work on photos too.

## Examples

| File | What it does |
| --- | --- |
| [portrait.eid](../examples/photo/portrait.eid) | The whole job: face 0.4 stops brighter through a painted region and a colour range, jacket in another colour, mark and dust removed, one version for the screen and one for print |
| [poster.eid](../examples/photo/poster.eid) | An original poster from shapes, waves drawn by a loop, a picture and letters |
| [sitting.eid](../examples/photo/sitting.eid) | Makes `portrait.jpg` from a frame that EIDOLON rendered, opened as light, and adds the mark by rule |
| [sea.eid](../examples/photo/sea.eid) | Makes `sea.jpg` from a frame of `tide.eid` |

![The poster](../media/poster.jpg)

## How it is built up

**Places** are points of the opened picture, counted from its upper left corner. They stay what they are when a crop or a size is added later, so no mask ever slides off its thing. `width_of("a.jpg")` and `height_of("a.jpg")` give the size for formulas.

**Order** is from top to bottom. Each edit works on what the lines above it made.

**Every edit** can also take these five, by name:

| Name | Usual | Meaning |
| --- | --- | --- |
| `mask` | none | The name of the mask that says where |
| `opacity` | 100 | How much, from 0 to 100 |
| `blend` | `"normal"` | How it is laid over what was there |
| `on` | `true` | `false` leaves it in the code and out of the picture |
| `name` | made up, like `exposure.2` | A name that stays when lines are moved |

**Loops, functions, formulas and controls** work as in films. `option("stops", 0.4)` makes a number that the command line can set with `--set stops=0.6`.

## The words

### The picture

| Word | What it does |
| --- | --- |
| `open(file, profile, frame, samples)` | The picture to work on. A film of EIDOLON, `open("shot.eid", frame: 12, samples: 200)`, is rendered and opened as light, without the noise filter. The result is kept until the film changes |
| `canvas(width, height, hex)` | An empty sheet instead. Without a colour it is clear |
| `crop(x, y, width, height, turn, flip)` | What is seen. `turn` is in degrees, clockwise. Without width and height a turned crop takes the largest part that fits |
| `size(width, height)` | The usual size of views and exports. One of the two is enough |
| `display(curve, contrast)` | How light becomes a picture: `"plain"` cuts at white, `"film"` eases bright light into white. `"auto"` is film for frames of EIDOLON and plain for everything else |

### Light and colour

| Word | Values | Works in |
| --- | --- | --- |
| `exposure(stops)` | One stop doubles the light | linear light |
| `white(kelvin, tint)` | 6504 changes nothing, more is warmer. `tint` from -150 green to 150 magenta | linear light |
| `contrast(amount, pivot)` | -100 to 100. `pivot` is the grey that stays, in percent of light | perceptual scale |
| `curve("0,0 25,20 100,100", channel)` | Points from 0 to 100. `channel` is `all`, `red`, `green`, `blue` or `light` | perceptual scale |
| `levels(black, white, gamma, low, high, channel)` | Black and white point, middle, and what they become | perceptual scale |
| `tone(highlights, shadows, whites, blacks)` | -100 to 100. Highlights and shadows look at large shapes, so skin and cloth keep their texture | both |
| `saturation(amount)`, `vibrance(amount)` | From -100. Vibrance spares strong colours and skin | OKLab |
| `hsl(hex, hue, saturation, lightness, width)` | Changes the colours near one hue | OKLab |
| `recolor(fromHex, toHex)` | Gives a thing another colour and keeps its folds, weave, shadow and white shine | OKLab |
| `monochrome(red, green, blue)` | Black and white, with the share of each channel | linear light |

### Sharpness and surface

`sharpen(amount, radius, threshold)` may not push an edge far past its neighbours, which is what makes halos. `blur(radius)`, `grain(amount, size, color, seed)`, `vignette(amount, size, softness, roundness)`. The vignette follows the crop.

### Layers, shapes and letters

`layer(file, x, y, width, height, turn)`, `fill(hex)`, `gradient(fromHex, toHex, x1, y1, x2, y2, shape)`, `rect`, `ellipse`, `polygon(points, hex)`, `line(points, width, hex)`, `text(text, x, y, size, hex, font, align, tracking, leading, turn)`. `y` of a text is the line its letters stand on, and `\n` begins a new row.

`group()` and `end_group()` put edits together on a clear sheet of their own. An adjustment inside touches only what is in the group. Then the whole group is laid down once, with its own mask, opacity and blend mode.

| Blend | Space |
| --- | --- |
| `normal`, `multiply`, `add`, `difference` | linear light |
| `screen`, `overlay`, `soft light` | perceptual scale. What lies above one is set aside and added again |
| `luminosity`, `color` (or `colour`) | OKLab |

Letters use a font that the computer has, by its full name like `"Georgia Bold"`, or a font file beside the photo. Only the finished letters go into the picture, never the font. Check the licence of the font yourself.

### Masks

The first value is the name of the mask. Several lines with one name build one mask. `how` is `"add"`, `"subtract"` or `"intersect"`, and `invert: true` turns the new part around. One mask can drive many edits.

`mask_rect`, `mask_ellipse`, `mask_linear`, `mask_radial`, `mask_brush(mask, stroke, radius, hardness, flow)`, `mask_color(mask, hex, range, soft, light, sample)`, `mask_light(mask, from, to, soft, sample)`, `mask_use(mask, other)`, `mask_feather(mask, radius)`, `mask_grow(mask, radius)` (below 0 it shrinks), `mask_invert(mask)`.

- `mask_color` compares the dye of a thing, not its brightness, so shaded folds belong to it. `light` says how much brightness counts as well. `sample` looks at an average, so noise makes no holes. Try `range` from 3 to 8.
- A mask of colour or light looks at the picture as it is at its own line. The edits that it drives stand below and cannot change it.

### Strokes

A short stroke is a text of points: `"120,80 140,92"`, or with pressure `"120,80,0.5 140,92,1"`. Many strokes live in a small file beside the photo, which the code names:

```text
EIDOLON strokes 1
stroke radius:42 hardness:30 flow:80
312.5,204.1,0.8 318,209,0.9
stroke radius:12 erase
330,215
```

They are paths and never pixels, so they stay sharp at every size.

### Repairs

| Word | What it does |
| --- | --- |
| `remove(stroke, radius, hardness)` | Finds a clean place nearby by itself and heals the mark with it |
| `heal(stroke, radius, fromX, fromY, hardness)` | The same with a source of your own. `fromX`, `fromY` belongs to the first point of the stroke |
| `clone(stroke, radius, fromX, fromY, hardness)` | Copies without adapting |
| `patch(stroke, radius, hardness)` | Builds a larger place anew from pieces of its surroundings, up to 1200 points wide. Above 200 points it takes several seconds |

### Export

`export(file, width, height, depth, profile, quality, sharpen, metadata, dpi, backgroundHex, dither)`. The ending of the name chooses the format. A photo can have many exports.

- `metadata` is `"none"`, `"basic"`, or a list such as `"basic, location"`. Basic keeps the author, the rights, the date, and camera, lens and exposure. The place, serial numbers and the name of the owner, and small pictures inside the file stay out unless you write `location`, `serial` or `thumbnail`. A thumbnail is always made new from the finished picture. Private notes of the camera maker are never passed on.
- An export can never have the name of a file that the photo is made from.
- 8-bit files get less than one step of fixed noise, so that soft skies have no bands. `dither: 0` turns it off.

## Colour

All work happens in linear light with the primaries of Rec. 2020 and the white D65, in 32-bit floats, with alpha multiplied in. That space holds sRGB and Display P3 whole and nearly all of Adobe RGB. Light above one is kept to the end.

The *perceptual scale* is the curve of sRGB, continued above one. 0 is black, 100 is white, 18 percent grey is 46.

A profile in the file is used. Without one a picture is taken as sRGB, and `inspect` and `render` say so. Output sharpening, the display curve and the target profile are applied once, at the very end, in this order. Colours that the target cannot hold move towards grey of the same brightness until they fit.

| Profile for export | |
| --- | --- |
| `srgb`, `display-p3`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `grey` | `a98-rgb` has the numbers of Adobe RGB (1998), `prophoto-rgb` those of ROMM RGB. The profiles are written by EIDOLON |
| `linear-srgb`, `linear-rec2020` | For EXR, and for TIFF from 16 bits |

## Files

| Format | Read | Written |
| --- | --- | --- |
| PNG | 1 to 16 bits, grey, colour, palette, alpha, interlaced; iCCP, sRGB, gAMA, cHRM | 8 and 16 bits |
| JPEG | 8 bits, grey and colour (ffmpeg unpacks it) | 8 bits, by our own encoder. Full colour detail from quality 90 |
| TIFF | 8 and 16 bits and floats; plain, LZW, Deflate, PackBits; strips and tiles | 8, 16 and 32 bits, Deflate |
| WebP | still pictures (through ffmpeg) | 8 bits (through ffmpeg). Quality 100 loses nothing |
| EXR | half and full floats; plain, RLE, ZIP by our own code, others through ffmpeg | half and full floats, ZIP |
| Film of EIDOLON | as light | |

Not supported, each with a clear message: camera RAW, HEIC, AVIF, pictures in inks (CMYK), BigTIFF, moving WebP, TIFF in YCbCr or Lab. Profiles with tables are read for red, green and blue, and not written.

## What is proven

`node test/photo.js`, 40 to 55 seconds on a busy computer:

- 0.18, 1, 2 and 8 go through a group and a file and come back with an error below 1 part in a million.
- 30 operations give the same bits in small tiles and in one piece at full size, and those that look at their surroundings at a third of the size too. Helpers in other threads give the same file as one thread, and the command line the same file as the library.
- Pictures with nothing done to them come back bit by bit, 8 bits in every profile that was tried and 16 bits in sRGB. In profiles with a bare power curve, 16-bit values close to black beside a very bright channel can be off by some steps, because a 32-bit float ends there.
- A view at half size differs from the export at half size by 0.25 of 255 on average and by 1 at most, in the tested picture. Sharpening and grain finer than the view can differ more.
- The numbers are the same on one computer and one version of Node. Another JavaScript engine may round a power or a cube root differently in the last place.

## How fast

`node benchmarks/photo.js`, 24 million points, seven edits with three filters, on a Ryzen 5 3600XT with six cores. Other programs used about 90 percent of the processor meanwhile, so a free computer is faster.

| | |
| --- | --- |
| Open the JPEG and read the code | 1.0 s |
| First view, 1600 wide | 3.1 s |
| One more edit at the end | 0.4 s |
| A brush stroke at the end | 0.35 s |
| A brush stroke below three filters | 1.0 s |
| Real points, 1600 by 1000 | 3.8 s |
| Full export, JPEG | 11 s |
| Full export, 16-bit TIFF | 15 s |
| Largest memory | 1.8 GB |

These are times of the processor. A brush that follows the hand needs the graphics card, which comes later and will be measured against this engine.

## How it is made

| File in `film/tools/photo` | |
| --- | --- |
| `ops.js` | All pixel work. Plain JavaScript without files or Node, so it also runs in a browser |
| `engine.js` | Tiles, and which of them must be worked out again. Runs in a browser too |
| `doc.js` | From the text to the document: names, places in the code, values, masks, clear errors |
| `render.js`, `worker.js`, `piece.js` | `Session`: views, exports, single points, histogram, helpers, stopping |
| `io.js`, `icc.js`, `exif.js`, `png.js`, `jpeg.js`, `tiff.js`, `exr.js` | Files |
| `text.js`, `still.js`, `index.js` | Letters, frames of films, the command line |

A tile is remembered under everything that it depends on: the file, the edits that reach it, and the strokes that touch it. So one more brush stroke costs only the tiles under it.

## What is missing

Against [the order](STUDIO_ORDER_3.md), honestly:

- **The window.** No handles, no live brush, no split view, no undo of its own. The text is the history.
- **Hair.** Selecting by colour next to hair leaves some strands in the colour of the jacket. There is no matting, edge refinement or spill suppression yet. In the portrait it can be seen at 200 percent.
- **RAW files,** lens corrections, noise reduction, clarity, haze, colour wheels, split toning and lookup tables.
- **Selections** by lasso, pen path, magnetic edge, flood fill, subject or skin. Nothing is selected by a learned model.
- **Brushes that paint colour,** tilt, texture, symmetry. Warps, liquify, perspective.
- **Layer styles,** clipping, text on a path, letters that join as in Arabic, guides, several canvases.
- **Soft proofing,** paper and ink simulation, CMYK and HDR delivery with gain maps.
- **Brackets, panoramas, focus stacks, a library, watched folders, tethering.**
- **Edits that live on an actor or a surface** and survive a turn or another camera. An edit belongs to one picture.
- **The graphics card.** Everything runs on the processor.

## Sources

Techniques come from papers, written in our own code, and each is named where it is used: Bradford adaptation (Lam, 1985), the colour of glowing bodies (Krystek, 1985), OKLab (Ottosson, 2020), monotone curves (Fritsch and Carlson, 1980), bends (Schlick, 1994), blending (Porter and Duff, 1984, and the W3C), fast blur (Kovesi, 2010), local statistics (Lee, 1980) with averaged lines (He, Sun and Tang, 2010), area coverage (Levien, 2016), moving largest value (van Herk, 1992), resampling (Mitchell and Netravali, 1988), healing (Perez, Gangnet and Blake, 2003), filling from examples (Efros and Leung, 1999, and Wexler, Shechtman and Irani, 2004), the cosine transform of JPEG (Arai, Agui and Nakajima, 1988). No library, profile, font or picture from elsewhere was added.

