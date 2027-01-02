# Panstudio: the third order

The owner's third order from 2 January 2027, word for word. It adds photographs, retouching and putting pictures together to [the first](STUDIO_ORDER.md) and [the second](STUDIO_ORDER_2.md). What is built and what is not stands in [PANSTUDIO.md](PANSTUDIO.md) and, box by box, in part E of [TODO.md](../TODO.md).

~~~text
# EIDOLON Studio — Photography, retouching and compositing

Extend the Studio master plan with the following work. Preserve its code-only, visual and hybrid workflows. Build one image-processing engine for photographs, illustrations, textures, animation frames and cinematic renders. Give every supported edit a native EIDOLON operation, a visual control and a reproducible headless result.

Start with this artist's task. Open a portrait, brighten the subject's face, change the jacket colour, remove a small mark and export two versions for print and screen. Then perform the same edits on a rendered actor. Keep the jacket selection and the painted correction attached to the actor through a turn, an occlusion and a new camera angle.

## 47. Inspect the existing image paths

Check the latest shared revision and active worktrees before editing. Work in an isolated branch. Preserve the existing film tools, language, scene model, asset system and concurrent work.

At [revision 5422803](https://github.com/Panhybris/EIDOLON/tree/542280367b89ce47c72825b9b53b0a0ce356095d) the relevant starting points are as follows. Recheck them against the current implementation.

- [Studio grading](https://github.com/Panhybris/EIDOLON/blob/542280367b89ce47c72825b9b53b0a0ce356095d/docs/REFERENCE.md#L108) already exposes contrast, saturation, warmth, vignette and grain. Trace [the finishing defaults](https://github.com/Panhybris/EIDOLON/blob/542280367b89ce47c72825b9b53b0a0ce356095d/film/tools/studio/finish.js) and preserve explicit zero values.
- [Studio stills and plates](https://github.com/Panhybris/EIDOLON/blob/542280367b89ce47c72825b9b53b0a0ce356095d/docs/ECLIPSE.md#L48) expose pre-display scene radiance. [The current plate writer](https://github.com/Panhybris/EIDOLON/blob/542280367b89ce47c72825b9b53b0a0ce356095d/film/src/ScenePacket.cs#L792-L797) sets alpha to one. Add real foreground coverage before using that channel for cutouts.
- [The timeline export documentation](https://github.com/Panhybris/EIDOLON/blob/542280367b89ce47c72825b9b53b0a0ce356095d/docs/EDITING.md#L76) describes an EXR path that linearises an 8-bit composite. Trace the full path and preserve floating-point inputs through compositing and export. Label legacy behaviour accurately.
- [The current scopes](https://github.com/Panhybris/EIDOLON/blob/542280367b89ce47c72825b9b53b0a0ce356095d/film/tools/studio/scopes.js) measure encoded PNG luma. Keep that view and add separate scene-linear and display diagnostics.

## 48. Build a reversible image document

- Keep originals immutable. Store versioned operations, linked assets, editable masks and sparse brush strokes. Save large pixel data in referenced, content-addressed tiles.
- Give each operation a stable identity, input dependencies, parameters, working colour space, coordinate system, optional mask and time range. Allow reordering, grouping, bypassing, duplicating, freezing and revising edits.
- Support pixel, vector, text, adjustment, fill, linked document, live render, material and procedural layers. Include groups, clipping, channel masks, layer styles, transform origins, lockable properties and reusable templates.
- Implement opacity, blend ranges and blend modes including normal, multiply, screen, overlay, soft light, difference, luminosity and colour. Document the blend space for each operation. Test transparency and group isolation.
- Let the layer stack and node graph edit the same document. Represent operations that cannot be shown in a simple stack as expandable graph groups. Preserve arbitrary handwritten functions.
- Provide snapshots, virtual copies, a split before-and-after view and history branches. Show which edits two versions share.

## 49. Develop RAW files and manage colour

- Implement sensor black and white levels, bad-pixel correction, demosaicing, white balance, tint, camera profiles, chromatic aberration, lens distortion, vignetting and highlight reconstruction. Report supported cameras and distinguish estimated detail from recorded detail.
- Provide exposure in stops, per-channel curves, black and white points, shadows, highlights, local contrast, texture, clarity, haze control, vibrance, HSL ranges, colour wheels, split toning, monochrome mixing and editable lookup tables.
- Implement a floating-point working pipeline. Preserve scene radiance above one. Track input profiles, working primaries, transfer functions and the output transform. Handle photographic RAW, display-referred images, linear renders and non-colour data separately.
- Composite in linear light by default. Use defined alpha conventions. Filter premultiplied colours and handle zero alpha safely. Apply the intended display or print transform once.
- Provide RGB histograms, waveform, vectorscope, false colour, clipping previews, sampled pixel values and gamut warnings. Support calibrated monitor previews, ICC soft proofing, paper and ink simulation and output sharpening.
- Support SDR and HDR delivery with explicit output profiles, tone mapping and metadata. Preserve an editable high-dynamic-range master.

## 50. Make precise selections and masks

- Support rectangular and elliptical regions, freehand and polygonal lassos, Bézier paths, magnetic edges, flood fill, channels, adjustable brushes and linear and radial gradients.
- Build masks from hue, saturation, luminance, texture, depth, normals and object or material identity. Combine them with union, intersection, subtraction and inversion. Let artists sample the image before a chosen edit to prevent selection feedback.
- Implement feathering, grow and shrink, guided edge refinement, spill suppression and foreground colour estimation. Include trimap-based matting for hair, fur, veils, glass and motion-softened boundaries.
- Offer optional assisted selections for subjects, skin, clothing, sky and backgrounds. Preserve manual corrections and expose uncertain areas. Provide fully manual alternatives.
- Support linked masks that can drive several adjustments. Show a mask alone, as an overlay or against black, white and checkerboard backgrounds.

## 51. Paint, repair and reshape

- Implement pressure and tilt brushes with spacing, flow, opacity, falloff, stabilisation, texture, symmetry, blend behaviour and editable stroke paths.
- Implement cloning with an aligned source, healing through texture transfer and local colour matching, gradient-domain blending, patch search, exemplar-based filling, dust removal and restoration of scratched images.
- Add local dodge and burn, multiscale wavelet retouching, texture-preserving colour correction and adjustable skin-tone uniformity. Keep pore detail, facial structure and deliberate asymmetry under artist control.
- Add non-destructive crop, straightening, keystone correction, perspective matching, mesh warps, pin deformation and a brush-driven displacement field. Include protected regions and an editable deformation grid.
- Implement noise profiling, separate luminance and chroma reduction, edge-aware smoothing, sharpening, deconvolution with an explicit blur model, grain matching and selective blur.
- Support repair-source overlays and a difference view. Label synthesised or inferred image regions and preserve the original source.

## 52. Support graphic design and photographic compositing

- Provide multiple canvases, guides, grids, snapping, alignment, distribution, reusable components and linked variants for posters, thumbnails, covers, contact sheets and film titles.
- Add editable typography with shaping, kerning, tracking, leading, text on paths, paragraph styles, font fallback and vector outlines. Check font embedding and redistribution rights separately.
- Support vector shapes, editable paths, boolean operations, gradients, patterns, fills, strokes, shadows, inner lighting, bevels and displacement maps.
- Match inserted subjects to a background through perspective, focal length, horizon, contact shadows, lighting direction, colour, grain and depth of field.
- Provide perspective and cylindrical projections, editable panorama seams and non-destructive cropping. Keep alignment transforms inspectable.

## 53. Add computational photography and capture workflows

- Combine exposure brackets with alignment, deghosting, radiance recovery and tone mapping. Offer exposure fusion as a separate output.
- Implement focus stacking with registration, local sharpness estimates, multiscale blending and editable source masks. Account for focus breathing.
- Support panoramas with feature correspondence, robust alignment, lens models, exposure compensation, seam optimisation and multiband blending.
- Add aligned burst denoising, median removal of moving distractions, long-exposure simulation and optional multiframe resolution enhancement. Show failures near motion and occlusion.
- Offer a local library with ratings, flags, keywords, metadata search, lens and camera filters, duplicate detection, sidecars, synchronised edits and offline proxies.
- Add watched folders and optional tethered capture for supported devices. Support live framing overlays, focus checks, automatic naming and applying the previous shot's settings.
- Provide reusable exports for web, print, film, transparent assets, texture sets and image sequences. Let users choose size, colour profile, bit depth, metadata, sharpening, naming and destination for each.

## 54. Connect edits to characters and moving scenes

Give each mask or stroke an explicit place to live.

| Attachment | Artist's use | How it should behave |
| --- | --- | --- |
| Image or screen | Vignette, title or border | Stays in the frame |
| Tracked photographic region | Repair on imported footage | Follows a tracked plane or deforming region, with confidence and manual keyframes |
| 2D layer or stroke | Recolour a drawn sleeve | Follows its layer, deformation mesh or drawing replacement map |
| Object or material | Change a jacket's colour | Uses persistent identity and per-pixel coverage across shots |
| Mesh surface | Paint a small costume repair | Uses UVs or triangle coordinates on a stable rest mesh and follows skinning |
| World space | Local fog or light effect | Remains anchored in the environment as cameras move |

Render coverage-aware selections for overlapping objects, fine hair, transparent edges, motion blur and defocus. Export optional depth, normals, position, UV, motion vectors, albedo, direct light, indirect light, specular, emission and shadow passes with documented units and spaces.

Give users three distinct editing choices.

1. Grade the visible pixels for one shot.
2. Change a material or texture and rerender so reflections, shadows and other views respond.
3. Animate the change over a chosen interval with editable curves.

Preview the difference. Flag topology changes, missing correspondence and ambiguous material instances. Offer rebinding or a frozen copy. For a flat photograph, mark any estimated depth or lighting and allow manual correction.

## 55. Make every operation programmable

Use the real EIDOLON grammar. Implement and document native equivalents of the following artist actions. Treat these as acceptance scenarios.

1. Load a portrait with its embedded profile. Create a face mask using a painted region intersected with a colour range. Add 0.4 stops locally. Export a full-size master and an sRGB preview.
2. Select a jacket by actor instance and material. Adjust hue while preserving texture. Apply a surface repair. Scrub the shot and switch cameras.
3. Create a reusable treatment from the edit stack. Expose warmth, contrast and grain as parameters. Apply it to a folder of photos, a texture preview and a film sequence.
4. Select one pixel. Trace its source file or render samples, mask coverage and value before and after each operation. Jump to the responsible source expression.

Selecting a layer highlights its source. Editing a literal updates the viewport. A brush stroke creates an editable stroke asset referenced from source. When a parameter is computed, expose its inputs or add a named override. Preserve comments, functions and loops.

Provide a split workspace with a central image, filmstrip, layers, mask preview, curves, scopes, source editor and optional timeline. Keep keyboard shortcuts, pen controls, zoom to actual pixels, full-resolution crops and a distraction-free canvas available.

## 56. Keep large projects responsive and commercially distributable

- Use tiled evaluation, image pyramids, bounded caches, background decoding, GPU acceleration where measured, a deterministic CPU reference and explicit task cancellation. Account for filter borders, global statistics and temporal dependencies when invalidating tiles.
- Recompute affected regions on local brush edits. Test across tile boundaries and compare preview crops with the final export at matching scale.
- Keep imported media local by default. Offer a metadata preview and removal of GPS, embedded thumbnails and identifying camera details on export. Make external processing opt-in.
- Implement original controls, presets, icons, brushes and code. Check commercial use, redistribution and attribution separately for codecs, RAW decoders, profiles, fonts, libraries, weights, datasets and samples. Record versions, sources and licence evidence. Review relevant patents before release.

## 57. Build in stages and prove the results

**First working release.** Load a tagged image and a linear render. Implement crop, exposure, curves, brush masks, adjustment layers, source editing, undo, save, reopen and headless export. Demonstrate matching results from Studio and code. Preserve HDR precision before building additional effects.

**Second release.** Add RAW development, selection refinement, healing, colour management, graphic design, batch processing and print output.

**Third release.** Add surface-bound edits, tracking, render passes, computational photography, capture tools and cross-shot controls.

Require these tests for the corresponding features.

- Send a synthetic float ramp containing 0.18, 1, 2 and 8 through a neutral composite, save and reload. Report measured error and verify that the bright samples remain distinct. A one-stop exposure increase should double scene-linear RGB before display mapping.
- Compare tiled and untiled filters, CPU and GPU results, and Studio and CLI renders against declared tolerances. Test antialiased edges over black and white, zero alpha and partial transparency.
- Verify that the original file stays byte-identical. Test edit history, undo, branch comparison, missing inputs, cancellation, save and reopen. Check exported profile tags, pixel dimensions and metadata removal.
- Recolour only one of two actors sharing a material. Turn the actor, pass behind a prop, switch cameras and test the result at 24, 30 and 60 fps. Measure spill outside the target, mask stability and surface drift against a reference render. Include a 2D sleeve and an imported clip.
- Measure brush latency, zoom latency, peak memory, GPU memory, cache reuse and export time on a documented large photograph and a 4K sequence.

Deliver an editable portrait project, a product composite, an original 2D poster and a 15-second character edit, each with a before-and-after view, runnable native source, exact CLI reproduction instructions and test results. Report unsupported formats and visible failures. Demonstrate each feature in the actual EIDOLON pipeline before marking it complete.

## Technique references

Use these as descriptions of workflows and engineering problems. Verify any code or asset licences separately.

- [Photoshop non-destructive editing](https://helpx.adobe.com/photoshop/desktop/create-manage-layers/create-layer-compositions/non-destructive-editing-techniques.html) and [focus stacking](https://helpx.adobe.com/photoshop/desktop/create-masks/blend-images/create-a-composite-with-extended-depth-of-field.html) cover reversible editing and composite focus.
- [Lightroom masking](https://helpx.adobe.com/lightroom/desktop/edit-photos/masking.html), [HDR merging](https://helpx.adobe.com/lightroom-classic/desktop/process-and-develop-photos/hdr-photo-merge.html) and [soft proofing](https://helpx.adobe.com/lightroom-classic/desktop/process-and-develop-photos/develop-module-options.html) cover local corrections and delivery.
- [Capture One colour uniformity](https://support.captureone.com/hc/en-us/articles/360002596077-Color-Editor-Skin-Tone) and [tethered overlays](https://support.captureone.com/hc/en-us/articles/360002565157-Using-an-overlay-when-shooting-tethered) cover portrait and capture workflows.
- [darktable colour pipeline](https://docs.darktable.org/usermanual/development/en/special-topics/color-pipeline/overview/), [parametric masks](https://docs.darktable.org/usermanual/development/en/darkroom/masking-and-blending/masks/drawn-and-parametric/) and [wavelet retouching](https://docs.darktable.org/usermanual/development/en/module-reference/processing-modules/retouch/) describe processing choices.
- [OpenEXR](https://openexr.com/en/latest/TechnicalIntroduction.html), [OpenColorIO view transforms](https://opencolorio.readthedocs.io/en/v2.1.1/api/viewtransform.html) and [Cryptomatte](https://github.com/Psyop/Cryptomatte) describe image data, viewing transforms and render selections.
~~~
