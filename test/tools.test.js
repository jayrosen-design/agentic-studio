import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { judge } from '../server/models.js';
import { OTHER_TOKEN, openProject, openStudio, pretendServices } from './helpers.js';

let services;
before(async () => { services = await pretendServices(); });
after(() => services.close());
const KEYS = { gitlab: { host: 'https://gitlab.com/', token: OTHER_TOKEN }, azure: { org: 'https://dev.azure.com/org', token: OTHER_TOKEN }, linear: { token: OTHER_TOKEN }, trello: { key: 'trello-key', token: OTHER_TOKEN } };
const PLACE = { gitlab: 'team/apps/map', azure: 'My Game', linear: 'ENG', trello: 'BoArD123' };

test('models from China are turned away under every usual spelling, and so are models built on one', () => {
  for (const name of ['Kimi K3', 'moonshotai/kimi-k2.5', 'deepseek-v4-pro', 'DeepSeek R1 Distill Llama 70B', 'qwen3-coder:30b', 'Qwen3.8 Max', 'QwQ-32B', 'GLM-5.3', 'z-ai/glm-5', 'chatglm3', 'MiniMax-M3', 'doubao-pro', 'seed-oss-36b', 'ERNIE 4.5', 'hunyuan-large', 'yi-34b', 'Step-3', 'MiMo-V2', 'ring-1t', 'internlm3', 'InternVL3', 'GigaChat', 'Composer 2.5', 'composer-2', 'SWE-2.1', 'swe-1.5', 'auto', 'Auto', 'default', '']) assert.ok(judge(name).blocked, name);
});
test('models from elsewhere are let in, and one nobody knows is left to the owner', () => {
  for (const [name, maker] of [['claude-sonnet-5', 'Anthropic'], ['Claude Opus', 'Anthropic'], ['gpt-5.3-codex-spark', 'OpenAI'], ['gpt-oss:120b', 'OpenAI'], ['o3', 'OpenAI'], ['Gemini 3 Pro', 'Google'], ['gemma3:27b', 'Google'], ['grok-4.7', 'xAI'], ['llama-3.1-nemotron-nano-8B', 'Meta'], ['starling-llama', 'Meta'], ['mistral-small-3.1', 'Mistral AI'], ['mixtral-8x7b', 'Mistral AI'], ['Devstral', 'Mistral AI'], ['phi-4', 'Microsoft'], ['amazon.nova-pro-v1', 'Amazon'], ['granite-4', 'IBM'], ['command-r', 'Cohere']]) { const { blocked, maker: by } = judge(name); assert.equal(blocked, undefined, name); assert.equal(by, maker, name); }
  assert.deepEqual(judge('brand-new-model-1'), { maker: undefined });
});

test('an agent sees no work until it names an allowed model, and loses it when it switches', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const { badge } = (await owner.act('addAgent', { seat: 'loop', tool: 'opencode' })).body, agent = await s.signIn(badge), page = async () => (await agent.get('/api/state')).body;
  await owner.act('post', { text: 'Secret plan' });
  assert.deepEqual([(await page()).projects, (await page()).chat], [[], []]);
  assert.equal((await agent.act('checkIn')).status, 400); assert.equal((await agent.act('listTasks')).status, 409); assert.equal((await agent.act('requestWork', { task: 'ABC-1', plan: 'x' })).status, 409);
  const no = await agent.act('checkIn', { model: 'qwen3-coder' }); assert.equal(no.status, 403); assert.match(no.body.error, /Alibaba/);
  assert.deepEqual((await page()).projects, []); assert.equal((await owner.get('/api/state')).body.agents[0].turnedAway.model, 'qwen3-coder');
  assert.equal((await agent.act('checkIn', { model: 'gemma3:27b' })).body.you.model, 'gemma3:27b'); assert.equal((await page()).projects.length, 1);
  await agent.act('requestWork', { task: 'ABC-1', plan: 'Build it' });
  const { jobs: [job], agents: [seen] } = (await owner.get('/api/state')).body; assert.deepEqual([job.model, job.maker, seen.turnedAway], ['gemma3:27b', 'Google', null]);
  await owner.act('approve', { job: job.id });
  await agent.act('checkIn', { model: 'Composer 2.5' });
  assert.equal((await agent.act('submitWork', { task: 'ABC-1', summary: 'done' })).status, 409); assert.deepEqual((await page()).projects, []);
  await agent.act('checkIn', { model: 'house-model-9' }); await agent.act('submitWork', { task: 'ABC-1', summary: 'done' });
  const last = (await owner.get('/api/state')).body.jobs[0]; assert.deepEqual([last.state, last.model, last.maker], ['submitted', 'house-model-9', null]);
  s.close();
});

