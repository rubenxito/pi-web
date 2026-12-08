import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The turn grouping lives inside ChatWindow's render body, which no test mounts:
// the repo asserts its structure from the source (as ChatWindow.notices.test.mjs
// does). These pins hold the rules _rubdocs/process-text-steps.md records. Plain
// substring checks, so an upstream merge that reshapes the block fails loudly
// instead of the test itself growing brittle.

const source = await readFile(new URL("./ChatWindow.tsx", import.meta.url), "utf8");

const groupStart = source.indexOf("const foldedIndices: number[] = [];");
const groupBlock = source.slice(groupStart, source.indexOf("for (let processIdx = userIdx + 1;", groupStart));

test("a fold's body is a snapshot of the collected steps, never the live array", () => {
  // pushProcessGroup() keeps collecting afterwards and clears the array, and JSX
  // holds the reference: passing processViews itself renders later folds empty.
  const sliceAt = groupBlock.indexOf("const groupViews = processViews.slice();");
  const childrenAt = groupBlock.indexOf("{groupViews}");
  const clearAt = groupBlock.indexOf("processViews.length = 0;");
  assert.ok(sliceAt !== -1, "the fold's children are snapshotted with slice()");
  assert.ok(childrenAt > sliceAt, "ProcessDetailsGroup receives the snapshot, not the live array");
  assert.ok(childrenAt < groupBlock.indexOf("</ProcessDetailsGroup>"));
  assert.ok(clearAt > sliceAt, "the clearing happens after the element was pushed");
  assert.ok(!/children=\{processViews\}|>\{processViews\}/.test(groupBlock), "the live array is never passed as children");
});

test("each fold is keyed on the first message that entered its group", () => {
  // A custom message can open a group, so the first folded step is not always
  // first; and a positional counter would carry one fold's open state to the
  // next group when their number changes.
  assert.ok(groupBlock.includes("key={`process-group-${groupFirstKey ?? messageKeys[groupStartIdx]}`}"));
  assert.ok(groupBlock.includes("let groupFirstKey: string | undefined;"));
  assert.ok(groupBlock.includes("groupFirstKey = undefined;"));
  // Every path that pushes a step into a group records its key: the custom,
  // notice-only and folded steps inside the loop that follows pushProcessGroup.
  assert.equal((source.match(/groupFirstKey \?\?= messageKeys\[processIdx\];/g) ?? []).length, 3);
});
