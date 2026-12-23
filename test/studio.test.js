import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { GITHUB_TOKEN, JIRA_TOKEN, PASSWORD, openProject, openStudio, pretendServices } from './helpers.js';

let services;
before(async () => { services = await pretendServices(); });
after(() => services.close());
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('set-up needs the code from the terminal and a long password', async () => {
  const s = await openStudio();
  assert.equal((await s.form('/setup', { code: 'nope', password: PASSWORD })).status, 403);
  assert.equal((await s.form('/setup', { code: s.setupCode, password: 'short' })).status, 400);
  assert.equal((await s.as('').get('/api/state')).status, 401);
  assert.equal((await (await s.owner()).get('/api/state')).body.me.role, 'owner');
  assert.equal((await s.form('/setup', { code: s.setupCode, password: 'another long one' })).headers.get('location'), '/');
  assert.equal((await s.signIn('another long one')).status, 403);
  s.close();
});

test('connection keys are checked, kept on the server and never sent back', async () => {
  const s = await openStudio(), owner = await s.owner();
  assert.equal((await owner.act('connect', { to: 'jira', site: 'pretend.atlassian.net', email: 'me@example.com', token: 'wrong' })).status, 502);
  assert.equal((await owner.act('connect', { to: 'jira', site: 'evil.example.com', email: 'me@example.com', token: JIRA_TOKEN })).status, 400);
  assert.equal((await owner.act('connect', { to: 'jira', site: 'evil.com/x.atlassian.net', email: 'a', token: JIRA_TOKEN })).status, 400);
  await openProject(owner);
  const seen = JSON.stringify([(await owner.get('/api/state')).body, (await owner.act('places', { from: 'jira' })).body, (await owner.act('places', { from: 'github' })).body]);
  assert.match(seen, /Build the map/); assert.ok(!seen.includes(JIRA_TOKEN) && !seen.includes(GITHUB_TOKEN));
  assert.equal(statSync(join(s.dir, 'secrets.json')).mode & 0o777, 0o600);
  assert.ok(!readFileSync(join(s.dir, 'studio.json'), 'utf8').includes(JIRA_TOKEN));
  s.close();
});

test('tasks arrive from Jira and GitHub without pull requests counted as tasks', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const [p] = (await owner.get('/api/state')).body.projects;
  assert.deepEqual(p.tasks.map((t) => [t.id, t.status]).sort(), [['ABC-1', 'todo'], ['ABC-2', 'doing'], ['ABC-3', 'done'], ['me/map#7', 'todo']]);
  assert.equal(p.pulls[0].number, 8); assert.equal(p.pct, 25);
  s.close();
});

test('a new project is private until the owner opens it, and trusted means trusted', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner, undefined);
  const plain = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge), trusted = await s.desk((await owner.act('addAgent', { seat: 'quill', tool: 'navkit', trusted: true })).body.badge);
  const project = (await owner.get('/api/state')).body.projects[0], names = async (who) => JSON.stringify([(await who.get('/api/state')).body, (await who.act('listTasks')).body, (await who.act('checkIn')).body]);
  await owner.act('saveProject', { ...project, see: 'me' });
  for (const who of [plain, trusted]) assert.doesNotMatch(await names(who), /ABC-1|Map|me\/map/);
  assert.equal((await plain.act('getTask', { task: 'ABC-1' })).status, 404); assert.equal((await plain.act('requestWork', { task: 'ABC-1', plan: 'x' })).status, 404);
  await owner.act('saveProject', { ...project, see: 'trusted' });
  assert.doesNotMatch(await names(plain), /ABC-1/); assert.match(await names(trusted), /ABC-1/);
  // A trusted agent talks about a trusted project: the others must not overhear.
  await trusted.act('postMessage', { message: 'ABC-1 has a tricky part' });
  assert.doesNotMatch(JSON.stringify([(await plain.act('readMessages')).body, (await plain.get('/api/state')).body]), /tricky/);
  assert.match(JSON.stringify((await owner.get('/api/state')).body), /tricky/);
  s.close();
});

