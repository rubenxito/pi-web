# The permission card, and the one line that keeps it alive

Personal notes for this fork. Read this before merging upstream or adding an extension.

Branch: `feat/permission-dialog-ui_v2` · upstream base: v0.21.0 (merge `9e4f8ab3`)
Written 2026-12-05, against `@gotgenes/pi-permission-system` 46.1.1.

## What the card is

A permission prompt in pi-web normally arrives as pi's plain question dialog: a title
full of `label : value` lines written for an 80-column terminal. The fork replaces that
with a card — the command anchored above it, facts as labelled rows, approve and deny
options grouped by intent in green and red, draggable, parkable, arming delay before the
buttons go live.

Made of: `components/PermissionDialogView.tsx`, `lib/permission-payload.ts` (parses the
request, falls back to the plain dialog when it does not recognise it),
`hooks/useDialogArming.ts`, `hooks/useDialogDrag.ts`, `app/personal-chat.css`, a block in
`app/globals.css`, two keys in each locale, and three edits in `components/ChatWindow.tsx`.

## Why it broke once, and what holds it up now

pi-web has to answer every extension's question "may I draw my own screen?". The answer is
`ctx.mode`.

- **Before v0.21** pi-web answered `"rpc"` — meaning "no". The permission system then takes
  its fallback: `ui.select()` with the title text. That is the request the card parses, so
  the card worked.
- **From v0.21** pi-web answers `"tui"` — "yes" (ADR 0008, point 10). The extension then
  draws its own terminal screen into the Extension panel and the card never runs. Nothing
  errors: the card becomes dead code.
- **This fork therefore answers `"rpc"` again**, in `lib/agent-session-wrapper.ts`:

  ```ts
  const EXTENSION_MODE = "rpc" as const;   // upstream: "tui"
  ```

  The extension's choice is one branch, `chooseDecisionSurface()` in
  `src/authority/permission-prompt-component.ts`: `if (view.mode === "tui")` own dialog,
  else `select()`/`input()`. There is no config key to force the fallback.

## After every upstream merge

1. Run `grep -n "EXTENSION_MODE = " lib/agent-session-wrapper.ts`. It must say `"rpc"`.
   If a refactor moved or deleted it, the card is off again — silently.
2. Start a new chat (the mode is fixed when a session's runtime is built, so an old
   session proves nothing) and trigger any command that is not on the extension's
   allow-list, e.g. `mkdir -p /tmp/piweb-perm-test`.
3. Compare with `custom_card.png`. If you instead see the card v0.21 brought,
   `v21card_extension_terminal_panel.png` — monospace lines, `y`/`s`/`b`/`n`/`r`, a
   countdown — the mode is "tui" and yours is bypassed.

Do not "verify" this by running tests: the tests pass either way. Only a live prompt
tells you.

## What answering "rpc" costs

- Every extension that draws its own screen gets told "no" and falls back. For
  `rpiv-ask-user-question` that means one plain dialog per question instead of its tabbed
  overlay. `pi-ollama-cloud` has no interface and is unaffected.
- The permission system's own settings form, `/permission-system`, refuses to open
  without "tui". Its rules live in `~/.pi/agent/extensions/pi-permission-system/config.json`;
  run `/permission-system` in pi in a real terminal to edit them with the form — the same
  file, so it applies here.
- The plain dialog has no visible countdown (`promptTimeoutMs`, 10 minutes) and no letter
  hotkeys. The timeout still denies, unseen. Esc and the buttons work.

## Before adding an extension

Ask what it needs to look right. If it draws its own screen, this fork will quietly show
the plainer fallback — check its docs for an RPC or non-interactive path, or test one of
its dialogs before relying on it.

## Why not a web card

v0.21's browser cards (`pi-web/v1/claim-ui`) are the sanctioned way for an extension to own
its display, and they are *not* usable here: a claim is honoured only for a running tool
call or a command's interface, and a permission prompt raised from an extension hook is
neither. They also require the extension author's cooperation.

## The road not taken

Moving the card onto the extension's own panel surface — parse its text lines, answer with
keystrokes `y`/`s`/`b`/`n`/`r` — would restore the card *and* keep v0.21's extension
interfaces, and it sits on the seam upstream intends to keep. It is real work, so it is
deferred, not rejected. The fork's parser already extracts the same facts from the same
labels; only the wiring and the answer channel change.
