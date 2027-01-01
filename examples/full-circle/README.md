# Full circle

An 18.5 second showcase film in three shots: glass marbles fall on a table above the sea, a steel ball goes through a brick wall, and the sun stands over the water. Every picture and every sound comes from the programs in this folder.

| File | What it is |
| --- | --- |
| `marbles.eid`, `wall.eid`, `sun.eid` | The three shots |
| `sound.eid` | The soundtrack, worked out from arithmetic |
| `edit.eid` | Cuts, words on screen and sound together |
| `render.py` | Renders a shot in pieces, so that an interruption costs one piece at most |
| `half.py` | Makes full HD from 4K, four pixels into one |
| `assemble.sh` | Puts the pictures, the cut and the sound into the finished film |

The marbles were rendered at 4K with 64 rays and 16 moments for each picture, then made half as large. Below 64 rays, blurred glass turns into square blobs. The other two shots were rendered at full HD. Run this from the repository root for each shot, here for the sun:

```powershell
node tools/eid.js studio bake examples/full-circle/sun.eid --out examples/full-circle/sun.eid3
python examples/full-circle/render.py sun --out examples/full-circle/final/sun
```

For the marbles, add `--size 3840x2160 --spp 64` and give a folder of its own, then run `half.py` from there to `final/marbles`. On an RTX 5050 Laptop GPU the sun took 6 minutes, the wall 67 and the marbles 88. Allow about 2 GB for the files in between.

Then make the soundtrack, and put everything together with `assemble.sh` (it needs Git Bash and FFmpeg):

```powershell
node -e "const s=require('./film/tools/studio/build.js').compile('examples/full-circle/sound.eid');require('./film/tools/studio/foley')('examples/full-circle/sound.wav',s,0,s.frames)"
```

The finished video is not in the repository because of its size.