test('closing a project to an agent stops the job it had there', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge);
  await agent.act('requestWork', { task: 'ABC-1', plan: 'Build it' }); await owner.act('approve', { job: (await owner.get('/api/state')).body.jobs[0].id });
  await owner.act('saveProject', { ...(await owner.get('/api/state')).body.projects[0], see: 'me' });
  assert.equal((await agent.act('submitWork', { task: 'ABC-1', summary: 'done' })).status, 404); assert.deepEqual((await agent.act('checkIn')).body.jobs, []);
  s.close();
});

test('an agent asks, waits, works and hands in, and only the owner approves', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge), other = await s.desk((await owner.act('addAgent', { seat: 'glitch', tool: 'codex' })).body.badge);
  const job = async () => (await owner.get('/api/state')).body.jobs.find((j) => j.task === 'ABC-1');
  assert.equal((await agent.act('requestWork', { task: 'ABC-1', plan: 'Build it' })).status, 200);
  assert.equal((await other.act('requestWork', { task: 'ABC-1', plan: 'Mine' })).status, 409);
  const { id } = await job();
  for (const [verb, args] of [['approve', { job: id }], ['accept', { job: id }], ['saveSettings', { reserve: 0 }], ['saveProject', { name: 'x' }], ['addAgent', { seat: 'byte', tool: 'claude' }], ['connect', { to: 'jira' }], ['setAlerts', {}], ['constructor', {}]]) assert.equal((await agent.act(verb, args)).status, 403, verb);
  for (const [verb, args] of [['reportProgress', { task: 'ABC-1', percent: 50 }], ['showWork', { task: 'ABC-1', kind: 'code', name: 'a', content: 'b' }], ['submitWork', { task: 'ABC-1', summary: 'done' }]]) assert.equal((await agent.act(verb, args)).status, 409, verb);
  await owner.act('approve', { job: id });
  assert.equal((await other.act('submitWork', { task: 'ABC-1', summary: 'stolen' })).status, 404);
  assert.equal((await agent.act('reportProgress', { task: 'ABC-1', percent: 100 })).body.percent, 99);
  assert.equal((await agent.act('submitWork', { task: 'ABC-1', summary: 'Done', link: 'javascript:alert(1)' })).status, 400);
  assert.equal((await agent.act('submitWork', { task: 'ABC-1', summary: 'Done', link: 'https://github.com/me/map/pull/8' })).status, 200);
  assert.equal((await agent.act('reviewWork', { task: 'ABC-1', verdict: 'looks good', note: 'I am great' })).status, 403);
  assert.equal((await other.act('reviewWork', { task: 'ABC-1', verdict: 'needs work', note: 'Edge tiles' })).status, 200);
  await owner.act('sendBack', { job: id, note: 'Fix the edges' });
  assert.equal((await agent.act('checkIn')).body.jobs[0].ownerNote, 'Fix the edges');
  await agent.act('submitWork', { task: 'ABC-1', summary: 'Fixed' }); await owner.act('accept', { job: id });
  assert.equal((await job()).state, 'done');
  s.close();
});

test('pull request changes reach the monitor, and the agent’s own work wins', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge), id = (await owner.get('/api/state')).body;
  await agent.act('requestWork', { task: 'ABC-1', plan: 'Build it' }); await owner.act('approve', { job: (await owner.get('/api/state')).body.jobs[0].id }); await owner.act('refresh');
  const work = async () => (await owner.get('/api/state')).body.jobs[0].work;
  assert.equal((await work()).name, 'map.js'); assert.match((await work()).text, /const tile = 1/); assert.ok(id);
  await agent.act('showWork', { task: 'ABC-1', kind: 'diagram', name: 'Plan', content: 'flowchart LR\n A --> B' }); await owner.act('refresh');
  assert.equal((await work()).type, 'diagram');
  assert.equal((await agent.act('showWork', { task: 'ABC-1', kind: 'image', name: 'x', content: Buffer.from('<svg onload=alert(1)>').toString('base64') })).status, 400);
  assert.equal((await agent.act('showWork', { task: 'ABC-1', kind: 'image', name: 'Mock-up', content: `data:image/png;base64,${PNG}` })).status, 200);
  const shot = await owner.get((await work()).src); assert.equal(shot.type, 'image/png'); assert.equal((await s.as('').get((await work()).src)).status, 401);
  assert.equal(readdirSync(join(s.dir, 'work')).length, 1);
  s.close();
});

