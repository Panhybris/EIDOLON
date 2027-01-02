# Panstudio

The window of EIDOLON. On one side stands the code, on the other the picture, and both are the same project. Pull a ball with the mouse, and its number in the code changes. Change the number, and the ball moves. What you see is drawn by the film renderer itself, live.

```sh
node tools/eid.js panstudio my-film.eid     # or a folder; an empty one gets a first film
```

It opens in a window of its own. [Build Studio](../README.md#build-studio-on-windows) first, and run `npm install` in `film/tools/studio`. Without the renderer everything works except the true light.

## What it can do now

| Part | How |
| --- | --- |
| **True light** | The view is a picture of the film renderer, from the film's camera or from wherever you stand. While something moves it is small and quick, at rest it gets finer by itself, up to 2048 samples. `Ctrl+Enter` switches to the quick view and back |
| **Choose** | Click a thing, its line, its row or its bar. All four light up |
| **Move, turn, size** | `G`, `R`, `S`, then pull the handle. Only the numbers that must change do change. Comments, loops, formulas and names stay |
| **Things made by a loop** | Moving one moves all that come from the same line, and Panstudio says how many |
| **Properties** | Every argument of the chosen statement. Type, use the arrow keys, or pull the name sideways |
| **Numbers and colours in the code** | Put the cursor on one, and pull it or pick a colour beside it |
| **Light** | Move, aim and size a light in the picture. Colour, warmth in kelvin, brightness in stops. See one light alone, or the film without it |
| **Movement** | `K` sets a key. Keys are pulled along the timeline. `Space` plays what the film really does, physics as well |
| **Bones** | `P` on a person shows the skeleton through the body. Click a bone and turn it. Pull an orange point, and the arm or leg follows. Pull the hips, and the feet stay. Each pose is written as `joint` lines at this moment and moves there from the pose before. Joints of people go as far as in a body, knees and elbows one way only, until you press *Free joints*. Copy a pose, mirror it, shape its way as a curve, pull its key through time |
| **Bones of your own** | *Give it bones* makes a creature out of a solid thing. Pull the ends of its bones, grow new ones with `E`, mirror left and right, then *Pose it*. *Paint skin* shows in orange what follows a bone, and the brush changes it. What it can do stands in [PEOPLE.md](PEOPLE.md#bones-for-anything-else) |
| **Physics** | *Let it fall* gives a box or a ball weight and makes the floor solid |
| **Darkness and fog** | A ball of darkness or a cloud of fog has a place in the picture and is pulled there. Spotlights, candles, moon and stars come from the menu *Create* |
| **Land** | *Create, Land*, then `B`. Raise, dig, smooth, level and roughen with the brush. Each stroke is a line and can be changed later |
| **Shape people and things** | `B` on a person, a box or a ball. Grab, raise, smooth and more, in the true light. Sliders shape nose, jaw, brows and the rest by name. The strokes lie in a `.sculpt` file beside the film |
| **Photographs** | *Project, New photo*. Crop, straighten, mirror, remove spots, paint masks, pull curves, place words and shapes by hand, see before and after, ask one point what happened to it. The picture itself is never changed. All words stand in [PHOTO.md](PHOTO.md) |
| **Cut films** | Layers are moved, sized, trimmed and shifted in time. `Space` plays all of them with sound |
| **Mistakes** | The message stands under the code with its line and a hint, and the last good picture stays |
| **Undo** | One history for code and picture, `Ctrl+Z` and `Ctrl+Y` |
| **Files** | Save with `Ctrl+S`. Work that was not saved is offered again. When another program changes the file, nothing is lost |
| **Every command by name** | `Ctrl+K` |
| **Make the film** | Up to 8192 points wide and 4096 samples. MP4 with H.264 or HEVC, MKV with FFV1, which loses nothing, or single pictures as PNG with 16 bits or OpenEXR. Films wait in a line while you go on working |

Every film of this repository opens in it. `node test/panstudio-films.js --all --same` opens each of them, moves something, plays it and holds the picture against the one from the command line.

## How it stays one project

- There is no second file format. Panstudio reads and writes `.eid` and nothing else. What you see is always made from the text in the editor.
- The compiler tells the place of each call in the source. So a thing in the picture knows its statement, and which one of a loop it is.
- A change by hand is a small change of the text. A plain number is replaced. To a formula the difference is added, as in `i*0.5 + 0.2`. Pulled again, the `0.2` changes, and back at the start it is gone.
- While you hold something, the renderer draws it where your hand is, before the film is built again. That takes 20 to 200 milliseconds for most films.

## What it does not do yet

Said openly, so that nobody looks for it: layers of animation, a walk that makes itself, drawing in two dimensions, curves for the keys of whole things, wires between blocks, and photographs in the RAW format of a camera. They stand box by box in part E of [TODO.md](../TODO.md), in the order in which they are built. The three orders behind it are [the first](STUDIO_ORDER.md), [the second](STUDIO_ORDER_2.md) and [the third](STUDIO_ORDER_3.md).

Known weak points:

- A new height of the sun takes about six seconds to work out. The same height again is there at once.
- Films with much breaking, such as `rubble.eid`, need one to three minutes until their movement is there. Until then things stand as at the start.
- While bones are shown, clothes go along with the skin. Their real fall is worked out when the bones are put away, which takes up to 15 seconds.
- Bones are shown in the true light only. Skin can be painted for creatures, not yet for people.
- The quick view has no haze and no mirror images of single things. It is for computers without a fitting graphics card, and for the blink between a change and the true light.
- The true light needs a card with Vulkan ray queries. It was tried on one card only, an RTX 3080 with Windows 11.

- Photographs are worked out on the processor. A large one with many masks takes one to five seconds until it stands there in full.

## What it is written in

The films, photographs and people that are made in it are EIDOLON code. The window is JavaScript, and the renderer behind it is C# and programs for the graphics card. `tools/share.eid` counts how much of the whole is EIDOLON. New tools for the window are to be written in EIDOLON, as [AGENTS.md](../AGENTS.md) says.

## Safe by default

- The server listens on `127.0.0.1` only, with a new random key each time. Another website cannot reach it.
- It reads and writes only inside the folder of the project, and writes only `.eid` and `.sculpt` files, finished films into `renders/`, and the files that a photograph names.
- Nothing is sent anywhere.

## For those who go on building

| File | What it does |
| --- | --- |
| [link.js](../tools/panstudio/link.js) | Finds the calls in a text and changes them. Runs in the window and in Node |
| [server.js](../tools/panstudio/server.js) | Files, workers, the open renderer and the line of films |
| [work.js](../tools/panstudio/work.js) | Builds a film in a worker that can be ended |
| [view.js](../tools/panstudio/page/view.js), [truth.js](../tools/panstudio/page/truth.js) | The view and the true light in it |
| [cut.js](../tools/panstudio/page/cut.js), [photo.js](../tools/panstudio/page/photo.js), [brush.js](../tools/panstudio/page/brush.js), [code.js](../tools/panstudio/page/code.js), [main.js](../tools/panstudio/page/main.js) | Layers, the editor, and everything that joins them |
| [Room.cs](../film/src/Room.cs) | The renderer as it stands open, one line of JSON for each question |

```sh
node test/panstudio.js          # the link and the server
node test/panstudio-window.js   # a real browser, used with mouse and keys
node test/panstudio-bones.js    # bones, used with the mouse
node test/panstudio-films.js    # films of each kind, --all for every one
```

The quick view uses [three.js](https://threejs.org) (MIT), which is installed with the other Studio packages.
