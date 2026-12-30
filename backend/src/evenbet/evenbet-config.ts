import { createHash, timingSafeEqual } from 'crypto';

/**
 * Evenbeter (formerly EvenBet Gaming) poker — partner integration, Seamless
 * Wallet model (partner, 2026-12): their tables run the game, the player's
 * money stays in our ledger and they call us to move it.
 *
 * All settings come from the hosting environment — never the repo (public):
 *   EVENBET_API_URL        their API host, e.g. https://xxx.evenbetpoker.com (they hand it
 *                          out as .../api/web; that suffix is accepted and dropped)
 *   EVENBET_CLIENT_ID      our casino id on their side
 *   EVENBET_SECRET_KEY     signs our session requests
 *   EVENBET_SEAMLESS_KEY   signs their wallet callbacks to us
 *   EVENBET_CURRENCY       ISO code of the wallet, default BRL
 *   EVENBET_ALLOWED_IPS    their servers' IPs, comma-separated; empty = any
 *                          (staging). Production requires it (their rule).
 *   EVENBET_LOBBY          "closed" keeps players out while the wallet already
 *                          answers (production before launch, 2026-12-30): no
 *                          app entry, no session. Anything else = open.
 *   EVENBET_TESTERS        user ids let into a closed lobby, comma-separated
 * With the keys missing the integration is off: callbacks are refused and the
 * app shows no Evenbeter entry.
 */
export interface EvenbetConfig {
  apiUrl: string;
  clientId: string;
  secretKey: string;
  seamlessKey: string;
  currency: string;
  allowedIps: string[];
}

export function evenbetConfig(env: NodeJS.ProcessEnv = process.env): EvenbetConfig | null {
  // We add /api/web/v2/... ourselves, so a URL given with /api/web must not double it.
  const apiUrl = env.EVENBET_API_URL?.trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/web$/i, '');
  const clientId = env.EVENBET_CLIENT_ID?.trim();
  const secretKey = env.EVENBET_SECRET_KEY?.trim();
  const seamlessKey = env.EVENBET_SEAMLESS_KEY?.trim();
  if (!apiUrl || !clientId || !secretKey || !seamlessKey) return null;
  return {
    apiUrl,
    clientId,
    secretKey,
    seamlessKey,
    currency: (env.EVENBET_CURRENCY?.trim() || 'BRL').toUpperCase(),
    allowedIps: (env.EVENBET_ALLOWED_IPS ?? '')
      .split(',')
      .map((ip) => ip.trim())
      .filter(Boolean),
  };
}

/** Whether this player may see and open the Evenbeter lobby. */
export function lobbyOpenFor(userId: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!evenbetConfig(env)) return false;
  if (env.EVENBET_LOBBY?.trim().toLowerCase() !== 'closed') return true;
  return (env.EVENBET_TESTERS ?? '')
    .split(',')
    .map((id) => id.trim())
    .includes(userId);
}

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');

/** A wallet callback's signature: sha256(raw JSON body + Seamless Key), hex. */
export function callbackSignature(rawBody: Buffer | string, seamlessKey: string): string {
  return sha256(Buffer.concat([Buffer.from(rawBody), Buffer.from(seamlessKey)]));
}

/** Constant-time check of the `sign` header against the raw body. */
export function validCallbackSignature(rawBody: Buffer | string, sign: unknown, seamlessKey: string): boolean {
  if (typeof sign !== 'string' || !sign) return false;
  const expected = Buffer.from(callbackSignature(rawBody, seamlessKey));
  const given = Buffer.from(sign.trim().toLowerCase());
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Parameters left out of a request signature (their list), besides clientId.
 */
const UNSIGNED = new Set([
  'clientId', 'access-token', 'action', 'auth', 'channel', 'controller', 'locale', 'method', 'module',
  'sign', 'version', 'per-page', 'page', 'sort',
]);

/**
 * Our request signature: the parameter values sorted by key, concatenated,
 * plus the Secret Key — sha256, hex.
 */
export function requestSignature(params: Record<string, string | number>, secretKey: string): string {
  const values = Object.keys(params)
    .filter((k) => !UNSIGNED.has(k))
    .sort()
    .map((k) => String(params[k]))
    .join('');
  return sha256(values + secretKey);
}
