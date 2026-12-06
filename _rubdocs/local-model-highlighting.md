# Local-model highlighting, and where my other changes live

Personal notes for this fork. Read this before merging upstream, or before moving
any of the colours below.

Branch `permission-dialog-ui_v2`. Written 2026-12-06, with 75 sessions and three
providers in use.

## What it is

A chat that runs on a local model marks itself. A cloud chat looks exactly as
upstream draws it, so "orange" always means "this ran on my machine".

| where | what you see | set by |
|---|---|---|
| chat column | warm glow in the bottom half, orange composer border and fill, Send in orange, a `local` pill beside the model name | `data-local-model` on the column, from the model that chat already displays |
| sidebar row | the session's title in orange | `data-local-session` on the row |

All the colours live in one block of `app/personal-chat.css`, mixed from one hue
and the theme's own values, so every theme stays legible and no theme is named
there.

## What counts as local

One function, `isLocalModel(provider, modelId)` in `lib/local-models.ts`:

    cloud  if the provider is ollama-cloud, or the model id ends in :cloud
    local  otherwise
    no recorded model → unmarked

A provider id alone is not enough. Measured over 79 sessions:

| verdict | provider → model | turns |
|---|---|---|
| local | llama-swap → qwen3.5-27b, Qwen3.8 GGUFs | 1360 |
| local | ollama → qwen3.5-27b-internal, Qwen3.8 ×2, qwuopus3.6-35b | 320 |
| cloud | ollama → glm-5.3-flash:cloud | 18 |
| cloud | ollama-cloud → deepseek-v4.1-flash, glm-5.3-flash, glm-5.4 | 1028 |

`ollama` is the local Ollama API at 127.0.0.1:11434, which also serves cloud
models behind the same address — that is what the `:cloud` tag marks, and why
this is a two-part test. A `:1017` style suffix is only a version tag and does not
mean cloud.

## Made of

- `lib/local-models.ts` — the rule, and the only place a provider is classified.
- `components/ChatWindow.tsx` — one attribute on the chat column's root div, read
  from the model that chat already displays. Nothing is inferred, timed or polled.
- `components/LocalSessionRows.tsx` — marks sidebar rows. The list has no model to
  hand, so it asks `POST /api/sessions/stats` once for the rows on screen (up to
  200 ids) and remembers the answers for the life of the page.
- `app/personal-chat.css` — the orange block and the rules for both attributes.
- `app/layout.tsx` — mounts `LocalSessionRows`, beside the stylesheet import.

## The two designs that failed

Worth remembering, because both looked reasonable.

1. **Naming themes.** A dark-theme orange was chosen with `[data-theme="dark"]`.
   There are thirteen themes and only one is called "dark", so on any other dark
   theme the light pair applied and the composer went white. Every colour is now
   mixed from the theme's own `--text`, `--bg` and `--border`; no theme name
   appears anywhere.
2. **Inferring the open chat's model.** A file watched the address bar, polled the
   stats endpoint, and treated a change in the composer's model-name text as "the
   model changed". On a session restored from `ollama` to `llama-swap` the display
   name is identical, so nothing retriggered and the chat stayed pale — and the
   polling needed retries, which is a bodge. That file is deleted. The chat
   component already knows the model it is showing, so it sets the attribute and
   the colour can never disagree with the UI.

## After every upstream merge

1. Open a local chat: does its column carry `data-local-model`? That attribute is
   one line in `ChatWindow.tsx`, and
   `grep -n "data-local-model" components/ChatWindow.tsx` answers it without a
   browser.
2. Is a local session's sidebar title orange? Its row carries `data-local-session`,
   set by `components/LocalSessionRows.tsx`, which finds the session id in the
   row's `session-tree-main` link (`?session=…`). If rows lost their marks, that
   link or the stats payload's `model` field changed shape.
3. If an attribute is present but nothing is coloured, a name in the stylesheet
   moved: `--accent`, `--accent-contrast`, `--border`, `--bg`, `--bg-panel`,
   `--text-muted`, or a class — `chat-content`, `chat-input-shell`,
   `chat-input-controls`, `model-selector`, `chat-composer-row`,
   `session-tree-session`, `session-tree-title`.
4. Adding a cloud provider means one id in `CLOUD_PROVIDERS`; anything not named
   there is treated as local.

## What it costs, and what it cannot do

- A chat is judged by the **last** model on its branch. A chat that started local
  and ended on cloud reads cloud.
- Sidebar answers are cached per page load: a session whose model changed from the
  TUI keeps its old mark until you reload.
- The sidebar asks once per session it has never seen, which makes the server read
  that session's file. Cheap, bounded, and cached afterwards.

## My other pi-web changes, so one place lists them

- **Permission card** — `_rubdocs/permission-card.md`. Depends on the extension mode
  being answered as `rpc` in `lib/agent-session-wrapper.ts`; that one line is the
  whole feature.
- **The code chip look** — the second half of `app/personal-chat.css`, and older
  than the work above. Its post-pull checklist, moved here from the stylesheet's
  header:

  1. Is the stylesheet still imported last in `app/layout.tsx`? If a merge dropped
     the import or moved the other stylesheets, put it back last so these rules
     load after the app's own.
  2. Does the chip still get styled? Both chip selectors name the class
     `markdown-inline-code`, from `components/MarkdownBody.tsx`. If upstream
     renames it, the chip quietly reverts: rename it in both selectors, and
     nowhere else.
  3. If the chip looks like upstream's again but step 2 matched, something may
     paint its own `<style>` later in the page. Make the selectors more specific
     (add a parent, or a second class) rather than reaching for `!important`,
     which has to be escalated at every future merge.

- **Composer model name** — the controls row wraps instead of cutting the model
  name short (`components/ChatInput.tsx`, `components/ModelSelector.tsx`).
- **Local-model highlighting** — this note.
