"use client";

import { useEffect } from "react";
import { isLocalModel, type SessionModel } from "@/lib/local-models";

/*
 * Marks the sidebar's rows for chats that ran on a local model.
 *
 * This is my own file. Upstream pi-web never has it; a merge can only touch the
 * single `<LocalSessionRows />` line in app/layout.tsx. The look it switches on
 * lives in app/personal-chat.css (search for `data-local-session`).
 *
 *
 * WHY IT WORKS WITHOUT TOUCHING A COMPONENT
 *
 * A row carries its session id twice: `data-row-key` ends with it
 * (`session:<context>:<id>`), and the row's link is a real deep link,
 * `?session=<id>` (lib/session-links.ts). So the id is read from the link, which
 * is the same value the browser would follow — no guessing at a composite key.
 *
 * The provider comes from POST /api/sessions/stats, which answers for up to 200
 * ids at once, never starts an agent session, and reuses its per-session cache
 * until the session gains an entry. One request marks a whole screenful.
 *
 *
 * THE LAG, AND WHY IT IS PAID ONCE
 *
 * The first time a session is asked about, the server reads its file — so the
 * dots arrive a moment after the list paints. Every answer is kept in
 * `providerCache` for the life of the page, so scrolling, re-renders and
 * switching chats cost nothing after that. A failure is not cached, but retries
 * wait COOLDOWN_MS so a broken endpoint cannot turn into a request loop.
 *
 *
 * AFTER A PULL OF PI-WEB'S LATEST
 *
 * 1. Does a local chat's row carry `data-local-session`? If not, the two things
 *    to check are the row's link (a `session-tree-main` anchor whose href still
 *    says `?session=`) and the stats endpoint's shape.
 * 2. A row with no link is a session that is not on disk yet (a fresh composer);
 *    it is skipped on purpose.
 * 3. A session that switches model later keeps its old mark until the page is
 *    reloaded: the cache is per page load, and the sidebar is not worth
 *    re-polling every few seconds.
 */

const ROW_SELECTOR = ".session-tree-session";
const ATTRIBUTE = "data-local-session";
const MAX_IDS_PER_REQUEST = 200;
const SETTLE_MS = 60;
const COOLDOWN_MS = 30_000;

/** sessionId → the model it records, or null when it records none. Per page load. */
const modelCache = new Map<string, SessionModel | null>();
let retryAfter = 0;

function sessionIdOf(row: Element): string | null {
  const href = row.querySelector<HTMLAnchorElement>("a.session-tree-main[href]")?.getAttribute("href");
  if (!href) return null;
  try {
    return new URL(href, window.location.origin).searchParams.get("session");
  } catch {
    return null;
  }
}

async function readModels(ids: string[]): Promise<void> {
  const response = await fetch("/api/sessions/stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  if (!response.ok) throw new Error(`stats answered ${response.status}`);
  const body = (await response.json()) as {
    stats?: Record<string, { model?: { provider?: string; modelId?: string } | null }>;
  };
  for (const id of ids) {
    const model = body.stats?.[id]?.model;
    modelCache.set(id, model
      ? { provider: model.provider ?? null, modelId: model.modelId ?? null }
      : null);
  }
}

export function LocalSessionRows() {
  useEffect(() => {
    let disposed = false;
    let running = false;
    let timer = 0;

    /** Paints what is known, and answers the ids not asked about yet. */
    const paint = (): string[] => {
      const unknown: string[] = [];
      for (const row of document.querySelectorAll(ROW_SELECTOR)) {
        const id = sessionIdOf(row);
        if (!id) continue;
        if (!modelCache.has(id)) {
          unknown.push(id);
          continue;
        }
        const model = modelCache.get(id) ?? null;
        const local = model !== null && isLocalModel(model.provider, model.modelId);
        if (local && !row.hasAttribute(ATTRIBUTE)) row.setAttribute(ATTRIBUTE, "");
        else if (!local && row.hasAttribute(ATTRIBUTE)) row.removeAttribute(ATTRIBUTE);
      }
      return unknown;
    };

    const run = async () => {
      if (disposed || running) return;
      const unknown = [...new Set(paint())].filter((id) => !modelCache.has(id));
      if (unknown.length === 0) return;
      if (Date.now() < retryAfter) return;

      running = true;
      try {
        for (let i = 0; i < unknown.length; i += MAX_IDS_PER_REQUEST) {
          await readModels(unknown.slice(i, i + MAX_IDS_PER_REQUEST));
        }
      } catch (error) {
        // Nothing is cached on failure, so the rows simply stay stock; the
        // cooldown keeps a broken endpoint from being asked on every scroll.
        retryAfter = Date.now() + COOLDOWN_MS;
        console.warn("[local-model] the sidebar's session stats could not be read.", error);
        return;
      } finally {
        running = false;
      }
      if (!disposed) paint();
    };

    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void run(); }, SETTLE_MS);
    };

    // Rows come and go as the list scrolls and re-renders, so the work repeats.
    // Only changes inside the tree are worth a pass: the transcript streams
    // constantly and has nothing to do with this.
    const inSidebar = (node: Node | null): boolean => {
      const element = node instanceof Element ? node : node?.parentElement ?? null;
      return element?.closest(".session-tree") != null;
    };
    const observer = new MutationObserver((records) => {
      const relevant = records.some((record) =>
        inSidebar(record.target) || Array.from(record.addedNodes).some(inSidebar));
      if (relevant) schedule();
    });
    observer.observe(document.body, { subtree: true, childList: true });

    schedule();

    return () => {
      disposed = true;
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
