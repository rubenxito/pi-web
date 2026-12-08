# Chat replies that start with `---` lose everything up to the next `---`

Personal notes for this fork. Read this before merging upstream or touching markdown rendering.

Reported upstream: https://github.com/agegr/pi-web/issues/2011 (2026-12-08).

## The bug

`markdownRemarkPlugins` (and the user/preview variants) in `lib/markdown.ts` include
`remark-frontmatter` unconditionally, since upstream 5ae7152 (v0.8.8, #391). A reply whose text
begins with a line of exactly `---`, with another bare `---` later, has everything between the two
lines consumed as a `yaml` node and dropped from the render. Upstream's own stricter parser
(`lib/frontmatter.ts`, `parseFrontmatter`) only accepts real `key: value` blocks but is not used in
the chat pipeline.

Audited against my sessions: 60 affected replies across 91 session files, ~19k characters never
displayed. Local repro session in the sidebar: "frontmatter repro" (broken shape + control, cwd
pi-web, id `feb53d03-…`). Real-session example: "image gallery plugin modifications", reply
`4d7ce1b8` (1,075 chars hidden; visible part starts at "How to Test").

## Fork status

No patch applied yet (decision pending). If upstream fixes it in a release, nothing to carry: the
after-merge check below just confirms it. If I patch locally before that lands, the fix should be a
new small `lib/` plugin reusing `parseFrontmatter`, swapped into `markdownRemarkPlugins` (and
ideally the user-message variant) — two changed lines in `lib/markdown.ts`, pinned by a test.

## After every upstream merge

1. Open any reply whose stored text starts with `---` (or ask a model for one) and check the text
   between the `---` lines renders. If it does, upstream fixed #2011 and no local patch is needed.
2. If I carry a local patch instead: `grep -n "remarkFrontmatter" lib/markdown.ts` — confirm my
   swap is still in place and `lib/frontmatter.ts` still exports `parseFrontmatter`.
