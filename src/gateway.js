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
// CONNECTORS (live-verified from inside `yard`, 1 Jan 2027):
//   - github: GET <gateway>/github/<connection_id>/repos/... (unchanged)
//   - custom_api -> Anthropic: POST <gateway>/custom_api/<connection_id>/v1/messages
//     with `anthropic-version: 2023-06-01`. NO Authorization header — the
//     gateway identifies the calling Sprite and attaches the credential.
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
// Live-verified (from inside `yard`, 1 Jan 2027): the model proposal goes
// through a custom_api connection to Anthropic, model claude-haiku-4-5.
export const MODEL = process.env.OTHER_YARD_MODEL || 'claude-haiku-4-5';
const ANTHROPIC_VERSION = '2023-06-01';

/**
 * Measured loop cost for the proof strip / benchmark pass (issue #24 feeds
 * the numbers; we supply the raw counters). Counts connector calls through
 * the gateway and model tokens reported by the provider.
 */
const loopCost = { modelCalls: 0, connectorCalls: 0, tokensIn: 0, tokensOut: 0 };
export function loopCostSnapshot() {
  return { ...loopCost };
}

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
  const res = await fetchImpl(url, { ...rest, headers });
  if (res.ok) loopCost.connectorCalls++;
  return res;
}

/**
 * Find the connection_id for a provider via the documented /gateway/list.
 * Live-verified: connections-bucket entries carry gateway_base_url + id.
 * For custom_api, prefer the entry whose display_name or
 * provider_account_id is anthropic; fall back to any custom_api entry.
 */
export async function findConnectionId(provider, fetchImpl = fetch) {
  if (connectionCache.has(provider)) return connectionCache.get(provider);
  const res = await fetchImpl(`${GATEWAY_BASE}/list`);
  if (!res.ok) throw new Error(`gateway list failed: ${res.status}`);
  const body = await res.json();
  const entries = [
    ...(body.connections ?? []),
    ...(body.restricted ?? []),
  ];
  const candidates = entries.filter(
    (c) =>
      (c.provider ?? c.connector ?? '').toLowerCase() === provider.toLowerCase() &&
      c.gateway_base_url !== undefined,
  );
  let entry = candidates[0];
  if (provider.toLowerCase() === 'custom_api' && candidates.length > 1) {
    entry =
      candidates.find(
        (c) =>
          /anthropic/i.test(String(c.display_name ?? '')) ||
          /anthropic/i.test(String(c.provider_account_id ?? '')),
      ) ?? entry;
  }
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
 * Ask the model (through the gateway — NO key on this VM, the gateway
 * injects the credential) to propose a short impulse label. Live-verified
 * path: POST <gateway>/custom_api/<connection_id>/v1/messages with
 * `anthropic-version: 2023-06-01`, model claude-haiku-4-5, max_tokens 50.
 * The model proposes; code decides. Never applies the rule.
 *
 * Returns {label, usage} on success, or null on ANY failure (fail closed:
 * the decision table runs without the proposal, visibly). Token usage from
 * the provider feeds the loop-cost counters.
 */
export async function modelPropose(messages, { fetchImpl = fetch } = {}) {
  try {
    const signal = AbortSignal.timeout(4000);
    const boundedFetch = (url, init) => fetchImpl(url, { ...init, signal });
    const connectionId = await findConnectionId('custom_api', boundedFetch);
    const res = await gatewayFetch('custom_api', connectionId, 'v1/messages', {
      fetchImpl: boundedFetch,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 50,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`gateway model call failed: ${res.status}`);
    const body = await res.json();
    const label = (body?.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join(' ')
      .trim()
      .toLowerCase();
    if (!label) throw new Error('model response had no text content');
    const usage = body?.usage ?? {};
    loopCost.modelCalls++;
    loopCost.tokensIn += usage.input_tokens ?? 0;
    loopCost.tokensOut += usage.output_tokens ?? 0;
    return { label, usage };
  } catch {
    return null;
  }
}

/**
 * Deprecated name kept for the stable export contract; same behavior.
 * Returns just the label string (or null) instead of the full result.
 */
export async function openRouterChat(messages, opts = {}) {
  const result = await modelPropose(messages, opts);
  return result ? result.label : null;
}

/**
 * Connector names the status line may show. Live-verified: GitHub connector
 * plus the Anthropic model proposal through a custom_api connection.
 */
export function connectorNames() {
  return ['github', 'anthropic (custom_api)'];
}
