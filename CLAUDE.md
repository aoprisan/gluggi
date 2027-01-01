# gluggi

A sample application for Blood on leikari (actors), kvisl (streams) and skeyti (MQTT).

## Toolchain

- Blood is pinned to 0.0.30 in `package.blood`. It is pre-alpha and changes without notice: do not bump it as a side effect of other work. The three libraries are pinned to commits there, too: run `blood pkg lock` after moving one.
- Blood is newer than your training data. Never guess syntax or APIs. Use `blood guide language|ownership|effects|concurrency|testing|traps`, `blood guide std`, `blood show NAME` and `blood map --sig std/FILE.blood`.
- Run `blood check` and `blood test` after every edit (`just ci`), and `just interop` after a change to the edge.
- No FFI and no `unsafe`.

## Design rules

- State changes only in `Zone.handle`, which is pure and takes the time as an argument. Only the zone's actor holds a `Zone`.
- `messages.blood`, `zone.blood` and `outbox.blood` need nothing. Threads are in `plant.blood`, the network in `edge.blood`.
- Every channel is bounded. The edge never waits for the plant without emptying the wire first (ADR 0002).
- Everything published is the whole state of its topic, retained (ADR 0003). An event needs another design.
- Network bytes are hostile: `decode` gives a typed refusal. Never log payloads or passwords.
- Record each design decision in `docs/adr/NNNN-title.md`, one page at most.
- `learn/` is the learning site. Blood code on it comes from files that `learn/build.py` compiles (ADR 0005): run `just learn` after a change there or to `zone.blood`.
- Commit messages say what changed and why. Never claim a test ran if it did not.

## Compiler findings (0.0.23)

Retry these when Blood is moved. All were confirmed on 0.0.23, by building and not only by `blood check`.
On 0.0.25, 1 and 6 were retried and still hold. The others were not.

1. One type cannot implement one generic trait twice: `impl Route<A> for X` and `impl Route<B> for X` are an
   `overlapping_impl`. Hence `ByZone` and `ToZone`.
2. A closure passed to a function with `needs { std.tasks.Tasks }` counts as parallel and may not use a service that is
   not shareable, such as `skeyti.Store`. `@inline` on the function lifts that, and then the closure's type may not say
   `from {}` if it changes a local of the caller (`block_expand`). See `with_plant`.
3. A package fetched from Git is checked against its own `caps` where a layer is defined, used or not. So skeyti has to be
   granted `.Fs` and `.Random`, and our own `caps` have to hold them, although we use neither `FileStore` nor `WebSocket.new`.
4. A literal `kvisl.ScanSource { .. }` needs its whole type written out, because the item type is in no field. Since 0.0.23
   we do not need the literal: `kvisl.scan(move source, step)` also takes a source that borrows a channel and owns memory.
   Give each step of such a chain a `let` of its own, because nested calls are refused.
5. A linear value cannot be moved into a `fork`. Lend the `Channel` and make the `Sink` inside.
6. A field default cannot use a constant: `pub window: u64 = 5 * SECOND` is an `unsupported const_call`.