// These use model names only. No model is ever run or called.
test('only the owner can lift the rule on models from China, and bringing it back locks those agents out at once', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const { badge } = (await owner.act('addAgent', { seat: 'loop', tool: 'opencode' })).body, agent = await s.signIn(badge), page = async (who = agent) => (await who.get('/api/state')).body;
  assert.equal((await page(owner)).anyModel, false); assert.equal((await agent.act('checkIn', { model: 'Kimi K3' })).status, 403);
  assert.equal((await agent.act('saveSettings', { anyModel: true })).status, 403); assert.equal((await page(owner)).anyModel, false);
  await owner.act('saveSettings', { name: 'Same rule' }); assert.equal((await page(owner)).anyModel, false);
  await owner.act('saveSettings', { anyModel: true });
  const { body } = await agent.act('checkIn', { model: 'Kimi K3' }); assert.equal(body.you.model, 'Kimi K3'); assert.doesNotMatch(JSON.stringify(body.rules), /China/); assert.equal((await page()).projects.length, 1);
  await agent.act('requestWork', { task: 'ABC-1', plan: 'Build it' }); assert.deepEqual((await page(owner)).jobs.map((j) => [j.model, j.maker]), [['Kimi K3', 'Moonshot AI']]);
  const other = await s.desk((await owner.act('addAgent', { seat: 'patch', tool: 'claude' })).body.badge);
  await owner.act('saveSettings', { anyModel: false });
  assert.deepEqual([(await page()).projects, (await agent.act('listTasks')).status], [[], 409]); assert.equal((await page(owner)).agents[0].turnedAway.model, 'Kimi K3');
  assert.equal((await page(other)).projects.length, 1); assert.match(JSON.stringify((await other.act('checkIn')).body.rules), /China/);
  s.close();
});

for (const [id, wanted] of Object.entries({
  gitlab: [['gitlab:team/apps/map#2', 'done'], ['gitlab:team/apps/map#3', 'todo']], azure: [['azure#10', 'done'], ['azure#11', 'doing'], ['azure#12', 'todo']],
  linear: [['linear:ENG-2', 'done'], ['linear:ENG-3', 'doing'], ['linear:ENG-4', 'todo']], trello: [['trello:c1c1c1c1', 'todo'], ['trello:c2c2c2c2', 'doing'], ['trello:c3c3c3c3', 'done'], ['trello:c4c4c4c4', 'done']],
})) {
  test(`${id}: a wrong key is refused, tasks arrive, and they leave with the connection`, async () => {
    const s = await openStudio(), owner = await s.owner(), state = async () => (await owner.get('/api/state')).body, was = services.calls.length;
    assert.equal((await owner.act('connect', { ...KEYS[id], token: 'wrong', to: id })).status, 502); assert.equal((await state()).connections.tools[id], null);
    assert.equal((await owner.act('connect', { ...KEYS[id], to: id })).status, 200); assert.ok((await state()).connections.tools[id].login);
    assert.ok((await owner.act('places', { from: id })).body.places.some((p) => p.id === PLACE[id]));
    assert.equal((await owner.act('saveProject', { name: 'Bad', [id]: '../../etc?x=1#' })).status, 400);
    await owner.act('saveProject', { name: 'Game', [id]: PLACE[id], see: 'open' }); await owner.act('refresh');
    assert.equal((await state()).connections.tools[id].error, undefined); assert.deepEqual((await state()).projects[0].tasks.map((t) => [t.id, t.status]).sort(), wanted);
    const agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'zed' })).body.badge), todo = wanted.find(([, status]) => status === 'todo')[0], told = (await agent.act('getTask', { task: todo })).body;
    assert.match(told.description, /^From \w+/); assert.equal(told[id], PLACE[id]); if (id === 'azure') assert.equal(told.description, 'From Azure & co');
    assert.ok(!JSON.stringify([await state(), (await agent.get('/api/state')).body]).includes(OTHER_TOKEN)); assert.ok(!readFileSync(join(s.dir, 'studio.json'), 'utf8').includes(OTHER_TOKEN));
    // Reading must never change anything there. The only POSTs allowed are searches.
    assert.deepEqual(services.calls.slice(was).filter((c) => !c.startsWith('GET') && !/^POST (\/graphql \{"query":"(query|\{)|\S+\/(wiql|workitemsbatch)\?)/.test(c)), []);
    await owner.act('disconnect', { from: id }); assert.deepEqual([(await state()).projects[0].tasks, (await state()).projects[0].pulls], [[], []]);
    s.close();
  });
}

test('GitLab and Azure DevOps requests find their task, and two code hosts can share a project', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  for (const id of ['gitlab', 'azure']) await owner.act('connect', { ...KEYS[id], to: id });
  const [p] = (await owner.get('/api/state')).body.projects; await owner.act('saveProject', { ...p, gitlab: PLACE.gitlab, azure: PLACE.azure }); await owner.act('refresh');
  assert.deepEqual((await owner.get('/api/state')).body.projects[0].pulls.map((q) => [q.from, q.number]).sort(), [['azure', 5], ['github', 8], ['gitlab', 9]]);
  const agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge);
  for (const task of ['gitlab:team/apps/map#3', 'azure#12']) await agent.act('requestWork', { task, plan: 'x' });
  for (const j of (await owner.get('/api/state')).body.jobs) await owner.act('approve', { job: j.id });
  await owner.act('refresh'); const jobs = Object.fromEntries((await owner.get('/api/state')).body.jobs.map((j) => [j.task, j]));
  assert.match(jobs['gitlab:team/apps/map#3'].work.text, /lab = 1/); assert.equal(jobs['gitlab:team/apps/map#3'].link, 'https://gitlab.com/x/mr/9');
  assert.equal(jobs['azure#12'].link, 'https://dev.azure.com/org/My%20Game/_git/game%20code/pullrequest/5');
  // Taking the place away takes its tasks and requests away, and leaves the others.
  const [q] = (await owner.get('/api/state')).body.projects; await owner.act('saveProject', { ...q, repo: '' }); await owner.act('refresh');
  const left = (await owner.get('/api/state')).body.projects[0]; assert.deepEqual([...new Set(left.tasks.map((t) => t.from))].sort(), ['azure', 'gitlab', 'jira']); assert.ok(!left.pulls.some((x) => x.from === 'github'));
  s.close();
});

