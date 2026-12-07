/*
 * What counts as a local model, in one place, for the two things that ask:
 * components/ChatWindow.tsx (the chat on screen) and
 * components/LocalSessionRows.tsx (the sidebar's rows).
 *
 * THE RULE, taken from the sessions themselves:
 *
 *   cloud  when the provider is one of CLOUD_PROVIDERS, or when the model id
 *          ends with Ollama's `:cloud` tag — that tag means the model runs on
 *          Ollama's servers even though the request goes to 127.0.0.1:11434.
 *          It is how `glm-5.3-flash:cloud` sat among otherwise local chats.
 *   local  otherwise.
 *
 * A provider id alone is therefore not enough: `ollama` serves both local GGUFs
 * and `:cloud` models, so provider and model id have to be read together.
 *
 * Measured over 79 sessions:
 *   local  llama-swap → qwen3.5-27b, Qwen3.8 GGUFs                    1360 turns
 *   local  ollama → qwen3.5-27b-internal, Qwen3.8 ×2, qwuopus3.6-35b    320 turns
 *   cloud  ollama → glm-5.3-flash:cloud                                  18 turns
 *   cloud  ollama-cloud → deepseek-v4.1-flash, glm-5.3-flash, glm-5.4   1028 turns
 *
 * ADDING A CLOUD PROVIDER: put its id in CLOUD_PROVIDERS. Anything not named
 * cloud is marked local, so a missing entry paints a cloud chat orange — that is
 * the one failure this rule can produce, and it is the reason the list sits
 * alone in a file this small.
 */

/** Provider ids that always mean cloud, whatever the model is. */
const CLOUD_PROVIDERS = ["ollama-cloud", "opencode-go"];

/** Ollama's marker for a model that runs on their servers behind the local API. */
const CLOUD_MODEL_SUFFIX = ":cloud";

/** What a session records about the model that ran it: both halves matter. */
export type SessionModel = { provider: string | null; modelId: string | null };

/**
 * True when this provider and model ran on this machine.
 *
 * A chat with no recorded model (a session with no reply yet) is not local: it
 * has no answer to give, and unmarked is the honest state for it.
 */
export function isLocalModel(provider: string | null, modelId: string | null): boolean {
  if (provider === null) return false;
  if (CLOUD_PROVIDERS.includes(provider.toLowerCase())) return false;
  if ((modelId ?? "").toLowerCase().endsWith(CLOUD_MODEL_SUFFIX)) return false;
  return true;
}
