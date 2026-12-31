# Change journal

Newest first. Each entry says what changed, why, the proof, how to undo it, and one plain sentence for the owner.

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