test('a project can start with a task list and no connections at all', async () => {
  const s = await openStudio(), owner = await s.owner();
  const { id } = (await owner.act('saveProject', { name: 'Jam', kit: 'Godot game', see: 'open', tasks: ['One-page design', 'Smallest loop'] })).body, agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'other' })).body.badge);
  assert.deepEqual((await agent.act('listProjects')).body.projects, [{ id, name: 'Jam', builtWith: 'Godot game', openTasks: 2 }]);
  s.close();
});

test('a script can use the website’s calls with a badge, and nothing more', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner); const { badge } = (await owner.act('addAgent', { seat: 'patch', tool: 'other' })).body;
  const call = async (key, args) => { const res = await fetch(`${s.url}/api/act`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(args) }); return { status: res.status, body: await res.json() }; };
  assert.equal((await call(badge, { do: 'checkIn', model: 'gpt-oss-120b' })).body.you.job, 'Tester'); assert.equal((await call(badge, { do: 'listTasks' })).body.total, 3);
  assert.equal((await call('ihs_wrong', { do: 'listTasks' })).status, 401);
  for (const verb of ['approve', 'connect', 'saveSettings', 'setAlerts']) assert.equal((await call(badge, { do: verb })).status, 403, verb);
  // A wrong badge must not fall back to the owner's cookie.
  assert.equal((await owner.act('post', { text: 'hi' }, { authorization: 'Bearer ihs_wrong' })).status, 401);
  s.close();
});

test('alerts arrive as one message that names no project or task', async () => {
  const sent = [], fail = { now: false }, post = async (url, { body }) => { sent.push([url, body]); return { ok: !fail.now, status: fail.now ? 404 : 200 }; };
  const s = await openStudio(undefined, { alerting: { wait: 30, post } }), owner = await s.owner(); await openProject(owner);
  for (const bad of ['', 'nonsense', 'http://hooks.slack.com/services/a', 'https://evil.example/hook', 'https://hooks.slack.com.evil.example/x', 'https://discord.com/other', 'https://127.0.0.1/workflows/x', 'https://localhost/workflows/x']) assert.equal((await owner.act('setAlerts', { address: bad })).status, 400, bad);
  assert.equal(sent.length, 0); fail.now = true; assert.equal((await owner.act('setAlerts', { address: 'https://hooks.slack.com/services/a/b/c' })).status, 502); fail.now = false;
  for (const [address, kind, shape] of [['https://hooks.slack.com/services/a/b/c', 'Slack', 'text'], ['https://discord.com/api/webhooks/1/x', 'Discord', 'content'], ['https://x.example.com:443/powerautomate/workflows/abc/triggers', 'Teams', 'attachments']]) {
    assert.equal((await owner.act('setAlerts', { address })).status, 200); assert.ok(JSON.parse(sent.at(-1)[1])[shape]); const { alerts } = (await owner.get('/api/state')).body.connections; assert.equal(alerts.kind, kind); assert.ok(!JSON.stringify(alerts).includes('http'));
  }
  const before = sent.length, agent = await s.desk((await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge);
  for (const task of ['ABC-1', 'ABC-2']) await agent.act('requestWork', { task, plan: 'Secret plan' });
  await agent.act('askBoss', { question: 'Secret question' }); await new Promise((done) => { setTimeout(done, 150); });
  assert.equal(sent.length, before + 1); assert.match(sent.at(-1)[1], /3 things are waiting/); assert.doesNotMatch(sent.at(-1)[1], /ABC|Map|Secret/);
  await owner.act('stopAlerts'); assert.equal((await owner.get('/api/state')).body.connections.alerts, null);
  s.close();
});
