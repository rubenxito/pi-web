"use client";

import { useEffect } from "react";

/*
 * Marks the page when the chat you are looking at runs on a local model.
 *
 * This is my own file. Upstream pi-web never has it, so a merge can only touch
 * the single `<LocalModelMarker />` line in app/layout.tsx, never this code.
 * The look it switches on lives in app/personal-chat.css (search for
 * `data-local-model`). Nothing here draws anything: it only puts one attribute
 * on <html>, the way pi-web itself does for the phone keyboard
 * (`data-keyboard-open`) and the theme (`data-theme`).
 *
 *
 * WHAT MAKES IT RE-READ (this was wrong the first time)
 *
 * Two things can change which model is in play, and it must follow both:
 *
 * 1. Picking another session. AppShell's `handleSelectSession` always writes
 *    `?session=<id>` into the address bar (it skips only when the address
 *    already names that session), so watching the address bar is enough. It is
 *    polled every 150ms because `router.replace` does not fire an event — a
 *    patched history would, but that is a bigger hammer than this needs. The
 *    poll only reads a string; it makes a request only when the id differs.
 * 2. Switching model inside one session. The address bar does not move, so the
 *    model chip in the composer is watched instead: when its text changes, the
 *    provider is read again. That makes a mid-chat switch show up immediately.
 *
 *
 * HOW IT DECIDES
 *
 * It asks the stats endpoint for the chat's provider — a few hundred bytes, it
 * never starts an agent session, and it reuses its per-session cache until the
 * session gains an entry. Reading `providers` out of models.json instead would
 * have meant shipping API keys into the page, and `/api/models` builds a whole
 * service per call, so neither is used.
 *
 * A chat whose provider is in LOCAL_PROVIDERS gets `data-local-model` on
 * <html>. Everything else — a cloud chat, a chat with no recorded model, a
 * failed request — gets no attribute, so pi-web's stock look stands. A failure
 * is invisible by design, and never leaves a stale orange behind.
 *
 *
 * AFTER A PULL OF PI-WEB'S LATEST
 *
 * 1. Open a local chat and check <html> in devtools: it should carry
 *    data-local-model="<provider>". Switch to a cloud chat; it should go.
 * 2. If not, check `/api/sessions/stats` still answers
 *    `{ stats: { [id]: { model: { provider } } } }` — that shape is the whole
 *    contract here.
 * 3. If it stopped following session picks, the composer's model chip may have
 *    been renamed: the watcher looks for `.chat-input-controls .model-selector`.
 * 4. A chat with no `?session=` (a fresh composer) is unmarked on purpose: no
 *    id means nothing to look up.
 */

/** Providers whose models run on this machine. Add one string per provider. */
const LOCAL_PROVIDERS = ["llama-swap"];

/** How often the address bar is checked. `router.replace` fires no event. */
const URL_CHECK_MS = 150;

function sessionIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("session");
}

async function readProvider(id: string): Promise<string | null> {
  try {
    const response = await fetch("/api/sessions/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [id] }),
    });
    if (!response.ok) {
      console.warn(`[local-model] stats answered ${response.status}; leaving the chat unmarked.`);
      return null;
    }
    const body = (await response.json()) as {
      stats?: Record<string, { model?: { provider?: string } | null }>;
    };
    return body.stats?.[id]?.model?.provider ?? null;
  } catch (error) {
    console.warn("[local-model] stats could not be read; leaving the chat unmarked.", error);
    return null;
  }
}

export function LocalModelMarker() {
  useEffect(() => {
    let checkedId: string | null = null;
    let run = 0;
    let disposed = false;

    const apply = (provider: string | null) => {
      const isLocal = provider !== null
        && LOCAL_PROVIDERS.some((name) => name.toLowerCase() === provider.toLowerCase());
      if (isLocal) document.documentElement.dataset.localModel = provider;
      else delete document.documentElement.dataset.localModel;
    };

    /** Reads the open chat's provider and marks the page. */
    const check = async () => {
      const mine = ++run;
      const id = sessionIdFromUrl();
      if (!id) {
        apply(null);
        return;
      }
      const provider = await readProvider(id);
      // A slower answer must never overwrite a newer chat's.
      if (disposed || mine !== run) return;
      apply(provider);
    };

    // 1. Another session picked: the address bar is the signal.
    const urlTimer = window.setInterval(() => {
      const id = sessionIdFromUrl();
      if (id === checkedId) return;
      checkedId = id;
      void check();
    }, URL_CHECK_MS);

    // 2. Another model chosen inside the same session: the chip is the signal.
    //    Watching the whole page, because the composer is not mounted yet when
    //    this file starts and it is replaced when a session is opened.
    let pending = 0;
    const onMutate = (records: MutationRecord[]) => {
      const inChip = records.some((record) => {
        const node = record.target;
        const element = node instanceof Element ? node : node.parentElement;
        return element?.closest(".model-selector") !== null;
      });
      if (!inChip) return;
      // Several mutations arrive for one keystroke of React's own work; one
      // read per frame is enough.
      window.clearTimeout(pending);
      pending = window.setTimeout(() => { void check(); }, 30);
    };
    const observer = new MutationObserver(onMutate);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });

    checkedId = sessionIdFromUrl();
    void check();

    return () => {
      disposed = true;
      window.clearInterval(urlTimer);
      window.clearTimeout(pending);
      observer.disconnect();
    };
  }, []);

  return null;
}
