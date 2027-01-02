# EIDOLON for small programs

The [coding handbook](HANDBOOK.md) also covers matrix operations, least squares, FFTs, imports, film and editing blocks, and interactive help.

Run the following commands in the repository with Node.

For standalone calculations, see [numerical modules and native executables](NUMERICAL.md). It covers the kernel interface, build options, supported operations and measured costs.

A separate mode for Windows calls, C libraries and hand-managed memory is planned. See the [low-level plan](LOW-LEVEL-PLAN.md).

```powershell
node tools/eid.js --help
node tools/eid.js check examples/report.eid
node tools/eid.js run examples/report.eid --read samples=examples/report.csv --write report=times.json -- "Movement test"
node tools/eid.js build examples/report.eid report.cjs
node report.cjs --read samples=examples/report.csv --write report=portable.json -- "Movement test"
node tools/eid.js test examples/verification.eid --seed 41 --trials 3
node tools/eid.js test examples/verification.eid --filter empty
node tools/eid.js test
```

[The report](../examples/report.eid) reads a header and rows, keeps three measurements, rejects one invalid value, and computes a mean of 11 ms. `--stdin` reads piped text instead of mapping a file. `--` separates application arguments. `--read name=path` loads UTF-8 text into a named slot and `--write name=new-file` publishes a slot only after successful execution. Existing output files are refused. Multiple outputs are published individually. Run only trusted projects. Other facilities such as source imports and asset loaders have their own file access.

`build FILE.eid output.cjs` packages the compiled WebAssembly and Node host in a single script. Supply any external assets and companion Wasm separately. A portable build carries larger sizes of itself, so objects and lists go on growing as they do in development. Shared loops run serially. `build FILE.eid output.wasm` writes just the module for a compatible EIDOLON host. Neither output is a native machine-code executable. Use [the film commands](EDITING.md) to render a timeline.

## Data operations

The compiler emits typed host imports for the operations a program calls. Indexing starts at zero.

| Area | Functions |
|---|---|
| Arguments and files | `arg_count()`, `argument(i)`, `read_stdin()`, `has_file(name)`, `read_text(name)`, `write_text(name,value)` |
| Text | `char_count(s)`, `substring(s,start,end)`, `trim(s)`, `upper(s)`, `lower(s)`, `starts_with(s,t)`, `ends_with(s,t)`, `contains(s,t)`, `replace_all(s,old,new)` |
| Splitting | `part_count(s,sep)`, `part_at(s,sep,i)`, `line_count(s)`, `line_at(s,i)` |
| Numbers | `is_number(s)`, `parse_number(s)`, `number_text(x)` use finite decimal numbers |
| JSON values | `json_valid(s)`, `json_format(s)`, `json_quote(s)`, `json_string(value)`, `json_number(value)`, `json_bool(value)` |
| JSON arrays and objects | `json_array()`, `json_push(array,value)`, `json_count(array)`, `json_at(array,i)`, `json_object()`, `json_put(obj,key,value)`, `json_has(obj,key)`, `json_get(obj,key)`, `json_keys(obj)` |
| CSV | `csv_rows(text)` returns JSON arrays of strings. `csv_text(rows)` encodes them with CRLF separators. Quotes, doubled quotes, commas and embedded newlines are supported. |

JSON values travel as serialized text. Use `json_quote` to encode a string and `json_string` to extract it. Updates return new text. Operations report a source line for invalid inputs. Text is NFC-normalized and counts Unicode code points. Layout 2 uses length-prefixed UTF-8 with a 256 KiB text heap and 4,096 intern slots. Only the bitmap HUD atlas still has 128 extra glyph slots. Use byte_count for bytes and grapheme_count, grapheme_slice or backspace_text for displayed clusters. Use small documents. This host is unsuitable for streaming large datasets or lossless preservation of arbitrary Unicode and large JSON integers.

## Contracts, tests and build reuse

[verification.eid](../examples/verification.eid) demonstrates all of the following.

- `int[0..4]` admits 0, 1, 2, 3. Literal violations fail during compilation and dynamic arguments are checked at entry.
- `needs { random, log }` restricts the host services a function can call transitively. The available services are `clock`, `random`, `input`, `storage`, `log`, `assets`, `wasm`, `film`, `stdin`, `files` and `args`. Empty `needs {}` still allows state mutation. Omit the declaration to infer services. Check the effect list and generated bounds check counts with `check`.
- `budget 4` allows four serial loop iterations across nested loops in this invocation. Called functions have their own budgets. Constrained functions cannot wait. Budgets cannot cover parallel loops.
- `test "name" { assert expression }` runs in a fresh program after startup. Test code is omitted from a normal build. `--filter` selects test names containing the given text. Consecutive trials advance the seed.
- `node tools/eid.js fuzz 48291 60 150` compares 60 generated programs against JavaScript and checks 150 broken programs. `node tools/eid.js replay saved-case.json` retests a saved case. For Node checks, `E.verify.property` uses seeded draws and shrinks failures with the same ID. `E.verify.replay` reports draw drift. `E.verify.explore` searches finite states breadth first and distinguishes hitting a limit from completion. See the [tests](../test/improvements.js).
- `E.run(source,{args,stdin,files,store,log,seed})` accepts injected services. Pass a Map for files and an optional Set named `outputs` to restrict writes. `E.compile` caches syntax trees and the most recent complete build in process. Use `E.createCompileCache()` with the `cache` option to isolate projects, `cache:false` to disable reuse, or `E.clearCompileCache()` to clear the default cache. `optimize:false` provides a reference path for differential tests.

## External WebAssembly

See [the integration tests](../test/extern.js) for named modules. A module is loaded only when explicitly supplied via `--wasm name=file.wasm`.
