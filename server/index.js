// The web server: static files, sign-in, the website's own calls, OAuth and the MCP endpoint.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAlerts } from './alerts.js';
import { createAuth } from './auth.js';
import { CONNECTORS } from './connectors.js';
import { createMcp } from './mcp.js';
import { createOauth } from './oauth.js';
import { messagePage, setupPage, signInPage } from './pages.js';
import { openStore } from './store.js';
import { Refused, createStudio, freshState } from './studio.js';
import { createSync } from './sync.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PUBLIC = join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const PICTURES = [['png', 'image/png', /^\x89PNG\r\n/], ['jpg', 'image/jpeg', /^\xff\xd8\xff/], ['webp', 'image/webp', /^RIFF[\s\S]{4}WEBP/], ['gif', 'image/gif', /^GIF8[79]a/]];

export function createApp({ dir, url, template = JSON.parse(readFileSync(join(ROOT, 'studio.template.json'), 'utf8')), alerting = {} }) {
  const store = openStore(dir), secrets = store.load('secrets', {}), state = store.load('studio', null) ?? freshState(template);
  const saveSecrets = () => store.save('secrets', secrets);
  const hooks = {
    keepImage(job, content) {
      const bytes = Buffer.from(content.replace(/^data:[^,]*,/, ''), 'base64'), kind = PICTURES.find(([, , start]) => start.test(bytes.subarray(0, 16).toString('latin1')));
      if (!kind || bytes.length > 2_000_000) throw new Refused('Send a PNG, JPEG, WebP or GIF up to 2 MB, as base64.');
      readdirSync(join(dir, 'work')).filter((f) => f.startsWith(`${job}.`)).forEach((f) => unlinkSync(join(dir, 'work', f)));
      writeFileSync(join(dir, 'work', `${job}.${kind[0]}`), bytes, { mode: 0o600 });
      return { file: `${job}.${kind[0]}` };
    },
    describe: (task) => sync.describe(task),
    waiting: (text) => alerts.tell(text),
    // Jira being unreachable must not undo the owner's decision, so it is reported instead.
    approved: (task) => sync.move(task, 'indeterminate').catch((e) => { sync.status.jira.error = e.message; }),
    accepted: (task) => sync.move(task, 'done').catch((e) => { sync.status.jira.error = e.message; }),
  };
  const studio = createStudio({ state, save: () => store.save('studio', state), hooks }), sync = createSync({ studio, secrets });
  const alerts = createAlerts({ secrets, url, count: () => state.jobs.filter((j) => ['asked', 'submitted'].includes(j.state)).length + state.questions.filter((q) => !q.answer).length, ...alerting });
  const auth = createAuth({ secrets, save: saveSecrets, studio }), oauth = createOauth({ url, secrets, save: saveSecrets, auth, studio }), mcp = createMcp(studio);
  const setupCode = auth.hasOwner() ? null : randomBytes(9).toString('base64url'), secure = url.startsWith('https:');
  const hosts = new Set([new URL(url).host, ...(secure ? [] : [`localhost:${new URL(url).port}`, `127.0.0.1:${new URL(url).port}`])]);
  let usedAt = 0;

  /* ---------- small helpers ---------- */
  const HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', ...(secure && { 'strict-transport-security': 'max-age=31536000' }) };
  const csp = (formTo = '') => `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self' ${formTo}`.trim();
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { ...HEADERS, 'cache-control': 'no-store', ...headers }); res.end(body); };
  const json = (res, status, value, headers) => send(res, status, JSON.stringify(value), { 'content-type': 'application/json', ...headers });
  const html = (res, status, body, formTo) => send(res, status, body, { 'content-type': TYPES['.html'], 'content-security-policy': csp(formTo) });
  const go = (res, to, headers) => send(res, 303, '', { location: to, ...headers });
  async function body(req, limit) {
    const parts = []; let size = 0;
    for await (const part of req) { size += part.length; if (size > limit) throw new Refused('That is too large.', 413); parts.push(part); }
    const raw = Buffer.concat(parts).toString('utf8');
    if (/^application\/json/.test(req.headers['content-type'] ?? '')) { try { return JSON.parse(raw || '{}'); } catch { throw new Refused('That is not valid JSON.'); } }
    return Object.fromEntries(new URLSearchParams(raw));
  }
  const cookieOf = (req) => /(?:^|;\s*)studio=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  const cookie = (value, age) => ({ 'set-cookie': `studio=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}` });
  const inside = (next) => (/^\/(?![/\\])/.test(next ?? '') ? next : '/');
  // A page on another site must not be able to press buttons here with the owner's cookie.
  const sameSite = (req) => { const { origin } = req.headers; if (!origin || !hosts.has(origin.replace(/^https?:\/\//, ''))) throw new Refused('That request came from another site.', 403); };
  const same = (a, b) => { const [x, y] = [a, b].map((v) => createHash('sha256').update(String(v)).digest()); return timingSafeEqual(x, y); };

  /* ---------- connecting tools, alerts and agents: owner only ---------- */
  const toolCalled = (id) => (Object.hasOwn(CONNECTORS, id ?? '') ? CONNECTORS[id] : (() => { throw new Refused('Choose one of the listed tools.'); })());
  const connect = {
    async connect({ to, ...typed }) {
      const tool = toolCalled(to), next = tool.clean(typed);
      next.login = await tool.open(next).me();
      secrets[to] = next; saveSecrets(); sync.status[to] = {}; studio.changed(); return { ok: true };
    },
    disconnect({ from }) { toolCalled(from); delete secrets[from]; saveSecrets(); sync.status[from] = {}; sync.tidy(); studio.changed(); return { ok: true }; },
    async places({ from }) { const tool = toolCalled(from); if (!secrets[from]) throw new Refused(`Connect ${tool.name} first.`); return { places: await tool.open(secrets[from]).places() }; },
    async setAlerts({ address }) { secrets.alerts = await alerts.connect(address); saveSecrets(); studio.changed(); return { ok: true }; },
    stopAlerts() { delete secrets.alerts; saveSecrets(); studio.changed(); return { ok: true }; },
    async refresh() { await sync.now(); studio.changed(); return { ok: true }; },
    addAgent(args) { const agent = studio.addAgent(args); return { id: agent.id, badge: auth.makeBadge(agent.id) }; },
    removeAgent({ id }) { auth.dropAgent(id); studio.removeAgent(id); return { ok: true }; },
  };
  // What the settings page may show about each connection. Never the key itself.
  const connections = () => ({ url, alerts: secrets.alerts ? { kind: secrets.alerts.kind, ...alerts.status } : null, tools: Object.fromEntries(Object.keys(CONNECTORS).map((id) => [id, secrets[id] ? { login: secrets[id].login ?? '', ...sync.status[id] } : null])) });

  /* ---------- routes ---------- */
  async function route(req, res) {
    if (!hosts.has(req.headers.host)) throw new Refused(`This studio answers at ${url}. Set STUDIO_URL to use another address.`, 421);
    const at = new URL(req.url, url), path = at.pathname, post = req.method === 'POST', q = Object.fromEntries(at.searchParams);
    if (path === '/healthz') return json(res, 200, { ok: true });

    if (path === '/mcp') {
      const token = /^Bearer ([\w-]+)$/i.exec(req.headers.authorization ?? '')?.[1], who = token && auth.fromBearer(token);
      if (!who) return json(res, 401, { error: 'invalid_token', error_description: 'Sign in, or send your badge as a Bearer key.' }, { 'www-authenticate': `Bearer resource_metadata="${url}/.well-known/oauth-protected-resource/mcp", scope="studio"` });
      usedAt = Date.now();
      req.auth = { token, clientId: who.agent.id, scopes: ['studio'], extra: { agent: who.agent } };
      return mcp(req, res);
    }
    if (/^\/\.well-known\/oauth-protected-resource(\/mcp)?$/.test(path)) return json(res, 200, oauth.resource);
    if (/^\/\.well-known\/(oauth-authorization-server|openid-configuration)(\/mcp)?$/.test(path)) return json(res, 200, oauth.metadata);
    if (post && path === '/oauth/register') { const r = oauth.register(await body(req, 20_000)); return json(res, r.status, r.json); }
    if (post && (path === '/oauth/token' || path === '/oauth/revoke')) {
      const args = await body(req, 20_000), basic = /^Basic (.+)$/i.exec(req.headers.authorization ?? '')?.[1];
      if (path === '/oauth/revoke') { auth.forget(String(args.token ?? '')); return json(res, 200, {}); }
      const r = oauth.token(args, basic && Buffer.from(basic, 'base64').toString().split(':').map(decodeURIComponent)); return json(res, r.status, r.json);
    }

    // A script or a CI job may use the same calls as the website, with an agent's badge in place of a cookie.
    const key = path.startsWith('/api/') && /^Bearer ([\w-]+)$/i.exec(req.headers.authorization ?? '')?.[1], who = key ? auth.fromBearer(key) : auth.fromCookie(cookieOf(req));
    if (path === '/setup') {
      if (auth.hasOwner()) return go(res, '/');
      if (!post) return html(res, 200, setupPage({ code: q.code }));
      sameSite(req); auth.slowDown(req.socket.remoteAddress);
      const args = await body(req, 5000);
      if (!same(args.code, setupCode)) { auth.missed(req.socket.remoteAddress); return html(res, 403, setupPage({ error: 'That is not the code from the terminal.' })); }
      try { auth.setPassword(args.password); } catch (e) { return html(res, 400, setupPage({ code: args.code, error: e.message })); }
      return go(res, '/', cookie(auth.signIn(args.password), 30 * 86_400));
    }
    if (!auth.hasOwner() && (path === '/' || path === '/sign-in')) return html(res, 200, messagePage('Almost there', 'Open the set-up link that is printed in the terminal where the studio is running.'));
    if (path === '/sign-in') {
      if (!post) return html(res, 200, signInPage({ name: state.name, next: inside(q.next) }));
      sameSite(req); auth.slowDown(req.socket.remoteAddress);
      const args = await body(req, 5000), value = auth.signIn(args.secret ?? '');
      if (!value) { auth.missed(req.socket.remoteAddress); return html(res, 403, signInPage({ name: state.name, next: inside(args.next), error: 'That did not match. Try again.' })); }
      return go(res, inside(args.next), cookie(value, 30 * 86_400));
    }
    if (path === '/oauth/authorize') {
      if (who?.role !== 'owner') return go(res, `/sign-in?next=${encodeURIComponent(path + at.search)}`);
      if (post) { sameSite(req); return go(res, oauth.answer(await body(req, 20_000))); }
      const page = oauth.ask(q); return html(res, 200, page.html, page.formTo);
    }

    if (path === '/' || path === '/index.html') return who ? html(res, 200, readFileSync(join(PUBLIC, 'index.html'), 'utf8').replace('<html lang="en">', '<html lang="en" data-host="server">')) : go(res, '/sign-in');
    if (path.startsWith('/api/')) {
      if (!who) throw new Refused('Sign in first.', 401);
      usedAt = Date.now();
      if (who.agent) studio.seen(who.agent);
      if (path === '/api/state') return Number(q.rev) === state.rev ? send(res, 204) : json(res, 200, { ...studio.view(who), ...(who.role === 'owner' && { connections: connections() }) });
      const shown = /^\/api\/work\/(j\w+)$/.exec(path)?.[1], job = shown && state.jobs.find((j) => j.id === shown);
      if (job?.work?.file && (who.role === 'owner' || studio.canSee(who.agent, state.projects.find((p) => p.id === job.project)))) { const kind = PICTURES.find(([ext]) => job.work.file.endsWith(ext)); res.writeHead(200, { ...HEADERS, 'content-type': kind[1], 'cache-control': 'private, max-age=86400' }); return createReadStream(join(dir, 'work', job.work.file)).pipe(res); }
      if (post && path === '/api/sign-out') { sameSite(req); auth.signOut(cookieOf(req)); return json(res, 200, { ok: true }, cookie('', 0)); }
      if (post && path === '/api/act') {
        if (!key) sameSite(req);
        const { do: verb, ...args } = await body(req, 3_000_000);
        if (who.role === 'owner' && Object.hasOwn(connect, verb)) return json(res, 200, await connect[verb](args));
        return json(res, 200, await studio.act(who, String(verb), args));
      }
    }
    const file = normalize(join(PUBLIC, decodeURIComponent(path)));
    if (req.method === 'GET' && file.startsWith(PUBLIC + sep) && TYPES[extname(file)] && extname(file) !== '.html') { try { return send(res, 200, readFileSync(file), { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache' }); } catch { /* not there: the plain answer below */ } }
    throw new Refused('There is nothing here.', 404);
  }
  const server = createServer((req, res) => {
    route(req, res).catch((error) => {
      if (!(error instanceof Refused)) console.error(error);
      if (res.headersSent) { res.end(); return; }
      const status = error.status ?? 500, message = error instanceof Refused ? error.message : 'Something went wrong. The details are in the terminal.';
      if (/text\/html/.test(req.headers.accept ?? '')) html(res, status, messagePage('That did not work', message)); else json(res, status, { error: message });
    });
  });
  // Connected tools are read every two minutes, but only while somebody is using the studio.
  const timer = setInterval(() => { if (Date.now() - usedAt < 600_000) sync.now(); }, 120_000); timer.unref();
  return { server, setupCode, studio, sync };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4140), url = (process.env.STUDIO_URL ?? `http://localhost:${port}`).replace(/\/+$/, '');
  const { server, setupCode } = createApp({ dir: resolve(process.env.STUDIO_DATA ?? join(ROOT, 'data')), url });
  server.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(setupCode ? `Your studio is ready to set up. Open:\n  ${url}/setup?code=${setupCode}` : `Your studio is open at ${url}`));
}
