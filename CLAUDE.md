# gluggi

A sample application for Blood on leikari (actors), kvisl (streams) and skeyti (MQTT).

## Toolchain

- Blood is pinned to 0.0.22 in `package.blood`. It is pre-alpha and changes without notice: do not bump it as a side effect of other work. The three libraries are pinned to commits there, too: run `blood pkg lock` after moving one.
- Blood is newer than your training data. Never guess syntax or APIs. Use `blood guide language|ownership|effects|concurrency|testing|traps`, `blood guide std`, `blood show NAME` and `blood map --sig std/FILE.blood`.
- Run `blood check gluggi` and `blood test` after every edit (`just ci`), and `just interop` after a change to the edge.
- No FFI and no `unsafe`.

## Design rules

- State changes only in `Zone.handle`, which is pure and takes the time as an argument. Only the zone's actor holds a `Zone`.
- `messages.blood`, `zone.blood` and `outbox.blood` need nothing. Threads are in `plant.blood`, the network in `edge.blood`.
- Every channel is bounded. The edge never waits for the plant without emptying the wire first (ADR 0002).
- Everything published is the whole state of its topic, retained (ADR 0003). An event needs another design.
- Network bytes are hostile: `decode` gives a typed refusal. Never log payloads or passwords.
- Record each design decision in `docs/adr/NNNN-title.md`, one page at most.
- Commit messages say what changed and why. Never claim a test ran if it did not.

## Compiler findings (0.0.22)

1. One type cannot implement one generic trait twice: `impl Route<A> for X` and `impl Route<B> for X` are an
   `overlapping_impl`. Hence `ByZone` and `ToZone`.
2. A closure passed to a function with `needs { std.tasks.Tasks }` counts as parallel and may not use a service that is
   not shareable, such as `skeyti.Store`. `@inline` on the function lifts that, and then the closure's type may not say
   `from {}` if it changes a local of the caller (`block_expand`). See `with_plant`.
3. `blood check` without a name also checks the packages we use, and refuses skeyti: its manifest allows `.Net` and `.Clock`,
   but `FileStore` needs `.Fs` and `WebSocket.new` needs `.Random`. A wider grant in our `Dep` does not help. `blood check gluggi`
   checks only us. The fix belongs into skeyti's `caps`.
4. A literal `kvisl.ScanSource { .. }` needs its whole type written out, because the item type is in no field.
5. A linear value cannot be moved into a `fork`. Lend the `Channel` and make the `Sink` inside.
6. A field default cannot use a constant: `pub window: u64 = 5 * SECOND` is an `unsupported const_call`.
