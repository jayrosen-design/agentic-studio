// A studio on a spare port, with pretend versions of every service it can connect to. Nothing here leaves this computer.
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/index.js';

const listen = (server) => new Promise((done) => { server.listen(0, '127.0.0.1', () => done(server.address().port)); });
const issue = (key, summary, category) => ({ id: key, key, fields: { summary, status: { name: 'x', statusCategory: { key: category } } } });
export const PASSWORD = 'correct horse battery';
export const JIRA_TOKEN = 'jira-secret-token', GITHUB_TOKEN = 'github-secret-token', OTHER_TOKEN = 'other-secret-token', MODEL = 'claude-sonnet-5';

export async function pretendServices() {
  const calls = [];
  const jira = createServer(async (req, res) => {
    let raw = ''; for await (const part of req) raw += part;
    calls.push(`${req.method} ${req.url} ${raw}`);
    const say = (v, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(v === null ? '' : JSON.stringify(v)); };
    if (req.headers.authorization !== `Basic ${Buffer.from(`me@example.com:${JIRA_TOKEN}`).toString('base64')}`) return say({}, 401);
    if (req.url === '/rest/api/3/myself') return say({ accountId: '1' });
    if (req.url.startsWith('/rest/api/3/project/search')) return say({ values: [{ key: 'ABC', name: 'Alpha' }] });
    if (req.url === '/rest/api/3/search/jql') return say({ isLast: true, issues: [issue('ABC-1', 'Build the map', 'new'), issue('ABC-2', 'Fix the zoom', 'indeterminate'), issue('ABC-3', 'Old one', 'done')] });
    if (req.url.endsWith('?fields=description')) return say({ fields: { description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tiles for ' }, { type: 'text', text: 'offline use.' }] }] } } });
    if (req.url.endsWith('/transitions') && req.method === 'GET') return say({ transitions: [{ id: '11', to: { statusCategory: { key: 'new' } } }, { id: '21', to: { statusCategory: { key: 'indeterminate' } } }, { id: '31', to: { statusCategory: { key: 'done' } } }] });
    if (req.url.endsWith('/transitions')) return say(null, 204);
    return say({}, 404);
  });
  const github = createServer((req, res) => {
    calls.push(`${req.method} ${req.url}`);
    const say = (v, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
    if (req.headers.authorization !== `Bearer ${GITHUB_TOKEN}`) return say({}, 401);
    if (req.url === '/user') return say({ login: 'someone' });
    if (req.url.startsWith('/user/repos')) return say([{ full_name: 'me/map', private: true }]);
    if (req.url.startsWith('/repos/me/map/issues?')) return say([{ number: 7, title: 'Pan is slow', state: 'open', html_url: 'https://github.com/me/map/issues/7' }, { number: 8, title: 'A pull', state: 'open', html_url: 'x', pull_request: {} }]);
    if (req.url.startsWith('/repos/me/map/pulls?')) return say([{ number: 8, title: 'ABC-1 build the map', html_url: 'https://github.com/me/map/pull/8', head: { ref: 'abc-1-map' } }]);
    if (req.url.startsWith('/repos/me/map/pulls/8/files')) return say([{ filename: 'map.js', patch: '@@ -1 +1,2 @@\n-old\n+const tile = 1;' }]);
    return say({}, 404);
  });
  // The four smaller services share one server, told apart by path. Each checks its own kind of key.
  const others = createServer(async (req, res) => {
    let raw = ''; for await (const part of req) raw += part;
    const { url } = req, key = req.headers.authorization, say = (v, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
    calls.push(`${req.method} ${url} ${raw}`);
    if (url.startsWith('/api/v4/')) {
      if (req.headers['private-token'] !== OTHER_TOKEN) return say({}, 401);
      const at = '/api/v4/projects/team%2Fapps%2Fmap';
      if (url === '/api/v4/user') return say({ username: 'someone' });
      if (url.startsWith('/api/v4/projects?')) return say([{ path_with_namespace: 'team/apps/map', name: 'map' }]);
      if (url.startsWith(`${at}/issues?`)) return say([{ iid: 3, title: 'Lab task', state: 'opened', web_url: 'https://gitlab.com/x/3' }, { iid: 2, title: 'Lab old', state: 'closed', web_url: 'https://gitlab.com/x/2' }]);
      if (url === `${at}/issues/3`) return say({ description: 'From GitLab' });
      if (url.startsWith(`${at}/merge_requests?`)) return say([{ iid: 9, title: 'Fix, closes #3', web_url: 'https://gitlab.com/x/mr/9', source_branch: 'fix' }]);
      if (url.startsWith(`${at}/merge_requests/9/diffs`)) return say([{ new_path: 'lab.py', diff: '@@ -1 +1 @@\n-a\n+lab = 1' }]);
    }
    if (url.startsWith('/org/')) {
      // The real one answers a wrong key with a sign-in page.
      if (key !== `Basic ${Buffer.from(`:${OTHER_TOKEN}`).toString('base64')}`) { res.writeHead(203, { 'content-type': 'text/html' }); return res.end('<html>Sign in</html>'); }
      if (!url.includes('api-version=7.1')) return say({}, 400);
      if (url.startsWith('/org/_apis/projects')) return say({ value: [{ name: 'My Game' }] });
      if (url.startsWith('/org/My%20Game/_apis/wit/wiql')) return say({ workItems: [{ id: 12 }, { id: 11 }, { id: 10 }, { id: 13 }] });
      if (url.startsWith('/org/My%20Game/_apis/wit/workitemsbatch')) return say({ value: [[10, 'Az done', 'Shipped'], [11, 'Az doing', 'Cooking'], [12, 'Az next', 'Fresh'], [13, 'Az gone', 'Binned']].map(([id, title, state]) => ({ id, fields: { 'System.Title': title, 'System.State': state, 'System.WorkItemType': 'User Story' } })) });
      if (url.startsWith('/org/My%20Game/_apis/wit/workitemtypes/User%20Story/states')) return say({ value: [['Shipped', 'Completed'], ['Cooking', 'InProgress'], ['Fresh', 'Proposed'], ['Binned', 'Removed']].map(([name, category]) => ({ name, category })) });
      if (url.startsWith('/org/My%20Game/_apis/git/pullrequests')) return say({ value: [{ pullRequestId: 5, title: 'Next thing AB#12', sourceRefName: 'refs/heads/next', repository: { name: 'game code' } }] });
      if (url.startsWith('/org/_apis/wit/workitems/12')) return say({ fields: { 'System.Description': '<div>From <b>Azure</b> &amp; co</div>' } });
    }
    if (url === '/graphql') {
      if (key !== OTHER_TOKEN) return say({ errors: [{ message: 'no' }] }, 401);
      const { query, variables } = JSON.parse(raw), one = (identifier, title, type) => ({ identifier, title, url: `https://linear.app/x/${identifier}`, state: { type } });
      if (query.includes('viewer')) return say({ data: { viewer: { name: 'Someone' } } });
      if (query.includes('teams')) return say({ data: { teams: { nodes: [{ key: 'ENG', name: 'Engine' }] } } });
      if (query.includes('issues(') && variables.team === 'ENG') return say({ data: { issues: { nodes: [one('ENG-4', 'Lin next', 'unstarted'), one('ENG-3', 'Lin doing', 'started'), one('ENG-2', 'Lin done', 'completed'), one('ENG-1', 'Lin dropped', 'canceled')] } } });
      if (query.includes('issue(') && variables.id === 'ENG-4') return say({ data: { issue: { description: 'From Linear' } } });
    }
    if (url.startsWith('/1/')) {
      if (key !== `OAuth oauth_consumer_key="trello-key", oauth_token="${OTHER_TOKEN}"`) return say({}, 401);
      if (url.startsWith('/1/members/me?')) return say({ username: 'someone' });
      if (url.startsWith('/1/members/me/boards')) return say([{ shortLink: 'BoArD123', name: 'Shed' }]);
      if (url.startsWith('/1/boards/BoArD123/lists')) return say([{ id: 'a', name: 'Ideas' }, { id: 'b', name: 'In progress' }, { id: 'c', name: 'Done' }]);
      if (url.startsWith('/1/boards/BoArD123/cards')) return say([['c1c1c1c1', 'Tre next', 'a'], ['c2c2c2c2', 'Tre doing', 'b'], ['c3c3c3c3', 'Tre done', 'c'], ['c4c4c4c4', 'Tre ticked', 'a', true]].map(([shortLink, name, idList, dueComplete = false]) => ({ shortLink, name, idList, dueComplete, shortUrl: `https://trello.com/c/${shortLink}` })));
      if (url.startsWith('/1/cards/c1c1c1c1')) return say({ desc: 'From Trello' });
    }
    return say({}, 404);
  });
  const rest = `http://127.0.0.1:${await listen(others)}`; ['GITLAB_API', 'AZURE_API', 'LINEAR_API', 'TRELLO_API'].forEach((name) => { process.env[name] = rest; });
  process.env.JIRA_API = `http://127.0.0.1:${await listen(jira)}`; process.env.GITHUB_API = `http://127.0.0.1:${await listen(github)}`;
  return { calls, close: () => { jira.close(); github.close(); others.close(); } };
}

export async function openStudio(dir = mkdtempSync(join(tmpdir(), 'studio-')), more = {}) {
  // The port has to be known before the studio is made, because its address is part of its security.
  const probe = createServer(), port = await listen(probe); await new Promise((done) => { probe.close(done); });
  const url = `http://localhost:${port}`, app = createApp({ dir, url, ...more });
  await new Promise((done) => { app.server.listen(port, '127.0.0.1', done); });
  const form = (path, values, headers = {}) => fetch(url + path, { method: 'POST', redirect: 'manual', headers: { origin: url, 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(values) });
  const session = async (path, values) => { const res = await form(path, values); return { res, cookie: res.headers.get('set-cookie')?.split(';')[0] }; };
  const as = (cookie) => ({
    cookie,
    get: async (path) => { const res = await fetch(url + path, { headers: { cookie } }); return { status: res.status, type: res.headers.get('content-type'), body: /json/.test(res.headers.get('content-type')) ? await res.json() : await res.text() }; },
    act: async (verb, args = {}, headers = {}) => { const res = await fetch(`${url}/api/act`, { method: 'POST', headers: { cookie, origin: url, 'content-type': 'application/json', ...headers }, body: JSON.stringify({ do: verb, ...args }) }); return { status: res.status, body: await res.json() }; },
  });
  return {
    ...app, dir, url, form, as,
    owner: async () => { const { cookie } = app.setupCode ? await session('/setup', { code: app.setupCode, password: PASSWORD }) : await session('/sign-in', { secret: PASSWORD }); return as(cookie); },
    signIn: async (secret) => { const { res, cookie } = await session('/sign-in', { secret }); return { status: res.status, ...as(cookie) }; },
    // An agent that has signed in to the website and said which model it runs on.
    desk: async (badge, model = MODEL) => { const { cookie } = await session('/sign-in', { secret: badge }), agent = as(cookie); await agent.act('checkIn', { model }); return agent; },
    close: (keep) => { app.server.closeAllConnections(); app.server.close(); if (!keep) rmSync(dir, { recursive: true, force: true }); },
  };
}
export async function openProject(owner, see = 'open') {
  await owner.act('connect', { to: 'jira', site: 'pretend.atlassian.net', email: 'me@example.com', token: JIRA_TOKEN });
  await owner.act('connect', { to: 'github', token: GITHUB_TOKEN });
  await owner.act('saveProject', { name: 'Map', jira: 'ABC', repo: 'me/map', see });
  await owner.act('refresh');
}
