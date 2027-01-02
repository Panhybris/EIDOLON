# Language upgrade verification

The reference was the local checkout of [8899030](https://github.com/Panhybris/EIDOLON/tree/889903098030758c78bd9a26a9aa90a9864992b5). Work took place on `codex/language-reliability` in a separate worktree. The cached main and origin/main matched that revision. The network was unavailable for a fresh fetch. No release was published.

## Decisions for a project owner

- **Review old code before updating.** An unpinned project uses strict checks. Pin legacy temporarily to see warnings for unsafe comparisons and missing return paths. Both editions use corrected 32-bit multiplication. Read the [rules and numerical edge cases](LANGUAGE.md).
- **Keep the old save.** Give a renamed field its original persistent ID. Declare an explicit alias when the old save used names. Run compatibility checks and load into a fresh game. Save to a new slot and reload that slot before replacing a release. The [project guide](PROJECTS.md) includes the steps and rollback commands.
- **Test a real scene.** Run `node tools/eid.js trace examples/human_bio_demo.eid hm_time 1 0 2`. The start event initializes slot 0. At tick 1 the always handler changes its clock from 0 to 1/60 on [line 299](../lib/human.eid#L299). The same tick shows the transform of instance 2, declared on [line 17](../examples/human_bio_demo.eid#L17) and updated on [line 32](../examples/human_bio_demo.eid#L32).

## Reproductions and evidence

The [original probe results](language-before.json) and [updated results](language-after.json) contain the source, outcomes and warnings. Both ran locally with Node 24.19.0. The supplied brief used 24.24.0. The original probe checks messages. Repository tests also check diagnostic IDs and run both compiler modes.

| Reproducer | Reference or risk | Result and proof |
|---|---|---|
| Reverse the operands of a text comparison, or try `0 < x < 10` | Both text orders succeeded and all five range checks were true | [Comparisons](../test/comparisons.js) refuse ordering and ambiguous chains. Applying the safe edit gives 0, 0, 1, 0, 0. A call in the middle receives guidance only. |
| Call `fee(false)` with a return only for pass holders | The fee became zero | [Return checks](../test/returns.js) diagnose the missing branch and identify the declared result type. |
| Square 2147483647 | A literal gave 0 while a parameter gave 1 | [Integer checks](../test/integers.js) give 1 on all three probe paths and compare signed products against a BigInt oracle. |
| Rename coins to gold | The unaliased rename still reports lost and fresh names, with 0 in gold | [Save tests](../test/save-schema.js) load an original save, recover 73 with an alias, repack, rename again and reload 73. A typed conversion into a wallet also retains 73. |
| Change an actor asset or project edition | A missing lip control can make a shot unusable. Rollback could discard later work. | [Project checks](../test/project.js) name Ada, Actor.gltf and lipOpen before output. A declared fallback passes. Rollback restores exact bytes and refuses intervening edits. |
| Pass a camera as a mesh, or read a global in a pure helper | Shared representations and empty service permissions allowed mistakes | [Type and state tests](../test/contracts.js) reject incompatible identities, spaces and transitive state access. They also cover an old two-actor vector save. |
| Call both human helpers 60 times at 1/60 s. Add a cosmetic draw. | The clock advanced about two seconds. An extra shared draw changed 0.89 to 0.23. | [Simulation checks](../test/simulation.js) advance one second. Separate streams keep loot and damage unchanged across cosmetic draws and save loading. |
| Change a key press from 3 to 4 damage | The final balance alone cannot identify the cause | [Trace and replay](../test/trace.js) identify tick 3, actor 0, hp 9 versus 8. The same test checks the live character, a film pose and absence of release tracing imports. |
| Load 129 distinct symbols and erase a displayed emoji | The reference stopped at 128 extra symbols. A code-point cut could leave a partial cluster. | [Text checks](../test/unicode.js) load all 129, erase the whole cluster and round-trip Greek, French and English dialogue through both save layouts. |
| Put a question mark in a pure function returning metres | A general parse failure provided little guidance | [Diagnostics](../test/diagnostics.js) report the same expected value, unit, effect allowance and valid local name in the compiler, CLI and editor. An unresolved hole blocks packaging. |
| Build the market sample in two new directories | Different build inputs or outputs can go unnoticed | [Release checks](../test/release.js) compare every byte and detect a deliberate change. [Conformance](../test/conformance.js) compares logs, warnings, state and failures across four headless simulations. |

## Validation

| Local check | Result |
|---|---|
| Companion script with `--check` | Exit 1 at 8899030, exit 0 on this branch. Both JSON reports reproduced exactly. |
| All 47 scripts in test, each run with Node and default arguments | 47 passed. The first run exposed source-line metadata in serialized films. Keeping it out of JSON fixed the difference. |
| `node tools/eid.js changes prove` | All 36 recorded checks passed, including six GPU checks and the independent gauntlet calculations. |
| `node tools/eid.js test` | 30 regression groups passed. |
| Examples and libraries | 31 programs and 471 library functions compiled. |
| Seed 48291 | 60 generated valid programs and 150 invalid ones. No wrong results, crashes or diagnostic failures. |
| Sample release | Two clean builds matched byte for byte. Changing app.cjs triggered a difference. |

The [CI workflow](../.github/workflows/language.yml) pins Node and installs studio dependencies from the existing package lock for the trace check. It has not been run on a remote runner. For a local check, run the following from the repository root with the studio packages installed.

```sh
node tools/eid.js doctor
node tools/eid.js test
node test/catalog.js
node test/project.js
node test/trace.js
node test/release.js
node tools/eid.js fuzz 48291 60 150
node tools/eid.js changes check
```

The [change journal](../CHANGE_JOURNAL.md) ties each delivery to a runnable proof. Repeating every historical proof with `node tools/eid.js changes prove` also exercises optional native renderer checks. Those need the matching renderer, shaders and GPU.

## Limits and redistribution

- Compatibility checks compare declared interfaces and identities. They cannot infer semantic intent, repair an overwritten coordinate, or recreate enum data that an old save omitted. Typed conversions are trusted host functions for scalar globals. Keep the retirement history across releases.
- Named host arguments check typed IDs where the host declares them. Positional calls retain compatibility. The author supplies actual coordinate transforms. Scheduling checks apply to registered tasks. Existing event handlers retain their sequence.
- Tracing watches one scalar field. Film inspection covers static and keyed geometry. Replay compares selected numeric state with the same build and Node version. Headless checks do not certify rendered pixels, audio hardware or cross-machine physics.
- Text storage uses UTF-8. All texts that are in use at one time share 262,144 bytes, and equal ones count once. One text can be that long too. A program that needs more stops with its line number. Nothing is cut short. Bitmap HUD coverage still has 128 extra glyph slots. A general E1000 code remains for older diagnostics. The [example tests](../test/documentation.js) run the 14 fenced EIDOLON snippets and check 201 generated host signatures. Shell examples are separate instructions.
- The portable Node target runs serially. It carries up to three larger sizes of itself for a world that runs out of room. A native game (`--native`) has one fixed size. Use the game tools for native or web presentation. Check `doctor` for unsupported capabilities before packaging.

The three compressed fixtures in test are saves produced locally by the reference host. No third-party assets, runtime packages or external services were added to the product. The release includes the existing [third-party notices](../THIRD_PARTY_NOTICES.md) and [licence texts](../licenses/). Local studio tests used the existing locked dependencies and the checkout’s native build for GPU checks.
