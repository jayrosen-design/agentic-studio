// Sign-in for apps that connect over OAuth, such as ChatGPT, Gemini, Claude and Grok. The app
// registers itself, the owner sees who is asking and picks a job for it, and the app gets a token
// that carries the same limits as a badge.
import { createHash } from 'node:crypto';
import { code, hash } from './auth.js';
import { Refused, TOOLS } from './studio.js';
import { consentPage } from './pages.js';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
function goodRedirect(uri) { try { const u = new URL(uri); return !u.hash && !u.username && (u.protocol === 'https:' || (u.protocol === 'http:' && LOCAL.test(u.hostname))); } catch { return false; } }
// Apps on your own computer pick a free port each time, so only the port may differ there.
const portless = (uri) => { const u = new URL(uri); if (LOCAL.test(u.hostname)) u.port = ''; return u.href; };

export function createOauth({ url, secrets, save, auth, studio, now = Date.now }) {
  const codes = new Map();
  const failed = (error, description, status = 400) => ({ status, json: { error, error_description: description } });
  function readRequest(q) {
    const client = Object.hasOwn(secrets.clients, q.client_id ?? '') ? secrets.clients[q.client_id] : null;
    if (!client) throw new Refused('This app is not registered here. Remove the connection in the app and add it again.');
    if (!client.redirects.some((r) => goodRedirect(q.redirect_uri) && portless(r) === portless(q.redirect_uri))) throw new Refused('The app asked to send you to an address it did not register.');
    if (q.response_type !== 'code' || q.code_challenge_method !== 'S256' || !/^[\w-]{43,128}$/.test(q.code_challenge ?? '')) throw new Refused('The app’s sign-in request is incomplete. It must use PKCE.');
    if (q.resource && ![`${url}/mcp`, url, `${url}/`].includes(q.resource)) throw new Refused('The app asked for a different server.');
    return client;
  }
  const back = (uri, values) => { const u = new URL(uri); Object.entries(values).forEach(([k, v]) => v !== undefined && u.searchParams.set(k, v)); return u.href; };
  return {
    metadata: { issuer: url, authorization_endpoint: `${url}/oauth/authorize`, token_endpoint: `${url}/oauth/token`, registration_endpoint: `${url}/oauth/register`, revocation_endpoint: `${url}/oauth/revoke`, response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'], scopes_supported: ['studio'], authorization_response_iss_parameter_supported: true },
    resource: { resource: `${url}/mcp`, authorization_servers: [url], bearer_methods_supported: ['header'], scopes_supported: ['studio'], resource_name: 'Idle Hands Studio' },
    register(body) {
      const redirects = Array.isArray(body?.redirect_uris) ? body.redirect_uris.slice(0, 10) : [], method = body?.token_endpoint_auth_method ?? 'client_secret_basic';
      if (!redirects.length || !redirects.every(goodRedirect)) return failed('invalid_redirect_uri', 'Every redirect must use https, or http on this computer.');
      if (!['none', 'client_secret_post', 'client_secret_basic'].includes(method)) return failed('invalid_client_metadata', 'Unsupported sign-in method.');
      const all = Object.entries(secrets.clients), used = new Set(Object.values(secrets.tokens).map((t) => t.client));
      if (all.length >= 200) all.filter(([id]) => !used.has(id)).slice(0, 100).forEach(([id]) => delete secrets.clients[id]);
      const id = code('app', 12), secret = method === 'none' ? undefined : code('sec'), name = String(body.client_name ?? 'An app').replace(/[^\p{L}\p{N} .,'()-]/gu, '').slice(0, 60) || 'An app';
      secrets.clients[id] = { name, redirects, secret: secret && hash(secret), at: now() }; save();
      return { status: 201, json: { client_id: id, client_name: name, redirect_uris: redirects, token_endpoint_auth_method: method, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_id_issued_at: Math.floor(now() / 1000), ...(secret && { client_secret: secret, client_secret_expires_at: 0 }) } };
    },
    ask(q) { const client = readRequest(q); return { html: consentPage({ client, host: new URL(q.redirect_uri).host, q, team: studio.state.team }), formTo: new URL(q.redirect_uri).origin }; },
    answer(q) {
      readRequest(q);
      if (q.answer !== 'allow') return back(q.redirect_uri, { error: 'access_denied', state: q.state, iss: url });
      if (!Object.hasOwn(studio.state.team, q.seat) || q.seat === 'you' || !TOOLS.includes(q.tool)) throw new Refused('Choose a job and an AI tool for it.');
      const value = code('code');
      codes.forEach((v, k) => { if (v.until < now()) codes.delete(k); });
      codes.set(hash(value), { client: q.client_id, redirect: q.redirect_uri, challenge: q.code_challenge, seat: q.seat, tool: q.tool, trusted: q.trusted === 'yes', until: now() + 300_000 });
      return back(q.redirect_uri, { code: value, state: q.state, iss: url });
    },
    token(q, basic) {
      const [id, secret] = basic ?? [q.client_id, q.client_secret], client = Object.hasOwn(secrets.clients, id ?? '') ? secrets.clients[id] : null;
      if (!client || (client.secret && client.secret !== hash(String(secret ?? '')))) return failed('invalid_client', 'Unknown app or wrong secret.', 401);
      const reply = (access, refresh) => ({ status: 200, json: { access_token: access, token_type: 'Bearer', expires_in: 28_800, refresh_token: refresh, scope: 'studio' } });
      if (q.grant_type === 'refresh_token') { const access = auth.useRefresh(String(q.refresh_token ?? ''), id); return access ? reply(access, q.refresh_token) : failed('invalid_grant', 'Sign in again.'); }
      if (q.grant_type !== 'authorization_code') return failed('unsupported_grant_type', 'Use authorization_code or refresh_token.');
      const key = hash(String(q.code ?? '')), grant = codes.get(key);
      // A code that comes back a second time may have been stolen, so whatever it opened is closed.
      if (grant?.agent) { auth.dropAgent(grant.agent); studio.removeAgent(grant.agent); codes.delete(key); return failed('invalid_grant', 'That code was already used.'); }
      if (!grant || grant.until < now() || grant.client !== id || grant.redirect !== q.redirect_uri || createHash('sha256').update(String(q.code_verifier ?? '')).digest('base64url') !== grant.challenge) return failed('invalid_grant', 'That code is not valid.');
      grant.agent = studio.addAgent(grant).id;
      const { access, refresh } = auth.makeTokens(grant.agent, id);
      return reply(access, refresh);
    },
  };
}
