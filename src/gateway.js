// Other Yard — connector calls through the Sprites 2 gateway (issue #7).
//
// Contract from AGENTS.md + SPEC.md + docs/SPRITES.md:
//   - Connector calls go through the Sprites gateway ONLY.
//   - Keys never enter the Sprite: never read GITHUB_TOKEN, OPENROUTER_API_KEY
//     or any provider credential from env, disk, or anywhere else, and never
//     send an Authorization header to the gateway. The gateway identifies the
//     calling Sprite and attaches the organization's credential itself.
//   - Gateway URL on Sprites 2:
//       http://sprite.internal/v1/gateway/<provider>/<connection_id>/<path>
//
// CLI VERIFICATION NEEDED:
//   - `GET http://sprite.internal/v1/gateway/list` is documented (connectors
//     page) and returns connections/restricted/available groups. The exact
//     field name for the connection id inside each entry is inferred as
//     `connection_id`; we also accept `id`. Verify with
//     `curl -s http://sprite.internal/v1/gateway/list` on live `yard`.
//   - `sprite-env connectors find <provider> --json` ->
//     `.connector.gateway_base_url` is documented; we use it as the base when
//     SPRITES_GATEWAY_BASE is unset and discovery succeeds.

const GATEWAY_BASE = process.env.SPRITES_GATEWAY_BASE || 'http://sprite.internal/v1/gateway';
const REPO = process.env.OTHER_YARD_GITHUB_REPO || 'nikolas-sapa/other-yard';
const REF = process.env.OTHER_YARD_GITHUB_REF || 'main';
export const OPENROUTER_MODEL = process.env.OTHER_YARD_OPENROUTER_MODEL || 'openai/gpt-4o-mini';

const connectionCache = new Map();

function gatewayUrl(provider, connectionId, path) {
  const p = String(path || '').replace(/^\/+/, '');
  return `${GATEWAY_BASE}/${provider}/${connectionId}/${p}`;
}

/**
 * One connector call through the gateway. No Authorization header may exist,
 * by code, not by convention: we throw if a caller tries to set one.
 */
export async function gatewayFetch(provider, connectionId, path, init = {}) {
  const { fetchImpl = fetch, ...rest } = init;
  const headers = { ...(rest.headers || {}) };
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === 'authorization') {
      throw new Error('gateway calls must not carry an Authorization header');
    }
  }
  // SPRITE_TOKEN (the Sprites org token, carried in the service env by the
  // platform) is NOT a provider key and is exempt; GitHub/OpenRouter keys
  // must never exist in env. This check only matches their names, reads
  // nothing, and prints nothing.
  if (Object.keys(process.env).some((k) => k !== 'SPRITE_TOKEN' && /GITHUB_TOKEN|OPENROUTER_API_KEY|_API_KEY|_TOKEN$/.test(k))) {
    // Not reading it — refusing to run if one somehow got exported on the VM.
    // This is a hard AGENTS.md line: provider keys never appear in env.
    throw new Error('provider key found in environment; refusing gateway call');
  }
  const url = gatewayUrl(provider, connectionId, path);
  return fetchImpl(url, { ...rest, headers });
}

/** Find the connection_id for a provider via the documented /gateway/list. */
export async function findConnectionId(provider, fetchImpl = fetch) {
  if (connectionCache.has(provider)) return connectionCache.get(provider);
  const res = await fetchImpl(`${GATEWAY_BASE}/list`);
  if (!res.ok) throw new Error(`gateway list failed: ${res.status}`);
  const body = await res.json();
  const entries = [
    ...(body.connections ?? []),
    ...(body.restricted ?? []),
  ];
  const entry = entries.find(
    (c) =>
      (c.provider ?? c.connector ?? '').toLowerCase() === provider.toLowerCase() &&
      c.gateway_base_url !== undefined,
  );
  const id = entry?.connection_id ?? entry?.id;
  if (!id) throw new Error(`no connected ${provider} connector found`);
  connectionCache.set(provider, id);
  return id;
}

/**
 * Fetch rules/pack.json through the GitHub connector.
 * Returns { pack, source, ok } where source is 'gateway' or
 * 'local-fallback'. The fallback is deliberate and marked: if the gateway is
 * unavailable (e.g. local dev, or the connector is not yet connected) we run
 * on the checked-in pack instead of dying, and say so in the status.
 */
export async function githubFetchRulePack({ fetchImpl = fetch } = {}) {
  try {
    const connectionId = await findConnectionId('github', fetchImpl);
    const path = `repos/${REPO}/contents/rules/pack.json?ref=${encodeURIComponent(REF)}`;
    const res = await gatewayFetch('github', connectionId, path, { fetchImpl });
    if (!res.ok) throw new Error(`gateway rule pack fetch failed: ${res.status}`);
    const body = await res.json();
    const decoded = Buffer.from(String(body.content ?? body.data ?? '').replace(/\n/g, ''), 'base64').toString('utf8');
    const pack = JSON.parse(decoded);
    return { pack, source: 'gateway', ok: true };
  } catch (err) {
    // FALLBACK (marked): local rules/pack.json, clearly flagged as not gateway.
    try {
      const { readFile } = await import('node:fs/promises');
      const pack = JSON.parse(await readFile(new URL('../rules/pack.json', import.meta.url), 'utf8'));
      return { pack, source: 'local-fallback', ok: true, reason: String(err.message) };
    } catch (err2) {
      return { pack: null, source: 'unavailable', ok: false, reason: `${err.message}; ${err2.message}` };
    }
  }
}

/**
 * Ask OpenRouter (through the gateway — NO key on this VM) to propose a short
 * impulse label. The model proposes; code decides. Never applies the rule.
 * Returns the label string, or null if the gateway call fails (fail closed
 * upstream: the decision table still runs without the proposal).
 */
export async function openRouterChat(messages, { fetchImpl = fetch } = {}) {
  try {
    const connectionId = await findConnectionId('openrouter', fetchImpl);
    const res = await gatewayFetch('openrouter', connectionId, 'api/v1/chat/completions', {
      fetchImpl,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages,
        max_tokens: 20,
        temperature: 0,
      }),
    });
    if (!res.ok) throw new Error(`gateway openrouter call failed: ${res.status}`);
    const body = await res.json();
    const label = body?.choices?.[0]?.message?.content;
    if (typeof label !== 'string') throw new Error('openrouter response had no content');
    return label.trim().toLowerCase();
  } catch {
    return null;
  }
}

/** Connector names the status line may show. Static for v1 (SPEC.md). */
export function connectorNames() {
  return ['github', 'openrouter'];
}
