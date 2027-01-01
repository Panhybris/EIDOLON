# Pictures -> three lossless shots -> the cut with sound, with and without words on screen.
set -e
cd "$(dirname "$0")"
for s in marbles:168 wall:132 sun:144; do n=${s%%:*}; want=${s##*:}; have=$(ls final/$n/*.png | wc -l); [ $have = $want ] || { echo "$n has $have of $want"; exit 1; }; done
for n in marbles wall sun; do ffmpeg -v error -y -framerate 24 -i final/$n/%06d.png -c:v ffv1 -pix_fmt gbrp shot_$n.mkv & done; wait
E=../../tools/eid.js; F=${FONT:-C:/Windows/Fonts/CascadiaMono.ttf}
node $E film render edit.eid --out full_circle.mp4 --font $F
node $E film render edit.eid --out full_circle_clean.mp4 --font $F --set captions=0
ls -la *.mp4
