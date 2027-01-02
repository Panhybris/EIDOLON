# Language rules and upgrade report

The default source edition is `strict`. Pass `{edition:'legacy'}` to E.compile or E.run while reviewing old source. Legacy builds warn on ambiguous comparisons and reachable fallthrough, retaining their previous outcomes only for those cases. A bare return in a value function is invalid. Arithmetic corrections apply in both editions.

## Compatibility at 8899030

Compare the [original inputs, outputs and warnings](language-before.json) with [the same probes after these changes](language-after.json). Both runs used Node 24.19.0. The balance probe deliberately omits an alias, so it still reports a lost name. [The project guide](PROJECTS.md) shows how to preserve the value. The suite runs the small cases with optimization on and off. Reproduce with `node tools/eid.js test`.

| Source | Old result | New rule and repair |
|---|---|---|
| `"b" < "a"` and its reverse | Both true | E1001 rejects text ordering. Only == and != compare text. |
| `0 < x < 10` | Always true in the probe | E1002. Use `0 < x and x < 10`. When x is a call, evaluate the left operand, then the call once into a local. |
| `fn fee(p:bool) -> int { if p { return 12 } }` | False returned 0 | E1101. Return a price on the other path. An exhaustive statement match can return in every arm. Unknown loop bounds may mean no iterations. |
| `2147483647 * 2147483647` | Stored 0, parameter path 1 | Both give 1. Integer literals, named integer constants, addition, subtraction and multiplication use signed 32-bit wrapping. Use 1.0 or num before multiplying for floating-point maths. |

All 30 shipped examples and benchmarks/jobs.eid compiled before and after the checks. The benchmark already warns about array p. A separate compile forcing all 460 functions across ten libraries found no bad comparison or missing return. The current [catalog check](../test/catalog.js) compiles 471 functions including the new helpers. One library relied on an out-of-range integer during conversion to num. In lib/core.eid the random divisor is now 2147483648.0 so seed 1234 still begins with 0.89 and 0.23. Check other projects for out-of-range integer literals and overflowing named products. Return analysis is conservative for computed conditions and range lengths. It does not prove arbitrary loop termination.

### Actor coordinates in old saves

On 8899030, storing (4,5,6) on a second actor changed the previous actor’s (1,2,3) to (1,2,4). The compiler stepped 16 bytes between 24-byte vec3 properties. New programs use all 24 bytes for each actor. Save property layout 2 stores separate triples. The [old rig fixture](../test/contracts.js) verifies that an old save restores (1,2,4) and (4,5,6) as independent triples. An earlier overwritten component cannot be reconstructed.

## Lists that grow

`list names: text` is a list without a size. It stands at the top level and holds `num`, `int`, `bool`, `text`, `vec`, `byte` and the like, or a `struct` or `enum` of your own.

```eid
struct Item { name: text, price: num }
list bag: Item
on start {
  add(bag, Item { name: "rope", price: 2.5 })
  for item in bag where item.price > 2 { item.price *= 2 }
  log "{count(bag)} {bag[0].price}"
  remove(bag, 0)
  clear(bag)
}
```

- Places go from 0 to `count(bag) - 1`. Anything else is reported, and the list stays as it is.
- `remove` closes the gap, so the order stays. That takes time in a very long list.
- In `for item in bag` a struct is the place itself, so `item.price` changes the list. Other values are copies.
- A list begins with room for 4,096 entries, or the `capacity` of the game. When that is used up, the game goes back a moment, gets four times the room and goes on, as it does for objects. All of its storage grows with it, up to about 975,000 entries a list. A game that has grown that far needs over 200 MB. Without memory for that it says so once and adds nothing more.
- Saves, rewinding and bigger worlds keep lists. A kernel has arrays only.

[lists.js](../test/lists.js) compares 12,000 random steps with a JavaScript array.

## Numerical and memory boundaries

| Operation | Ordinary example | Edge case |
|---|---|---|
| Division returns num | `5 / 2` gives 2.5 | `1 / 0` is positive infinity and `0 / 0` is NaN. |
| Runtime remainder uses floor division | `5 % 3` gives 2 | `-5 % 3` gives 1. A zero divisor produces NaN. For compatibility the constant evaluator still gives −2 for `const K = -5 % 3`. Internal library integer remainder uses signed Wasm remainder. |
| Convert num to int | `int(-3.9)` gives −3 | NaN becomes 0. Values outside range including infinities saturate at −2147483648 or 2147483647. |
| Checked read on a two-element int array | After `a[0]=23`, `a[0]` gives 23 | `a[-1]` reports the invalid position and reads a shared spare slot for this array, initially 0. |
| Checked write | `a[1]=7` changes the second element | `a[10]=77` reports the error and leaves both real elements intact. A later invalid read such as `a[4]` can see 77. Never use that slot as storage. |
| Non-finite num | `2.0 == 2.0` is true | NaN is unequal to itself. Host decimal parsing and JSON reject non-finite numbers. |

Bounds messages are deduplicated by source line at runtime. Internal library arrays are trusted. The spare-slot behaviour is recorded for compatibility. Tests use an independent BigInt oracle for products. [Verification and delivery notes](DELIVERY.md) describe the checks, supported targets and remaining limits.
