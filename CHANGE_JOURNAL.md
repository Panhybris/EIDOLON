# Change journal

Newest first. Each entry says what changed, why, the proof, how to undo it, and one plain sentence for the owner.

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
