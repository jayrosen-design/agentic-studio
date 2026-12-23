// Who is asking? The owner signs in with a password. Each agent has a badge: one long code that
// works as its MCP key and, typed into the sign-in page, opens the website with the agent's limits.
// Only hashes are stored, so a copied file does not let anyone in.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { Refused } from './studio.js';

export const hash = (value) => createHash('sha256').update(value).digest('base64url');
export const code = (prefix, bytes = 24) => `${prefix}_${randomBytes(bytes).toString('base64url')}`;
const DAY = 86_400_000, HOUR = 3_600_000;

export function createAuth({ secrets, save, studio, now = Date.now }) {
  secrets.badges ??= {}; secrets.sessions ??= {}; secrets.tokens ??= {}; secrets.clients ??= {};
  const tries = new Map();
  const live = (table, value) => { const item = Object.hasOwn(table, value) ? table[value] : null; if (item && item.until < now()) { delete table[value]; return null; } return item; };
  const stretch = (password, salt) => scryptSync(password, salt, 64);
  const agentOnly = (id) => { const agent = studio.agent(id); return agent ? { role: 'agent', agent } : null; };
  return {
    hasOwner: () => Boolean(secrets.password),
    setPassword(password) {
      if (typeof password !== 'string' || password.length < 12) throw new Refused('Use at least 12 characters.');
      const salt = randomBytes(16).toString('hex');
      secrets.password = { salt, hash: stretch(password, salt).toString('hex') };
      secrets.sessions = {}; save();
    },
    // Thirty wrong tries from one address in ten minutes, then a pause.
    slowDown(address) { const t = tries.get(address); if (t && t.until > now() && t.n >= 30) throw new Refused('Too many tries. Wait ten minutes.', 429); },
    missed(address) { const t = tries.get(address); if (tries.size > 5000) tries.clear(); tries.set(address, t && t.until > now() ? { ...t, n: t.n + 1 } : { n: 1, until: now() + 600_000 }); },
    // Returns a session cookie value, or null when neither the password nor a badge fits.
    signIn(secret) {
      let session = null;
      if (secrets.password && timingSafeEqual(stretch(String(secret), secrets.password.salt), Buffer.from(secrets.password.hash, 'hex'))) session = { role: 'owner', until: now() + 30 * DAY };
      else { const badge = live(secrets.badges, hash(String(secret))); if (badge) session = { role: 'agent', agent: badge.agent, until: now() + 7 * DAY }; }
      if (!session) return null;
      const cookie = code('s'); secrets.sessions[hash(cookie)] = session; save();
      return cookie;
    },
    signOut(cookie) { delete secrets.sessions[hash(cookie)]; save(); },
    fromCookie(cookie) { const s = cookie && live(secrets.sessions, hash(cookie)); return !s ? null : s.role === 'owner' ? { role: 'owner' } : agentOnly(s.agent); },
    // Badges and access tokens belong to agents, so nothing sent this way ever counts as the owner.
    fromBearer(token) { const t = live(secrets.badges, hash(token)) ?? live(secrets.tokens, hash(token)); return !t || t.kind === 'refresh' ? null : agentOnly(t.agent); },
    makeBadge(agent) { const key = code('ihs'); secrets.badges[hash(key)] = { agent }; save(); return key; },
    // An access token lasts eight hours. The refresh token stays the same and is extended each time it is used.
    makeTokens(agent, client) { const refresh = code('ihr'); secrets.tokens[hash(refresh)] = { agent, client, kind: 'refresh', until: now() + 90 * DAY }; return { access: this.makeAccess(agent, client), refresh }; },
    makeAccess(agent, client) { const access = code('iha'); secrets.tokens[hash(access)] = { agent, client, kind: 'access', until: now() + 8 * HOUR }; save(); return access; },
    useRefresh(token, client) { const t = live(secrets.tokens, hash(token)); if (!t || t.kind !== 'refresh' || t.client !== client || !studio.agent(t.agent)) return null; t.until = now() + 90 * DAY; return this.makeAccess(t.agent, client); },
    forget(token) { const t = secrets.tokens[hash(token)]; if (t) this.dropAgent(t.agent); },
    dropAgent(id) { ['badges', 'sessions', 'tokens'].forEach((table) => Object.entries(secrets[table]).forEach(([key, v]) => { if (v.agent === id) delete secrets[table][key]; })); save(); },
  };
}