test('Jira is only ever changed when the owner switched that on', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge), moves = () => services.calls.filter((c) => c.startsWith('POST') && c.includes('/transitions'));
  const round = async (task) => { await agent.act('requestWork', { task, plan: 'x' }); await owner.act('approve', { job: (await owner.get('/api/state')).body.jobs.find((j) => j.task === task).id }); };
  await round('ABC-1'); assert.equal(moves().length, 0);
  await owner.act('saveSettings', { moveJira: true }); await round('ABC-2');
  assert.deepEqual(moves(), ['POST /rest/api/3/issue/ABC-2/transitions {"transition":{"id":"21"}}']);
  s.close();
});

test('other sites, other host names and curious paths get nowhere', async () => {
  const s = await openStudio(), owner = await s.owner();
  assert.equal((await owner.act('post', { text: 'hi' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${s.url}/api/act`, { method: 'POST', headers: { cookie: owner.cookie, 'content-type': 'application/json' }, body: '{"do":"post","text":"hi"}' })).status, 403);
  assert.equal((await s.form('/sign-in', { secret: PASSWORD }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(s.url.replace('localhost', '127.0.0.1'))).status, 200);
  const { request } = await import('node:http');
  const raw = (path, host) => new Promise((done) => { request({ port: new URL(s.url).port, host: '127.0.0.1', path, headers: { host: host ?? new URL(s.url).host, cookie: owner.cookie } }, (r) => { r.resume(); done(r.statusCode); }).end(); });
  assert.equal(await raw('/api/state', 'evil.example'), 421);
  for (const path of ['/../server/index.js', '/%2e%2e/server/index.js', '/..%2fdata%2fsecrets.json', '/data/secrets.json', '/../package.json', '/index.html/../../server/auth.js']) assert.equal(await raw(path), 404, path);
  assert.equal((await s.form('/sign-in', { secret: PASSWORD, next: '//evil.example' })).headers.get('location'), '/');
  assert.equal((await s.form('/sign-in', { secret: PASSWORD, next: '/\\evil.example' })).headers.get('location'), '/');
  s.close();
});

test('guessing gets slower, and a removed agent is locked out at once', async () => {
  const s = await openStudio(), owner = await s.owner();
  const { id, badge } = (await owner.act('addAgent', { seat: 'loop', tool: 'grok' })).body, agent = await s.signIn(badge);
  assert.equal((await agent.get('/api/state')).body.me.role, 'agent'); await owner.act('removeAgent', { id });
  assert.equal((await agent.get('/api/state')).status, 401); assert.equal((await s.signIn(badge)).status, 403);
  const codes = []; for (let i = 0; i < 32; i += 1) codes.push((await s.signIn(`wrong ${i}`)).status);
  assert.equal(codes.at(-1), 429); assert.equal((await owner.get('/api/state')).status, 200);
  s.close();
});

test('everything survives a restart, with no password or badge in the files', async () => {
  const s = await openStudio(), owner = await s.owner(); const { badge } = (await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body;
  await owner.act('post', { text: 'Remember this' }); s.close(true);
  const files = ['secrets.json', 'studio.json'].map((f) => readFileSync(join(s.dir, f), 'utf8')).join();
  assert.ok(!files.includes(PASSWORD) && !files.includes(badge) && !files.includes(owner.cookie.split('=')[1]));
  const again = await openStudio(s.dir); assert.equal(again.setupCode, null);
  assert.match(JSON.stringify((await (await again.owner()).get('/api/state')).body.chat), /Remember this/); assert.equal((await again.signIn(badge)).status, 303);
  again.close();
});
