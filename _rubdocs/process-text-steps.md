# A model's text between tool calls stays visible

Personal notes for this fork. Read this before merging upstream or touching the turn grouping.

Branch: `feat/permission-dialog-ui_v2` · upstream base: v0.21.0 (merge `9e4f8ab3`)

## The problem

Upstream shows, for each turn, only the last assistant message with text, and folds every earlier step
into "Process details" (`4 messages · 3 tool calls · took 3m 32s · $0.13`). Thinking and tool calls are
not the only things that go in there: any text the model wrote before its last tool call is folded too.
A model that writes a real part of its answer, then runs a tool, then adds a closing line, ends up with
only the closing line visible; the rest hides behind the header, looking like a reasoning trace.

## What the fork changes

- `lib/message-display.ts`: `foldsIntoProcessDetails(blocks)` — a step folds only when it holds nothing
  but thinking and tool calls. Text or an image keeps it out.
- `components/ChatWindow.tsx`, in the turn-grouping loop: a step with text is rendered in the open, in
  its place, and closes the fold collected so far. A turn can therefore show several Process details
  groups, each with its own counts, cost and cache-miss sum (only the messages inside it). The final
  answer keeps its turn duration only when the turn had no process views at all, as before.
- `lib/message-display.test.mjs`: cases for the helper.

Search for `foldsIntoProcessDetails` to find both seams.

One rule the grouping depends on: a fold's body is a **snapshot** (`processViews.slice()` taken in
`pushProcessGroup()`), never the live array — the loop keeps collecting into `processViews` and clears
it after each fold, and JSX holds the reference, so passing the array itself renders every later fold
empty. If an upstream merge reshapes this block, keep the snapshot and the per-group key (the first
message that entered the group, not a positional counter: a custom message can open a group).

## After every upstream merge

1. `grep -n foldsIntoProcessDetails lib/message-display.ts components/ChatWindow.tsx` — both hits must be
   there, and the call in `ChatWindow.tsx` must sit in the loop that sorts a turn's steps into
   `processViews` (after `getDisplayableAssistantBlocks`, before `processRefIdx ??=`).
2. In a chat, ask something that makes the model write text, call a tool, then write more text (or open a
   past session where it did). The first text must show without expanding anything, with a Process
   details group above and, if more tools followed, another one between the two texts.
3. The header counts of a group must match only what is folded in it, not the whole turn.

## Trade-off and knob

Models that narrate before every tool call ("Let me check the file first...") now show those lines. If
that gets noisy, the one place to add a rule is `foldsIntoProcessDetails()` (for example: fold text
under two lines). Do not touch `ChatWindow.tsx` for that.

## Reverting

Drop the `foldsIntoProcessDetails` branch in the grouping loop (so every step folds again) and the helper
with its test. Nothing else depends on it.
